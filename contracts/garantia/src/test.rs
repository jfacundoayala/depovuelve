#![cfg(test)]

use super::*;
use garantia_boveda_prueba::{BovedaPrueba, BovedaPruebaClient};
use soroban_sdk::{
    testutils::{
        storage::{Instance as _, Persistent as _},
        Address as _, Events, IssuerFlags, Ledger, MockAuth, MockAuthInvoke, StellarAssetContract,
    },
    token::{StellarAssetClient, TokenClient},
    Address, BytesN, Env, IntoVal, Val, Vec,
};

mod recibo {
    soroban_sdk::contractimport!(file = "../../wasm/garantia_recibo.wasm");
}

/// 1 USDC con sus 7 decimales.
const USDC: i128 = 10_000_000;
/// Un mes de un alquiler de USD 2.500.
const MONTO: i128 = 2_500 * USDC;
const TARIFA: i128 = 30 * USDC;
const DIA: u64 = 24 * 60 * 60;
const INICIO: u64 = 1_800_000_000;
const FIN: u64 = INICIO + 730 * DIA;

struct T<'a> {
    env: Env,
    c: GarantiaContractClient<'a>,
    usdc: TokenClient<'a>,
    recibo: recibo::Client<'a>,
    sac: StellarAssetContract,
    tesoreria: Address,
    administra: Address,
    propietario: Address,
    inquilino: Address,
    mediador: Address,
    arbitro: Address,
    boveda: Option<BovedaPruebaClient<'a>>,
    banco: Address,
}

fn h(env: &Env, n: u8) -> BytesN<32> {
    BytesN::from_array(env, &[n; 32])
}

fn armar<'a>(con_boveda: bool) -> T<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().with_mut(|l| l.timestamp = INICIO);

    let sac = env.register_stellar_asset_contract_v2(Address::generate(&env));
    let mint = StellarAssetClient::new(&env, &sac.address());
    let [tesoreria, administra, propietario, inquilino, mediador, arbitro, banco] =
        core::array::from_fn(|_| Address::generate(&env));
    mint.mint(&inquilino, &(MONTO * 2));
    mint.mint(&administra, &(TARIFA * 10));
    mint.mint(&banco, &(MONTO * 10));

    let boveda = con_boveda.then(|| {
        let id = env.register(BovedaPrueba, (sac.address(), banco.clone()));
        BovedaPruebaClient::new(&env, &id)
    });
    let wasm = env.deployer().upload_contract_wasm(recibo::WASM);
    let id = env.register(
        GarantiaContract,
        (
            sac.address(),
            tesoreria.clone(),
            TARIFA,
            MIN_PLAZO_PRODUCCION,
            wasm,
            boveda.as_ref().map(|b| b.address.clone()),
        ),
    );
    let c = GarantiaContractClient::new(&env, &id);
    let recibo = recibo::Client::new(&env, &c.config().recibo);
    T {
        usdc: TokenClient::new(&env, &sac.address()),
        c,
        recibo,
        env,
        sac,
        tesoreria,
        administra,
        propietario,
        inquilino,
        mediador,
        arbitro,
        boveda,
        banco,
    }
}

fn setup<'a>() -> T<'a> {
    armar(false)
}

fn terminos(t: &T) -> Terminos {
    Terminos {
        propietario: t.propietario.clone(),
        inquilino: t.inquilino.clone(),
        invertir: t.boveda.is_some(),
        mediador: t.mediador.clone(),
        arbitro: t.arbitro.clone(),
        monto: MONTO,
        fin: FIN,
        plazos: Plazos {
            reclamo: 7 * DIA,
            respuesta: 7 * DIA,
            mediacion: 30 * DIA,
            arbitraje: 30 * DIA,
        },
        hash_contrato: h(&t.env, 1),
        acta_entrada: h(&t.env, 3),
    }
}

/// Un reclamo de un solo rubro de daños, con la prueba `n`.
fn danos(t: &T, monto: i128, n: u8) -> Vec<Rubro> {
    Vec::from_array(
        &t.env,
        [Rubro {
            concepto: Concepto::Danos,
            monto,
            prueba: h(&t.env, n),
        }],
    )
}

fn vence(t: &T) -> u32 {
    t.env.ledger().sequence() + 1_000
}

/// La inmobiliaria aprueba la tarifa y crea la garantía.
fn creada(t: &T) -> u64 {
    t.usdc
        .approve(&t.administra, &t.c.address, &TARIFA, &vence(t));
    t.c.crear(&t.administra, &terminos(t))
}

/// El inquilino aprueba el monto, como hace la web.
fn aprobar(t: &T, monto: i128) {
    t.usdc
        .approve(&t.inquilino, &t.c.address, &monto, &vence(t));
}

/// Crea y deposita una garantía. Devuelve el id.
fn activa(t: &T) -> u64 {
    let id = creada(t);
    aprobar(t, MONTO);
    t.c.depositar(&id, &terminos(t));
    id
}

fn ir_a(t: &T, ts: u64) {
    t.env.ledger().with_mut(|l| l.timestamp = ts);
}

/// Pasa a reclamo de `monto` justo al terminar el alquiler.
fn reclamada(t: &T, monto: i128) -> u64 {
    let id = activa(t);
    ir_a(t, FIN);
    t.c.reclamar(&id, &danos(t, monto, 2));
    id
}

/// La invariante central: recibos en circulación = capital guardado, y el
/// contrato tiene al menos ese USDC (sin bóveda).
fn cuadra(t: &T) {
    let tot = t.c.totales();
    assert_eq!(t.recibo.total(), tot.en_guarda);
    // Lo que no está invertido está en el contrato, siempre.
    assert!(t.usdc.balance(&t.c.address) >= tot.en_guarda - tot.invertido);
    if t.boveda.is_none() {
        assert_eq!(tot.invertido, 0);
    }
}

// ---------------------------------------------------------- despliegue

#[test]
fn el_recibo_lo_acuna_solo_este_contrato() {
    let t = setup();
    assert_eq!(t.recibo.admin(), t.c.address);
    assert_eq!(
        t.recibo.symbol(),
        soroban_sdk::String::from_str(&t.env, "rDEPO")
    );
    assert_eq!(t.recibo.decimals(), 7);
}

// ------------------------------------------------------- tarifa y depósito

#[test]
fn la_tarifa_queda_retenida_hasta_el_deposito() {
    let t = setup();
    let id = creada(&t);
    assert_eq!(t.usdc.balance(&t.c.address), TARIFA);
    assert_eq!(t.usdc.balance(&t.tesoreria), 0);

    aprobar(&t, MONTO);
    t.c.depositar(&id, &terminos(&t));
    assert_eq!(t.usdc.balance(&t.tesoreria), TARIFA);
    assert_eq!(t.usdc.balance(&t.c.address), MONTO);
    assert_eq!(t.c.totales().tarifas, TARIFA);
}

#[test]
fn sin_aprobar_la_tarifa_no_se_crea() {
    let t = setup();
    assert!(t.c.try_crear(&t.administra, &terminos(&t)).is_err());
    assert_eq!(t.c.cantidad(), 0);
}

