#![cfg(test)]

use super::*;
use soroban_sdk::{
    testutils::{
        Address as _, Events, IssuerFlags, Ledger, MockAuth, MockAuthInvoke, StellarAssetContract,
    },
    token::{StellarAssetClient, TokenClient},
    Address, BytesN, Env, IntoVal,
};

/// 1 USDC con sus 7 decimales.
const USDC: i128 = 10_000_000;
/// Dos meses de un alquiler de 600 dólares.
const MONTO: i128 = 1_200 * USDC;
const DIA: u64 = 24 * 60 * 60;
const INICIO: u64 = 1_800_000_000;
const FIN: u64 = INICIO + 365 * DIA;

struct T<'a> {
    env: Env,
    c: GarantiaContractClient<'a>,
    usdc: TokenClient<'a>,
    sac: StellarAssetContract,
    propietario: Address,
    inquilino: Address,
    mediador: Address,
}

fn h(env: &Env, n: u8) -> BytesN<32> {
    BytesN::from_array(env, &[n; 32])
}

fn setup<'a>() -> T<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().with_mut(|l| l.timestamp = INICIO);

    let emisor = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(emisor);
    let propietario = Address::generate(&env);
    let inquilino = Address::generate(&env);
    let mediador = Address::generate(&env);
    StellarAssetClient::new(&env, &sac.address()).mint(&inquilino, &(MONTO * 2));

    let id = env.register(GarantiaContract, (sac.address(), MIN_PLAZO_PRODUCCION));
    T {
        c: GarantiaContractClient::new(&env, &id),
        usdc: TokenClient::new(&env, &sac.address()),
        env,
        sac,
        propietario,
        inquilino,
        mediador,
    }
}

fn terminos(t: &T) -> Terminos {
    Terminos {
        inquilino: t.inquilino.clone(),
        mediador: t.mediador.clone(),
        monto: MONTO,
        fin: FIN,
        plazos: Plazos {
            reclamo: 7 * DIA,
            respuesta: 7 * DIA,
            mediador: 30 * DIA,
        },
        hash_contrato: h(&t.env, 1),
    }
}

/// El inquilino aprueba al contrato por el monto, como hace la web.
fn aprobar(t: &T, monto: i128) {
    let vence = t.env.ledger().sequence() + 1_000;
    t.usdc.approve(&t.inquilino, &t.c.address, &monto, &vence);
}

/// Crea y deposita una garantía. Devuelve el id.
fn activa(t: &T) -> u64 {
    let id = t.c.crear(&t.propietario, &terminos(t));
    aprobar(t, MONTO);
    t.c.depositar(&id, &terminos(t));
    id
}

fn ir_a(t: &T, ts: u64) {
    t.env.ledger().with_mut(|l| l.timestamp = ts);
}

// ---------------------------------------------------------------- depósito

#[test]
fn deposito_con_approve_y_transfer_from() {
    let t = setup();
    let id = activa(&t);

    assert_eq!(t.usdc.balance(&t.c.address), MONTO);
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO);
    // El contrato usó todo lo aprobado: no le queda permiso para cobrar más.
    assert_eq!(t.usdc.allowance(&t.inquilino, &t.c.address), 0);

    let g = t.c.obtener(&id);
    assert_eq!(g.estado, Estado::Activa);
    assert_eq!(g.saldo, MONTO);
    assert_eq!(
        t.c.totales(),
        Totales {
            depositado: MONTO,
            al_inquilino: 0,
            al_propietario: 0,
            en_guarda: MONTO,
        }
    );
}

#[test]
fn sin_approve_el_deposito_falla() {
    let t = setup();
    let id = t.c.crear(&t.propietario, &terminos(&t));
    assert!(t.c.try_depositar(&id, &terminos(&t)).is_err());
    assert_eq!(t.usdc.balance(&t.c.address), 0);
    assert_eq!(t.c.obtener(&id).estado, Estado::Creada);
}

#[test]
fn approve_menor_al_monto_no_alcanza() {
    let t = setup();
    let id = t.c.crear(&t.propietario, &terminos(&t));
    aprobar(&t, MONTO - 1);
    assert!(t.c.try_depositar(&id, &terminos(&t)).is_err());
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO * 2);
}

#[test]
fn el_contrato_cobra_solo_el_monto_aunque_el_approve_sea_mayor() {
    let t = setup();
    let id = t.c.crear(&t.propietario, &terminos(&t));
    aprobar(&t, MONTO * 2);
    t.c.depositar(&id, &terminos(&t));
    assert_eq!(t.usdc.balance(&t.c.address), MONTO);
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO);
}

