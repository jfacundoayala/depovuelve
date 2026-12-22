// Probar sin billetera: cuatro cuentas de Testnet guardadas en este navegador,
// una por rol, para recorrer un caso entero sin instalar nada. Las claves son
// de Testnet, sin valor, y nunca salen del navegador.

export type RolDemo = "inmobiliaria" | "inquilino" | "conciliador" | "arbitro";

export const ROLES_DEMO: readonly RolDemo[] = ["inmobiliaria", "inquilino", "conciliador", "arbitro"];

export const NOMBRE_ROL: Record<RolDemo, string> = {
  inmobiliaria: "Inmobiliaria",
  inquilino: "Inquilino",
  conciliador: "Conciliador",
  arbitro: "Árbitro",
};

/**
 * Claves secretas de Testnet por rol y el rol que se está usando. `pausada`: la
 * persona salió pero guardó las cuentas, así que no se retoma sola al recargar.
 */
export type EstadoDemo = { claves: Record<RolDemo, string>; activo: RolDemo; pausada?: boolean };

export const CLAVE_DEMO = "depovuelve-demo";

/** Una clave secreta de Stellar: S y 55 caracteres base32. */
export const esSecreto = (s: unknown): s is string => typeof s === "string" && /^S[A-Z2-7]{55}$/.test(s);

/** Lee lo guardado. Si falta algo o no es válido devuelve undefined y se crean claves nuevas. */
export function parsearDemo(json: string | null | undefined): EstadoDemo | undefined {
  if (!json) return undefined;
  try {
    const o = JSON.parse(json) as Partial<EstadoDemo> | null;
    const claves = o?.claves as Record<RolDemo, unknown> | undefined;
    if (!claves || !ROLES_DEMO.every((r) => esSecreto(claves[r]))) return undefined;
    if (new Set(ROLES_DEMO.map((r) => claves[r])).size !== ROLES_DEMO.length) return undefined;
    const activo = ROLES_DEMO.includes(o!.activo as RolDemo) ? (o!.activo as RolDemo) : "inmobiliaria";
    return { claves: claves as Record<RolDemo, string>, activo, ...(o!.pausada === true && { pausada: true }) };
  } catch {
    return undefined;
  }
}

export const serializarDemo = (e: EstadoDemo) => JSON.stringify(e);

/** USDC que recibe cada rol al preparar la prueba. Conciliador y árbitro solo necesitan XLM. */
export const USDC_DEMO: Partial<Record<RolDemo, string>> = {
  inmobiliaria: "100",
  inquilino: "1500",
};

/**
 * Un documento de ejemplo para la prueba. El mismo nombre da siempre el mismo
 * archivo, así la otra parte puede comprobar la misma huella.
 */
export const documentoDeEjemplo = (nombre: string) =>
  new File([`Documento de ejemplo de DepoVuelve, solo para Testnet: ${nombre}.`], `${nombre}.txt`, {
    type: "text/plain",
  });
