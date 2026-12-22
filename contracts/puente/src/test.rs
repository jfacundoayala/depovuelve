#![cfg(test)]

use super::*;
use depovuelve_vault::{Vault as VaultReal, VaultClient as VaultRealClient};
use garantia_usdc::{Concepto, GarantiaContract, GarantiaContractClient, Plazos, Rubro, Terminos};
use soroban_sdk::{
    testutils::{
        storage::{Instance as _, Persistent as _},
        Address as _, EnvTestConfig, Ledger,
    },
    token::StellarAssetClient,
    BytesN, Vec,
};

mod recibo {
    soroban_sdk::contractimport!(file = "../../wasm/garantia_recibo.wasm");
}

pub(crate) const USDC: i128 = 10_000_000;
pub(crate) const MONTO: i128 = 1_000 * USDC;
const TARIFA: i128 = 30 * USDC;
const DIA: u64 = 24 * 60 * 60;
const INICIO: u64 = 1_800_000_000;
const FIN: u64 = INICIO + 365 * DIA;
/// Un día en ledgers de ~5 s.
const DIA_EN_LEDGERS: u32 = 17_280;

/// La garantía, el puente y el vault de verdad, conectados.
pub(crate) struct T<'a> {
    pub(crate) env: Env,
    pub(crate) g: GarantiaContractClient<'a>,
    pub(crate) p: PuenteClient<'a>,
    pub(crate) v: VaultRealClient<'a>,
    pub(crate) usdc: TokenClient<'a>,
    pub(crate) inmobiliaria: Address,
    pub(crate) propietario: Address,
    pub(crate) inquilino: Address,
    pub(crate) conciliador: Address,
    pub(crate) arbitro: Address,
}

pub(crate) fn setup<'a>() -> T<'a> {
    // Sin guardar una foto por caso: las pruebas al azar arman cientos.
    let env = Env::new_with_config(EnvTestConfig {
        capture_snapshot_at_drop: false,
    });
    env.mock_all_auths();
    env.ledger().with_mut(|l| l.timestamp = INICIO);
    let sac = env.register_stellar_asset_contract_v2(Address::generate(&env));
    let mint = StellarAssetClient::new(&env, &sac.address());
    let [admin, tesoreria, inmobiliaria, propietario, inquilino, conciliador, arbitro] =
        core::array::from_fn(|_| Address::generate(&env));
    for (a, m) in [
        (&admin, 10_000),
        (&inmobiliaria, 1_000),
        (&inquilino, 5_000),
    ] {
        mint.mint(a, &(m * USDC));
    }

    let v = VaultRealClient::new(
        &env,
        &env.register(VaultReal, (admin.clone(), sac.address())),
    );
    let p = PuenteClient::new(
        &env,
        &env.register(Puente, (v.address.clone(), admin.clone(), USDC)),
    );
    let wasm = env.deployer().upload_contract_wasm(recibo::WASM);
    let g = GarantiaContractClient::new(
        &env,
        &env.register(
            GarantiaContract,
            (
                sac.address(),
                tesoreria,
                TARIFA,
                DIA,
                wasm,
                Some(p.address.clone()),
            ),
        ),
    );
    T {
        usdc: TokenClient::new(&env, &sac.address()),
        env,
        g,
        p,
        v,
        inmobiliaria,
        propietario,
        inquilino,
        conciliador,
        arbitro,
    }
}

fn h(t: &T, n: u8) -> BytesN<32> {
    BytesN::from_array(&t.env, &[n; 32])
}

/// Crea una garantía y la deposita: la plata termina en el vault.
pub(crate) fn activa(t: &T, monto: i128) -> u64 {
    activa_eligiendo(t, monto, true)
}

