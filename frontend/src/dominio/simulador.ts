/** Un depósito en un vault vacío que rinde `porcentaje` por mes, con enteros y la misma cuenta del contrato. */
export type MesSimulado = { mes: number; shares: bigint; precio: bigint; valor: bigint; ganancia: bigint };

const ESCALA = 10_000_000n;

export function simular(monto: bigint, porcentaje: number, meses: number): MesSimulado[] {
  // En un vault vacío la share vale 1,00: se recibe una por cada USDC.
  const shares = monto;
  let activos = monto;
  return Array.from({ length: meses + 1 }, (_, mes) => {
    if (mes > 0) activos += (activos * BigInt(porcentaje)) / 100n;
    return { mes, shares, precio: shares ? (activos * ESCALA) / shares : ESCALA, valor: activos, ganancia: activos - monto };
  });
}
