import { describe, expect, it } from "vitest";
import { apyEstimado } from "./vault";
import { simular } from "./simulador";

const U = 10_000_000n;

describe("simulador", () => {
  it("da el ejemplo de la consigna: 100 a 1,00 y, con accrue(5), 105 a 1,05", () => {
    const [inicio, uno] = simular(100n * U, 5, 1);
    expect(inicio).toEqual({ mes: 0, shares: 100n * U, precio: U, valor: 100n * U, ganancia: 0n });
    expect(uno).toEqual({ mes: 1, shares: 100n * U, precio: 10_500_000n, valor: 105n * U, ganancia: 5n * U });
  });

  it("a los doce meses coincide con el APY que muestra la web", () => {
    const doce = simular(100n * U, 5, 12)[12];
    expect(Number(doce.ganancia) / Number(100n * U)).toBeCloseTo(apyEstimado(10_500_000n, 1)!, 5);
  });

  it("no se rompe sin monto", () => expect(simular(0n, 5, 1)[1].precio).toBe(U));
});
