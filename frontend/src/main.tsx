import "./polyfill";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/figtree/index.css";
import App from "./App";
import { LimiteDeError } from "./ui/LimiteDeError";
import "./estilos.css";

// Tras publicar una versión nueva, un archivo de la anterior puede no existir más:
// se recarga sola, una vez por minuto como mucho. Si no alcanza, avisa LimiteDeError.
window.addEventListener("vite:preloadError", () => {
  if (!navigator.onLine) return;
  try {
    const ultima = Number(sessionStorage.getItem("depovuelve-recarga") ?? 0);
    if (Date.now() - ultima < 60_000) return;
    sessionStorage.setItem("depovuelve-recarga", String(Date.now()));
  } catch {
    // Sin almacenamiento no se puede evitar un bucle: queda el botón.
    return;
  }
  window.location.reload();
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <LimiteDeError>
      <App />
    </LimiteDeError>
  </StrictMode>,
);