/// Lo mismo, eligiendo si el depósito se invierte o queda en la garantía.
pub(crate) fn activa_eligiendo(t: &T, monto: i128, invertir: bool) -> u64 {
    let terminos = Terminos {
        propietario: t.propietario.clone(),
        inquilino: t.inquilino.clone(),
        invertir,
        mediador: t.conciliador.clone(),
        arbitro: t.arbitro.clone(),
        monto,
        fin: FIN,
        plazos: Plazos {
            reclamo: 7 * DIA,
            respuesta: 7 * DIA,
            mediacion: 30 * DIA,
            arbitraje: 30 * DIA,
        },
        hash_contrato: h(t, 1),
        acta_entrada: h(t, 2),
    };
    let vence = t.env.ledger().sequence() + 1_000;
    t.usdc
        .approve(&t.inmobiliaria, &t.g.address, &TARIFA, &vence);
    let id = t.g.crear(&t.inmobiliaria, &terminos);
    t.usdc.approve(&t.inquilino, &t.g.address, &monto, &vence);
    t.g.depositar(&id, &terminos);
    id
}

pub(crate) fn reclamar(t: &T, id: u64, monto: i128) {
    let rubro = Rubro {
        concepto: Concepto::Danos,
        monto,
        prueba: h(t, 9),
    };
    t.g.reclamar(&id, &Vec::from_array(&t.env, [rubro]));
}

pub(crate) fn terminar_alquiler(t: &T) {
    t.env.ledger().with_mut(|l| l.timestamp = FIN);
}

#[test]
fn el_deposito_del_alquiler_rinde_en_el_vault_y_vuelve_con_ganancia() {
    let t = setup();
    let id = activa(&t, MONTO);
    // Ni la garantía ni el puente se quedan con la plata: está en el vault.
    assert_eq!(t.usdc.balance(&t.g.address), 0);
    assert_eq!(t.usdc.balance(&t.p.address), 0);
    assert_eq!(t.usdc.balance(&t.v.address), MONTO + USDC);

    t.v.accrue(&5);
    assert_eq!(t.g.valor_actual(&id), 1_050 * USDC);

    // Nadie reclama: vuelve el depósito entero, con los 50 USDC que rindió.
    t.env.ledger().with_mut(|l| l.timestamp = FIN + 7 * DIA);
    t.g.devolver_sin_reclamo(&id);
    assert_eq!(t.usdc.balance(&t.inquilino), 5_050 * USDC);
    assert_eq!(t.g.totales().rendimiento, 50 * USDC);
}

#[test]
fn con_reclamo_el_propietario_cobra_lo_justo_y_el_rendimiento_es_del_inquilino() {
    let t = setup();
    let id = activa(&t, MONTO);
    t.v.accrue(&5);
    terminar_alquiler(&t);
    reclamar(&t, id, 200 * USDC);
    t.g.aceptar_reclamo(&id);
    assert_eq!(t.usdc.balance(&t.propietario), 200 * USDC);
    // 5.000 - 200 + 50 de rendimiento.
    assert_eq!(t.usdc.balance(&t.inquilino), 4_850 * USDC);
    assert_eq!(t.p.cuotas_de(&t.g.address), 0);
}

#[test]
fn un_reclamo_de_centavos_no_traba_el_cierre_de_otra_garantia() {
    let t = setup();
    let (a, b) = (activa(&t, MONTO), activa(&t, MONTO));
    terminar_alquiler(&t);
    // De la garantía A quedan 0,10 USDC en el vault: menos de 1 share.
    reclamar(&t, a, USDC / 10);
    // B cierra igual. Sin la semilla, el vault rechazaría este retiro.
    t.g.liberar(&b);
    t.g.aceptar_reclamo(&a);
    assert_eq!(t.usdc.balance(&t.propietario), USDC / 10);
    assert_eq!(t.usdc.balance(&t.inquilino), 5_000 * USDC - USDC / 10);
}

#[test]
fn sin_transferir_antes_no_hay_cuotas() {
    let t = setup();
    assert_eq!(
        t.p.try_depositar(&t.inquilino, &USDC),
        Err(Ok(Error::DepositoSinFondos))
    );
}

#[test]
fn nadie_retira_las_cuotas_de_la_garantia_ni_la_semilla() {
    let t = setup();
    let id = activa(&t, MONTO);
    // Un intruso no tiene cuotas propias.
    assert_eq!(
        t.p.try_retirar(&t.propietario, &USDC),
        Err(Ok(Error::CuotasInvalidas))
    );
    // Y sin la firma del contrato de garantías, nadie retira en su nombre.
    t.env.set_auths(&[]);
    assert!(t.p.try_retirar(&t.g.address, &MONTO).is_err());
    t.env.mock_all_auths();
    t.g.liberar(&id);
    // Cerradas todas las garantías, la semilla sigue en el vault.
    assert_eq!(t.v.shares_de(&t.p.address), USDC);
}

