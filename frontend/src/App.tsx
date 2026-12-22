import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, FlaskConical, LogOut, Wallet } from "lucide-react";
import { ComoFunciona } from "./pantallas/ComoFunciona";
import { NOMBRE } from "./marca";
import { MensajeError } from "./ui/MensajeError";
import { Menu, OpcionMenu } from "./ui/menu";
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
} from "./dominio/demo";

// El SDK de Stellar se baja aparte, junto con las pantallas que lo usan:
// así el menú aparece enseguida también en el celular.
const sdk = () => import("./stellar");
const Crear = lazy(() => import("./pantallas/Crear").then((m) => ({ default: m.Crear })));
const Garantias = lazy(() => import("./pantallas/Garantias").then((m) => ({ default: m.Garantias })));
const Transparencia = lazy(() => import("./pantallas/Transparencia").then((m) => ({ default: m.Transparencia })));
const Rendimiento = lazy(() => import("./pantallas/Rendimiento").then((m) => ({ default: m.Rendimiento })));
const Blend = lazy(() => import("./pantallas/Blend").then((m) => ({ default: m.Blend })));
const MiCuenta = lazy(() => import("./pantallas/MiCuenta").then((m) => ({ default: m.MiCuenta })));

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

type Ruta = "blend" | "garantias" | "crear" | "rendimiento" | "transparencia" | "como";
const RUTAS: Ruta[] = ["rendimiento", "blend", "como", "garantias", "crear", "transparencia"];
/** Las dos pantallas de vault: de noche y sin los roles de la garantía. */
const DE_VAULT: Ruta[] = ["rendimiento", "blend"];
/** La web abre en el vault. «Garantías» lleva a su presentación, y de ahí a la lista y a crear una. */
const MENU: { id: Ruta; texto: string; incluye?: Ruta[] }[] = [
  { id: "rendimiento", texto: "Vault" },
  { id: "blend", texto: "Blend" },
  { id: "como", texto: "Garantías", incluye: ["garantias", "crear"] },
  { id: "transparencia", texto: "Transparencia" },
];

const TITULOS: Record<Ruta, string> = {
  rendimiento: "Un vault en Stellar",
  blend: "Rendimiento real con Blend",
  como: "Garantías de alquiler",
  garantias: "Las garantías",
  crear: "Crear una garantía",
  transparencia: "Transparencia",
};

