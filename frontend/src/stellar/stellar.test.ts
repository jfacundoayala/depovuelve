import { describe, expect, it } from "vitest";
import { Account, Address, Asset, Keypair, Operation, TransactionBuilder, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { Buffer } from "buffer";
import "../polyfill";
import {
  aMovimiento,
  aNumero,
  aUnidad,
  claveEvento,
  ErrorDeContrato,
  mandar,
  mensajeDeError,
  NoEntro,
  PASSPHRASE,
  plazoEnPalabras,
  SinConfirmar,
  USDC_BLEND_ID,
  USDC_ID,
  usdc,
  usdcExacto,
} from ".";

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
  it("un punto que no agrupa miles es decimal, no se borra", () => {
    expect(aUnidad("1.5")).toBe(15_000_000n);
    expect(aUnidad("150.00")).toBe(1_500_000_000n);
    expect(aUnidad("0.500")).toBe(5_000_000n);
    expect(aUnidad("1.200")).toBe(12_000_000_000n);
    expect(aUnidad("1.234.567,89")).toBe(12_345_678_900_000n);
  });
  it("lo ambiguo se rechaza en vez de adivinar", () => {
    for (const x of ["", ".", "1,200.50", "1.20.300", "1.2,5", "-1", "1e3", "1 200", ",5"]) expect(aUnidad(x), x).toBeNull();
  });
  it("los plazos se leen con las mismas reglas", () => {
    expect(aNumero("1.095")).toBe(1095);
    expect(aNumero("1.5")).toBe(1.5);
    expect(aNumero("0,5")).toBe(0.5);
    expect(aNumero("")).toBeNaN();
  });
  it("el monto que se firma se muestra sin esconder decimales", () => {
    expect(usdcExacto(15_000_000n)).toBe("1,50");
    expect(usdcExacto(10_000_001n)).toBe("1,0000001");
    expect(usdcExacto(12_345_000_000n)).toBe("1.234,50");
  });
  it("los plazos se dicen en palabras", () => {
    expect(plazoEnPalabras(15 * 86_400)).toBe("15 días");
    expect(plazoEnPalabras(60)).toBe("1 minuto");
    expect(plazoEnPalabras(90_000)).toBe("1 día y 1 hora");
    expect(plazoEnPalabras(0)).toBe("0 segundos");
  });
});

describe("errores", () => {
  const e = (n: number, origen?: string) => mensajeDeError(new ErrorDeContrato(`HostError: Error(Contract, #${n})`, origen));
  it("el mismo número significa otra cosa si lo dio el USDC", () => {
    expect(e(10, USDC_ID)).toMatch(/saldo/);
    expect(e(10, USDC_BLEND_ID)).toMatch(/saldo/);
    expect(e(9, USDC_ID)).toMatch(/aprobar/);
    expect(e(13, USDC_ID)).toMatch(/no acepta USDC/);
    expect(e(10)).toMatch(/Todavía corre el plazo/);
    expect(e(13)).toMatch(/huella/);
    // Blend sin plata libre: nace en el token, pero el número es del vault.
    expect(e(103, USDC_BLEND_ID)).toMatch(/vault rechazó/);
  });
  it("un corte de red no se muestra en inglés", () => {
    expect(mensajeDeError(new TypeError("Failed to fetch"))).toMatch(/conexión/);
  });
});

describe("mandar", () => {
  const kp = Keypair.random();
  const firmada = () => {
    const tx = new TransactionBuilder(new Account(kp.publicKey(), "1"), { fee: "100", networkPassphrase: PASSPHRASE })
      .addOperation(Operation.payment({ destination: kp.publicKey(), asset: Asset.native(), amount: "1" }))
      .setTimeout(180)
      .build();
    tx.sign(kp);
    return tx.toXDR();
  };
  const yaMismo = () => Promise.resolve();
  type Red = NonNullable<Parameters<typeof mandar>[1]>;
  /** Una red de mentira: contesta en orden y repite la última respuesta. */
  function red(envios: unknown[], consultas: unknown[]) {
    const veces = { envios: 0, consultas: 0 };
    const dar = async (l: unknown[], i: number) => {
      const x = l[Math.min(i, l.length - 1)];
      if (x instanceof Error) throw x;
      return x;
    };
    return {
      veces,
      sendTransaction: () => dar(envios, veces.envios++),
      getTransaction: () => dar(consultas, veces.consultas++),
    } as unknown as Red & { veces: typeof veces };
  }
  const falta = { status: "NOT_FOUND", latestLedgerCloseTime: 0 };

  it("si la red está saturada, la vuelve a mandar", async () => {
    const r = red([{ status: "TRY_AGAIN_LATER" }, { status: "PENDING" }], [falta, falta, { status: "SUCCESS" }]);
    expect((await mandar(firmada(), r, yaMismo)).hash).toMatch(/^[0-9a-f]{64}$/);
    expect(r.veces.envios).toBe(2);
  });
  it("una transacción lenta no se informa como fallida", async () => {
    const r = red([{ status: "PENDING" }], [...Array(60).fill(falta), { status: "SUCCESS" }]);
    await expect(mandar(firmada(), r, yaMismo)).resolves.toBeTruthy();
  });
  it("si venció sin entrar, dice que se puede repetir", async () => {
    const r = red([{ status: "PENDING" }], [falta, { status: "NOT_FOUND", latestLedgerCloseTime: 9_999_999_999 }]);
    await expect(mandar(firmada(), r, yaMismo)).rejects.toBeInstanceOf(NoEntro);
  });
  it("si se corta la conexión después de mandarla, avisa que no se sabe y da el hash", async () => {
    const r = red([{ status: "PENDING" }], [new Error("Failed to fetch")]);
    const e = await mandar(firmada(), r, yaMismo).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(SinConfirmar);
    expect(mensajeDeError(e)).toMatch(/No la repitas todavía.*[0-9a-f]{64}/);
  });
  it("si falló en la red, lo dice", async () => {
    const r = red([{ status: "PENDING" }], [{ status: "FAILED" }]);
    expect(mensajeDeError(await mandar(firmada(), r, yaMismo).catch((x: unknown) => x))).toMatch(/falló en la red/);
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