#[test]
#[should_panic]
fn sin_semilla_suficiente_no_se_despliega() {
    let t = setup();
    t.env
        .register(Puente, (t.v.address.clone(), t.inquilino.clone(), USDC / 2));
}

/// P-04: el vault que está detrás del puente tampoco puede ser parte.
#[test]
fn ni_el_puente_ni_el_vault_pueden_ser_parte_de_una_garantia() {
    let t = setup();
    for interna in [&t.p.address, &t.v.address] {
        let terminos = Terminos {
            propietario: interna.clone(),
            inquilino: t.inquilino.clone(),
            invertir: true,
            mediador: t.conciliador.clone(),
            arbitro: t.arbitro.clone(),
            monto: MONTO,
            fin: FIN,
            plazos: Plazos {
                reclamo: 7 * DIA,
                respuesta: 7 * DIA,
                mediacion: 30 * DIA,
                arbitraje: 30 * DIA,
            },
            hash_contrato: h(&t, 1),
            acta_entrada: h(&t, 3),
        };
        assert_eq!(
            t.g.try_crear(&t.inmobiliaria, &terminos),
            Err(Ok(garantia_usdc::Error::CuentaInvalida))
        );
    }
}

/// Deposita en el puente como lo hace la garantía: primero transfiere y después
/// pide las cuotas.
fn deposita(t: &T, de: &Address, monto: i128) -> i128 {
    t.usdc.transfer(de, &t.p.address, &monto);
    t.p.depositar(de, &monto)
}

/// Los ledgers que le quedan a las cuotas de una cuenta antes de archivarse.
fn vida_de_las_cuotas(t: &T, cuenta: &Address) -> u32 {
    let key = DataKey::Cuotas(cuenta.clone());
    t.env
        .as_contract(&t.p.address, || t.env.storage().persistent().get_ttl(&key))
}

/// Lo mismo para la instancia, donde están el vault y el token.
fn vida_de_la_instancia(t: &T) -> u32 {
    t.env
        .as_contract(&t.p.address, || t.env.storage().instance().get_ttl())
}

fn tiene_entrada(t: &T, cuenta: &Address) -> bool {
    let key = DataKey::Cuotas(cuenta.clone());
    t.env
        .as_contract(&t.p.address, || t.env.storage().persistent().has(&key))
}

fn pasan(t: &T, ledgers: u32) {
    t.env.ledger().with_mut(|l| l.sequence_number += ledgers);
}

#[test]
fn depositar_y_retirar_renuevan_las_cuotas_y_la_instancia_solo_si_quedan_menos_de_30_dias() {
    let t = setup();
    let max = t.env.storage().max_ttl();
    // Recién desplegado y sin usar, la instancia ya vive el máximo.
    assert_eq!(vida_de_la_instancia(&t), max);
    deposita(&t, &t.inquilino, 100 * USDC);
    deposita(&t, &t.inmobiliaria, 100 * USDC);
    assert_eq!(vida_de_las_cuotas(&t, &t.inquilino), max);

    // Con 31 días por delante no hace falta: no se paga una renovación de más.
    pasan(&t, max - 31 * DIA_EN_LEDGERS);
    deposita(&t, &t.inquilino, USDC);
    assert_eq!(vida_de_las_cuotas(&t, &t.inquilino), 31 * DIA_EN_LEDGERS);
    assert_eq!(vida_de_la_instancia(&t), 31 * DIA_EN_LEDGERS);

    // Con 29, las cuotas de quien deposita y la instancia vuelven al máximo.
    pasan(&t, 2 * DIA_EN_LEDGERS);
    deposita(&t, &t.inquilino, USDC);
    assert_eq!(vida_de_las_cuotas(&t, &t.inquilino), max);
    assert_eq!(vida_de_la_instancia(&t), max);

    // Las de la otra cuenta siguen como estaban hasta que retira una parte.
    assert_eq!(vida_de_las_cuotas(&t, &t.inmobiliaria), 29 * DIA_EN_LEDGERS);
    t.p.retirar(&t.inmobiliaria, &(40 * USDC));
    assert_eq!(vida_de_las_cuotas(&t, &t.inmobiliaria), max);
    assert_eq!(t.p.cuotas_de(&t.inmobiliaria), 60 * USDC);
}

