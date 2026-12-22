#![cfg(test)]

use super::*;
use depovuelve_vault::{Vault as VaultReal, VaultClient as VaultRealClient};
use garantia_usdc::{Concepto, GarantiaContract, GarantiaContractClient, Plazos, Rubro, Terminos};
use soroban_sdk::{
    testutils::{Address as _, EnvTestConfig, Ledger},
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
