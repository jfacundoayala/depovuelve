import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { ComoFunciona } from "./ComoFunciona";
import { NOMBRE } from "./marca";
import contrato from "./contrato.json";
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

// La portada no necesita el SDK de Stellar: se baja recién cuando hace falta,
// junto con las pantallas que lo usan. Así la primera carga en el celular es liviana.
const sdk = () => import("./stellar");
const Crear = lazy(() => import("./Crear").then((m) => ({ default: m.Crear })));
const Garantias = lazy(() => import("./Garantias").then((m) => ({ default: m.Garantias })));
const Transparencia = lazy(() => import("./Transparencia").then((m) => ({ default: m.Transparencia })));
const MiCuenta = lazy(() => import("./MiCuenta").then((m) => ({ default: m.MiCuenta })));

const corta = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const CLAVE_SESION = "@StellarWalletsKit/activeAddress";

async function textoDeError(e: unknown) {
  try {
    return (await sdk()).mensajeDeError(e);
  } catch {
    return String(e);
  }
}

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
  const [cuentasDemo, setCuentasDemo] = useState<Record<RolDemo, string>>();
  const soltarWallet = useRef<() => void>(undefined);

  async function escucharWallet() {
    const s = await sdk();
    soltarWallet.current ??= s.iniciarWallet(setYo);
    return s;
  }

  async function usarRol(e: EstadoDemo, rol: RolDemo) {
    const s = await sdk();
    const nuevo = { ...e, activo: rol };
    s.usarFirmaLocal(nuevo.claves[rol]);
    setDemo(nuevo);
    setCuentasDemo(Object.fromEntries(ROLES_DEMO.map((r) => [r, s.direccionDe(nuevo.claves[r])])) as Record<RolDemo, string>);
    setYo(s.direccionDe(nuevo.claves[rol]));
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
    try {
      setPreparando("Preparando la prueba…");
      const s = await sdk();
      const e: EstadoDemo = parsearDemo(guardado) ?? {
        claves: Object.fromEntries(ROLES_DEMO.map((r) => [r, s.nuevoSecreto()])) as Record<RolDemo, string>,
        activo: "inmobiliaria",
      };
      guardarDemo(e);
      for (const rol of ROLES_DEMO) {
        setPreparando(`Preparando la cuenta de ${NOMBRE_ROL[rol].toLowerCase()}…`);
        await s.prepararCuentaDemo(e.claves[rol], USDC_DEMO[rol]);
      }
      if (yo && !demo) await s.desconectar().catch(() => undefined);
      await usarRol(e, e.activo);
    } catch (err) {
      setError(await textoDeError(err));
    } finally {
      setPreparando(undefined);
    }
  }

  async function salirDeLaPrueba() {
    (await sdk()).usarFirmaLocal(undefined);
    setDemo(undefined);
    setCuentasDemo(undefined);
    setYo(undefined);
  }

  useEffect(() => {
    const alCambiar = () => setRuta(rutaActual());
    window.addEventListener("hashchange", alCambiar);
    return () => window.removeEventListener("hashchange", alCambiar);
  }, []);
  useEffect(() => {
    // Con una sesión de wallet guardada, se retoma; si no, el SDK espera al primer clic.
    let sesion: string | null = null;
    try {
      sesion = localStorage.getItem(CLAVE_SESION);
    } catch {
      // Sin almacenamiento no hay sesión que retomar.
    }
    if (sesion) void escucharWallet();
    return () => {
      soltarWallet.current?.();
      soltarWallet.current = undefined;
    };
  }, []);

  async function botonWallet() {
    setError(undefined);
    try {
      const s = await escucharWallet();
      if (yo) {
        await s.desconectar();
        setYo(undefined);
      } else setYo(await s.conectar());
    } catch (e) {
      setError(await textoDeError(e));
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
            <button key={r} className={demo.activo === r ? "" : "secundario"} onClick={() => void usarRol(demo, r)}>
              {NOMBRE_ROL[r]}
            </button>
          ))}
        </nav>
      )}
      {preparando && <p className="aviso">{preparando} Tarda unos segundos por cuenta.</p>}
      {error && <p className="aviso error">{error}</p>}
      {!contrato.contractId && <p className="aviso">El contrato todavía no está desplegado en Testnet.</p>}

      <main>
        <Suspense fallback={<p className="cargando">Cargando…</p>}>
          {yo && ruta !== "como" && <MiCuenta yo={yo} version={version} alCambiar={refrescar} />}
          {ruta === "como" && <ComoFunciona alProbar={!yo && !demo && !preparando ? probarSinBilletera : undefined} />}
          {ruta === "garantias" && <Garantias yo={yo} version={version} alCambiar={refrescar} />}
          {ruta === "crear" && <Crear yo={yo} alCrear={refrescar} cuentasDemo={cuentasDemo} />}
          {ruta === "transparencia" && <Transparencia version={version} />}
        </Suspense>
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
