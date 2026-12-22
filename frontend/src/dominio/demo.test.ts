import { describe, expect, it } from "vitest";
import { Keypair } from "@stellar/stellar-sdk";
import "../polyfill";
import { parsearDemo, serializarDemo, type EstadoDemo } from "./demo";

const claves = () => ({
  inmobiliaria: Keypair.random().secret(),
  inquilino: Keypair.random().secret(),
  conciliador: Keypair.random().secret(),
  arbitro: Keypair.random().secret(),
});

describe("probar sin billetera", () => {
  it("recupera lo guardado", () => {
    const e: EstadoDemo = { claves: claves(), activo: "inquilino" };
    expect(parsearDemo(serializarDemo(e))).toEqual(e);
  });
  it("recuerda si la persona salió, para no retomarla sola", () => {
    const e: EstadoDemo = { claves: claves(), activo: "inquilino", pausada: true };
    expect(parsearDemo(serializarDemo(e))?.pausada).toBe(true);
    expect(parsearDemo(serializarDemo({ ...e, pausada: false }))?.pausada).toBeUndefined();
  });
  it("descarta lo que no sirve", () => {
    expect(parsearDemo(null)).toBeUndefined();
    expect(parsearDemo("{")).toBeUndefined();
    const c = claves();
    expect(parsearDemo(JSON.stringify({ claves: { ...c, arbitro: "x" } }))).toBeUndefined();
    expect(parsearDemo(JSON.stringify({ claves: { ...c, arbitro: c.inquilino } }))).toBeUndefined();
  });
  it("sin rol válido arranca como inmobiliaria", () => {
    expect(parsearDemo(JSON.stringify({ claves: claves(), activo: "hacker" }))?.activo).toBe("inmobiliaria");
  });
});
