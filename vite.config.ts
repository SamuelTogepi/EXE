import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Two editions from one codebase: `vite build --mode ipad` and `vite build --mode mac`.
// Plain `vite build` makes dist/, which picks an edition from the device.
export default defineConfig(({ mode }) => {
  const edition = mode === "ipad" || mode === "mac" ? mode : "";
  return {
    base: "./",
    build: { outDir: edition ? `dist-${edition}` : "dist", emptyOutDir: true },
    define: { "import.meta.env.VITE_EDITION": JSON.stringify(edition), ...(edition ? { "import.meta.env.PROD": "true" } : {}) },
    plugins: [react(), tailwindcss(), viteSingleFile()],
    resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  };
});