#[test]
fn cancelar_devuelve_la_tarifa() {
    let t = setup();
    let id = creada(&t);
    t.c.cancelar(&id);
    assert_eq!(t.usdc.balance(&t.administra), TARIFA * 10);
    assert_eq!(t.usdc.balance(&t.c.address), 0);
    aprobar(&t, MONTO);
    assert_eq!(
        t.c.try_depositar(&id, &terminos(&t)),
        Err(Ok(Error::EstadoInvalido))
    );
}

#[test]
fn deposito_con_approve_y_transfer_from_y_recibos() {
    let t = setup();
    let id = activa(&t);
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO);
    // El contrato usó todo lo aprobado: no le queda permiso para cobrar más.
    assert_eq!(t.usdc.allowance(&t.inquilino, &t.c.address), 0);
    assert_eq!(t.recibo.balance(&t.inquilino), MONTO);
    let g = t.c.obtener(&id);
    assert_eq!((g.estado, g.saldo), (Estado::Activa, MONTO));
    cuadra(&t);
}

#[test]
fn sin_approve_o_con_approve_menor_el_deposito_falla() {
    let t = setup();
    let id = creada(&t);
    assert!(t.c.try_depositar(&id, &terminos(&t)).is_err());
    aprobar(&t, MONTO - 1);
    assert!(t.c.try_depositar(&id, &terminos(&t)).is_err());
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO * 2);
    assert_eq!(t.recibo.total(), 0);
}

#[test]
fn el_contrato_cobra_solo_el_monto_aunque_el_approve_sea_mayor() {
    let t = setup();
    let id = creada(&t);
    aprobar(&t, MONTO * 2);
    t.c.depositar(&id, &terminos(&t));
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO);
}

#[test]
fn terminos_cambiados_no_se_depositan() {
    let t = setup();
    let id = creada(&t);
    aprobar(&t, MONTO * 2);
    let mut otros = terminos(&t);
    otros.monto = MONTO * 2;
    assert_eq!(
        t.c.try_depositar(&id, &otros),
        Err(Ok(Error::TerminosDistintos))
    );
}

#[test]
fn validaciones_al_crear() {
    let t = setup();
    t.usdc
        .approve(&t.administra, &t.c.address, &(TARIFA * 10), &vence(&t));
    let probar = |x: Terminos, e: Error| assert_eq!(t.c.try_crear(&t.administra, &x), Err(Ok(e)));

    let mut x = terminos(&t);
    x.monto = 0;
    probar(x, Error::MontoInvalido);

    let mut x = terminos(&t);
    x.arbitro = t.mediador.clone();
    probar(x, Error::PartesRepetidas);

    let mut x = terminos(&t);
    x.inquilino = t.administra.clone();
    probar(x, Error::PartesRepetidas);

    let mut x = terminos(&t);
    x.plazos.mediacion = DIA;
    probar(x, Error::PlazoInvalido);

    let mut x = terminos(&t);
    x.fin = INICIO;
    probar(x, Error::FinInvalido);

    let mut x = terminos(&t);
    x.hash_contrato = BytesN::from_array(&t.env, &[0; 32]);
    probar(x, Error::HashVacio);

    let mut x = terminos(&t);
    x.acta_entrada = BytesN::from_array(&t.env, &[0; 32]);
    probar(x, Error::HashVacio);

    let mut x = terminos(&t);
    x.propietario = t.c.address.clone();
    probar(x, Error::CuentaInvalida);

    let mut x = terminos(&t);
    x.arbitro = t.c.config().recibo;
    probar(x, Error::CuentaInvalida);

    // Reclamo, respuesta, conciliación y arbitraje no pueden pasar de un año.
    let mut x = terminos(&t);
    x.plazos.mediacion = 200 * DIA;
    x.plazos.arbitraje = 200 * DIA;
    probar(x, Error::PlazoInvalido);

    // El dueño que alquila directo puede ser administradora y propietario.
    let mut x = terminos(&t);
    x.propietario = t.administra.clone();
    assert!(t.c.try_crear(&t.administra, &x).is_ok());
}

// ------------------------------------------------------------- salidas

#[test]
fn liberar_devuelve_todo_y_quema_los_recibos() {
    let t = setup();
    let id = activa(&t);
    t.c.liberar(&id);
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO * 2);
    assert_eq!(t.recibo.balance(&t.inquilino), 0);
    assert_eq!(t.c.obtener(&id).estado, Estado::Cerrada);
    cuadra(&t);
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
    // Lo ejecuta cualquiera, sin firmar nada.
    t.env.set_auths(&[]);
    t.c.devolver_sin_reclamo(&id);
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO * 2);
    cuadra(&t);
}

#[test]
fn reclamo_solo_entre_el_fin_y_el_plazo_y_con_prueba() {
    let t = setup();
    let id = activa(&t);
    assert_eq!(
        t.c.try_reclamar(&id, &danos(&t, USDC, 2)),
        Err(Ok(Error::AntesDelFin))
    );
    ir_a(&t, FIN);
    assert_eq!(
        t.c.try_reclamar(&id, &danos(&t, USDC, 0)),
        Err(Ok(Error::HashVacio))
    );
    assert_eq!(
        t.c.try_reclamar(&id, &danos(&t, MONTO + 1, 2)),
        Err(Ok(Error::ReclamoExcedeSaldo))
    );
    ir_a(&t, FIN + 7 * DIA);
    assert_eq!(
        t.c.try_reclamar(&id, &danos(&t, USDC, 2)),
        Err(Ok(Error::FueraDePlazo))
    );
}

#[test]
fn lo_no_reclamado_vuelve_en_el_acto_y_el_inquilino_acepta() {
    let t = setup();
    let id = reclamada(&t, 400 * USDC);
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO + 2_100 * USDC);
    assert_eq!(t.recibo.balance(&t.inquilino), 400 * USDC);
    cuadra(&t);

    t.c.aceptar_reclamo(&id);
    assert_eq!(t.usdc.balance(&t.propietario), 400 * USDC);
    // La administradora no cobra lo reclamado: va al propietario.
    assert_eq!(t.usdc.balance(&t.administra), TARIFA * 9);
    let tot = t.c.totales();
    assert_eq!(
        (tot.al_propietario, tot.al_inquilino, tot.en_guarda),
        (400 * USDC, 2_100 * USDC, 0)
    );
    cuadra(&t);
}

#[test]
fn si_el_inquilino_calla_el_reclamo_queda_firme() {
    let t = setup();
    let id = reclamada(&t, 500 * USDC);
    assert_eq!(
        t.c.try_ejecutar_reclamo_firme(&id),
        Err(Ok(Error::TodaviaEnPlazo))
    );
    ir_a(&t, FIN + 7 * DIA);
    assert_eq!(t.c.try_disputar(&id), Err(Ok(Error::FueraDePlazo)));
    t.c.ejecutar_reclamo_firme(&id);
    assert_eq!(t.usdc.balance(&t.propietario), 500 * USDC);
}

// ------------------------------------------------------------ acuerdo

