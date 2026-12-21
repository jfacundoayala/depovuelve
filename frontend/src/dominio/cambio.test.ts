import { describe, expect, it } from "vitest";
import { crcDeReferencia, enColones, notaCambio, ventaDeHacienda } from "./cambio";

describe("tipo de cambio", () => {
  it("lee la venta del BCCR en la respuesta de Hacienda", () => {
    expect(ventaDeHacienda({ venta: { fecha: "2026-12-07", valor: 502.15 }, compra: { valor: 495 } })).toBe(502.15);
    expect(ventaDeHacienda({ venta: {} })).toBeUndefined();
    expect(ventaDeHacienda("error")).toBeUndefined();
  });

  it("lee los colones por dólar de la referencia", () => {
    expect(crcDeReferencia({ rates: { CRC: 443.52 } })).toBe(443.52);
    expect(crcDeReferencia({ rates: {} })).toBeUndefined();
  });

  it("convierte USDC a colones y dice de dónde sale", () => {
    const tc = { venta: 500, fuente: "bccr" as const };
    // 1.200 USDC a 500 colones por dólar.
    expect(enColones(12_000_000_000n, tc).replace(/\D/g, "")).toBe("600000");
    expect(notaCambio(tc)).toContain("BCCR");
    expect(notaCambio({ venta: 443.52, fuente: "referencia" })).toContain("aproximado");
  });
});
