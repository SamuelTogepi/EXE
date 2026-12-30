#!/usr/bin/env bash
#
# Build an unsigned, legacy IPA for older iPads.
#
#   LEGACY_IOS_TARGET=12.0 scripts/build-legacy-ipa.sh
#   LEGACY_IOS_TARGET=11.0 scripts/build-legacy-ipa.sh
#
# Intended devices include the iPad (6th generation) and iPad mini 4. The
# native wrapper is packaged for iOS 11+ or iOS 12+, but the current game
# engine still needs WebGL2. WebGL2 is enabled by default from iPadOS 15, so
# an iOS 11/12 system will install the shell but cannot render the present
# Three.js game until a WebGL1/Canvas fallback is implemented.
#
# Environment variables:
#   LEGACY_IOS_TARGET   11, 11.0, 12, or 12.0 (default: 12.0)
#   APP_NAME            Native app display name (default: EXE Veilbreaker)
#   APP_ID              Bundle identifier (default: com.samueltogepi.exeveilbreaker)
#   OUTPUT_IPA          .ipa path (default: output/EXE-Veilbreaker-legacy-iOS<TARGET>-unsigned.ipa)
#   WEB_BUILD_TARGET    Vite target override (defaults to safari11/safari12)
#   XCODE_PATH          Path to a specific Xcode .app (or its
#                       Contents/Developer directory). If unset, the script
#                       auto-selects a compatible /Applications/Xcode*.app.
#   SKIP_NPM_CI=1       Reuse the existing node_modules directory
#   SKIP_WEB_BUILD=1    Reuse an existing dist-ipad build
#   KEEP_NATIVE_PROJECT=1
#                       Keep the generated ios/ project and Capacitor config
#
# Toolchain notes:
#   * iOS 12.0 uses Capacitor 3, the last generation supporting iOS 12.
#   * iOS 11.0 uses Capacitor 2, the last generation supporting iOS 11.
#   * Xcode 15 and newer no longer accept an iOS 11 deployment target; use
#     Xcode 14.x for an 11.0 build. Use Xcode 16 or older for a 12.0 build.
#   * This script must run on macOS with Xcode and CocoaPods installed.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

APP_NAME="${APP_NAME:-EXE Veilbreaker}"
APP_ID="${APP_ID:-com.samueltogepi.exeveilbreaker}"
RAW_LEGACY_IOS_TARGET="${LEGACY_IOS_TARGET:-12.0}"
KEEP_NATIVE_PROJECT="${KEEP_NATIVE_PROJECT:-0}"
SKIP_NPM_CI="${SKIP_NPM_CI:-0}"
SKIP_WEB_BUILD="${SKIP_WEB_BUILD:-0}"

case "$RAW_LEGACY_IOS_TARGET" in
  11|11.0)
    LEGACY_IOS_TARGET="11.0"
    CAPACITOR_VERSION="2.5.0"
    DEFAULT_WEB_BUILD_TARGET="safari11"
    ;;
  12|12.0)
    LEGACY_IOS_TARGET="12.0"
    CAPACITOR_VERSION="3.9.0"
    DEFAULT_WEB_BUILD_TARGET="safari12"
    ;;
  *)
    echo "ERROR: LEGACY_IOS_TARGET must be 11, 11.0, 12, or 12.0 (got: $RAW_LEGACY_IOS_TARGET)" >&2
    exit 1
    ;;
esac

