#!/usr/bin/env bash
set -euo pipefail

# Builds an unsigned iOS/iPadOS .ipa for EXE: Veilbreaker using Capacitor + SPM.
# Works in GitHub Actions (macos-15) and locally on macOS with Xcode.
#
# Usage (from anywhere — the project root is found automatically):
#   scripts/build-ipa.sh
#   CAP_MAJOR=8 scripts/build-ipa.sh
#   PROJECT_ROOT=/path/to/EXE scripts/build-ipa.sh   # force the project root
#
# Optional environment overrides:
#   PROJECT_ROOT="/path/to/EXE"  # project root (default: auto-detected)
#   APP_NAME="EXE Veilbreaker"
#   DISPLAY_NAME="EXE"
#   BUNDLE_ID="com.samueltogepi.exeveilbreaker"
#   APP_VERSION="0.0.4"          # default: version from package.json
#   BUILD_NUMBER="2"
#   MIN_IOS="16.4"
#   CAP_MAJOR="8"
#   ICON_PATH="ios-assets/icon-1024.png"
#   ICON_ZOOM="1.0"        # e.g. 1.08 to mildly crop rounded black corners
#   CLEAN_IOS="0"          # set to 1 to delete and regenerate ios/
#   ALLOW_MUTE_AUDIO="0"   # set to 1 to inject AVAudioSession .playback into AppDelegate.swift
#   OUT_IPA="EXE-Veilbreaker-v0.0.4-unsigned.ipa"  # default: uses APP_VERSION
#
# Why auto-detection? This script used to assume it lived in <root>/scripts/,
# so running it by absolute path from a different folder (e.g. a copy in
# ~/Downloads) made it look for index.html in the wrong place and fail with
# "Missing index.html". It now searches, in order:
#   1. $PROJECT_ROOT (if set)
#   2. the current directory and its parents
#   3. this script's directory and its parents
#   4. one level below this script's parent (nested folder extraction)

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

log() { printf '\n==> %s\n' "$1"; }
warn() { printf 'WARNING: %s\n' "$1" >&2; }
die() { printf 'ERROR: %s\n' "$1" >&2; exit 1; }

is_project_root() {
  [[ -f "$1/package.json" && -f "$1/index.html" && -f "$1/vite.config.ts" ]]
}

# Print the nearest ancestor of $1 (including $1) that looks like the
# EXE: Veilbreaker project root. Returns 1 if none is found.
find_project_root() {
  local dir="$1"
  while [[ -n "$dir" && "$dir" != "/" ]]; do
    if is_project_root "$dir"; then
      printf '%s\n' "$dir"
      return 0
    fi
    dir="$(dirname "$dir")"
  done
  return 1
}

ROOT_DIR=""
if [[ -n "${PROJECT_ROOT:-}" ]]; then
  [[ -d "$PROJECT_ROOT" ]] || die "PROJECT_ROOT is not a directory: $PROJECT_ROOT"
  ROOT_DIR="$(cd "$PROJECT_ROOT" && pwd)"
  is_project_root "$ROOT_DIR" || die "PROJECT_ROOT ($ROOT_DIR) does not contain package.json, index.html and vite.config.ts."
elif ROOT_DIR="$(find_project_root "$PWD")"; then
  :
elif ROOT_DIR="$(find_project_root "$SCRIPT_DIR")"; then
  :