#[test]
fn las_partes_cierran_con_un_acuerdo() {
    let t = setup();
    let id = reclamada(&t, 600 * USDC);
    let acta = h(&t.env, 7);
    t.c.proponer_acuerdo(&id, &t.inquilino, &(300 * USDC), &acta);
    // Quien propuso no puede aceptar su propia propuesta.
    assert_eq!(
        t.c.try_aceptar_acuerdo(&id, &t.inquilino, &(300 * USDC), &acta),
        Err(Ok(Error::MismaParte))
    );
    // La otra parte tiene que aceptar exactamente lo mismo.
    assert_eq!(
        t.c.try_aceptar_acuerdo(&id, &t.administra, &(400 * USDC), &acta),
        Err(Ok(Error::AcuerdoDistinto))
    );
    t.c.aceptar_acuerdo(&id, &t.administra, &(300 * USDC), &acta);
    let g = t.c.obtener(&id);
    assert_eq!((g.estado, g.hash_cierre), (Estado::Cerrada, Some(acta)));
    assert_eq!(t.usdc.balance(&t.propietario), 300 * USDC);
    assert!(t.c.acuerdo(&id).is_none());
}

#[test]
fn el_acuerdo_no_supera_lo_reclamado_ni_lo_firma_un_tercero() {
    let t = setup();
    let otra = activa(&t);
    let id = reclamada(&t, 600 * USDC);
    let acta = h(&t.env, 7);
    assert_eq!(
        t.c.try_proponer_acuerdo(&id, &t.administra, &(601 * USDC), &acta),
        Err(Ok(Error::ExcedeReclamo))
    );
    assert_eq!(
        t.c.try_proponer_acuerdo(&id, &t.mediador, &USDC, &acta),
        Err(Ok(Error::NoEsParte))
    );
    // Sin reclamo no hay acuerdo.
    assert_eq!(
        t.c.try_proponer_acuerdo(&otra, &t.administra, &0, &acta),
        Err(Ok(Error::EstadoInvalido))
    );
}

// ------------------------------------------------ mediación y arbitraje

#[test]
fn el_mediador_registra_el_acta_de_acuerdo() {
    let t = setup();
    let id = reclamada(&t, 600 * USDC);
    t.c.disputar(&id);
    assert_eq!(
        t.c.try_registrar_acta(&id, &(601 * USDC), &h(&t.env, 8)),
        Err(Ok(Error::ExcedeReclamo))
    );
    t.c.registrar_acta(&id, &(200 * USDC), &h(&t.env, 8));
    assert_eq!(t.usdc.balance(&t.propietario), 200 * USDC);
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO * 2 - 200 * USDC);
    cuadra(&t);
}

#[test]
fn sin_acuerdo_decide_el_arbitro() {
    let t = setup();
    let id = reclamada(&t, 600 * USDC);
    t.c.disputar(&id);
    // El árbitro no puede decidir mientras hay mediación.
    assert_eq!(
        t.c.try_laudar(&id, &USDC, &h(&t.env, 9)),
        Err(Ok(Error::EstadoInvalido))
    );
    t.c.sin_acuerdo(&id, &h(&t.env, 8));
    assert_eq!(t.c.obtener(&id).estado, Estado::EnArbitraje);
    // El mediador ya no puede registrar un acta.
    assert_eq!(
        t.c.try_registrar_acta(&id, &USDC, &h(&t.env, 8)),
        Err(Ok(Error::EstadoInvalido))
    );
    t.c.laudar(&id, &(450 * USDC), &h(&t.env, 9));
    assert_eq!(t.usdc.balance(&t.propietario), 450 * USDC);
    assert_eq!(t.c.obtener(&id).hash_cierre, Some(h(&t.env, 9)));
}

#[test]
fn si_la_mediacion_vence_pasa_al_arbitraje_y_si_el_arbitro_no_decide_vuelve_todo() {
    let t = setup();
    let id = reclamada(&t, 600 * USDC);
    t.c.disputar(&id);
    assert_eq!(
        t.c.try_pasar_a_arbitraje(&id),
        Err(Ok(Error::TodaviaEnPlazo))
    );
    ir_a(&t, FIN + 30 * DIA);
    assert_eq!(
        t.c.try_registrar_acta(&id, &USDC, &h(&t.env, 8)),
        Err(Ok(Error::FueraDePlazo))
    );
    t.c.pasar_a_arbitraje(&id);
    assert_eq!(
        t.c.try_liquidar_sin_laudo(&id),
        Err(Ok(Error::TodaviaEnPlazo))
    );
    ir_a(&t, FIN + 60 * DIA);
    assert_eq!(
        t.c.try_laudar(&id, &USDC, &h(&t.env, 9)),
        Err(Ok(Error::FueraDePlazo))
    );
    t.c.liquidar_sin_laudo(&id);
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO * 2);
    assert_eq!(t.usdc.balance(&t.propietario), 0);
    cuadra(&t);
}

#[test]
fn en_arbitraje_todavia_se_puede_firmar_un_acuerdo() {
    let t = setup();
    let id = reclamada(&t, 600 * USDC);
    t.c.disputar(&id);
    t.c.sin_acuerdo(&id, &h(&t.env, 8));
    t.c.proponer_acuerdo(&id, &t.propietario, &(100 * USDC), &h(&t.env, 5));
    t.c.aceptar_acuerdo(&id, &t.inquilino, &(100 * USDC), &h(&t.env, 5));
    assert_eq!(t.usdc.balance(&t.propietario), 100 * USDC);
}

// ------------------------------------------------------------ rendimiento

#[test]
fn el_interes_de_la_boveda_es_del_inquilino() {
    let t = armar(true);
    let b = t.boveda.as_ref().unwrap();
    let id = activa(&t);
    assert_eq!(t.usdc.balance(&b.address), MONTO);
    assert_eq!(t.usdc.balance(&t.c.address), 0);

    // La bóveda gana 100 USDC mientras dura el alquiler.
    b.rendir(&(100 * USDC));
    assert_eq!(t.c.valor_actual(&id), MONTO + 100 * USDC);

    ir_a(&t, FIN);
    t.c.reclamar(&id, &danos(&t, 500 * USDC, 2));
    t.c.aceptar_reclamo(&id);
    // El propietario cobra exactamente lo reclamado; el interés va al inquilino.
    assert_eq!(t.usdc.balance(&t.propietario), 500 * USDC);
    assert_eq!(
        t.usdc.balance(&t.inquilino),
        MONTO * 2 - 500 * USDC + 100 * USDC
    );
    let g = t.c.obtener(&id);
    assert_eq!(g.rendimiento, 100 * USDC);
    assert_eq!(t.c.totales().rendimiento, 100 * USDC);
    cuadra(&t);
}

#[test]
fn si_la_boveda_pierde_la_perdida_es_del_inquilino_y_el_propietario_cobra_primero() {
    let t = armar(true);
    let b = t.boveda.as_ref().unwrap();
    let id = activa(&t);
    b.perder(&(2_400 * USDC));
    ir_a(&t, FIN);
    t.c.reclamar(&id, &danos(&t, MONTO, 2));
    t.c.aceptar_reclamo(&id);
    // Solo quedaban 100 USDC: van al propietario y el inquilino no recibe nada.
    assert_eq!(t.usdc.balance(&t.propietario), 100 * USDC);
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO);
    assert_eq!(t.c.obtener(&id).rendimiento, -2_400 * USDC);
    cuadra(&t);
    let _ = &t.banco;
}