WEB_BUILD_TARGET="${WEB_BUILD_TARGET:-$DEFAULT_WEB_BUILD_TARGET}"
OUTPUT_IPA="${OUTPUT_IPA:-output/EXE-Veilbreaker-legacy-iOS${LEGACY_IOS_TARGET}-unsigned.ipa}"
case "$OUTPUT_IPA" in
  /*) ;;
  *) OUTPUT_IPA="$ROOT_DIR/$OUTPUT_IPA" ;;
esac

log() {
  printf '\n==> %s\n' "$*"
}

fail() {
  printf 'ERROR: %s\n' "$*" >&2
  exit 1
}

require_command() {
  command -v "$1" >/dev/null 2>&1 || fail "$1 is required but was not found in PATH."
}

cleanup_generated_project() {
  if [[ "$KEEP_NATIVE_PROJECT" != "1" ]]; then
    rm -rf "$ROOT_DIR/ios"
    rm -f \
      "$ROOT_DIR/capacitor.config.json" \
      "$ROOT_DIR/capacitor.config.ts" \
      "$ROOT_DIR/capacitor.config.js"
  fi
}

xcode_major_is_compatible() {
  local major="$1"

  case "$major" in
    ''|*[!0-9]*) return 1 ;;
  esac

  if [[ "$LEGACY_IOS_TARGET" == "11.0" ]]; then
    [[ "$major" -ge 11 && "$major" -le 14 ]]
  else
    [[ "$major" -ge 12 && "$major" -le 16 ]]
  fi
}

xcode_version_for_developer_dir() {
  local developer_dir="$1"
  local version_output=""

  if [[ -x "$developer_dir/usr/bin/xcodebuild" ]]; then
    version_output="$(DEVELOPER_DIR="$developer_dir" "$developer_dir/usr/bin/xcodebuild" -version 2>/dev/null || true)"
  fi

  printf '%s\n' "$version_output" | awk '/^Xcode / { print $2; exit }'
}

if [[ "$(uname -s)" != "Darwin" ]]; then
  fail "This script must run on macOS because Xcode is required to build an IPA."
fi

for command_name in npm npx pod zip perl find; do
  require_command "$command_name"
done

if [[ ! -x /usr/libexec/PlistBuddy ]]; then
  fail "/usr/libexec/PlistBuddy is required but was not found."
fi

SELECTED_XCODE_APP=""
EXPLICIT_XCODE_SELECTION=0

if [[ -n "${XCODE_PATH:-}" ]]; then
  EXPLICIT_XCODE_SELECTION=1
  case "$XCODE_PATH" in
    */Contents/Developer)
      SELECTED_DEVELOPER_DIR="$XCODE_PATH"
      SELECTED_XCODE_APP="${XCODE_PATH%/Contents/Developer}"
      ;;
    *.app)
      SELECTED_DEVELOPER_DIR="$XCODE_PATH/Contents/Developer"
      SELECTED_XCODE_APP="$XCODE_PATH"
      ;;
    *)
      fail "XCODE_PATH must point to an Xcode .app bundle or its Contents/Developer directory: $XCODE_PATH"
      ;;
  esac
  export DEVELOPER_DIR="$SELECTED_DEVELOPER_DIR"
elif [[ -n "${DEVELOPER_DIR:-}" ]]; then
  EXPLICIT_XCODE_SELECTION=1
  SELECTED_DEVELOPER_DIR="$DEVELOPER_DIR"
else
  require_command xcodebuild
  require_command xcode-select
  SELECTED_DEVELOPER_DIR="$(xcode-select -p 2>/dev/null || true)"
fi

case "$SELECTED_DEVELOPER_DIR" in
  */Contents/Developer)
    if [[ -z "$SELECTED_XCODE_APP" ]]; then
      SELECTED_XCODE_APP="${SELECTED_DEVELOPER_DIR%/Contents/Developer}"
    fi
    ;;
esac

require_command xcodebuild
require_command xcrun

XCODE_VERSION_OUTPUT="$(xcodebuild -version 2>/dev/null || true)"
XCODE_VERSION="$(printf '%s\n' "$XCODE_VERSION_OUTPUT" | awk '/^Xcode / { print $2; exit }')"
XCODE_MAJOR="${XCODE_VERSION%%.*}"

if [[ "$LEGACY_IOS_TARGET" == "11.0" ]]; then
  REQUIRED_XCODE_HINT="Xcode 14.x (14.3.1 recommended), for example XCODE_PATH=/Applications/Xcode_14.3.1.app"
else
  REQUIRED_XCODE_HINT="Xcode 12 through 16 (16.4 recommended), for example XCODE_PATH=/Applications/Xcode_16.4.app"
fi

