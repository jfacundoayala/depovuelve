import { describe, expect, it } from "vitest";
import { marcasDePrecio } from "../ui/grafico";
import { mensajeDeError, usdc } from "../stellar";
import { INVERSOR_ID, PUENTE_ID, aMovimientoVault, apyEstimado, centavos, gananciaAnual, preciosPorMes, sharesPor, type MovimientoVault } from "./vault";

describe("APY estimado", () => {
  it("no inventa un número si el vault todavía no rindió", () => {
    expect(apyEstimado(10_000_000n, 0)).toBeUndefined();
  });
  it("con un accrue(5) da 1,05^12 - 1", () => {
    expect(apyEstimado(10_500_000n, 1)).toBeCloseTo(0.7959, 4);
  });
  it("con varios accrues usa el promedio y no el total", () => {
    // Dos accrue(5) seguidos: precio 1,1025, pero el mismo ritmo.
    expect(apyEstimado(11_025_000n, 2)).toBeCloseTo(0.7959, 4);
  });
});

describe("ganancia estimada en un año", () => {
  it("100 USDC al ritmo de un accrue(5) por mes ganan 79,59", () => {
    expect(usdc(gananciaAnual(1_000_000_000n, apyEstimado(10_500_000n, 1)!))).toBe("79,59");
  });
  it("sin monto no hay ganancia", () => {
    expect(gananciaAnual(0n, 0.7959)).toBe(0n);
  });
});

describe("vista previa de las shares", () => {
  it("el primero en depositar recibe una share por cada unidad", () => {
    expect(sharesPor(1_000_000_000n, { activos: 0n, shares: 0n, accrues: 0 })).toBe(1_000_000_000n);
  });
  it("después de accrue(5), 100 USDC compran 95,23 shares, redondeado para abajo", () => {
    expect(sharesPor(1_000_000_000n, { activos: 1_050_000_000n, shares: 1_000_000_000n, accrues: 1 })).toBe(952_380_952n);
  });
});

describe("lo que se muestra", () => {
  it("el redondeo del vault no se lee como una pérdida", () => {
    expect(usdc(centavos(99_999_999n))).toBe("10,00");
    expect(usdc(centavos(-1n))).toBe("0,00");
    expect(usdc(centavos(-12_300_000n))).toBe("-1,23");
  });
});

describe("movimientos del vault", () => {
  it("muestra lo que entra y sale por las garantías", () => {
    expect(aMovimientoVault("vault_deposito", PUENTE_ID, { monto: 5n, shares: 4n })).toEqual({ tipo: "invirtio", monto: 5n, cuenta: PUENTE_ID });
    expect(aMovimientoVault("vault_retiro", PUENTE_ID, { monto: 5n, shares: 4n })).toEqual({ tipo: "retiro", monto: 5n, cuenta: PUENTE_ID });
  });
  it("no cuenta dos veces lo que entra por el inversor", () => {
    expect(aMovimientoVault("vault_deposito", INVERSOR_ID, { monto: 5n, shares: 4n }).tipo).toBe("otro");
    expect(aMovimientoVault("invirtio", "GABC", { monto: 5n }).tipo).toBe("invirtio");
  });
});

describe("eje del gráfico", () => {
  it("usa marcas redondas que encierran todos los precios", () => {
    for (const [min, max] of [[1, 1], [1, 1.0605], [1, 1.7959], [1.05, 12]]) {
      const m = marcasDePrecio(min, max);
      expect(m[0]).toBeLessThanOrEqual(min + 1e-9);
      expect(m.at(-1)!).toBeGreaterThan(max);
      expect(m.length).toBeLessThanOrEqual(7);
    }
  });
});

describe("gráfico del precio", () => {
  const accrue = (ts: number, precio: bigint): MovimientoVault => ({ id: `${ts}`, ts, tipo: "vault_accrue", monto: 0n, precio, enlace: "" });
  it("arranca en 1 y suma un mes por accrue, aunque los eventos lleguen al revés", () => {
    expect(preciosPorMes([accrue(2, 11_025_000n), accrue(1, 10_500_000n)], 2, 11_025_000n)).toEqual([
      { mes: 0, precio: 1 }, { mes: 1, precio: 1.05 }, { mes: 2, precio: 1.1025 },
    ]);
  });
  it("si todos retiraron, el precio vuelve a 1 y lo anterior no se dibuja", () => {
    expect(preciosPorMes([accrue(1, 10_500_000n)], 0, 10_000_000n)).toEqual([{ mes: 0, precio: 1 }]);
  });
  it("si la red ya borró los primeros eventos, no inventa el comienzo", () => {
    expect(preciosPorMes([accrue(9, 11_025_000n)], 2, 11_025_000n)).toEqual([{ mes: 2, precio: 1.1025 }]);
    expect(preciosPorMes([], 3, 11_576_250n)).toEqual([{ mes: 3, precio: 1.157625 }]);
  });
  it("con un solo accrue ya borrado por la red, igual se ve la subida desde 1", () => {
    expect(preciosPorMes([], 1, 10_500_000n)).toEqual([{ mes: 0, precio: 1 }, { mes: 1, precio: 1.05 }]);
  });
});

describe("errores del vault", () => {
  it("distingue el rechazo del vault de un error de la garantía", () => {
    expect(mensajeDeError(new Error("HostError: Error(Contract, #103)"))).toMatch(/rechazó/);
    expect(mensajeDeError(new Error("HostError: Error(Contract, #203)"))).toMatch(/no tiene depósitos/);
  });
});
