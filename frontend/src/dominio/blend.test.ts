import { describe, expect, it } from "vitest";
import { mensajeDeError } from "../stellar";
import { aPool, conDecimales, reparto100, sharesA, sharesParaCobrar, tasaEn, valorA, type Reserva } from "./blend";

/** Una lectura real del pool TestnetV2. El interés medido en la red ese minuto fue 10,62 %. */
const REAL: Reserva = {
  config: { util: 7_000_000, r_base: 5_000, r_one: 300_000, r_two: 1_000_000, r_three: 10_000_000 },
  data: {
    b_rate: 1_081_382_263_423n,
    d_rate: 1_102_707_427_664n,
    b_supply: 1_942_965_579_860n,
    d_supply: 1_473_673_331_335n,
    ir_mod: 25_488_569n,
    last_time: 1_797_833_961n,
  },
};
const SEGURO = 1_000_000;
const p = aPool(REAL, SEGURO);
const con = (data: Partial<Reserva["data"]>) => aPool({ ...REAL, data: { ...REAL.data, ...data } }, SEGURO);

describe("el interés de Blend", () => {
  it("da lo mismo que se midió en la red", () => {
    expect(p.reciben).toBeCloseTo(0.10622, 4);
    expect(p.pagan).toBeCloseTo(0.1526, 4);
    expect(p.uso).toBeCloseTo(0.7734, 4);
  });
  it("sin préstamos no hay interés para nadie", () => {
    expect(con({ d_supply: 0n }).reciben).toBe(0);
  });
  it("con casi todo prestado, pedir se vuelve mucho más caro", () => {
    expect(con({ d_supply: 1_880_000_000_000n }).pagan).toBeGreaterThan(0.5);
  });
  it("un pool sin depósitos no divide por cero", () => {
    expect(con({ b_supply: 0n }).uso).toBe(0);
  });
  it("el reparto de 100 USDC cierra", () => {
    const r = reparto100(p);
    expect(r.tuyo + r.alSeguro).toBeCloseTo(r.interes, 10);
    expect(r.tuyo).toBeCloseTo(p.reciben * 100, 10);
  });
});

describe("el precio en vivo", () => {
  it("sube con los segundos y en un año da el interés anual", () => {
    expect(tasaEn(p, p.hora + 60)).toBeGreaterThan(p.tasa);
    expect(tasaEn(p, p.hora + 31_536_000) / p.tasa - 1).toBeCloseTo(p.reciben, 10);
  });
  it("nunca muestra menos de lo que dijo la red", () => {
    expect(tasaEn(p, p.hora - 30)).toBe(p.tasa);
  });
  it("se muestra con 10 decimales", () => {
    expect(conDecimales(1_081_382_263_423)).toBe("1,0813822634");
    expect(conDecimales(1_000_000_000_100)).toBe("1,0000000001");
  });
  it("el valor redondea para abajo, como el contrato", () => {
    // La inversión de prueba en Testnet: 10 USDC dieron 92.474.360 unidades de share.
    expect(valorA(92_474_360n, 1_081_380_000_000)).toBe(99_999_923n);
    expect(sharesA(1_000_000_000n, 1_250_000_000_000)).toBe(800_000_000n);
  });
});

describe("retirar una parte", () => {
  const tasa = 1_081_380_000_000;
  const shares = 92_474_360n;
  it("devuelve las shares justas para cobrar al menos ese monto", () => {
    const s = sharesParaCobrar(30_000_000n, shares, tasa) as bigint;
    expect(valorA(s, tasa)).toBeGreaterThanOrEqual(30_000_000n);
    expect(valorA(s - 1n, tasa)).toBeLessThan(30_000_000n);
  });
  it("si pide todo lo que vale, no queda nada adentro", () => {
    expect(sharesParaCobrar(valorA(shares, tasa), shares, tasa)).toBe(shares);
  });
  it("avisa antes de firmar si el contrato lo va a rechazar", () => {
    expect(sharesParaCobrar(null, shares, tasa)).toMatch(/mayor que cero/);
    expect(sharesParaCobrar(200_000_000n, shares, tasa)).toMatch(/No tenés tanto/);
    expect(sharesParaCobrar(95_000_000n, shares, tasa)).toMatch(/menos de 1 share/);
  });
});

it("si Blend no acepta, el error lo explica", () => {
  expect(mensajeDeError(new Error("HostError: Error(Contract, #206)"))).toMatch(/Blend no aceptó/);
});
