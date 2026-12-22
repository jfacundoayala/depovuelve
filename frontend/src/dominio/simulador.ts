/** Un depósito en un vault vacío que rinde `porcentaje` por año, mes a mes. A los doce meses da lo mismo que un accrue del contrato. */
export type MesSimulado = { mes: number; shares: bigint; precio: bigint; valor: bigint; ganancia: bigint };

/** "1 mes", "6 meses". */
export const enMeses = (n: number) => (n === 1 ? "1 mes" : `${n} meses`);

const ESCALA = 10_000_000n;

export function simular(monto: bigint, porcentaje: number, meses: number): MesSimulado[] {
  // En un vault vacío la share vale 1,00: se recibe una por cada USDC.
  const shares = monto;
  return Array.from({ length: meses + 1 }, (_, mes) => {
    const precio = BigInt(Math.round(Number(ESCALA) * (1 + porcentaje / 100) ** (mes / 12)));
    const valor = (shares * precio) / ESCALA;
    return { mes, shares, precio, valor, ganancia: valor - monto };
  });
}
