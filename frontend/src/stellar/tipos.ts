// Los tipos del contrato de garantías, como los devuelve la red.

export type Estado = "Creada" | "Activa" | "Reclamada" | "EnMediacion" | "EnArbitraje" | "Cerrada" | "Cancelada";
export type Plazos = { reclamo: bigint; respuesta: bigint; mediacion: bigint; arbitraje: bigint };
export type Terminos = {
  propietario: string;
  inquilino: string;
  /** Si el depósito rinde en el vault. Los despliegues anteriores no lo preguntan: con vault, invierten siempre. */
  invertir?: boolean;
  mediador: string;
  arbitro: string;
  monto: bigint;
  fin: bigint;
  plazos: Plazos;
  hash_contrato: Uint8Array;
  /** Huella del acta de entrada: el estado del inmueble al empezar. */
  acta_entrada: Uint8Array;
};
/** Lo único que se puede descontar del depósito. */
export type Concepto = "RentaImpaga" | "Servicios" | "Danos" | "Limpieza";
export const CONCEPTOS: Record<Concepto, string> = {
  RentaImpaga: "Renta impaga",
  Servicios: "Servicios impagos (agua, luz)",
  Danos: "Daños mayores al desgaste normal",
  Limpieza: "Limpieza según el acta de entrada",
};
export type Rubro = { concepto: Concepto; monto: bigint; prueba: Uint8Array };
/** Historial público de una cuenta: solo garantías cerradas. */
export type Historial = {
  como_inquilino: number;
  devueltas_completas: number;
  como_dueno: number;
  con_reclamo: number;
  disputas: number;
};
export type Garantia = {
  id: number;
  /** La inmobiliaria (o el propietario, si alquila directo). */
  administra: string;
  terminos: Terminos;
  estado: Estado;
  tarifa: bigint;
  saldo: bigint;
  cuotas: bigint;
  reclamado: bigint;
  /** El reclamo, rubro por rubro. */
  rubros: Rubro[];
  reclamo_en: bigint;
  mediacion_en: bigint;
  arbitraje_en: bigint;
  al_propietario: bigint;
  al_inquilino: bigint;
  rendimiento: bigint;
  hash_cierre?: Uint8Array | null;
  /** Cuándo se creó. Los despliegues anteriores no lo guardan. */
  creada_en?: bigint;
};
export type Config = {
  token: string;
  tesoreria: string;
  tarifa: bigint;
  min_plazo: bigint;
  recibo: string;
  boveda?: string | null;
};
export type Acuerdo = { por: string; al_propietario: bigint; hash: Uint8Array };
/** Otra fecha de fin, que vale si la firma la otra parte. */
export type FinPropuesto = { por: string; fin: bigint };
export type Totales = {
  depositado: bigint;
  al_inquilino: bigint;
  al_propietario: bigint;
  en_guarda: bigint;
  tarifas: bigint;
  rendimiento: bigint;
  /** Qué parte de `en_guarda` está en el vault. Los despliegues anteriores no lo informan. */
  invertido?: bigint;
};
