import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/**
 * Qué puede cargar la página publicada: scripts solo de este sitio. Las
 * conexiones quedan abiertas a https y wss porque cada billetera usa las suyas.
 * En desarrollo no se pone: Vite necesita scripts en línea.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https: wss:",
  "frame-src https:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const politica: Plugin = {
  name: "politica-de-contenido",
  apply: "build",
  transformIndexHtml: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: CSP }, injectTo: "head-prepend" }],
};

// En GitHub Pages el sitio vive en /<repo>/ (BASE_PATH). En local se sirve en /.
export default defineConfig(({ command }) => ({
  base: command === "build" ? (process.env.BASE_PATH ?? "/") : "/",
  plugins: [react(), tailwindcss(), politica],
  // El SDK de Stellar y el kit de wallets pesan cerca de 1 MB minificado.
  build: { chunkSizeWarningLimit: 1200 },
}));