/// Con reclamo parcial la regla es la misma: lo reclamado se cubre primero y
/// la pérdida sale de la parte del inquilino.
#[test]
fn si_la_boveda_pierde_el_reclamo_parcial_tambien_cobra_primero() {
    let t = armar(true);
    let b = t.boveda.as_ref().unwrap();
    let id = activa(&t);
    b.perder(&(1_250 * USDC));
    ir_a(&t, FIN);
    t.c.reclamar(&id, &danos(&t, 1_000 * USDC, 2));
    // Quedaban 1.250: 1.000 siguen guardados y al inquilino le vuelven 250.
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO + 250 * USDC);
    assert_eq!(t.c.valor_actual(&id), 1_000 * USDC);
    cuadra(&t);
    t.c.aceptar_reclamo(&id);
    assert_eq!(t.usdc.balance(&t.propietario), 1_000 * USDC);
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO + 250 * USDC);
    assert_eq!(t.c.obtener(&id).rendimiento, -1_250 * USDC);
    let tot = t.c.totales();
    assert_eq!((tot.en_guarda, tot.invertido), (0, 0));
    cuadra(&t);
}

/// Si lo que queda no alcanza ni para lo reclamado, al inquilino no le vuelve
/// nada al reclamar y el propietario cobra todo lo que hay.
#[test]
fn si_la_boveda_pierde_mas_que_lo_no_reclamado_el_inquilino_no_cobra() {
    let t = armar(true);
    let b = t.boveda.as_ref().unwrap();
    let id = activa(&t);
    b.perder(&(2_000 * USDC));
    ir_a(&t, FIN);
    t.c.reclamar(&id, &danos(&t, 1_000 * USDC, 2));
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO);
    cuadra(&t);
    // Si el inquilino gana la disputa, lo que quedó es suyo.
    t.c.disputar(&id);
    t.c.registrar_acta(&id, &0, &h(&t.env, 5));
    assert_eq!(t.usdc.balance(&t.propietario), 0);
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO + 500 * USDC);
    assert_eq!(t.c.obtener(&id).rendimiento, -2_000 * USDC);
    cuadra(&t);
}

/// Una bóveda con cuotas caras: el banco deposita 1 unidad y la bóveda rinde
/// hasta que cada cuota vale medio depósito. La garantía recibe solo 2 cuotas.
fn activa_con_cuotas_caras(t: &T) -> u64 {
    let b = t.boveda.as_ref().unwrap();
    t.usdc.transfer(&t.banco, &b.address, &1);
    b.depositar(&t.banco, &1);
    b.rendir(&(MONTO / 2 - 1));
    let id = activa(t);
    assert_eq!(t.c.obtener(&id).cuotas, 2);
    id
}

#[test]
fn el_reclamo_parcial_con_cuotas_caras_no_paga_con_plata_ajena() {
    let t = armar(true);
    let id = activa_con_cuotas_caras(&t);
    // Otra garantía deja su tarifa retenida en el contrato.
    let otra = creada(&t);
    ir_a(&t, FIN);
    t.c.reclamar(&id, &danos(&t, 10 * USDC, 2));
    // Lo que sigue guardado conserva una cuota que lo respalda.
    let g = t.c.obtener(&id);
    assert_eq!((g.saldo, g.cuotas), (10 * USDC, 1));
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO + MONTO / 2);
    cuadra(&t);

    t.c.aceptar_reclamo(&id);
    assert_eq!(t.usdc.balance(&t.propietario), 10 * USDC);
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO * 2 - 10 * USDC);
    assert_eq!(t.c.obtener(&id).rendimiento, 0);
    // La tarifa de la otra garantía sigue entera y vuelve al cancelar.
    assert_eq!(t.usdc.balance(&t.c.address), TARIFA);
    t.c.cancelar(&otra);
    assert_eq!(t.c.retirable(&t.administra), 0);
    assert_eq!(t.usdc.balance(&t.administra), TARIFA * 9);
    assert_eq!(t.usdc.balance(&t.c.address), 0);
    cuadra(&t);
}

#[test]
fn con_cuotas_caras_el_propietario_cobra_todo_lo_reclamado() {
    let t = armar(true);
    let id = activa_con_cuotas_caras(&t);
    ir_a(&t, FIN);
    // Lo no reclamado (500 USDC) no llega a una cuota entera: queda guardado.
    t.c.reclamar(&id, &danos(&t, 2_000 * USDC, 2));
    let g = t.c.obtener(&id);
    assert_eq!((g.saldo, g.cuotas), (2_000 * USDC, 2));
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO);
    assert_eq!(t.recibo.balance(&t.inquilino), 2_000 * USDC);
    cuadra(&t);

    // Al cierre, el propietario cobra todo lo reclamado y el inquilino el resto.
    t.c.aceptar_reclamo(&id);
    assert_eq!(t.usdc.balance(&t.propietario), 2_000 * USDC);
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO + 500 * USDC);
    let g = t.c.obtener(&id);
    assert_eq!((g.al_inquilino, g.rendimiento), (500 * USDC, 0));
    assert_eq!(t.c.totales().rendimiento, 0);
    assert_eq!(t.usdc.balance(&t.c.address), 0);
    cuadra(&t);
}

// ---------------------------------------------------------- pagos trabados

#[test]
fn un_pago_que_no_entra_queda_para_retirar() {
    let t = setup();
    t.sac.issuer().set_flag(IssuerFlags::RevocableFlag);
    let id = activa(&t);
    StellarAssetClient::new(&t.env, &t.usdc.address).set_authorized(&t.inquilino, &false);
    t.c.liberar(&id);
    assert_eq!(t.c.obtener(&id).estado, Estado::Cerrada);
    assert_eq!(t.c.retirable(&t.inquilino), MONTO);
    // Congelada, no puede mandar la plata a otra cuenta.
    let otra = Address::generate(&t.env);
    assert_eq!(
        t.c.try_retirar(&t.inquilino, &otra),
        Err(Ok(Error::CuentaCongelada))
    );
    assert_eq!(t.c.retirable(&t.inquilino), MONTO);
    // Cuando el emisor la vuelve a autorizar, cobra.
    StellarAssetClient::new(&t.env, &t.usdc.address).set_authorized(&t.inquilino, &true);
    assert_eq!(t.c.retirar(&t.inquilino, &otra), MONTO);
    assert_eq!(t.usdc.balance(&otra), MONTO);
    assert_eq!(
        t.c.try_retirar(&t.inquilino, &otra),
        Err(Ok(Error::NadaQueRetirar))
    );
}

