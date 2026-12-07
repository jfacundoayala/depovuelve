import { useCallback, useEffect, useState } from "react";
import { Crear } from "./Crear";
import { Garantias } from "./Garantias";
import { Transparencia } from "./Transparencia";
import { ComoFunciona } from "./ComoFunciona";
import { MiCuenta } from "./MiCuenta";
import { NOMBRE } from "./marca";
import { CONTRACT_ID, conectar, corta, desconectar, iniciarWallet, mensajeDeError } from "./stellar";

type Ruta = "garantias" | "crear" | "transparencia" | "como";
const RUTAS: { id: Ruta; texto: string }[] = [
  { id: "como", texto: "Cómo funciona" },
  { id: "garantias", texto: "Garantías" },
  { id: "crear", texto: "Crear" },
  { id: "transparencia", texto: "Transparencia" },
];

const rutaActual = (): Ruta => {
  const r = window.location.hash.replace("#/", "") as Ruta;
  return RUTAS.some((x) => x.id === r) ? r : "como";
};

export default function App() {
  const [ruta, setRuta] = useState<Ruta>(rutaActual);
  const [yo, setYo] = useState<string>();
  const [error, setError] = useState<string>();
  /** Sube cada vez que una transacción termina, para refrescar las vistas. */
  const [version, setVersion] = useState(0);
  const refrescar = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    const alCambiar = () => setRuta(rutaActual());
    window.addEventListener("hashchange", alCambiar);
    return () => window.removeEventListener("hashchange", alCambiar);
  }, []);
  useEffect(() => iniciarWallet(setYo), []);

  async function botonWallet() {
    setError(undefined);
    try {
      if (yo) {
        await desconectar();
        setYo(undefined);
      } else setYo(await conectar());
    } catch (e) {
      setError(mensajeDeError(e));
    }
  }

  return (
    <>
      <header className="barra">
        <a className="marca" href="#/como">
          <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" width={28} height={28} />
          {NOMBRE}
        </a>
        <nav>
          {RUTAS.map((r) => (
            <a key={r.id} href={`#/${r.id}`} className={ruta === r.id ? "activa" : ""}>
              {r.texto}
            </a>
          ))}
        </nav>
        <button className={yo ? "secundario" : ""} onClick={botonWallet}>
          {yo ? `${corta(yo)} · salir` : "Conectar wallet"}
        </button>
      </header>
      {error && <p className="aviso error">{error}</p>}
      {!CONTRACT_ID && <p className="aviso">El contrato todavía no está desplegado en Testnet.</p>}

      <main>
        {yo && ruta !== "como" && <MiCuenta yo={yo} version={version} alCambiar={refrescar} />}
        {ruta === "como" && <ComoFunciona />}
        {ruta === "garantias" && <Garantias yo={yo} version={version} alCambiar={refrescar} />}
        {ruta === "crear" && <Crear yo={yo} alCrear={refrescar} />}
        {ruta === "transparencia" && <Transparencia version={version} />}
      </main>

      <footer>
        Stellar Testnet · USDC de prueba sin valor real ·{" "}
        <a href="https://github.com/jfacundoayala" target="_blank" rel="noreferrer">
          Facundo Ayala
        </a>{" "}
        · Pura Vida Bootcamp
      </footer>
    </>
  );
}
