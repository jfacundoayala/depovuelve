import { describe, expect, it } from "vitest";
import { Address, Keypair, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { Buffer } from "buffer";
import "./polyfill";
import { aMovimiento, aUnidad, usdc } from "./stellar";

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

  it("un reclamo no mueve plata", () => {
    const m = aMovimiento(
      "3",
      0,
      [sym("reclamo"), u64(1)],
      mapa({ monto: i128(10_000_000n), hash_prueba: xdr.ScVal.scvBytes(Buffer.alloc(32, 1)) }),
      "x",
    );
    expect(m.monto).toBeUndefined();
    expect(m.garantia).toBe(1);
  });
});