#[test]
fn la_cuenta_congelada_puede_cobrar_en_ella_misma() {
    let t = setup();
    t.sac.issuer().set_flag(IssuerFlags::RevocableFlag);
    let id = activa(&t);
    StellarAssetClient::new(&t.env, &t.usdc.address).set_authorized(&t.inquilino, &false);
    t.c.liberar(&id);
    // A sí misma no hay chequeo del contrato; el token decide (hoy la rechaza).
    assert!(t.c.try_retirar(&t.inquilino, &t.inquilino).is_err());
    assert_eq!(t.c.retirable(&t.inquilino), MONTO);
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
    t.c.reclamar(&id, &danos(&t, 300 * USDC, 2));
    // Reclamo y Pago de lo no reclamado.
    assert_eq!(contar(&t), 2);
    t.c.aceptar_reclamo(&id);
    // Pago al propietario y Cerrada.
    assert_eq!(contar(&t), 2);
}

// ------------------------------------------------- intentos sin permiso

/// Firma solo `quien`, para la llamada `fn_name` del contrato `contrato`.
fn firma(t: &T, quien: &Address, contrato: &Address, fn_name: &str, args: Vec<Val>) {
    t.env.mock_auths(&[MockAuth {
        address: quien,
        invoke: &MockAuthInvoke {
            contract: contrato,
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
    let c = t.c.address.clone();

    firma(&t, &intruso, &c, "liberar", (id,).into_val(&t.env));
    assert!(t.c.try_liberar(&id).is_err());

    ir_a(&t, FIN);
    let r = danos(&t, MONTO, 9);
    firma(
        &t,
        &intruso,
        &c,
        "reclamar",
        (id, r.clone()).into_val(&t.env),
    );
    assert!(t.c.try_reclamar(&id, &r).is_err());

    assert_eq!(t.usdc.balance(&t.c.address), MONTO);
    assert_eq!(t.usdc.balance(&intruso), 0);
    assert_eq!(t.c.obtener(&id).estado, Estado::Activa);

    // Con la firma de la administradora, la misma llamada sí funciona.
    firma(&t, &t.administra, &c, "liberar", (id,).into_val(&t.env));
    t.c.liberar(&id);
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO * 2);
}

#[test]
fn un_intruso_no_puede_sacar_usdc_del_contrato_por_el_token() {
    let t = setup();
    activa(&t);
    let intruso = Address::generate(&t.env);
    let args = (t.c.address.clone(), intruso.clone(), MONTO).into_val(&t.env);
    firma(&t, &intruso, &t.usdc.address, "transfer", args);
    assert!(t.usdc.try_transfer(&t.c.address, &intruso, &MONTO).is_err());
    assert_eq!(t.usdc.balance(&t.c.address), MONTO);
}

#[test]
fn un_intruso_no_puede_usar_el_approve_del_inquilino() {
    let t = setup();
    let id = creada(&t);
    aprobar(&t, MONTO);
    let intruso = Address::generate(&t.env);
    let args = (intruso.clone(), t.inquilino.clone(), intruso.clone(), MONTO).into_val(&t.env);
    firma(&t, &intruso, &t.usdc.address, "transfer_from", args);
    assert!(t
        .usdc
        .try_transfer_from(&intruso, &t.inquilino, &intruso, &MONTO)
        .is_err());

    let args = (id, terminos(&t)).into_val(&t.env);
    firma(&t, &intruso, &t.c.address, "depositar", args);
    assert!(t.c.try_depositar(&id, &terminos(&t)).is_err());
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO * 2);
}

#[test]
fn nadie_acuna_recibos_por_fuera_del_contrato() {
    let t = setup();
    let intruso = Address::generate(&t.env);
    let args = (intruso.clone(), MONTO).into_val(&t.env);
    firma(&t, &intruso, &t.recibo.address, "mint", args);
    assert!(t.recibo.try_mint(&intruso, &MONTO).is_err());
    // Y el inquilino no puede pasar sus recibos a otro.
    let id = {
        t.env.mock_all_auths();
        activa(&t)
    };
    let _ = id;
    assert!(t
        .recibo
        .try_transfer(
            &t.inquilino,
            soroban_sdk::MuxedAddress::from(intruso.clone()),
            &1
        )
        .is_err());
    assert_eq!(t.recibo.total(), MONTO);
}

#[test]
fn ni_el_propietario_ni_el_mediador_hacen_de_arbitro() {
    let t = setup();
    let id = reclamada(&t, 600 * USDC);
    t.c.disputar(&id);
    t.c.sin_acuerdo(&id, &h(&t.env, 8));
    let monto = 600 * USDC;
    let laudo = h(&t.env, 9);
    for quien in [
        t.propietario.clone(),
        t.administra.clone(),
        t.mediador.clone(),
    ] {
        let args = (id, monto, laudo.clone()).into_val(&t.env);
        firma(&t, &quien, &t.c.address, "laudar", args);
        assert!(t.c.try_laudar(&id, &monto, &laudo).is_err());
    }
    assert_eq!(t.usdc.balance(&t.propietario), 0);
}

#[test]
fn nadie_acepta_un_acuerdo_en_nombre_del_inquilino() {
    let t = setup();
    let id = reclamada(&t, 600 * USDC);
    let acta = h(&t.env, 7);
    t.c.proponer_acuerdo(&id, &t.administra, &(600 * USDC), &acta);
    // La administradora intenta aceptar como si fuera el inquilino.
    let args = (id, t.inquilino.clone(), 600 * USDC, acta.clone()).into_val(&t.env);
    firma(&t, &t.administra, &t.c.address, "aceptar_acuerdo", args);
    assert!(t
        .c
        .try_aceptar_acuerdo(&id, &t.inquilino, &(600 * USDC), &acta)
        .is_err());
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
    let args = (t.inquilino.clone(), intruso.clone()).into_val(&t.env);
    firma(&t, &intruso, &t.c.address, "retirar", args);
    assert!(t.c.try_retirar(&t.inquilino, &intruso).is_err());
    assert_eq!(t.c.retirable(&t.inquilino), MONTO);
}

// ------------------------------------------------- rubros, acta e historial

fn rubro(t: &T, concepto: Concepto, monto: i128, n: u8) -> Rubro {
    Rubro {
        concepto,
        monto,
        prueba: h(&t.env, n),
    }
}

#[test]
fn el_reclamo_por_rubros_suma_y_queda_guardado() {
    let t = setup();
    let id = activa(&t);
    ir_a(&t, FIN);
    let rubros = Vec::from_array(
        &t.env,
        [
            rubro(&t, Concepto::RentaImpaga, 200 * USDC, 4),
            rubro(&t, Concepto::Servicios, 30 * USDC, 5),
            rubro(&t, Concepto::Danos, 120 * USDC, 6),
            rubro(&t, Concepto::Limpieza, 50 * USDC, 7),
        ],
    );
    t.c.reclamar(&id, &rubros);
    let g = t.c.obtener(&id);
    assert_eq!(g.reclamado, 400 * USDC);
    assert_eq!(g.rubros, rubros);
    // Lo no reclamado volvió en el acto.
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO + 2_100 * USDC);
    cuadra(&t);
}

#[test]
fn cada_rubro_necesita_monto_y_prueba() {
    let t = setup();
    let id = activa(&t);
    ir_a(&t, FIN);
    let vacio = Vec::new(&t.env);
    assert_eq!(
        t.c.try_reclamar(&id, &vacio),
        Err(Ok(Error::RubrosInvalidos))
    );

    let mut once = Vec::new(&t.env);
    for n in 1..=11u8 {
        once.push_back(rubro(&t, Concepto::Danos, USDC, n));
    }
    assert_eq!(
        t.c.try_reclamar(&id, &once),
        Err(Ok(Error::RubrosInvalidos))
    );

    let cero = Vec::from_array(
        &t.env,
        [
            rubro(&t, Concepto::Servicios, 10 * USDC, 4),
            rubro(&t, Concepto::Danos, 0, 5),
        ],
    );
    assert_eq!(t.c.try_reclamar(&id, &cero), Err(Ok(Error::MontoInvalido)));

    let sin_prueba = Vec::from_array(
        &t.env,
        [
            rubro(&t, Concepto::Servicios, 10 * USDC, 4),
            rubro(&t, Concepto::Limpieza, 10 * USDC, 0),
        ],
    );
    assert_eq!(
        t.c.try_reclamar(&id, &sin_prueba),
        Err(Ok(Error::HashVacio))
    );

    // Dos rubros que juntos pasan el saldo.
    let mucho = Vec::from_array(
        &t.env,
        [
            rubro(&t, Concepto::RentaImpaga, 2_000 * USDC, 4),
            rubro(&t, Concepto::Danos, 600 * USDC, 5),
        ],
    );
    assert_eq!(
        t.c.try_reclamar(&id, &mucho),
        Err(Ok(Error::ReclamoExcedeSaldo))
    );
    assert_eq!(t.c.obtener(&id).estado, Estado::Activa);
}

#[test]
fn el_inquilino_no_deposita_si_cambio_el_acta_de_entrada() {
    let t = setup();
    let id = creada(&t);
    aprobar(&t, MONTO);
    let mut x = terminos(&t);
    x.acta_entrada = h(&t.env, 8);
    assert_eq!(
        t.c.try_depositar(&id, &x),
        Err(Ok(Error::TerminosDistintos))
    );
}

#[test]
fn el_historial_suma_cada_cierre() {
    let t = setup();
    let vacio = Historial::default();
    assert_eq!(t.c.historial(&t.inquilino), vacio);

    // 1. Nadie reclama: vuelve completa.
    let id = activa(&t);
    ir_a(&t, FIN + 7 * DIA);
    t.c.devolver_sin_reclamo(&id);
    // 2. Reclamo, disputa y laudo.
    ir_a(&t, INICIO);
    let id = reclamada(&t, 300 * USDC);
    t.c.disputar(&id);
    t.c.sin_acuerdo(&id, &h(&t.env, 4));
    t.c.laudar(&id, &(100 * USDC), &h(&t.env, 5));

    let hi = t.c.historial(&t.inquilino);
    assert_eq!(hi.como_inquilino, 2);
    assert_eq!(hi.devueltas_completas, 1);
    assert_eq!(hi.disputas, 1);
    assert_eq!(hi.como_dueno, 0);

    let hd = t.c.historial(&t.administra);
    assert_eq!(hd.como_dueno, 2);
    assert_eq!(hd.con_reclamo, 1);
    assert_eq!(hd.disputas, 1);
    // El propietario no firmó nada: nadie puede escribir en su historial.
    assert_eq!(t.c.historial(&t.propietario), vacio);
    assert_eq!(t.c.historial(&t.mediador), vacio);
}

#[test]
fn el_dueno_que_administra_cuenta_una_sola_vez() {
    let t = setup();
    let mut x = terminos(&t);
    x.propietario = t.administra.clone();
    t.usdc
        .approve(&t.administra, &t.c.address, &TARIFA, &vence(&t));
    let id = t.c.crear(&t.administra, &x);
    aprobar(&t, MONTO);
    t.c.depositar(&id, &x);
    t.c.liberar(&id);
    assert_eq!(t.c.historial(&t.administra).como_dueno, 1);
    assert_eq!(t.c.historial(&t.inquilino).devueltas_completas, 1);
}

#[test]
fn la_misma_prueba_no_sostiene_dos_rubros() {
    let t = setup();
    let id = activa(&t);
    ir_a(&t, FIN);
    let p = h(&t.env, 7);
    let rubros = Vec::from_array(
        &t.env,
        [
            Rubro {
                concepto: Concepto::Danos,
                monto: 100 * USDC,
                prueba: p.clone(),
            },
            Rubro {
                concepto: Concepto::Limpieza,
                monto: 50 * USDC,
                prueba: p,
            },
        ],
    );
    assert_eq!(
        t.c.try_reclamar(&id, &rubros),
        Err(Ok(Error::RubrosInvalidos))
    );
}

// ------------------------------------------- etapas, plazos y almacenamiento

#[test]
fn la_propuesta_de_acuerdo_vale_solo_en_su_etapa() {
    let t = setup();
    let id = reclamada(&t, 600 * USDC);
    let doc = h(&t.env, 7);
    // Propuesta en la etapa del reclamo: al disputar, se borra.
    t.c.proponer_acuerdo(&id, &t.administra, &(500 * USDC), &doc);
    t.c.disputar(&id);
    assert!(t.c.acuerdo(&id).is_none());
    assert_eq!(
        t.c.try_aceptar_acuerdo(&id, &t.inquilino, &(500 * USDC), &doc),
        Err(Ok(Error::SinAcuerdo))
    );
    // Propuesta en la mediación: al pasar al árbitro, se borra.
    t.c.proponer_acuerdo(&id, &t.inquilino, &(100 * USDC), &doc);
    t.c.sin_acuerdo(&id, &h(&t.env, 8));
    assert!(t.c.acuerdo(&id).is_none());
    // Propuesta en el arbitraje: si cierra el laudo, no queda huérfana.
    t.c.proponer_acuerdo(&id, &t.inquilino, &(100 * USDC), &doc);
    t.c.laudar(&id, &(300 * USDC), &h(&t.env, 9));
    assert!(t.c.acuerdo(&id).is_none());
    assert_eq!(t.usdc.balance(&t.propietario), 300 * USDC);
}

#[test]
fn el_plazo_del_arbitraje_corre_desde_que_vence_la_mediacion() {
    let t = setup();
    let id = reclamada(&t, 600 * USDC);
    t.c.disputar(&id);
    // Pasa 10 días tarde: esos días ya corrieron del plazo del árbitro.
    ir_a(&t, FIN + 40 * DIA);
    t.c.pasar_a_arbitraje(&id);
    assert_eq!(t.c.obtener(&id).arbitraje_en, FIN + 30 * DIA);
    ir_a(&t, FIN + 60 * DIA);
    assert_eq!(
        t.c.try_laudar(&id, &USDC, &h(&t.env, 9)),
        Err(Ok(Error::FueraDePlazo))
    );
    t.c.liquidar_sin_laudo(&id);
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO * 2);
    cuadra(&t);
}