#[test]
fn al_cerrar_la_ultima_garantia_la_entrada_de_cuotas_se_borra() {
    let t = setup();
    let max = t.env.storage().max_ttl();
    let (a, b) = (activa(&t, MONTO), activa(&t, MONTO));
    deposita(&t, &t.inmobiliaria, 100 * USDC);
    pasan(&t, max - 29 * DIA_EN_LEDGERS);

    // Mientras quede una garantía abierta, la entrada sigue.
    t.g.liberar(&a);
    assert_eq!(t.p.cuotas_de(&t.g.address), MONTO);
    assert_eq!(vida_de_las_cuotas(&t, &t.g.address), max);

    // Con la última no queda una entrada en cero pagando alquiler.
    pasan(&t, max - 29 * DIA_EN_LEDGERS);
    t.g.liberar(&b);
    assert!(!tiene_entrada(&t, &t.g.address));
    // Aunque no quedaron cuotas que renovar, la instancia se renueva igual.
    assert_eq!(vida_de_la_instancia(&t), max);
    // Borrar las de la garantía no toca las de otra cuenta.
    assert!(tiene_entrada(&t, &t.inmobiliaria));
    assert_eq!(t.p.cuotas_de(&t.inmobiliaria), 100 * USDC);
}

#[test]
fn las_cuotas_de_una_cuenta_no_se_pisan_con_las_de_otra() {
    let t = setup();
    assert_eq!(deposita(&t, &t.inquilino, 100 * USDC), 100 * USDC);
    // La share pasa a valer 1,25: los depósitos que siguen reciben menos cuotas.
    t.v.accrue(&25);
    assert_eq!(deposita(&t, &t.inmobiliaria, 100 * USDC), 80 * USDC);
    assert_eq!(t.p.cuotas_de(&t.inquilino), 100 * USDC);
    assert_eq!(t.p.cuotas_de(&t.inmobiliaria), 80 * USDC);

    // Otro depósito se suma a lo que la cuenta ya tenía, y solo a ella.
    assert_eq!(deposita(&t, &t.inquilino, 50 * USDC), 40 * USDC);
    assert_eq!(t.p.cuotas_de(&t.inquilino), 140 * USDC);
    assert_eq!(t.p.cuotas_de(&t.inmobiliaria), 80 * USDC);

    // Nadie retira más que las suyas, aunque el puente tenga más en el vault.
    assert_eq!(
        t.p.try_retirar(&t.inmobiliaria, &(80 * USDC + 1)),
        Err(Ok(Error::CuotasInvalidas))
    );
    assert_eq!(t.p.retirar(&t.inmobiliaria, &(80 * USDC)), 100 * USDC);
    assert_eq!(t.p.cuotas_de(&t.inmobiliaria), 0);
    assert_eq!(t.p.cuotas_de(&t.inquilino), 140 * USDC);
    assert_eq!(t.p.retirar(&t.inquilino, &(140 * USDC)), 175 * USDC);
    // Salieron todos y la semilla sigue en el vault.
    assert_eq!(t.v.shares_de(&t.p.address), USDC);
}

/// Un alquiler largo en el que nadie toca nada: el depósito alcanza para todo
/// el plazo máximo, y al final la garantía todavía cobra con su rendimiento.
#[test]
fn las_cuotas_que_nadie_toca_se_conservan_hasta_el_ultimo_ledger() {
    let t = setup();
    let id = activa(&t, MONTO);
    t.v.accrue(&5);

    pasan(&t, t.env.storage().max_ttl() - 1);
    assert_eq!(vida_de_las_cuotas(&t, &t.g.address), 1);
    assert_eq!(vida_de_la_instancia(&t), 1);
    assert_eq!(t.p.cuotas_de(&t.g.address), MONTO);
    t.g.liberar(&id);
    assert_eq!(t.usdc.balance(&t.inquilino), 5_050 * USDC);
    assert_eq!(t.usdc.balance(&t.p.address), 0);
}
