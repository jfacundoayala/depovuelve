/** Lo que va a pasar, antes de firmar. */
export function Filas({ filas }: { filas: [string, string][] }) {
  return (
    <dl className="mt-4 block! text-base!">
      {filas.map(([que, cuanto]) => (
        <div key={que} className="flex justify-between gap-3 border-t border-linea py-2.5">
          <dt>{que}</dt>
          <dd className="font-semibold tabular-nums">{cuanto}</dd>
        </div>
      ))}
    </dl>
  );
}