#[test]
fn terminos_cambiados_no_se_depositan() {
    let t = setup();
    let id = t.c.crear(&t.propietario, &terminos(&t));
    aprobar(&t, MONTO * 2);
    let mut otros = terminos(&t);
    otros.monto = MONTO * 2;
    assert_eq!(
        t.c.try_depositar(&id, &otros),
        Err(Ok(Error::TerminosDistintos))
    );
}

#[test]
fn no_se_deposita_dos_veces() {
    let t = setup();
    let id = activa(&t);
    aprobar(&t, MONTO);
    assert_eq!(
        t.c.try_depositar(&id, &terminos(&t)),
        Err(Ok(Error::EstadoInvalido))
    );
}

#[test]
fn validaciones_al_crear() {
    let t = setup();
    let mut x = terminos(&t);
    x.monto = 0;
    assert_eq!(
        t.c.try_crear(&t.propietario, &x),
        Err(Ok(Error::MontoInvalido))
    );

    let mut x = terminos(&t);
    x.mediador = t.propietario.clone();
    assert_eq!(
        t.c.try_crear(&t.propietario, &x),
        Err(Ok(Error::PartesRepetidas))
    );

    let mut x = terminos(&t);
    x.plazos.reclamo = DIA;
    assert_eq!(
        t.c.try_crear(&t.propietario, &x),
        Err(Ok(Error::PlazoInvalido))
    );

    let mut x = terminos(&t);
    x.fin = INICIO;
    assert_eq!(
        t.c.try_crear(&t.propietario, &x),
        Err(Ok(Error::FinInvalido))
    );

    let mut x = terminos(&t);
    x.hash_contrato = BytesN::from_array(&t.env, &[0; 32]);
    assert_eq!(t.c.try_crear(&t.propietario, &x), Err(Ok(Error::HashVacio)));
}

#[test]
fn cancelar_antes_del_deposito() {
    let t = setup();
    let id = t.c.crear(&t.propietario, &terminos(&t));
    t.c.cancelar(&id);
    aprobar(&t, MONTO);
    assert_eq!(
        t.c.try_depositar(&id, &terminos(&t)),
        Err(Ok(Error::EstadoInvalido))
    );
}

// ------------------------------------------------------------------ salidas

#[test]
fn el_propietario_libera_y_vuelve_todo() {
    let t = setup();
    let id = activa(&t);
    t.c.liberar(&id);
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO * 2);
    assert_eq!(t.usdc.balance(&t.c.address), 0);
    assert_eq!(t.c.obtener(&id).estado, Estado::Cerrada);
}

#[test]
fn sin_reclamo_a_tiempo_cualquiera_devuelve_el_cien_por_ciento() {
    let t = setup();
    let id = activa(&t);

    ir_a(&t, FIN + 7 * DIA - 1);
    assert_eq!(
        t.c.try_devolver_sin_reclamo(&id),
        Err(Ok(Error::TodaviaEnPlazo))
    );

    ir_a(&t, FIN + 7 * DIA);
    // Lo ejecuta un tercero cualquiera, sin firmar nada.
    t.env.set_auths(&[]);
    t.c.devolver_sin_reclamo(&id);
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO * 2);
    assert_eq!(t.c.totales().en_guarda, 0);
}

#[test]
fn no_se_reclama_antes_del_fin_ni_despues_del_plazo() {
    let t = setup();
    let id = activa(&t);
    assert_eq!(
        t.c.try_reclamar(&id, &USDC, &h(&t.env, 2)),
        Err(Ok(Error::AntesDelFin))
    );
    ir_a(&t, FIN + 7 * DIA);
    assert_eq!(
        t.c.try_reclamar(&id, &USDC, &h(&t.env, 2)),
        Err(Ok(Error::FueraDePlazo))
    );
}

#[test]
fn reclamo_sin_prueba_o_mayor_al_saldo_falla() {
    let t = setup();
    let id = activa(&t);
    ir_a(&t, FIN);
    let vacio = BytesN::from_array(&t.env, &[0; 32]);
    assert_eq!(
        t.c.try_reclamar(&id, &USDC, &vacio),
        Err(Ok(Error::HashVacio))
    );
    assert_eq!(
        t.c.try_reclamar(&id, &(MONTO + 1), &h(&t.env, 2)),
        Err(Ok(Error::ReclamoExcedeSaldo))
    );
}

