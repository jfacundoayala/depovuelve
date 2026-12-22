import { describe, expect, it } from "vitest";
import { apyEstimado } from "./vault";
import { simular } from "./simulador";

const U = 10_000_000n;

describe("simulador", () => {
  it("da el ejemplo de la consigna: 100 a 1,00 y, con accrue(5), 105 a 1,05", () => {
    const serie = simular(100n * U, 5, 12);
    const inicio = serie[0], doce = serie[12];
    expect(inicio).toEqual({ mes: 0, shares: 100n * U, precio: U, valor: 100n * U, ganancia: 0n });
    expect(doce).toEqual({ mes: 12, shares: 100n * U, precio: 10_500_000n, valor: 105n * U, ganancia: 5n * U });
  });

  it("a los seis meses, 5 % por año son 102,47 y no 134,01", () => {
    expect(Number(simular(100n * U, 5, 6)[6].valor) / 1e7).toBeCloseTo(102.47, 2);
  });

  it("a los doce meses coincide con el APY que muestra la web", () => {
    const doce = simular(100n * U, 5, 12)[12];
    expect(Number(doce.ganancia) / Number(100n * U)).toBeCloseTo(apyEstimado(10_500_000n, 1)!, 5);
  });

  it("no se rompe sin monto", () => expect(simular(0n, 5, 1)[1].valor).toBe(0n));
});
