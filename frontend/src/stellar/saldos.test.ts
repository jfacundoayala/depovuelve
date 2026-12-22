import { describe, expect, it } from "vitest";
import "../polyfill";
import { ErrorDeContrato, alcanzanXlm, mensajeDeError, sinLineaEsCero, usdcQueFalta, xlmLibre } from ".";

describe("cuánto USDC falta comprar", () => {
  it("sin nada, falta todo", () => {
    expect(usdcQueFalta(0n, "1500")).toBe("1500.0000000");
  });
  it("con una parte, compra solo la diferencia", () => {
    expect(usdcQueFalta(12_000_000_000n, "1500")).toBe("300.0000000");
    expect(usdcQueFalta(14_999_999_999n, "1500")).toBe("0.0000001");
  });
  it("si ya alcanza, no compra", () => {
    expect(usdcQueFalta(15_000_000_000n, "1500")).toBeUndefined();
    expect(usdcQueFalta(20_000_000_000n, "1500")).toBeUndefined();
  });
});

describe("XLM libres", () => {
  const nativo = { asset_type: "native", balance: "100.0000000", selling_liabilities: "10.0000000" };
  it("descuenta la reserva de la red y lo comprometido en ofertas", () => {
    expect(xlmLibre({ balances: [nativo], subentry_count: 2 })).toBeCloseTo(88, 7);
    expect(xlmLibre({ balances: [nativo], subentry_count: 2, num_sponsoring: 1, num_sponsored: 2 })).toBeCloseTo(88.5, 7);
  });
  it("nunca es negativo", () => {
    expect(xlmLibre({ balances: [{ asset_type: "native", balance: "0.5" }] })).toBe(0);
    expect(xlmLibre({ balances: [] })).toBe(0);
  });
  it("guarda margen para la línea de confianza y la comisión", () => {
    expect(alcanzanXlm(101, 100)).toBe(true);
    expect(alcanzanXlm(100, 100)).toBe(false);
  });
});

describe("una cuenta sin línea de confianza", () => {
  it("vale 0", () => {
    expect(sinLineaEsCero(new ErrorDeContrato("HostError: Error(Contract, #13)"))).toBe(0n);
  });
  it("un corte de red no se lee como 0", () => {
    const corte = new TypeError("Failed to fetch");
    expect(() => sinLineaEsCero(corte)).toThrow(corte);
  });
});

describe("errores que no lo son", () => {
  it("cerrar el selector de billeteras no muestra nada", () => {
    expect(mensajeDeError({ code: -1, message: "The user closed the modal." })).toBe("");
  });
  it("cerrar la ventana de la billetera es cancelar la firma", () => {
    expect(mensajeDeError(new Error("The GHOSTSIG popup was closed before it answered"))).toMatch(/Cancelaste/);
    expect(mensajeDeError({ code: -4, message: "The user rejected this request." })).toMatch(/Cancelaste/);
  });
  it("un pedido que tardó demasiado se explica como un problema de conexión", () => {
    expect(mensajeDeError(new DOMException("signal timed out", "TimeoutError"))).toMatch(/conexión/);
  });
  it("la falta de XLM se muestra tal cual, aunque el monto parezca un código de la red", () => {
    const texto = "No te alcanzan los XLM: cuesta unos 502 y hay 3 libres.";
    expect(mensajeDeError(new Error(texto))).toBe(texto);
  });
});
