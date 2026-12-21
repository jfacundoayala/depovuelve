import { describe, expect, it } from "vitest";
import { Address, Keypair, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { Buffer } from "buffer";
import "./polyfill";
import { aMovimiento, aUnidad, claveEvento, usdc } from "./stellar";

const sym = (s: string) => xdr.ScVal.scvSymbol(s);
const u64 = (n: number) => nativeToScVal(BigInt(n), { type: "u64" });
const i128 = (n: bigint) => nativeToScVal(n, { type: "i128" });
const mapa = (o: Record<string, xdr.ScVal>) =>
  xdr.ScVal.scvMap(
    Object.keys(o)
      .sort()
      .map((k) => new xdr.ScMapEntry({ key: sym(k), val: o[k] })),
  );

describe("montos", () => {
  it("formatea USDC con 7 decimales", () => {
    expect(usdc(12_000_000_000n)).toBe("1.200,00");
    expect(usdc(-2_505_000n)).toBe("-0,25");
  });
  it("lee lo que escribe la persona", () => {
    expect(aUnidad("1200")).toBe(12_000_000_000n);
    expect(aUnidad("1.200,5")).toBe(12_005_000_000n);
    expect(aUnidad("0,0000001")).toBe(1n);
    expect(aUnidad("abc")).toBeNull();
    expect(aUnidad("1,12345678")).toBeNull();
  });
});

describe("claveEvento", () => {
  it("el mismo evento del RPC y de Stellar Expert tiene la misma clave", () => {
    // Ids reales de la misma garantía creada en Testnet, según cada fuente.
    expect(claveEvento("0027307341938475008-0000000001")).toBe(claveEvento("027307341938475009-0001"));
  });

  it("dos eventos de la misma transacción, o de transacciones distintas, no se confunden", () => {
    expect(claveEvento("027307354823426049-0006")).not.toBe(claveEvento("027307354823426049-0008"));
    expect(claveEvento("027307341938475009-0001")).not.toBe(claveEvento("027307363413311489-0001"));
  });
});

describe("movimientos", () => {
  const cuenta = Keypair.random().publicKey();
  const dir = new Address(cuenta).toScVal();

  it("un depósito entra al contrato", () => {
    const m = aMovimiento("1", 0, [sym("depositada"), u64(3), dir], mapa({ monto: i128(5n) }), "x");
    expect(m).toMatchObject({ tipo: "depositada", garantia: 3, monto: 5n, cuenta });
  });

  it("un pago sale del contrato con su motivo", () => {
    const motivo = xdr.ScVal.scvVec([sym("Laudo")]);
    const m = aMovimiento("2", 0, [sym("pago"), u64(3), dir], mapa({ monto: i128(7n), motivo }), "x");
    expect(m).toMatchObject({ tipo: "pago", garantia: 3, monto: -7n, cuenta, motivo: "Laudo" });
  });

  it("la tarifa entra al crear la garantía", () => {
    const m = aMovimiento("4", 0, [sym("creada"), u64(2), dir, dir], mapa({ monto: i128(9n), tarifa: i128(300n) }), "x");
    expect(m).toMatchObject({ tipo: "creada", garantia: 2, monto: 300n, cuenta });
  });

  it("sin tarifa, crear no mueve plata", () => {
    const m = aMovimiento("5", 0, [sym("creada"), u64(2), dir, dir], mapa({ monto: i128(9n), tarifa: i128(0n) }), "x");
    expect(m.monto).toBeUndefined();
  });

  it("el cierre trae su motivo", () => {
    const m = aMovimiento("6", 0, [sym("cerrada"), u64(5), xdr.ScVal.scvVec([sym("ActaMediacion")])], mapa({}), "x");
    expect(m).toMatchObject({ tipo: "cerrada", garantia: 5, motivo: "ActaMediacion" });
  });

  it("un reclamo no mueve plata y muestra sus rubros", () => {
    const rubro = (c: string, n: bigint) =>
      mapa({ concepto: xdr.ScVal.scvVec([sym(c)]), monto: i128(n), prueba: xdr.ScVal.scvBytes(Buffer.alloc(32, 1)) });
    const rubros = xdr.ScVal.scvVec([rubro("Servicios", 10_000_000n), rubro("Danos", 20_000_000n)]);
    const m = aMovimiento("3", 0, [sym("reclamo"), u64(1)], mapa({ monto: i128(30_000_000n), rubros }), "x");
    expect(m.monto).toBeUndefined();
    expect(m.garantia).toBe(1);
    expect(m.motivo).toBe("Reclamo de 3,00 USDC: servicios 1,00, daños 2,00");
  });
});
