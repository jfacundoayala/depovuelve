import { useEffect, useState } from "react";
import {
  CONTRACT_ID,
  EXPLORADOR,
  USDC_ID,
  corta,
  fecha,
  lectura,
  mensajeDeError,
  movimientos,
  usdc,
  type Movimiento,
  type Totales,
} from "./stellar";

const TIPOS: Record<string, string> = {
  creada: "Garantía creada",
  cancelada: "Garantía cancelada",
  depositada: "Depósito",
  reclamo: "Reclamo",
  disputa: "Disputa",
  pago: "Pago",
  cerrada: "Cierre",
  pago_retenido: "Pago retenido",
  retirado: "Retiro de pago retenido",
};

const MOTIVOS: Record<string, string> = {
  Liberada: "el propietario la liberó",
  SinReclamo: "nadie reclamó a tiempo",
  NoReclamado: "lo no reclamado",
  ReclamoAceptado: "reclamo aceptado",
  ReclamoFirme: "el inquilino no respondió",
  Laudo: "decisión del mediador",
  MediadorSinDecidir: "el mediador no decidió a tiempo",
};

/**
 * Saldo del contrato y todos sus movimientos, cada uno con su link a Stellar
 * Expert. No hace falta wallet: es para cualquiera.
 */
export function Transparencia({ version }: { version: number }) {
  const [saldo, setSaldo] = useState<bigint>();
  const [totales, setTotales] = useState<Totales>();
  const [cantidad, setCantidad] = useState<number>();
  const [movs, setMovs] = useState<{ lista: Movimiento[]; fuente: string }>();
  const [soloPlata, setSoloPlata] = useState(true);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!CONTRACT_ID) return;
    let vivo = true;
    Promise.all([lectura.saldoUsdc(CONTRACT_ID), lectura.totales(), lectura.cantidad()])
      .then(([s, t, c]) => {
        if (!vivo) return;
        setSaldo(s);
        setTotales(t);
        setCantidad(c);
      })
      .catch((e) => vivo && setError(mensajeDeError(e)));
    movimientos()
      .then((m) => vivo && setMovs(m))
      .catch((e) => vivo && setError(mensajeDeError(e)));
    return () => {
      vivo = false;
    };
  }, [version]);

  const cuadra = saldo !== undefined && totales !== undefined && saldo >= totales.en_guarda;
  const lista = movs?.lista.filter((m) => !soloPlata || m.monto !== undefined);

  return (
    <section>
      <h1>Transparencia</h1>
      <p className="bajada">
        Todo lo que entra y sale del contrato, leído directo de la red. No hace falta conectar nada.
      </p>

      <div className="cifras">
        <div className="cifra principal">
          <span>Saldo del contrato</span>
          <strong>{saldo === undefined ? "…" : `${usdc(saldo)} USDC`}</strong>
          <a href={`${EXPLORADOR}/contract/${CONTRACT_ID}`} target="_blank" rel="noreferrer">
            {CONTRACT_ID ? corta(CONTRACT_ID) : "sin desplegar"} en Stellar Expert
          </a>
        </div>
        <div className="cifra">
          <span>Depositado en total</span>
          <strong>{totales ? usdc(totales.depositado) : "…"}</strong>
        </div>
        <div className="cifra">
          <span>Devuelto a inquilinos</span>
          <strong>{totales ? usdc(totales.al_inquilino) : "…"}</strong>
        </div>
        <div className="cifra">
          <span>Pagado a propietarios</span>
          <strong>{totales ? usdc(totales.al_propietario) : "…"}</strong>
        </div>
        <div className="cifra">
          <span>Garantías creadas</span>
          <strong>{cantidad ?? "…"}</strong>
        </div>
      </div>

      {totales && saldo !== undefined && (
        <p className={cuadra ? "ok" : "error"}>
          {cuadra
            ? `Las cuentas cierran: el contrato tiene ${usdc(saldo)} USDC y las garantías abiertas suman ${usdc(totales.en_guarda)}.`
            : `Atención: el contrato tiene ${usdc(saldo)} USDC y debería tener al menos ${usdc(totales.en_guarda)}.`}{" "}
          {saldo > totales.en_guarda &&
            `La diferencia (${usdc(saldo - totales.en_guarda)}) son pagos retenidos o USDC que alguien mandó directo al contrato.`}
        </p>
      )}

      <div className="encabezado-lista">
        <h2>Movimientos</h2>
        <label className="en-linea">
          <input type="checkbox" checked={soloPlata} onChange={(e) => setSoloPlata(e.target.checked)} />
          Solo los que mueven plata
        </label>
      </div>
      {error && <p className="error">{error}</p>}
      {!movs && !error && <p>Leyendo los eventos del contrato…</p>}
      {movs?.fuente === "rpc" && (
        <p className="aviso">Stellar Expert no respondió: se muestran solo los últimos días, leídos del RPC.</p>
      )}
      {lista?.length === 0 && <p className="vacio">Todavía no hay movimientos.</p>}
      {lista && lista.length > 0 && (
        <table className="movimientos">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Qué pasó</th>
              <th>Garantía</th>
              <th>Cuenta</th>
              <th className="numero">USDC</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {lista.map((m) => (
              <tr key={m.id}>
                <td>{fecha(m.ts)}</td>
                <td>
                  {TIPOS[m.tipo] ?? m.tipo}
                  {m.motivo && <small> · {MOTIVOS[m.motivo] ?? m.motivo}</small>}
                </td>
                <td>{m.garantia ? `N.º ${m.garantia}` : ""}</td>
                <td>
                  {m.cuenta && (
                    <a href={`${EXPLORADOR}/account/${m.cuenta}`} target="_blank" rel="noreferrer">
                      {corta(m.cuenta)}
                    </a>
                  )}
                </td>
                <td className={`numero ${m.monto === undefined ? "" : m.monto > 0n ? "entra" : "sale"}`}>
                  {m.monto === undefined ? "" : `${m.monto > 0n ? "+" : ""}${usdc(m.monto)}`}
                </td>
                <td>
                  <a href={m.enlace} target="_blank" rel="noreferrer">
                    Ver
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="pie-tabla">
        Token: USDC de Circle en Testnet (
        <a href={`${EXPLORADOR}/contract/${USDC_ID}`} target="_blank" rel="noreferrer">
          {corta(USDC_ID)}
        </a>
        ). Fuente de los movimientos: {movs?.fuente === "rpc" ? "Soroban RPC" : "API de Stellar Expert"}.
      </p>
    </section>
  );
}
