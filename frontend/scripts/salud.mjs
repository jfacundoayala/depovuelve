// Control de salud contra Testnet: lee los contratos publicados y comprueba que
// las cuentas cierren entre ellos. No firma nada. Uso, desde frontend/: npm run salud
import { Account, Address, Asset, BASE_FEE, Contract, Networks, TransactionBuilder, nativeToScVal, scValToNative } from "@stellar/stellar-sdk";
import * as rpc from "@stellar/stellar-sdk/rpc";
import { readFileSync } from "node:fs";

const json = (f) => JSON.parse(readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8"));
const { contractId: garantia, lector, puente } = json("contrato.json");
const { vault, inversor } = json("vault.json");
const blend = json("blend.json");
const usdc = new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5").contractId(Networks.TESTNET);
const red = new rpc.Server("https://soroban-testnet.stellar.org");

const dir = (a) => new Address(a).toScVal();
const i128 = (n) => nativeToScVal(n, { type: "i128" });
async function leer(id, metodo, ...args) {
  const tx = new TransactionBuilder(new Account(lector, "0"), { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(id).call(metodo, ...args))
    .setTimeout(30)
    .build();
  const sim = await red.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(`${metodo}: ${sim.error}`);
  return scValToNative(sim.result.retval);
}

const plata = (n) => `${(Number(n) / 1e7).toLocaleString("es-AR", { maximumFractionDigits: 7 })} USDC`;
let fallas = 0;
function control(que, bien, detalle) {
  if (!bien) fallas++;
  console.log(`${bien ? "OK   " : "FALLA"} ${que} (${detalle})`);
}

const [estado, enVault, sharesInversor, sharesPuente, config, totales, cuotas] = await Promise.all([
  leer(vault, "estado"),
  leer(usdc, "balance", dir(vault)),
  leer(vault, "shares_de", dir(inversor)),
  leer(vault, "shares_de", dir(puente)),
  leer(garantia, "config"),
  leer(garantia, "totales"),
  leer(puente, "cuotas_de", dir(garantia)),
]);
const [recibos, valor, enGarantia] = await Promise.all([leer(config.recibo, "total"), leer(puente, "valor", i128(cuotas)), leer(usdc, "balance", dir(garantia))]);

control("El vault tiene la plata que dicen sus cuentas", enVault >= estado.activos, `${plata(enVault)} contra ${plata(estado.activos)}`);
control("Nadie tiene más shares que las que circulan", sharesInversor + sharesPuente <= estado.shares, `${sharesInversor + sharesPuente} de ${estado.shares}`);
control("La garantía invierte a través del puente publicado", config.boveda === puente, puente);
control("El puente respalda las cuotas de la garantía", sharesPuente >= cuotas, `${sharesPuente} contra ${cuotas}`);
// El vault redondea a su favor: hasta una unidad mínima por garantía abierta.
const invertido = totales.invertido ?? totales.en_guarda;
const quieto = totales.en_guarda - invertido;
control("Lo invertido cubre los depósitos que rinden", valor + 100n >= invertido, `${plata(valor)} contra ${plata(invertido)}`);
control("El contrato tiene los depósitos que no se invirtieron", enGarantia >= quieto, `${plata(enGarantia)} contra ${plata(quieto)}`);
control("Hay un recibo por cada USDC guardado", recibos === totales.en_guarda, `${plata(recibos)} contra ${plata(totales.en_guarda)}`);

// El vault de Blend: los bTokens que tiene en el pool alcanzan para todas sus shares.
const [enBlend, sharesBlend] = await Promise.all([leer(blend.vault, "estado"), leer(blend.vault, "shares_de", dir(blend.inversor))]);
control("Blend respalda todas las shares del vault", enBlend.respaldo >= enBlend.shares, `${enBlend.respaldo} contra ${enBlend.shares}`);
control("El inversor de Blend no tiene shares de más", sharesBlend <= enBlend.shares, `${sharesBlend} de ${enBlend.shares}`);

// La renta: cuándo se archivaría cada contrato si nadie lo usa.
const { sequence } = await red.getLatestLedger();
const nombres = { garantia, puente, vault, inversor, recibo: config.recibo, "vault de Blend": blend.vault, "inversor de Blend": blend.inversor };
for (const [nombre, id] of Object.entries(nombres)) {
  const { entries: [e] } = await red.getLedgerEntries(new Contract(id).getFootprint());
  const dias = e ? Math.floor(((e.liveUntilLedgerSeq ?? 0) - sequence) / 17_280) : 0;
  control(`Renta paga: ${nombre}`, dias > 7, `${dias} días`);
}

console.log(fallas ? `\n${fallas} controles fallaron.` : "\nTodas las cuentas cierran.");
process.exitCode = fallas ? 1 : 0;