if ! xcode_major_is_compatible "$XCODE_MAJOR"; then
  if [[ "$EXPLICIT_XCODE_SELECTION" -eq 1 ]]; then
    fail "Selected Xcode ${XCODE_VERSION:-unknown} ($SELECTED_DEVELOPER_DIR) cannot build an iOS $LEGACY_IOS_TARGET deployment target. Install/select $REQUIRED_XCODE_HINT."
  fi

  # The default Xcode may be too new (for example, Xcode 26/27 only allows
  # iOS 15+). Look for a compatible Xcode installed side-by-side in
  # /Applications and prefer the newest compatible major version.
  BEST_XCODE_MAJOR=0
  BEST_XCODE_APP=""
  BEST_DEVELOPER_DIR=""

  for candidate_app in /Applications/Xcode*.app; do
    [[ -d "$candidate_app" ]] || continue
    candidate_developer_dir="$candidate_app/Contents/Developer"
    candidate_version="$(xcode_version_for_developer_dir "$candidate_developer_dir")"
    candidate_major="${candidate_version%%.*}"

    xcode_major_is_compatible "$candidate_major" || continue

    if [[ "$candidate_major" -gt "$BEST_XCODE_MAJOR" ]]; then
      BEST_XCODE_MAJOR="$candidate_major"
      BEST_XCODE_APP="$candidate_app"
      BEST_DEVELOPER_DIR="$candidate_developer_dir"
    fi
  done

  if [[ -z "$BEST_DEVELOPER_DIR" ]]; then
    fail "No installed Xcode can build an iOS $LEGACY_IOS_TARGET deployment target. The default Xcode is ${XCODE_VERSION:-unknown}; newer Xcode versions have raised their minimum deployment target above iOS $LEGACY_IOS_TARGET. Install $REQUIRED_XCODE_HINT alongside the current Xcode, then rerun this script (a compatible /Applications/Xcode*.app will be selected automatically)."
  fi

  SELECTED_XCODE_APP="$BEST_XCODE_APP"
  SELECTED_DEVELOPER_DIR="$BEST_DEVELOPER_DIR"
  export DEVELOPER_DIR="$SELECTED_DEVELOPER_DIR"

  XCODE_VERSION_OUTPUT="$(xcodebuild -version 2>/dev/null || true)"
  XCODE_VERSION="$(printf '%s\n' "$XCODE_VERSION_OUTPUT" | awk '/^Xcode / { print $2; exit }')"
  XCODE_MAJOR="${XCODE_VERSION%%.*}"

  if ! xcode_major_is_compatible "$XCODE_MAJOR"; then
    fail "Auto-selected Xcode ${XCODE_VERSION:-unknown} ($SELECTED_DEVELOPER_DIR) still cannot build an iOS $LEGACY_IOS_TARGET deployment target. Select $REQUIRED_XCODE_HINT explicitly with XCODE_PATH=... ."
  fi
fi

log "Legacy IPA settings"
cat <<EOF
  Deployment target: iOS $LEGACY_IOS_TARGET
  Capacitor version: $CAPACITOR_VERSION
  Vite web target:   $WEB_BUILD_TARGET
  Xcode version:     $XCODE_VERSION
  Xcode app:         ${SELECTED_XCODE_APP:-$SELECTED_DEVELOPER_DIR}
  DEVELOPER_DIR:     $SELECTED_DEVELOPER_DIR
  Output:            $OUTPUT_IPA
EOF

cat <<'EOF'

IMPORTANT COMPATIBILITY NOTE:
The generated native shell will be installable on the requested iOS version,
but the current Three.js game requires WebGL2. iPadOS 15 made WebGL2
available by default; iOS 11 and iOS 12 cannot render this build without a
future WebGL1/Canvas fallback. For the updated iPad (6th generation) and
iPad mini 4, use iPadOS 15/16 where available.
EOF

if [[ "$SKIP_NPM_CI" != "1" ]]; then
  log "Installing project dependencies"
  npm ci --no-audit --no-fund
else
  log "Skipping npm ci because SKIP_NPM_CI=1"
fi

if [[ "$SKIP_WEB_BUILD" != "1" ]]; then
  log "Building the iPad web edition for $WEB_BUILD_TARGET"
  npx tsc --noEmit
  npx vite build \
    --mode ipad \
    --target "$WEB_BUILD_TARGET" \
    --outDir dist-ipad
else
  log "Skipping web build because SKIP_WEB_BUILD=1"
fi

[[ -f dist-ipad/index.html ]] || fail "dist-ipad/index.html not found; run without SKIP_WEB_BUILD=1 or build the iPad edition first."

# Replace the modern-edition loading message with an accurate legacy message.
# This matters on iOS 11/12, where the module may never start.
LEGACY_IOS_TARGET="$LEGACY_IOS_TARGET" perl -pi -e '
  BEGIN { $target = $ENV{LEGACY_IOS_TARGET}; }
  s/iPad Edition needs iOS \/ iPadOS 16\.4 or newer; MacBook Neo Edition needs a WebGL2 desktop browser\./Legacy iPad build packaged for iOS $target+. The playable game needs WebGL2 (available by default from iPadOS 15); this OS version cannot render it yet./g;
' dist-ipad/index.html

log "Installing Capacitor $CAPACITOR_VERSION without changing package.json"
npm install \
  --no-save \
  --package-lock=false \
  --legacy-peer-deps \
  --no-audit \
  --no-fund \
  "@capacitor/core@$CAPACITOR_VERSION" \
  "@capacitor/cli@$CAPACITOR_VERSION" \
  "@capacitor/ios@$CAPACITOR_VERSION"

log "Generating a fresh Capacitor iOS project"
rm -rf ios capacitor.config.json capacitor.config.ts capacitor.config.js
npx cap init "$APP_NAME" "$APP_ID" --web-dir=dist-ipad
npx cap add ios

APP_PROJECT_DIR="$(find ios/App -name '*.xcodeproj' -type d -print -quit)"
WORKSPACE_PATH="$(find ios/App -name '*.xcworkspace' -type d -print -quit)"
PODFILE_PATH="$(find ios/App -maxdepth 2 -name Podfile -type f -print -quit)"
INFO_PLIST_PATH="$(find ios/App/App -name Info.plist -type f -print -quit)"