else
  # Last resort: the project may be nested one level below this script's
  # parent (e.g. ~/Downloads/update-exe-veilbreaker-project/EXE/).
  shopt -s nullglob
  for candidate in "$SCRIPT_DIR"/../*/; do
    candidate="${candidate%/}"
    if is_project_root "$candidate"; then
      ROOT_DIR="$(cd "$candidate" && pwd)"
      break
    fi
  done
  shopt -u nullglob
fi

[[ -n "$ROOT_DIR" ]] || die "Could not find the EXE: Veilbreaker project root (looked for package.json + index.html + vite.config.ts from: $PWD and $SCRIPT_DIR). Run this from the project root, or set PROJECT_ROOT=/path/to/EXE."

cd "$ROOT_DIR"
log "Project root: $ROOT_DIR"

APP_NAME="${APP_NAME:-EXE Veilbreaker}"
DISPLAY_NAME="${DISPLAY_NAME:-EXE}"
BUNDLE_ID="${BUNDLE_ID:-com.samueltogepi.exeveilbreaker}"
# Default to the version in package.json so the IPA name never goes stale.
if [[ -z "${APP_VERSION:-}" ]]; then
  APP_VERSION="$(node -e 'console.log(require("./package.json").version)' 2>/dev/null || echo "0.0.2")"
fi
BUILD_NUMBER="${BUILD_NUMBER:-${GITHUB_RUN_NUMBER:-2}}"
MIN_IOS="${MIN_IOS:-16.4}"
CAP_MAJOR="${CAP_MAJOR:-8}"
ICON_ZOOM="${ICON_ZOOM:-1.0}"
CLEAN_IOS="${CLEAN_IOS:-0}"
ALLOW_MUTE_AUDIO="${ALLOW_MUTE_AUDIO:-0}"
OUT_IPA="${OUT_IPA:-EXE-Veilbreaker-v${APP_VERSION}-unsigned.ipa}"

case "$OUT_IPA" in
  /*) IPA_ABS="$OUT_IPA" ;;
  *)  IPA_ABS="$ROOT_DIR/$OUT_IPA" ;;
esac

TMP_DIR="$(mktemp -d)"
cleanup() { rm -rf "$TMP_DIR"; }
trap cleanup EXIT

# ---------- 1. Preflight checks ----------
[[ "$(uname -s)" == "Darwin" ]] || die "Building an iOS .ipa requires macOS + Xcode. Run .github/workflows/ios-ipa.yml on GitHub Actions instead."
for cmd in node npm npx xcodebuild swift python3 plutil sips zip; do
  command -v "$cmd" >/dev/null 2>&1 || die "Required command not found: $cmd"
done
# (Project-root detection above already verified package.json, index.html
# and vite.config.ts exist in $ROOT_DIR.)

if grep -q "stand-in" README.md 2>/dev/null; then
  warn "README.md mentions src/engine/AudioManager.ts is a stand-in. Restore your original files before shipping if you want your custom music/saves."
fi

# ---------- 2. Build web bundle ----------
log "Installing JS dependencies"
if [[ -f package-lock.json ]]; then
  npm ci
else
  npm install
fi

log "Building Vite bundle (dist/)"
npm run build
[[ -f dist/index.html ]] || die "dist/index.html was not produced."

# ---------- 3. Configure & add Capacitor iOS ----------
if [[ ! -f capacitor.config.json && ! -f capacitor.config.ts ]]; then
  log "Writing game-tuned capacitor.config.json"
  APP_NAME="$APP_NAME" BUNDLE_ID="$BUNDLE_ID" node -e '
    const fs = require("fs");
    const cfg = {
      appId: process.env.BUNDLE_ID,
      appName: process.env.APP_NAME,
      webDir: "dist",
      backgroundColor: "#060a16",
      ios: {
        contentInset: "never",
        scrollEnabled: false,
        allowsLinkPreview: false,
        backgroundColor: "#060a16",
      },
    };
    fs.writeFileSync("capacitor.config.json", JSON.stringify(cfg, null, 2) + "\n");
  '
fi

if [[ ! -d node_modules/@capacitor/core || ! -d node_modules/@capacitor/cli || ! -d node_modules/@capacitor/ios ]]; then
  log "Installing Capacitor v${CAP_MAJOR} (--no-save)"
  npm install --no-save "@capacitor/core@${CAP_MAJOR}" "@capacitor/cli@${CAP_MAJOR}" "@capacitor/ios@${CAP_MAJOR}"
fi

# An ios/ project generated by a different Capacitor major will not sync
# cleanly — fail early with a clear remedy instead of a cryptic cap error.
if [[ -d ios && -f node_modules/@capacitor/ios/package.json ]]; then
  INSTALLED_MAJOR="$(node -e 'console.log(require("./node_modules/@capacitor/ios/package.json").version.split(".")[0])' 2>/dev/null || echo "")"
  if [[ -n "$INSTALLED_MAJOR" && "$INSTALLED_MAJOR" != "$CAP_MAJOR" ]]; then
    die "ios/ was generated with Capacitor v${INSTALLED_MAJOR} but CAP_MAJOR=${CAP_MAJOR}. Re-run with CLEAN_IOS=1 (or delete ios/ and node_modules/@capacitor) to regenerate it."
  fi
fi

if [[ "$CLEAN_IOS" == "1" && -d ios ]]; then
  log "Removing existing ios/ directory (CLEAN_IOS=1)"
  rm -rf ios
fi

if [[ ! -d ios ]]; then
  log "Adding native iOS project (Swift Package Manager)"
  npx cap add ios --packagemanager SPM
fi

log "Syncing dist/ into ios/"
npx cap sync ios

if [[ -d ios/App/App.xcworkspace ]]; then
  XCODE_TARGET=(-workspace ios/App/App.xcworkspace)
  PKG_MGR="CocoaPods"
elif [[ -d ios/App/App.xcodeproj ]]; then
  XCODE_TARGET=(-project ios/App/App.xcodeproj)
  PKG_MGR="SPM"
else
  die "Neither ios/App/App.xcworkspace nor ios/App/App.xcodeproj found."
fi
echo "Detected Xcode container: ${XCODE_TARGET[1]} (${PKG_MGR})"

# ---------- 4. App Icon (opaque 1024x1024 RGB PNG, no alpha) ----------
ICON_SRC="${ICON_PATH:-}"
if [[ -z "$ICON_SRC" ]]; then
  for candidate in \
    ios-assets/icon-1024.png \
    resources/icon-1024.png \
    resources/icon.png \
    public/icon-1024.png \
    public/icon-512.png \
    public/apple-touch-icon.png \
    public/icon-192.png; do
    if [[ -f "$candidate" ]]; then
      ICON_SRC="$candidate"
      break
    fi
  done
fi

ICON_DIR="ios/App/App/Assets.xcassets/AppIcon.appiconset"
if [[ -n "$ICON_SRC" && -f "$ICON_SRC" ]]; then
  log "Generating 1024x1024 opaque iOS App Icon from $ICON_SRC (zoom=${ICON_ZOOM})"
  SRC_W="$(sips -g pixelWidth "$ICON_SRC" 2>/dev/null | awk '/pixelWidth/{print $2}')"
  if [[ -n "${SRC_W:-}" && "$SRC_W" -lt 1024 ]]; then
    warn "Source icon is ${SRC_W}px wide; upscaling to 1024px. Provide a full-bleed square ios-assets/icon-1024.png for best sharpness."
  fi

  mkdir -p "$ICON_DIR"
  cat > "$TMP_DIR/make_icon.swift" <<'SWIFT'
import Foundation
import CoreGraphics
import ImageIO

let args = CommandLine.arguments
let srcURL = URL(fileURLWithPath: args[1])
let dstURL = URL(fileURLWithPath: args[2])
let zoom = args.count > 3 ? (Double(args[3]) ?? 1.0) : 1.0
let size = 1024

guard let src = CGImageSourceCreateWithURL(srcURL as CFURL, nil),
      let cgImg = CGImageSourceCreateImageAtIndex(src, 0, nil) else {
    fputs("Failed to read source icon: \(srcURL.path)\n", stderr)
    exit(1)
}

guard let ctx = CGContext(
    data: nil,
    width: size,
    height: size,
    bitsPerComponent: 8,
    bytesPerRow: 0,
    space: CGColorSpaceCreateDeviceRGB(),
    bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue
) else {
    fputs("Failed to create RGB CGContext\n", stderr)
    exit(1)
}

// Fill #060a16 behind any transparent corners before drawing.
ctx.setFillColor(red: 6.0 / 255.0, green: 10.0 / 255.0, blue: 22.0 / 255.0, alpha: 1.0)
ctx.fill(CGRect(x: 0, y: 0, width: size, height: size))
ctx.interpolationQuality = .high

// Aspect-fill centered with optional zoom to push past pre-rounded corner borders.
let iw = CGFloat(cgImg.width)
let ih = CGFloat(cgImg.height)
let scale = max(CGFloat(size) / iw, CGFloat(size) / ih) * CGFloat(zoom)
let dw = iw * scale
let dh = ih * scale
let dx = (CGFloat(size) - dw) / 2.0
let dy = (CGFloat(size) - dh) / 2.0
ctx.draw(cgImg, in: CGRect(x: dx, y: dy, width: dw, height: dh))

guard let outImg = ctx.makeImage(),
      let dst = CGImageDestinationCreateWithURL(dstURL as CFURL, "public.png" as CFString, 1, nil) else {
    fputs("Failed to initialize PNG writer\n", stderr)
    exit(1)
}
CGImageDestinationAddImage(dst, outImg, nil)
if !CGImageDestinationFinalize(dst) {
    fputs("Failed to write output icon\n", stderr)
    exit(1)
}
SWIFT

  rm -f "$ICON_DIR"/*.png
  swift "$TMP_DIR/make_icon.swift" "$ICON_SRC" "$ICON_DIR/AppIcon-512@2x.png" "$ICON_ZOOM"
  cat > "$ICON_DIR/Contents.json" <<'JSON'
{
  "images": [
    {
      "filename": "AppIcon-512@2x.png",
      "idiom": "universal",
      "platform": "ios",
      "size": "1024x1024"
    }
  ],
  "info": {
    "author": "xcode",
    "version": 1
  }
}
JSON
  sips -g pixelWidth -g pixelHeight -g hasAlpha "$ICON_DIR/AppIcon-512@2x.png"
else
  warn "No icon PNG found (checked ios-assets/, resources/, public/). Keeping default Capacitor icon."
fi

# ---------- 5. Dark #060a16 Launch Screen (no white flash) ----------
log "Generating #060a16 Launch Screen assets"
python3 - "ios/App/App/Assets.xcassets/Splash.imageset" <<'PY'
import json, os, struct, sys, zlib

splash_dir = sys.argv[1]
os.makedirs(splash_dir, exist_ok=True)
contents_path = os.path.join(splash_dir, "Contents.json")

files = []
if os.path.exists(contents_path):
    with open(contents_path, "r", encoding="utf-8") as f:
        data = json.load(f)
    for img in data.get("images", []):
        name = img.get("filename")
        if name and name not in files:
            files.append(name)

if not files:
    files = ["splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"]
    with open(contents_path, "w", encoding="utf-8") as f:
        json.dump({
            "images": [
                {"idiom": "universal", "filename": files[0], "scale": "1x"},
                {"idiom": "universal", "filename": files[1], "scale": "2x"},
                {"idiom": "universal", "filename": files[2], "scale": "3x"},
            ],
            "info": {"author": "xcode", "version": 1},
        }, f, indent=2)

def write_solid_rgb_png(path, w, h, rgb):
    def chunk(tag, data):
        body = tag + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body) & 0xFFFFFFFF)
    ihdr = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)
    raw = (b"\x00" + bytes(rgb) * w) * h
    idat = zlib.compress(raw, 6)
    with open(path, "wb") as out:
        out.write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b""))

for name in files:
    write_solid_rgb_png(os.path.join(splash_dir, name), 2732, 2732, (6, 10, 22))
print("Updated splash files:", ", ".join(files))
PY

# ---------- 6. Optional: play Web Audio even when silent mode is on ----------
if [[ "$ALLOW_MUTE_AUDIO" == "1" ]]; then
  APP_DELEGATE="ios/App/App/AppDelegate.swift"
  if [[ -f "$APP_DELEGATE" ]] && ! grep -q "AVAudioSession" "$APP_DELEGATE"; then
    log "Patching AppDelegate.swift for AVAudioSession (.playback)"
    python3 - "$APP_DELEGATE" <<'PY'
import sys
path = sys.argv[1]
with open(path, "r", encoding="utf-8") as f:
    src = f.read()
if "import AVFoundation" not in src:
    src = src.replace("import UIKit", "import UIKit\nimport AVFoundation", 1)
marker = "return true"
snippet = """do {
            try AVAudioSession.sharedInstance().setCategory(.playback, mode: .default, options: [.mixWithOthers])
            try AVAudioSession.sharedInstance().setActive(true)
        } catch {
            print("AVAudioSession error:", error)
        }
        return true"""
if marker in src:
    src = src.replace(marker, snippet, 1)
    with open(path, "w", encoding="utf-8") as f:
        f.write(src)
else:
    print("WARNING: Could not find insertion point in AppDelegate.swift", file=sys.stderr)
PY
  fi
fi

# ---------- 7. Patch Info.plist (landscape, fullscreen, Game Mode, Gamepad) ----------
PLIST="ios/App/App/Info.plist"
[[ -f "$PLIST" ]] || die "Missing $PLIST"
log "Updating Info.plist"
plutil -replace CFBundleDisplayName -string "$DISPLAY_NAME" "$PLIST"
plutil -replace UIRequiresFullScreen -bool true "$PLIST"
plutil -replace UIStatusBarHidden -bool true "$PLIST"
plutil -replace UIViewControllerBasedStatusBarAppearance -bool false "$PLIST"
plutil -replace ITSAppUsesNonExemptEncryption -bool false "$PLIST"
plutil -replace LSSupportsGameMode -bool true "$PLIST"
plutil -replace GCSupportsControllerUserInteraction -bool true "$PLIST"
plutil -replace GCSupportedGameControllers -json '[{"ProfileName":"ExtendedGamepad"}]' "$PLIST"
plutil -replace UISupportedInterfaceOrientations -json '["UIInterfaceOrientationLandscapeLeft","UIInterfaceOrientationLandscapeRight"]' "$PLIST"
plutil -replace "UISupportedInterfaceOrientations~ipad" -json '["UIInterfaceOrientationLandscapeLeft","UIInterfaceOrientationLandscapeRight"]' "$PLIST"
plutil -lint "$PLIST"

# ---------- 8. Build unsigned Release .app for iphoneos ----------
BUILD_DIR="$TMP_DIR/derived"
log "Compiling Release build (unsigned, iOS ${MIN_IOS}+, v${APP_VERSION} [${BUILD_NUMBER}])"
xcodebuild "${XCODE_TARGET[@]}" \
  -scheme App \
  -configuration Release \
  -sdk iphoneos \
  -destination 'generic/platform=iOS' \
  -derivedDataPath "$BUILD_DIR" \
  IPHONEOS_DEPLOYMENT_TARGET="$MIN_IOS" \
  MARKETING_VERSION="$APP_VERSION" \
  CURRENT_PROJECT_VERSION="$BUILD_NUMBER" \
  PRODUCT_BUNDLE_IDENTIFIER="$BUNDLE_ID" \
  CODE_SIGNING_ALLOWED=NO \
  CODE_SIGNING_REQUIRED=NO \
  CODE_SIGN_IDENTITY="" \
  build

APP_PATH="$BUILD_DIR/Build/Products/Release-iphoneos/App.app"
[[ -d "$APP_PATH" ]] || die "Build succeeded but App.app not found at $APP_PATH"
[[ -f "$APP_PATH/public/index.html" ]] || die "Web bundle missing at $APP_PATH/public/index.html"

# ---------- 9. Package Payload/App.app into unsigned .ipa ----------
log "Packaging $OUT_IPA"
PKG_DIR="$TMP_DIR/pkg"
mkdir -p "$PKG_DIR/Payload"
cp -R "$APP_PATH" "$PKG_DIR/Payload/App.app"
rm -rf "$PKG_DIR/Payload/App.app/_CodeSignature" "$PKG_DIR/Payload/App.app/embedded.mobileprovision"

rm -f "$IPA_ABS"
(cd "$PKG_DIR" && zip -qry "$IPA_ABS" Payload)

log "Done! Verifying packaged IPA"
ls -lh "$IPA_ABS"
shasum -a 256 "$IPA_ABS"
echo "Bundle ID: $(plutil -extract CFBundleIdentifier raw -o - "$APP_PATH/Info.plist")"
echo "Version:   $(plutil -extract CFBundleShortVersionString raw -o - "$APP_PATH/Info.plist") ($(plutil -extract CFBundleVersion raw -o - "$APP_PATH/Info.plist"))"
echo "Min iOS:   $(plutil -extract MinimumOSVersion raw -o - "$APP_PATH/Info.plist")"
echo "IPA path:  $IPA_ABS"
