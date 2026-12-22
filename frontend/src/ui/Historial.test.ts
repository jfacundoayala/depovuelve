import { describe, expect, it } from "vitest";
import { textoHistorial } from "./Historial";

const vacio = {
  como_inquilino: 0,
  devueltas_completas: 0,
  como_dueno: 0,
  con_reclamo: 0,
  disputas: 0,
};

describe("historial", () => {
  it("sin cierres lo dice", () => {
    expect(textoHistorial(vacio)).toBe("Sin garantías cerradas todavía.");
  });
  it("resume al inquilino", () => {
    expect(textoHistorial({ ...vacio, como_inquilino: 1, devueltas_completas: 1 })).toBe(
      "1 garantía como inquilino, devuelta sin descuentos · sin disputas.",
    );
    expect(
      textoHistorial({
        ...vacio,
        como_inquilino: 3,
        devueltas_completas: 2,
        disputas: 1,
      }),
    ).toBe("3 garantías como inquilino, 2 devueltas sin descuentos · 1 con disputa.");
  });
  it("resume a la inmobiliaria", () => {
    expect(textoHistorial({ ...vacio, como_dueno: 4, con_reclamo: 1 })).toBe(
      "4 como inmobiliaria o propietario, con reclamo en 1 · sin disputas.",
    );
  });
});