[[ -n "$APP_PROJECT_DIR" ]] || fail "Generated .xcodeproj not found under ios/App."
[[ -n "$WORKSPACE_PATH" ]] || fail "Generated .xcworkspace not found under ios/App."
[[ -n "$PODFILE_PATH" ]] || fail "Generated Podfile not found under ios/App."
[[ -n "$INFO_PLIST_PATH" ]] || fail "Generated Info.plist not found under ios/App/App."

log "Patching the native project for iOS $LEGACY_IOS_TARGET on iPad only"
LEGACY_IOS_TARGET="$LEGACY_IOS_TARGET" find "$APP_PROJECT_DIR" -name project.pbxproj -type f -exec perl -pi -e '
  BEGIN { $target = $ENV{LEGACY_IOS_TARGET}; }
  s/IPHONEOS_DEPLOYMENT_TARGET = [^;]+;/IPHONEOS_DEPLOYMENT_TARGET = $target;/g;
  s/TARGETED_DEVICE_FAMILY = "[^"]*";/TARGETED_DEVICE_FAMILY = 2;/g;
  s/TARGETED_DEVICE_FAMILY = [^;]+;/TARGETED_DEVICE_FAMILY = 2;/g;
  s/ENABLE_BITCODE = [^;]+;/ENABLE_BITCODE = NO;/g;
' {} +

perl -pi -e "s/platform\\s+:ios,\\s*['\\\"][^'\\\"]+['\\\"]/platform :ios, '$LEGACY_IOS_TARGET'/" "$PODFILE_PATH"

# Landscape-only, full-screen iPad presentation.
for orientation_key in \
  UISupportedInterfaceOrientations \
  'UISupportedInterfaceOrientations~ipad'
do
  /usr/libexec/PlistBuddy -c "Delete :$orientation_key" "$INFO_PLIST_PATH" 2>/dev/null || true
  /usr/libexec/PlistBuddy -c "Add :$orientation_key array" "$INFO_PLIST_PATH"
  /usr/libexec/PlistBuddy -c "Add :$orientation_key:0 string UIInterfaceOrientationLandscapeLeft" "$INFO_PLIST_PATH"
  /usr/libexec/PlistBuddy -c "Add :$orientation_key:1 string UIInterfaceOrientationLandscapeRight" "$INFO_PLIST_PATH"
done

/usr/libexec/PlistBuddy -c "Delete :UIRequiresFullScreen" "$INFO_PLIST_PATH" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Add :UIRequiresFullScreen bool true" "$INFO_PLIST_PATH"

BUILD_DIR="$ROOT_DIR/build-legacy"
log "Building the unsigned .app with Xcode $XCODE_VERSION"
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR"

# Use positional parameters rather than array append syntax so this also
# works with the Bash 3.2 shipped with macOS.
set -- \
  CODE_SIGNING_ALLOWED=NO \
  CODE_SIGNING_REQUIRED=NO \
  IPHONEOS_DEPLOYMENT_TARGET="$LEGACY_IOS_TARGET" \
  TARGETED_DEVICE_FAMILY=2 \
  ENABLE_BITCODE=NO \
  ONLY_ACTIVE_ARCH=NO

if [[ "$LEGACY_IOS_TARGET" == "12.0" ]]; then
  set -- "$@" SWIFT_VERSION=5.0
fi

xcodebuild \
  -workspace "$WORKSPACE_PATH" \
  -scheme App \
  -configuration Release \
  -sdk iphoneos \
  -derivedDataPath "$BUILD_DIR" \
  "$@" \
  build

APP_PATH="$(find "$BUILD_DIR/Build/Products/Release-iphoneos" -maxdepth 1 -name '*.app' -type d -print -quit)"
[[ -n "$APP_PATH" && -d "$APP_PATH" ]] || fail "Built .app not found under $BUILD_DIR/Build/Products/Release-iphoneos."

log "Packaging unsigned IPA"
mkdir -p "$(dirname "$OUTPUT_IPA")" "$BUILD_DIR/package/Payload"
cp -R "$APP_PATH" "$BUILD_DIR/package/Payload/"
rm -f "$OUTPUT_IPA"
(
  cd "$BUILD_DIR/package"
  zip -qry "$OUTPUT_IPA" Payload
)

cleanup_generated_project
rm -rf "$BUILD_DIR"

log "Done"
printf 'Unsigned legacy IPA created:\n  %s\n' "$OUTPUT_IPA"
printf '\nSign it with your sideloading tool before installing. Remember: iOS 11/12 can install this shell, but the current WebGL2 game needs iPadOS 15+ to render.\n'