#[test]
fn lo_no_reclamado_vuelve_en_el_acto_y_el_inquilino_acepta() {
    let t = setup();
    let id = activa(&t);
    ir_a(&t, FIN + DIA);
    t.c.reclamar(&id, &(300 * USDC), &h(&t.env, 2));

    // 900 vuelven al inquilino apenas hay reclamo.
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO + 900 * USDC);
    assert_eq!(t.usdc.balance(&t.c.address), 300 * USDC);

    t.c.aceptar_reclamo(&id);
    assert_eq!(t.usdc.balance(&t.propietario), 300 * USDC);
    assert_eq!(t.usdc.balance(&t.c.address), 0);
    let g = t.c.obtener(&id);
    assert_eq!((g.al_propietario, g.al_inquilino), (300 * USDC, 900 * USDC));
    assert_eq!(
        t.c.totales(),
        Totales {
            depositado: MONTO,
            al_inquilino: 900 * USDC,
            al_propietario: 300 * USDC,
            en_guarda: 0,
        }
    );
}

#[test]
fn si_el_inquilino_calla_el_reclamo_queda_firme() {
    let t = setup();
    let id = activa(&t);
    ir_a(&t, FIN);
    t.c.reclamar(&id, &(500 * USDC), &h(&t.env, 2));
    assert_eq!(
        t.c.try_ejecutar_reclamo_firme(&id),
        Err(Ok(Error::TodaviaEnPlazo))
    );
    ir_a(&t, FIN + 7 * DIA);
    assert_eq!(t.c.try_disputar(&id), Err(Ok(Error::FueraDePlazo)));
    t.c.ejecutar_reclamo_firme(&id);
    assert_eq!(t.usdc.balance(&t.propietario), 500 * USDC);
}

#[test]
fn disputa_y_laudo_reparten() {
    let t = setup();
    let id = activa(&t);
    ir_a(&t, FIN);
    t.c.reclamar(&id, &(600 * USDC), &h(&t.env, 2));
    t.c.disputar(&id);
    assert_eq!(
        t.c.try_laudar(&id, &(601 * USDC)),
        Err(Ok(Error::LaudoExcedeReclamo))
    );
    t.c.laudar(&id, &(250 * USDC));
    assert_eq!(t.usdc.balance(&t.propietario), 250 * USDC);
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO * 2 - 250 * USDC);
    assert_eq!(t.c.totales().en_guarda, 0);
}

#[test]
fn si_el_mediador_no_decide_vuelve_todo_al_inquilino() {
    let t = setup();
    let id = activa(&t);
    ir_a(&t, FIN);
    t.c.reclamar(&id, &(600 * USDC), &h(&t.env, 2));
    t.c.disputar(&id);
    assert_eq!(
        t.c.try_liquidar_sin_laudo(&id),
        Err(Ok(Error::TodaviaEnPlazo))
    );
    ir_a(&t, FIN + 30 * DIA);
    assert_eq!(t.c.try_laudar(&id, &USDC), Err(Ok(Error::FueraDePlazo)));
    t.c.liquidar_sin_laudo(&id);
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO * 2);
    assert_eq!(t.usdc.balance(&t.propietario), 0);
}

#[test]
fn un_pago_que_no_entra_queda_para_retirar() {
    let t = setup();
    t.sac.issuer().set_flag(IssuerFlags::RevocableFlag);
    let id = activa(&t);
    // El inquilino queda sin poder recibir USDC.
    StellarAssetClient::new(&t.env, &t.usdc.address).set_authorized(&t.inquilino, &false);

    t.c.liberar(&id);
    assert_eq!(t.c.obtener(&id).estado, Estado::Cerrada);
    assert_eq!(t.c.retirable(&t.inquilino), MONTO);
    assert_eq!(t.usdc.balance(&t.c.address), MONTO);

    let otra = Address::generate(&t.env);
    assert_eq!(t.c.retirar(&t.inquilino, &otra), MONTO);
    assert_eq!(t.usdc.balance(&otra), MONTO);
    assert_eq!(
        t.c.try_retirar(&t.inquilino, &otra),
        Err(Ok(Error::NadaQueRetirar))
    );
}

#[test]
fn cada_movimiento_deja_un_evento() {
    let t = setup();
    let id = activa(&t);
    ir_a(&t, FIN);
    let contar = |t: &T| {
        t.env
            .events()
            .all()
            .filter_by_contract(&t.c.address)
            .events()
            .len()
    };

    t.c.reclamar(&id, &(300 * USDC), &h(&t.env, 2));
    // Reclamo y Pago de lo no reclamado.
    assert_eq!(contar(&t), 2);
    t.c.aceptar_reclamo(&id);
    // Pago al propietario y Cerrada.
    assert_eq!(contar(&t), 2);
}

// ------------------------------------------------------- intentos sin permiso

/// Firma solo `quien`, para la llamada `fn_name` de este contrato.
fn firma(t: &T, quien: &Address, fn_name: &str, args: soroban_sdk::Vec<soroban_sdk::Val>) {
    t.env.mock_auths(&[MockAuth {
        address: quien,
        invoke: &MockAuthInvoke {
            contract: &t.c.address,
            fn_name,
            args,
            sub_invokes: &[],
        },
    }]);
}

