// Los errores de los contratos y de la billetera, en palabras.
import { ErrorDeContrato, NoEntro, SinConfirmar } from "./envio";
import { USDC_BLEND_ID, USDC_ID } from "./config";

const ERRORES: Record<number, string> = {
  1: "El monto no es válido.",
  2: "Inquilino, conciliador y árbitro tienen que ser cuentas distintas entre sí y de la inmobiliaria y el propietario.",
  3: "Algún plazo es más corto que el mínimo de este contrato o pasa de un año.",
  4: "La fecha de fin no es válida (ya pasó o está a más de 10 años).",
  5: "Esa garantía no existe.",
  6: "La garantía no está en el estado que necesita esta acción.",
  7: "Los términos no coinciden con los que cargó la inmobiliaria.",
  8: "Todavía no terminó el alquiler.",
  9: "El plazo para esta acción ya venció.",
  10: "Todavía corre el plazo: esta acción se habilita cuando venza.",
  11: "El reclamo no puede superar lo que hay guardado.",
  12: "El reparto no puede darle al propietario más de lo reclamado.",
  13: "Falta la huella del documento.",
  14: "No hay nada para retirar.",
  15: "Esa cuenta no es parte de esta garantía.",
  16: "No hay una propuesta abierta: puede que la otra parte la haya retirado.",
  17: "La propuesta cambió: revisá el monto y el documento.",
  18: "La propuesta es de tu lado: la tiene que aceptar la otra parte.",
  19: "La tarifa del contrato no es válida.",
  20: "El reclamo tiene que tener entre 1 y 10 rubros, cada uno con su propia prueba.",
  21: "Ninguna parte puede ser el propio contrato ni el recibo.",
  22: "La bóveda no aceptó el depósito.",
  23: "La cuenta está congelada por el emisor del USDC: solo puede cobrar en ella misma.",
  24: "El contrato no tiene su configuración. Avisá al equipo de DepoVuelve.",
  25: "Este contrato no tiene un vault donde invertir el depósito.",
  101: "El monto tiene que ser mayor que cero.",
  102: "No tenés esa cantidad de shares invertidas.",
  103: "El vault rechazó la operación. Tu plata no se movió.",
  104: "El vault no responde. Tu plata no se movió.",
  105: "Lo mínimo es 1 share. Poné un poco más, o retirá todo.",
  201: "El monto tiene que ser mayor que cero.",
  202: "Esa cuenta no tiene tantas shares en el vault.",
  203: "El vault no tiene depósitos que puedan rendir: primero alguien tiene que invertir.",
  204: "El porcentaje tiene que estar entre 1 y 100.",
  205: "Lo mínimo es 1 share. Poné un poco más, o retirá todo.",
  206: "Blend no aceptó la operación: puede que no tenga plata libre ahora. Tu plata no se movió.",
  207: "Falta el permiso del dueño de esas shares, o no alcanza.",
  208: "Ese permiso vence en una fecha que ya pasó o que está demasiado lejos (el máximo es de unos 6 meses).",
};

/**
 * Los errores del token USDC usan los mismos números que los de la garantía,
 * con otro significado: hay que mirar qué contrato lo dio.
 */
const ERRORES_TOKEN: Record<number, string> = {
  6: "La cuenta que tiene que recibir el USDC no existe en Testnet.",
  8: "El monto no puede ser negativo.",
  9: "Falta aprobar al contrato por el monto, o el permiso venció (paso 1).",
  10: "No te alcanza el saldo de USDC.",
  11: "El emisor del USDC tiene congelada esa cuenta.",
  13: "La cuenta todavía no acepta USDC.",
};

const esToken = (id?: string) => id === USDC_ID || id === USDC_BLEND_ID;

/** El error en palabras. Vacío si no hay nada que avisar: la persona cerró el selector de billeteras. */
export function mensajeDeError(e: unknown): string {
  if (e instanceof SinConfirmar)
    return `No pudimos confirmar si la transacción entró. No la repitas todavía: puede haberse hecho. Fijate cómo terminó: ${e.hash}`;
  if (e instanceof NoEntro) return e.message;
  const texto =
    e instanceof Error
      ? e.message
      : typeof e === "object" && e !== null && "message" in e
        ? String((e as { message: unknown }).message)
        : String(e);
  if (!texto || texto === "[object Object]") return "La wallet no respondió. Revisá que esté desbloqueada.";
  if (/closed the modal/i.test(texto)) return "";
  if (texto.startsWith("No te alcanzan los XLM")) return texto;
  const m = texto.match(/Error\(Contract, #(\d+)\)/);
  if (m) {
    const n = Number(m[1]);
    // Desde 101 los números son de los vaults, aunque el error haya nacido en el token.
    const tabla = n < 100 && e instanceof ErrorDeContrato && esToken(e.origen) ? ERRORES_TOKEN : ERRORES;
    return tabla[n] ?? `El contrato rechazó la operación (error ${m[1]}). Tu plata no se movió.`;
  }
  if (/failed to fetch|networkerror|network error|load failed|timeout|timed out|ECONN|\b50[234]\b/i.test(texto))
    return "No pudimos conectarnos con la red de Stellar. Revisá tu conexión y probá de nuevo.";
  if (/reject|declin|cancel|denied|(window|popup).*clos|clos.*(window|popup)/i.test(texto)) return "Cancelaste la firma en la wallet.";
  if (/trustline/i.test(texto)) return "Tu cuenta todavía no acepta USDC.";
  if (/balance|underfunded|insufficient/i.test(texto)) return "No te alcanza el saldo.";
  if (/allowance/i.test(texto)) return "Falta aprobar al contrato por el monto (paso 1).";
  if (/not found|404/i.test(texto) && /account/i.test(texto))
    return "Tu cuenta no existe en Testnet. Activala con Friendbot primero.";
  // Los mensajes propios ya están escritos para la persona.
  if (/^(La red|La transacción|Horizon|Friendbot|Stellar Expert|El DEX) /.test(texto)) return texto;
  return "Algo salió mal. " + texto.slice(0, 160);
}