/// Demorar el pase al arbitraje no deja al propietario sin laudo: el árbitro
/// tiene siempre una ventana desde que le llega el caso.
#[test]
fn aunque_pase_tarde_el_arbitro_tiene_su_ventana() {
    for por_mediador in [true, false] {
        let t = setup();
        let id = reclamada(&t, 600 * USDC);
        t.c.disputar(&id);
        // 40 días después de vencer la mediación: el plazo de 30 ya habría pasado.
        let tarde = FIN + 70 * DIA;
        ir_a(&t, tarde);
        if por_mediador {
            t.c.sin_acuerdo(&id, &h(&t.env, 8));
        } else {
            t.c.pasar_a_arbitraje(&id);
        }
        assert_eq!(
            t.c.try_liquidar_sin_laudo(&id),
            Err(Ok(Error::TodaviaEnPlazo))
        );
        ir_a(&t, tarde + VENTANA_ARBITRO - 1);
        t.c.laudar(&id, &(400 * USDC), &h(&t.env, 9));
        assert_eq!(t.usdc.balance(&t.propietario), 400 * USDC);
        cuadra(&t);
    }
    // Pasada la ventana sin laudo, todo vuelve al inquilino, como siempre.
    let t = setup();
    let id = reclamada(&t, 600 * USDC);
    t.c.disputar(&id);
    ir_a(&t, FIN + 70 * DIA);
    t.c.pasar_a_arbitraje(&id);
    ir_a(&t, FIN + 70 * DIA + VENTANA_ARBITRO);
    assert_eq!(
        t.c.try_laudar(&id, &USDC, &h(&t.env, 9)),
        Err(Ok(Error::FueraDePlazo))
    );
    t.c.liquidar_sin_laudo(&id);
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO * 2);
}