#[test]
fn un_intruso_no_puede_mover_la_garantia() {
    let t = setup();
    let id = activa(&t);
    let intruso = Address::generate(&t.env);

    // Liberar la garantía en nombre del propietario.
    firma(&t, &intruso, "liberar", (id,).into_val(&t.env));
    assert!(t.c.try_liberar(&id).is_err());

    // Reclamar al terminar el alquiler.
    ir_a(&t, FIN);
    let prueba = h(&t.env, 9);
    let monto = MONTO;
    firma(
        &t,
        &intruso,
        "reclamar",
        (id, monto, prueba.clone()).into_val(&t.env),
    );
    assert!(t.c.try_reclamar(&id, &monto, &prueba).is_err());

    // Nada se movió.
    assert_eq!(t.usdc.balance(&t.c.address), MONTO);
    assert_eq!(t.usdc.balance(&intruso), 0);
    assert_eq!(t.c.obtener(&id).estado, Estado::Activa);

    // Con la firma del propietario, la misma llamada sí funciona.
    firma(&t, &t.propietario, "liberar", (id,).into_val(&t.env));
    t.c.liberar(&id);
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO * 2);
}

#[test]
fn un_intruso_no_puede_sacar_usdc_del_contrato_por_el_token() {
    let t = setup();
    activa(&t);
    let intruso = Address::generate(&t.env);

    // Pide al token que pase USDC del contrato a su cuenta, firmando él.
    t.env.mock_auths(&[MockAuth {
        address: &intruso,
        invoke: &MockAuthInvoke {
            contract: &t.usdc.address,
            fn_name: "transfer",
            args: (t.c.address.clone(), intruso.clone(), MONTO).into_val(&t.env),
            sub_invokes: &[],
        },
    }]);
    assert!(t.usdc.try_transfer(&t.c.address, &intruso, &MONTO).is_err());
    assert_eq!(t.usdc.balance(&t.c.address), MONTO);
    assert_eq!(t.usdc.balance(&intruso), 0);
}

#[test]
fn un_intruso_no_puede_usar_el_approve_del_inquilino() {
    let t = setup();
    let id = t.c.crear(&t.propietario, &terminos(&t));
    aprobar(&t, MONTO);
    let intruso = Address::generate(&t.env);

    // El approve es para el contrato, no para él.
    t.env.mock_auths(&[MockAuth {
        address: &intruso,
        invoke: &MockAuthInvoke {
            contract: &t.usdc.address,
            fn_name: "transfer_from",
            args: (intruso.clone(), t.inquilino.clone(), intruso.clone(), MONTO).into_val(&t.env),
            sub_invokes: &[],
        },
    }]);
    assert!(t
        .usdc
        .try_transfer_from(&intruso, &t.inquilino, &intruso, &MONTO)
        .is_err());

    // Ni puede depositar en nombre del inquilino para disparar el cobro.
    firma(
        &t,
        &intruso,
        "depositar",
        (id, terminos(&t)).into_val(&t.env),
    );
    assert!(t.c.try_depositar(&id, &terminos(&t)).is_err());
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO * 2);
}

#[test]
fn el_propietario_no_puede_laudar_en_lugar_del_mediador() {
    let t = setup();
    let id = activa(&t);
    ir_a(&t, FIN);
    t.c.reclamar(&id, &(600 * USDC), &h(&t.env, 2));
    // Sin disputa no hay laudo.
    assert_eq!(t.c.try_laudar(&id, &USDC), Err(Ok(Error::EstadoInvalido)));

    t.c.disputar(&id);
    // El propietario intenta decidir a su favor.
    let monto = 600 * USDC;
    firma(&t, &t.propietario, "laudar", (id, monto).into_val(&t.env));
    assert!(t.c.try_laudar(&id, &monto).is_err());
    assert_eq!(t.usdc.balance(&t.propietario), 0);
}

#[test]
fn nadie_retira_lo_retenido_de_otro() {
    let t = setup();
    t.sac.issuer().set_flag(IssuerFlags::RevocableFlag);
    let id = activa(&t);
    StellarAssetClient::new(&t.env, &t.usdc.address).set_authorized(&t.inquilino, &false);
    t.c.liberar(&id);

    let intruso = Address::generate(&t.env);
    firma(
        &t,
        &intruso,
        "retirar",
        (t.inquilino.clone(), intruso.clone()).into_val(&t.env),
    );
    assert!(t.c.try_retirar(&t.inquilino, &intruso).is_err());
    assert_eq!(t.c.retirable(&t.inquilino), MONTO);
}
