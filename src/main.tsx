import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/russo-one/latin-400.css";
import "@fontsource/exo-2/latin-600.css";
import "@fontsource/exo-2/latin-800.css";
import "./index.css";
import App from "./App";

const supportsWebGL2 = !!document.createElement("canvas").getContext("webgl2");

if (supportsWebGL2) createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// Offline PWA support (production only; feature-detected so unsupported browsers are unaffected)
if ((import.meta as unknown as { env?: { PROD?: boolean } }).env?.PROD && 'serviceWorker' in navigator && window.location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  });
}