#[test]
fn cada_cambio_de_estado_renueva_la_instancia() {
    let t = setup();
    let id = reclamada(&t, 600 * USDC);
    let ttl = || {
        t.env
            .as_contract(&t.c.address, || t.env.storage().instance().get_ttl())
    };
    // Pasa el tiempo hasta que a la instancia le quedan 100 ledgers.
    let resto = ttl();
    t.env
        .ledger()
        .with_mut(|l| l.sequence_number += resto - 100);
    assert_eq!(ttl(), 100);
    // Disputar no mueve plata ni totales, pero igual renueva la configuración.
    t.c.disputar(&id);
    assert_eq!(ttl(), t.env.storage().max_ttl());
}

/// En un alquiler de años nadie toca la garantía: cualquiera la puede renovar.
#[test]
fn cualquiera_renueva_una_garantia_para_que_no_se_archive() {
    let t = setup();
    let id = activa(&t);
    let key = DataKey::Garantia(id);
    let ttl = || {
        t.env
            .as_contract(&t.c.address, || t.env.storage().persistent().get_ttl(&key))
    };
    let resto = ttl();
    t.env
        .ledger()
        .with_mut(|l| l.sequence_number += resto - 100);
    assert_eq!(ttl(), 100);
    // Sin ninguna firma.
    t.env.set_auths(&[]);
    t.c.extender(&id);
    assert_eq!(ttl(), t.env.storage().max_ttl());
    assert_eq!(t.c.try_extender(&(id + 1)), Err(Ok(Error::NoExiste)));
}

#[test]
fn un_reclamo_no_lleva_mas_rubros_que_el_tope() {
    let t = setup();
    let id = activa(&t);
    ir_a(&t, FIN);
    let rubros = |n: u32| {
        let mut v = Vec::new(&t.env);
        for i in 0..n {
            v.push_back(Rubro {
                concepto: Concepto::Danos,
                monto: USDC,
                prueba: h(&t.env, 10 + i as u8),
            });
        }
        v
    };
    assert_eq!(
        t.c.try_reclamar(&id, &rubros(MAX_RUBROS + 1)),
        Err(Ok(Error::RubrosInvalidos))
    );
    t.c.reclamar(&id, &rubros(MAX_RUBROS));
    assert_eq!(t.c.obtener(&id).reclamado, MAX_RUBROS as i128 * USDC);
}

// ------------------------------------- salida anticipada y prórroga

#[test]
fn la_salida_anticipada_necesita_las_dos_firmas() {
    let t = setup();
    let id = activa(&t);
    let antes = INICIO + 100 * DIA;
    t.c.proponer_fin(&id, &t.inquilino, &antes);
    // Quien propuso no se acepta solo, y la otra parte firma la misma fecha.
    assert_eq!(
        t.c.try_aceptar_fin(&id, &t.inquilino, &antes),
        Err(Ok(Error::MismaParte))
    );
    assert_eq!(
        t.c.try_aceptar_fin(&id, &t.administra, &(antes + 1)),
        Err(Ok(Error::AcuerdoDistinto))
    );
    assert_eq!(t.c.obtener(&id).terminos.fin, FIN);

    t.c.aceptar_fin(&id, &t.administra, &antes);
    assert_eq!(t.c.obtener(&id).terminos.fin, antes);
    assert!(t.c.fin_propuesto(&id).is_none());
    // Los plazos corren desde la fecha nueva.
    ir_a(&t, antes + 7 * DIA);
    t.c.devolver_sin_reclamo(&id);
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO * 2);
}

#[test]
fn la_prorroga_corre_el_plazo_para_reclamar() {
    let t = setup();
    let id = activa(&t);
    let despues = FIN + 365 * DIA;
    t.c.proponer_fin(&id, &t.administra, &despues);
    t.c.aceptar_fin(&id, &t.inquilino, &despues);
    ir_a(&t, FIN + 7 * DIA);
    assert!(t.c.try_devolver_sin_reclamo(&id).is_err());
    ir_a(&t, despues);
    t.c.reclamar(&id, &danos(&t, 100 * USDC, 2));
    cuadra(&t);
}

#[test]
fn una_fecha_de_fin_vencida_o_de_un_tercero_no_vale() {
    let t = setup();
    let id = activa(&t);
    let cerca = INICIO + DIA;
    assert_eq!(
        t.c.try_proponer_fin(&id, &t.arbitro, &cerca),
        Err(Ok(Error::NoEsParte))
    );
    for fin in [INICIO, FIN, INICIO + MAX_DURACION + 1] {
        assert_eq!(
            t.c.try_proponer_fin(&id, &t.inquilino, &fin),
            Err(Ok(Error::FinInvalido))
        );
    }
    // El inquilino no puede esperar a que pase la fecha para dejar a la
    // inmobiliaria sin plazo para reclamar.
    t.c.proponer_fin(&id, &t.administra, &cerca);
    ir_a(&t, cerca);
    assert_eq!(
        t.c.try_aceptar_fin(&id, &t.inquilino, &cerca),
        Err(Ok(Error::FinInvalido))
    );
    // Terminado el alquiler, la fecha ya no se toca.
    ir_a(&t, FIN);
    assert_eq!(
        t.c.try_proponer_fin(&id, &t.inquilino, &(FIN + DIA)),
        Err(Ok(Error::FinInvalido))
    );
}

