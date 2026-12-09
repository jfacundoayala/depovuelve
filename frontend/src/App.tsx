import { useCallback, useEffect, useState } from "react";
import { Crear } from "./Crear";
import { Garantias } from "./Garantias";
import { Transparencia } from "./Transparencia";
import { ComoFunciona } from "./ComoFunciona";
import { MiCuenta } from "./MiCuenta";
import { NOMBRE } from "./marca";
import {
  CONTRACT_ID,
  conectar,
  corta,
  desconectar,
  direccionDe,
  iniciarWallet,
  mensajeDeError,
  nuevoSecreto,
  prepararCuentaDemo,
  usarFirmaLocal,
} from "./stellar";
import {
  CLAVE_DEMO,
  NOMBRE_ROL,
  ROLES_DEMO,
  USDC_DEMO,
  parsearDemo,
  serializarDemo,
  type EstadoDemo,
  type RolDemo,
} from "./demo";

function guardarDemo(e?: EstadoDemo) {
  try {
    if (e) localStorage.setItem(CLAVE_DEMO, serializarDemo(e));
    else localStorage.removeItem(CLAVE_DEMO);
  } catch {
    // Sin almacenamiento, la prueba dura lo que la pestaña.
  }
}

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
  const [demo, setDemo] = useState<EstadoDemo>();
  const [preparando, setPreparando] = useState<string>();

  function usarRol(e: EstadoDemo, rol: RolDemo) {
    const nuevo = { ...e, activo: rol };
    usarFirmaLocal(nuevo.claves[rol]);
    setDemo(nuevo);
    setYo(direccionDe(nuevo.claves[rol]));
    guardarDemo(nuevo);
    refrescar();
  }

  async function probarSinBilletera() {
    setError(undefined);
    let guardado: string | null = null;
    try {
      guardado = localStorage.getItem(CLAVE_DEMO);
    } catch {
      // Sin almacenamiento: claves nuevas.
    }
    const e: EstadoDemo = parsearDemo(guardado) ?? {
      claves: Object.fromEntries(ROLES_DEMO.map((r) => [r, nuevoSecreto()])) as Record<RolDemo, string>,
      activo: "inmobiliaria",
    };
    guardarDemo(e);
    try {
      for (const rol of ROLES_DEMO) {
        setPreparando(`Preparando la cuenta de ${NOMBRE_ROL[rol].toLowerCase()}…`);
        await prepararCuentaDemo(e.claves[rol], USDC_DEMO[rol]);
      }
      if (yo && !demo) await desconectar().catch(() => undefined);
      usarRol(e, e.activo);
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setPreparando(undefined);
    }
  }

  function salirDeLaPrueba() {
    usarFirmaLocal(undefined);
    setDemo(undefined);
    setYo(undefined);
  }

  const cuentasDemo = demo
    ? (Object.fromEntries(ROLES_DEMO.map((r) => [r, direccionDe(demo.claves[r])])) as Record<RolDemo, string>)
    : undefined;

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
        {demo ? (
          <button className="secundario" onClick={salirDeLaPrueba}>
            Salir de la prueba
          </button>
        ) : (
          <span className="botones-cuenta">
            {!yo && (
              <button className="secundario" disabled={!!preparando} onClick={probarSinBilletera}>
                <span className="solo-ancho">Probar sin billetera</span>
                <span className="solo-angosto">Probar</span>
              </button>
            )}
            <button className={yo ? "secundario" : ""} onClick={botonWallet}>
              {yo ? (
                `${corta(yo)} · salir`
              ) : (
                <>
                  <span className="solo-ancho">Conectar wallet</span>
                  <span className="solo-angosto">Conectar</span>
                </>
              )}
            </button>
          </span>
        )}
      </header>
      {demo && (
        <nav className="roles-demo" aria-label="Rol de la prueba">
          <span>Prueba sin billetera, en Testnet. Sos:</span>
          {ROLES_DEMO.map((r) => (
            <button key={r} className={demo.activo === r ? "" : "secundario"} onClick={() => usarRol(demo, r)}>
              {NOMBRE_ROL[r]}
            </button>
          ))}
        </nav>
      )}
      {preparando && <p className="aviso">{preparando} Tarda unos segundos por cuenta.</p>}
      {error && <p className="aviso error">{error}</p>}
      {!CONTRACT_ID && <p className="aviso">El contrato todavía no está desplegado en Testnet.</p>}

      <main>
        {yo && ruta !== "como" && <MiCuenta yo={yo} version={version} alCambiar={refrescar} />}
        {ruta === "como" && <ComoFunciona alProbar={!yo && !demo && !preparando ? probarSinBilletera : undefined} />}
        {ruta === "garantias" && <Garantias yo={yo} version={version} alCambiar={refrescar} />}
        {ruta === "crear" && <Crear yo={yo} alCrear={refrescar} cuentasDemo={cuentasDemo} />}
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
