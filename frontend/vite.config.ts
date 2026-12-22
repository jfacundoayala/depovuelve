import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// En GitHub Pages el sitio vive en /<repo>/ (BASE_PATH). En local se sirve en /.
export default defineConfig(({ command }) => ({
  base: command === "build" ? (process.env.BASE_PATH ?? "/") : "/",
  plugins: [react(), tailwindcss()],
  // El SDK de Stellar y el kit de wallets pesan cerca de 1 MB minificado.
  build: { chunkSizeWarningLimit: 1200 },
}));