const rutaActual = (): Ruta => {
  const r = window.location.hash.replace("#/", "") as Ruta;
  return RUTAS.includes(r) ? r : "rendimiento";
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
  const principal = useRef<HTMLElement>(null);
  const primera = useRef(true);
  const soltarWallet = useRef<() => void>(undefined);

  // Al cambiar de pantalla, el título y el foco avisan a quien usa un lector de pantalla.
  useEffect(() => {
    document.title = `${TITULOS[ruta]} | ${NOMBRE}`;
    if (primera.current) primera.current = false;
    else principal.current?.focus({ preventScroll: true });
  }, [ruta]);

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
      const previo = parsearDemo(guardado);
      // Con la forma correcta pero mal copiada, una clave no abre ninguna cuenta: se crean nuevas.
      const sirve = !!previo && ROLES_DEMO.every((r) => s.esSecretoValido(previo.claves[r]));
      const e: EstadoDemo = sirve ? previo : {
        claves: Object.fromEntries(ROLES_DEMO.map((r) => [r, s.nuevoSecreto()])) as Record<RolDemo, string>,
        activo: "inmobiliaria",
      };
      guardarDemo(e);
      for (const [i, rol] of ROLES_DEMO.entries()) {
        setPreparando(`Preparando tus cuentas de prueba, ${i + 1} de ${ROLES_DEMO.length}…`);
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

  const alProbar = !yo && !demo && !preparando ? probarSinBilletera : undefined;

  return (
    <>
      <a
        className="saltar"
        href="#contenido"
        onClick={(e) => {
          // El # de la dirección es la pantalla: se mueve el foco sin tocarlo.
          e.preventDefault();
          principal.current?.focus();
        }}
      >
        Saltar al contenido
      </a>
      <header className={DE_VAULT.includes(ruta) ? "barra de-noche" : "barra"}>
        <div className="barra-adentro">
        <a className="marca" href="#/rendimiento">
          <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" width={36} height={36} />
          {NOMBRE}
        </a>
        <nav aria-label="Secciones">
          {MENU.map((r) => {
            const activa = ruta === r.id || !!r.incluye?.includes(ruta);
            return (
              <a key={r.id} href={`#/${r.id}`} className={activa ? "activa" : ""} aria-current={activa ? "page" : undefined}>
                {r.texto}
              </a>
            );
          })}
        </nav>
        {demo ? (
          <button className="secundario" onClick={salirDeLaPrueba}>
            Salir de la prueba
          </button>
        ) : yo ? (
          <Menu clase="secundario" boton={<>{corta(yo)} <ChevronDown size={17} aria-hidden /></>}>
            <OpcionMenu icono={<LogOut size={20} aria-hidden />} titulo="Desconectar la billetera" alElegir={botonWallet} />
          </Menu>
        ) : (
          <Menu boton={preparando ? "Preparando…" : "Entrar"}>
            <OpcionMenu
              icono={<FlaskConical size={20} aria-hidden />}
              titulo="Probar sin billetera"
              nota="Te armamos cuentas de prueba con USDC. No instalás nada."
              alElegir={() => void alProbar?.()}
            />
            <OpcionMenu
              icono={<Wallet size={20} aria-hidden />}
              titulo="Conectar billetera"
              nota="Varial (antes Freighter), xBull u otra, en Testnet."
              alElegir={botonWallet}
            />
          </Menu>
        )}
        </div>
      </header>
      {/* Los roles son de la garantía: en el vault no hacen falta. */}
      {demo && !DE_VAULT.includes(ruta) && (
        <nav className="roles-demo" aria-label="Rol de la prueba">
          <span>Prueba sin billetera, en Testnet. Sos:</span>
          {ROLES_DEMO.map((r) => (
            <button key={r} aria-pressed={demo.activo === r} className={demo.activo === r ? "" : "secundario"} onClick={() => void usarRol(demo, r)}>
              {NOMBRE_ROL[r]}
            </button>
          ))}
        </nav>
      )}
      {preparando && <p className="aviso" role="status">{preparando} Tarda unos segundos por cuenta.</p>}
      <MensajeError texto={error} clase="aviso error" />
      {!contrato.contractId && <p className="aviso">El contrato todavía no está desplegado en Testnet.</p>}

      <main id="contenido" ref={principal} tabIndex={-1}>
        <Suspense fallback={<p className="cargando">Cargando…</p>}>
          {yo && ruta !== "como" && ruta !== "blend" && <MiCuenta yo={yo} version={version} alCambiar={refrescar} soloPendientes={ruta === "rendimiento"} />}
          {ruta === "como" && <ComoFunciona alProbar={alProbar} />}
          {ruta === "rendimiento" && (
            <Rendimiento yo={yo} version={version} alCambiar={refrescar} alProbar={alProbar} />
          )}
          {ruta === "blend" && <Blend yo={yo} version={version} alCambiar={refrescar} alProbar={alProbar} />}
          {ruta !== "como" && !DE_VAULT.includes(ruta) && (
            <div className="pagina">
              {ruta === "garantias" && <Garantias yo={yo} version={version} alCambiar={refrescar} />}
              {ruta === "crear" && <Crear yo={yo} alCrear={refrescar} cuentasDemo={cuentasDemo} />}
              {ruta === "transparencia" && <Transparencia version={version} />}
            </div>
          )}
        </Suspense>
      </main>

      <footer>
        <div className="mx-auto flex max-w-[74rem] flex-wrap items-center justify-between gap-x-8 gap-y-3 px-6 py-8 text-[0.95rem]">
          <p>Funciona en Stellar Testnet, con USDC de prueba sin valor real.</p>
          <p>
            Hecho por{" "}
            <a href="https://github.com/jfacundoayala" target="_blank" rel="noreferrer">
              Juan Facundo Ayala
            </a>{" "}
            en el Pura Vida Bootcamp.
          </p>
        </div>
      </footer>
    </>
  );
}
