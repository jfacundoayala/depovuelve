// De valores de TypeScript a los argumentos que entiende Soroban.
import { Address, nativeToScVal, xdr } from "@stellar/stellar-sdk/base";
import { Buffer } from "buffer";
import type { Rubro, Terminos } from "./tipos";

export const arg = {
  direccion: (a: string) => new Address(a).toScVal(),
  i128: (n: bigint) => nativeToScVal(n, { type: "i128" }),
  u32: (n: number) => nativeToScVal(n, { type: "u32" }),
  u64: (n: bigint | number) => nativeToScVal(BigInt(n), { type: "u64" }),
  hash: (b: Uint8Array) => xdr.ScVal.scvBytes(Buffer.from(b)),
  rubros: (rs: Rubro[]) =>
    xdr.ScVal.scvVec(
      rs.map((r) =>
        xdr.ScVal.scvMap([
          entrada("concepto", xdr.ScVal.scvVec([xdr.ScVal.scvSymbol(r.concepto)])),
          entrada("monto", arg.i128(r.monto)),
          entrada("prueba", arg.hash(r.prueba)),
        ]),
      ),
    ),
  terminos: (t: Terminos) =>
    xdr.ScVal.scvMap([
      entrada("acta_entrada", arg.hash(t.acta_entrada)),
      entrada("arbitro", arg.direccion(t.arbitro)),
      entrada("fin", arg.u64(t.fin)),
      entrada("hash_contrato", arg.hash(t.hash_contrato)),
      entrada("inquilino", arg.direccion(t.inquilino)),
      // Un contrato anterior no conoce este campo: si no vino de la red, no se manda.
      ...(t.invertir === undefined ? [] : [entrada("invertir", xdr.ScVal.scvBool(t.invertir))]),
      entrada("mediador", arg.direccion(t.mediador)),
      entrada("monto", arg.i128(t.monto)),
      entrada(
        "plazos",
        xdr.ScVal.scvMap([
          entrada("arbitraje", arg.u64(t.plazos.arbitraje)),
          entrada("mediacion", arg.u64(t.plazos.mediacion)),
          entrada("reclamo", arg.u64(t.plazos.reclamo)),
          entrada("respuesta", arg.u64(t.plazos.respuesta)),
        ]),
      ),
      entrada("propietario", arg.direccion(t.propietario)),
    ]),
};

/** Los structs de Soroban viajan como mapas con las claves en orden alfabético. */
function entrada(clave: string, valor: xdr.ScVal) {
  return new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(clave), val: valor });
}
