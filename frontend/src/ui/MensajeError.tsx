import { EXPLORADOR } from "../marca";

/**
 * Un error en pantalla. Si el texto trae el hash de una transacción, lo muestra
 * como enlace para ver cómo terminó; si se puede volver a probar, da el botón.
 */
export function MensajeError({ texto, clase = "error", alReintentar }: { texto?: string; clase?: string; alReintentar?: () => void }) {
  if (!texto) return null;
  const [hash] = texto.match(/\b[0-9a-f]{64}\b/) ?? [];
  const [antes, despues = ""] = hash ? texto.split(hash) : [texto];
  return (
    <p className={clase} role="alert">
      {antes}
      {hash && (
        <a href={`${EXPLORADOR}/tx/${hash}`} target="_blank" rel="noreferrer">
          ver la transacción
        </a>
      )}
      {despues}
      {alReintentar && (
        <>
          {" "}
          <button type="button" className="secundario ml-2" onClick={alReintentar}>
            Probar de nuevo
          </button>
        </>
      )}
    </p>
  );
}
