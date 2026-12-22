import { useEffect, useState } from "react";
import { HistorialDe } from "../ui/Historial";
import { MensajeError } from "../ui/MensajeError";
import { accion, cuenta, friendbot, lectura, mensajeDeError, usdc } from "../stellar";

/** `de`: la cuenta de la que son esos números. */
type Datos = { de: string; existe: boolean; aceptaUsdc: boolean; xlm: string; usdc?: bigint; retirable?: bigint; recibos?: bigint };

type Props = { yo: string; version: number; alCambiar: () => void; soloPendientes?: boolean };

/**
 * Saldo de la cuenta conectada y los pasos para poder usar USDC en Testnet.
 * Con `soloPendientes` (en el vault) aparece solo si falta alguno de esos pasos.
 */
export function MiCuenta({ yo, version, alCambiar, soloPendientes }: Props) {
  const [leidos, setLeidos] = useState<Datos>();
  // Al cambiar de cuenta, lo de la anterior no se muestra.
  const datos = leidos?.de === yo ? leidos : undefined;
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string>();
  const [intento, setIntento] = useState(0);

  useEffect(() => setError(undefined), [yo]);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const c = await cuenta(yo);
      const extra = c.aceptaUsdc
        ? await Promise.all([
            lectura.saldoUsdc(yo),
            lectura.retirable(yo).catch(() => 0n),
            lectura.recibos(yo).catch(() => 0n),
          ])
        : [undefined, undefined, undefined];
      if (!vivo) return;
      setLeidos({ ...c, de: yo, usdc: extra[0], retirable: extra[1], recibos: extra[2] });
      setError(undefined);
    })().catch((e) => vivo && setError(mensajeDeError(e)));
    return () => {
      vivo = false;
    };
  }, [yo, version, intento]);

  async function hacer(f: () => Promise<unknown>) {
    setOcupado(true);
    setError(undefined);
    try {
      await f();
      alCambiar();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setOcupado(false);
    }
  }

  const lista = datos?.existe && datos.aceptaUsdc;
  if (soloPendientes && (!datos || lista) && !error) return null;
  if (!datos)
    return (
      <section className="cuenta">
        <div className="cuenta-adentro">
          {error ? <MensajeError texto={error} alReintentar={() => setIntento((x) => x + 1)} /> : "Leyendo tu cuenta…"}
        </div>
      </section>
    );

  return (
    <section className="cuenta" aria-label="Tu cuenta">
      <div className="cuenta-adentro">
      {!datos.existe ? (
        <>
          <span>Tu cuenta no existe en Testnet.</span>
          <button disabled={ocupado} onClick={() => hacer(() => friendbot(yo))}>
            Activarla con Friendbot
          </button>
        </>
      ) : !datos.aceptaUsdc ? (
        <>
          <span>{Number(datos.xlm).toLocaleString("es-AR")} XLM · tu cuenta todavía no acepta USDC.</span>
          <button disabled={ocupado} onClick={() => hacer(() => accion.aceptarUsdc(yo))}>
            Aceptar USDC
          </button>
        </>
      ) : (
        <>
          <span>
            <strong>{usdc(datos.usdc ?? 0n)} USDC</strong> · {Number(datos.xlm).toLocaleString("es-AR")} XLM
            {(datos.recibos ?? 0n) > 0n && (
              <span title="Recibos de lo que tenés depositado en garantías abiertas. No se transfieren.">
                {" "}
                · {usdc(datos.recibos!)} rDEPO en garantía
              </span>
            )}
          </span>
          <HistorialDe cuenta={yo} titulo="Tu historial" version={version} />
          {(datos.usdc ?? 0n) === 0n && (
            <a href="https://faucet.circle.com/" target="_blank" rel="noreferrer">
              Pedir USDC de prueba a Circle (red Stellar)
            </a>
          )}
          {(datos.retirable ?? 0n) > 0n && (
            <button disabled={ocupado} onClick={() => hacer(() => accion.retirar(yo))}>
              Cobrar {usdc(datos.retirable!)} USDC retenidos
            </button>
          )}
        </>
      )}
      <MensajeError texto={error} />
      </div>
    </section>
  );
}