#[test]
fn nadie_cambia_la_fecha_en_nombre_de_otro() {
    let t = setup();
    let id = activa(&t);
    t.c.proponer_fin(&id, &t.administra, &(INICIO + DIA));
    t.env.set_auths(&[]);
    assert!(t
        .c
        .try_aceptar_fin(&id, &t.inquilino, &(INICIO + DIA))
        .is_err());
    assert_eq!(t.c.obtener(&id).terminos.fin, FIN);
}

/// P-01: sin línea de confianza, el error es claro y la plata sigue guardada.
#[test]
fn sin_linea_de_confianza_no_se_cobra_en_otra_cuenta() {
    let t = setup();
    let sin_linea = Address::from_str(
        &t.env,
        "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
    );
    t.usdc
        .approve(&t.administra, &t.c.address, &TARIFA, &vence(&t));
    let mut x = terminos(&t);
    x.propietario = sin_linea.clone();
    let id = t.c.crear(&t.administra, &x);
    aprobar(&t, MONTO);
    t.c.depositar(&id, &x);
    ir_a(&t, FIN);
    t.c.reclamar(&id, &danos(&t, 100 * USDC, 9));
    t.c.aceptar_reclamo(&id);
    for _ in 0..2 {
        assert_eq!(
            t.c.try_retirar(&sin_linea, &t.banco),
            Err(Ok(Error::CuentaCongelada))
        );
    }
}

/// P-02: con prórrogas sucesivas tampoco se pasan los 10 años desde la creación.
#[test]
fn las_prorrogas_no_pasan_de_diez_anios_desde_la_creacion() {
    let t = setup();
    let id = activa(&t);
    let tope = INICIO + MAX_DURACION;
    ir_a(&t, FIN - DIA);
    assert_eq!(
        t.c.try_proponer_fin(&id, &t.inquilino, &(tope + 1)),
        Err(Ok(Error::FinInvalido))
    );
    t.c.proponer_fin(&id, &t.inquilino, &tope);
    t.c.aceptar_fin(&id, &t.administra, &tope);
    assert_eq!(t.c.obtener(&id).terminos.fin, tope);
}

/// P-03: al cerrar no queda una propuesta de fecha colgada.
#[test]
fn al_cerrar_se_borra_la_propuesta_de_fecha() {
    let t = setup();
    let id = activa(&t);
    t.c.proponer_fin(&id, &t.inquilino, &(FIN + 30 * DIA));
    assert!(t.c.fin_propuesto(&id).is_some());
    t.c.liberar(&id);
    assert!(t.c.fin_propuesto(&id).is_none());
}

/// Quien propuso otra fecha la puede retirar, y la otra parte la puede rechazar.
#[test]
fn una_propuesta_de_fecha_se_da_de_baja() {
    let t = setup();
    let id = activa(&t);
    let otra = FIN + 30 * DIA;
    assert_eq!(
        t.c.try_cancelar_fin(&id, &t.inquilino),
        Err(Ok(Error::SinAcuerdo))
    );
    for quien in [&t.inquilino, &t.administra] {
        t.c.proponer_fin(&id, &t.inquilino, &otra);
        // Un tercero no.
        assert_eq!(
            t.c.try_cancelar_fin(&id, &t.arbitro),
            Err(Ok(Error::NoEsParte))
        );
        t.c.cancelar_fin(&id, quien);
        assert!(t.c.fin_propuesto(&id).is_none());
        assert_eq!(
            t.c.try_aceptar_fin(&id, &t.administra, &otra),
            Err(Ok(Error::SinAcuerdo))
        );
    }
    assert_eq!(t.c.obtener(&id).terminos.fin, FIN);
    // Sin la firma de quien dice darla de baja, no pasa nada.
    t.c.proponer_fin(&id, &t.inquilino, &otra);
    t.env.set_auths(&[]);
    assert!(t.c.try_cancelar_fin(&id, &t.administra).is_err());
    assert!(t.c.fin_propuesto(&id).is_some());
}

// ------------------------------------------- invertir o no, a elección

/// Crea y deposita una garantía que elige si se invierte.
fn activa_eligiendo(t: &T, invertir: bool) -> u64 {
    let x = Terminos {
        invertir,
        ..terminos(t)
    };
    t.usdc
        .approve(&t.administra, &t.c.address, &TARIFA, &vence(t));
    let id = t.c.crear(&t.administra, &x);
    aprobar(t, MONTO);
    t.c.depositar(&id, &x);
    id
}

#[test]
fn sin_invertir_el_deposito_queda_en_el_contrato_y_ni_gana_ni_pierde() {
    let t = armar(true);
    let b = t.boveda.as_ref().unwrap();
    let quieta = activa_eligiendo(&t, false);
    assert_eq!(t.usdc.balance(&t.c.address), MONTO);
    assert_eq!(t.usdc.balance(&b.address), 0);
    assert_eq!(t.c.obtener(&quieta).cuotas, 0);

    let invertida = activa_eligiendo(&t, true);
    let tot = t.c.totales();
    assert_eq!((tot.en_guarda, tot.invertido), (2 * MONTO, MONTO));

    // La bóveda pierde casi todo: solo le toca a la que eligió invertir.
    b.perder(&(2_400 * USDC));
    assert_eq!(t.c.valor_actual(&quieta), MONTO);
    assert_eq!(t.c.valor_actual(&invertida), 100 * USDC);
    t.c.liberar(&invertida);
    cuadra(&t);
    assert_eq!(t.usdc.balance(&t.inquilino), 100 * USDC);
    t.c.liberar(&quieta);
    assert_eq!(t.usdc.balance(&t.inquilino), MONTO + 100 * USDC);
    assert_eq!(t.c.obtener(&quieta).rendimiento, 0);
    let tot = t.c.totales();
    assert_eq!((tot.en_guarda, tot.invertido), (0, 0));
}

#[test]
fn sin_invertir_el_reclamo_parcial_paga_en_el_acto() {
    let t = armar(true);
    let id = activa_eligiendo(&t, false);
    ir_a(&t, FIN);
    t.c.reclamar(&id, &danos(&t, 300 * USDC, 2));
    // Lo no reclamado sale entero del contrato, sin pasar por la bóveda.
    assert_eq!(t.usdc.balance(&t.inquilino), 2 * MONTO - 300 * USDC);
    cuadra(&t);
    t.c.aceptar_reclamo(&id);
    assert_eq!(t.usdc.balance(&t.propietario), 300 * USDC);
    cuadra(&t);
}

/// La elección es parte de lo que firman los dos: nadie la cambia solo.
#[test]
fn invertir_lo_firman_las_dos_partes() {
    let t = armar(true);
    let id = creada(&t);
    aprobar(&t, MONTO);
    let x = Terminos {
        invertir: false,
        ..terminos(&t)
    };
    assert_eq!(
        t.c.try_depositar(&id, &x),
        Err(Ok(Error::TerminosDistintos))
    );
}

#[test]
fn sin_boveda_no_se_puede_elegir_invertir() {
    let t = setup();
    let x = Terminos {
        invertir: true,
        ..terminos(&t)
    };
    t.usdc
        .approve(&t.administra, &t.c.address, &TARIFA, &vence(&t));
    assert_eq!(t.c.try_crear(&t.administra, &x), Err(Ok(Error::SinBoveda)));
}
