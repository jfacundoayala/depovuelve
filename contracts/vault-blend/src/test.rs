//! Los tests corren contra el contrato real del pool de Blend v2 (el mismo wasm
//! que está en Testnet). Solo se simulan el oráculo de precios y el seguro del
//! pool (backstop), que acá no hacen nada: recién en los tests de pérdida el
//! oráculo baja un precio y el seguro se queda sin fondos.

use super::*;
use depovuelve_inversor::{Inversor, InversorClient, Posicion};
use depovuelve_puente::{Puente, PuenteClient};
use proptest::prelude::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger, MockAuth, MockAuthInvoke},
    token::StellarAssetClient,
    MuxedAddress, String,
};

// Las funciones del pool llegan a 9 argumentos: así las publica Blend.
#[allow(clippy::too_many_arguments)]
mod blend {
    soroban_sdk::contractimport!(file = "pruebas/blend_pool.wasm");
}

mod simulados {
    use soroban_sdk::{contract, contractimpl, contracttype, symbol_short, Address, Env, Symbol};

    #[contracttype]
    pub enum Activo {
        Stellar(Address),
        Other(Symbol),
    }
    #[contracttype]
    pub struct PriceData {
        pub price: i128,
        pub timestamp: u64,
    }
    /// Todo vale 1 dólar, salvo el token al que un test le guarde otro precio.
    #[contract]
    pub struct Oraculo;
    #[contractimpl]
    impl Oraculo {
        pub fn decimals(_env: Env) -> u32 {
            7
        }
        pub fn lastprice(env: Env, asset: Activo) -> Option<PriceData> {
            let price = match asset {
                Activo::Stellar(token) => env.storage().instance().get(&token),
                Activo::Other(_) => None,
            };
            Some(PriceData {
                price: price.unwrap_or(10_000_000),
                timestamp: env.ledger().timestamp(),
            })
        }
    }

    #[contracttype]
    pub struct PoolBackstopData {
        pub blnd: i128,
        pub q4w_pct: i128,
        pub shares: i128,
        pub token_spot_price: i128,
        pub tokens: i128,
        pub usdc: i128,
    }
    /// Un seguro con fondos de sobra, para que el pool quede activo. Queda sin
    /// nada cuando un test le guarda `VACIO`.
    #[contract]
    pub struct Seguro;
    pub const VACIO: Symbol = symbol_short!("vacio");
    #[contractimpl]
    impl Seguro {
        pub fn pool_data(env: Env, _pool: Address) -> PoolBackstopData {
            let mucho = if env.storage().instance().has(&VACIO) {
                0
            } else {
                1_000_000 * 10_000_000
            };
            PoolBackstopData {
                blnd: mucho,
                q4w_pct: 0,
                shares: mucho,
                token_spot_price: 10_000_000,
                tokens: mucho,
                usdc: mucho,
            }
        }
    }
}

const USDC: i128 = 10_000_000;
const DIA: u64 = 24 * 60 * 60;

struct T<'a> {
    env: Env,
    v: VaultBlendClient<'a>,
    pool: blend::Client<'a>,
    usdc: TokenClient<'a>,
    ana: Address,
    beto: Address,
    /// Deposita 10.000 en Blend y toma prestados 5.000: es quien paga el interés.
    deudor: Address,
    /// El seguro simulado del pool: a él le queda la deuda que nadie paga.
    seguro: Address,
}

fn setup<'a>() -> T<'a> {
    let env = Env::default();
    env.cost_estimate().budget().reset_unlimited();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_800_000_000);
    let sac = env.register_stellar_asset_contract_v2(Address::generate(&env));
    let usdc = sac.address();
    let [admin, ana, beto, deudor] = core::array::from_fn(|_| Address::generate(&env));
    for c in [&ana, &beto, &deudor] {
        StellarAssetClient::new(&env, &usdc).mint(c, &(20_000 * USDC));
    }
    let oraculo = env.register(simulados::Oraculo, ());
    let seguro = env.register(simulados::Seguro, ());
    // El constructor del pool pide la firma del admin, que no es quien lo llama.
    env.mock_all_auths_allowing_non_root_auth();
    let pool = env.register(
        blend::WASM,
        (
            admin,
            String::from_str(&env, "Prueba"),
            oraculo,
            1_000_000u32,
            8u32,
            0i128,
            seguro.clone(),
            Address::generate(&env),
        ),
    );
    env.mock_all_auths();
    let pool = blend::Client::new(&env, &pool);
    pool.queue_set_reserve(&usdc, &reserva());
    pool.set_reserve(&usdc);
    pool.set_status(&0);
    let v = env.register(VaultBlend, (pool.address.clone(), usdc.clone()));
    let t = T {
        v: VaultBlendClient::new(&env, &v),
        usdc: TokenClient::new(&env, &usdc),
        pool,
        env,
        ana,
        beto,
        deudor,
        seguro,
    };
    en_blend(&t, 2, 10_000 * USDC);
    en_blend(&t, 4, 5_000 * USDC);
    t
}

/// Los mismos parámetros que el USDC del pool de Testnet.
fn reserva() -> blend::ReserveConfig {
    blend::ReserveConfig {
        index: 0,
        decimals: 7,
        c_factor: 9_500_000,
        l_factor: 9_500_000,
        util: 7_000_000,
        max_util: 9_500_000,
        r_base: 5_000,
        r_one: 300_000,
        r_two: 1_000_000,
        r_three: 10_000_000,
        reactivity: 20,
        supply_cap: i128::MAX,
        enabled: true,
    }
}

/// Un pedido del deudor al pool: 2 deposita garantía, 4 toma prestado, 5 devuelve.
fn en_blend(t: &T, tipo: u32, monto: i128) {
    pedir_al_pool(t, &t.usdc.address, tipo, monto);
}

fn pedir_al_pool(t: &T, token: &Address, tipo: u32, monto: i128) {
    pedir_como(t, &t.deudor, token, tipo, monto);
}

/// Un pedido al pool de cualquier cuenta. Con 6 se cobra una liquidación: ahí
/// `sobre` es la cuenta liquidada y `monto`, el porcentaje.
fn pedir_como(t: &T, quien: &Address, sobre: &Address, tipo: u32, monto: i128) {
    let pedido = blend::Request {
        request_type: tipo,
        address: sobre.clone(),
        amount: monto,
    };
    t.pool.submit(quien, quien, quien, &vec![&t.env, pedido]);
}

fn pasan(t: &T, dias: u64) {
    t.env.ledger().with_mut(|l| l.timestamp += dias * DIA);
}

/// Lo que hay en Blend siempre cubre las shares, y acá no queda plata suelta.
fn respaldado(t: &T) {
    let e = t.v.estado();
    assert!(e.respaldo >= e.shares, "{e:?}");
    // El respaldo que informa es el que el pool dice que tiene.
    let en_blend = t.pool.get_positions(&t.v.address).supply.get(0);
    assert_eq!(e.respaldo, en_blend.unwrap_or(0));
    assert_eq!(t.usdc.balance(&t.v.address), 0);
}

/// Lo central: nadie corre `accrue`. Pasa el tiempo y la posición sube.
#[test]
fn deposita_100_pasa_un_anio_y_cobra_el_interes_de_blend() {
    let t = setup();
    let shares = t.v.depositar(&t.ana, &(100 * USDC));
    let precio = t.v.precio_por_share();
    respaldado(&t);

    pasan(&t, 365);
    assert!(t.v.precio_por_share() > precio);
    let cobro = t.v.retirar(&t.ana, &shares);
    // Con la mitad del pool prestada, Blend rinde cerca de 1 % en el año.
    assert!(
        cobro > 100 * USDC + 9_000_000 && cobro < 101 * USDC,
        "{cobro}"
    );
    assert_eq!(t.usdc.balance(&t.ana), 19_900 * USDC + cobro);
    assert_eq!(t.v.estado().shares, 0);
    respaldado(&t);
}

#[test]
fn las_shares_son_los_btokens_del_pool() {
    let t = setup();
    pasan(&t, 200);
    let shares = t.v.depositar(&t.ana, &(100 * USDC));
    let p = t.pool.get_positions(&t.v.address);
    assert_eq!(p.supply.get(0), Some(shares));
    // Nunca como garantía ni con deuda: no hay nada que liquidar.
    assert!(p.collateral.is_empty() && p.liabilities.is_empty());
    assert!(shares < 100 * USDC);
    assert!(t.v.valor(&shares) >= 100 * USDC - 2 && t.v.valor(&shares) <= 100 * USDC);
}

#[test]
fn quien_entra_despues_no_se_lleva_el_rendimiento_anterior() {
    let t = setup();
    let ana = t.v.depositar(&t.ana, &(100 * USDC));
    pasan(&t, 180);
    let beto = t.v.depositar(&t.beto, &(100 * USDC));
    assert!(beto < ana);
    assert!(t.v.valor(&beto) <= 100 * USDC);
    assert!(t.v.valor(&ana) > 100 * USDC);
    respaldado(&t);
}

#[test]
fn mandar_tokens_por_fuera_no_mueve_el_precio() {
    let t = setup();
    t.v.depositar(&t.ana, &(100 * USDC));
    let antes = (t.v.precio_por_share(), t.v.estado());
    t.usdc.transfer(&t.beto, &t.v.address, &(1_000 * USDC));
    assert_eq!((t.v.precio_por_share(), t.v.estado()), antes);
}

/// El contrato inversor de la tarea, sin tocar una línea.
#[test]
fn el_inversor_de_la_tarea_funciona_con_este_vault() {
    let t = setup();
    let i = t.env.register(Inversor, (t.v.address.clone(),));
    let i = InversorClient::new(&t.env, &i);
    let shares = i.invertir(&t.ana, &(100 * USDC));
    pasan(&t, 365);
    let p = i.posicion(&t.ana);
    assert_eq!((p.shares, p.invertido), (shares, 100 * USDC));
    assert!(p.ganancia > 9_000_000, "{p:?}");
    assert_eq!(i.retirar(&t.ana, &shares), p.valor);
    respaldado(&t);
}

/// Y el puente de las garantías de alquiler, tampoco.
#[test]
fn el_puente_de_las_garantias_funciona_con_este_vault() {
    let t = setup();
    t.env.mock_all_auths_allowing_non_root_auth();
    let p = t
        .env
        .register(Puente, (t.v.address.clone(), t.beto.clone(), 2 * USDC));
    t.env.mock_all_auths();
    let p = PuenteClient::new(&t.env, &p);
    t.usdc.transfer(&t.ana, &p.address, &(1_000 * USDC));
    let cuotas = p.depositar(&t.ana, &(1_000 * USDC));
    pasan(&t, 365);
    assert!(p.retirar(&t.ana, &cuotas) > 1_008 * USDC);
    respaldado(&t);
}

#[test]
fn con_el_pool_congelado_no_se_deposita_pero_si_se_retira() {
    let t = setup();
    let shares = t.v.depositar(&t.ana, &(100 * USDC));
    t.pool.set_status(&4);
    assert_eq!(
        t.v.try_depositar(&t.beto, &(100 * USDC)),
        Err(Ok(Error::BlendRechazo))
    );
    assert_eq!(t.usdc.balance(&t.beto), 20_000 * USDC);
    assert!(t.v.retirar(&t.ana, &shares) >= 100 * USDC - 2);
}

/// El riesgo que no se puede sacar: si la plata está prestada, hay que esperar.
#[test]
fn si_blend_no_tiene_plata_libre_el_retiro_falla_y_no_se_pierde_nada() {
    let t = setup();
    let shares = t.v.depositar(&t.ana, &(10_000 * USDC));
    // El deudor pone otro token de garantía y saca casi todo lo que hay libre.
    let otro = t
        .env
        .register_stellar_asset_contract_v2(Address::generate(&t.env))
        .address();
    StellarAssetClient::new(&t.env, &otro).mint(&t.deudor, &(50_000 * USDC));
    t.pool.queue_set_reserve(&otro, &reserva());
    pasan(&t, 8);
    t.pool.set_reserve(&otro);
    pedir_al_pool(&t, &otro, 2, 50_000 * USDC);
    en_blend(&t, 4, 13_500 * USDC);
    assert_eq!(
        t.v.try_retirar(&t.ana, &shares),
        Err(Ok(Error::BlendRechazo))
    );
    assert_eq!(t.v.shares_de(&t.ana), shares);
    respaldado(&t);

    // Cuando devuelve, se cobra todo.
    en_blend(&t, 5, 13_000 * USDC);
    assert!(t.v.retirar(&t.ana, &shares) >= 10_000 * USDC - 2);
}

#[test]
fn montos_que_no_van() {
    let t = setup();
    for m in [0, -1] {
        assert_eq!(t.v.try_depositar(&t.ana, &m), Err(Ok(Error::MontoInvalido)));
        assert_eq!(t.v.try_retirar(&t.ana, &m), Err(Ok(Error::MontoInvalido)));
    }
    let shares = t.v.depositar(&t.ana, &(10 * USDC));
    assert_eq!(
        t.v.try_retirar(&t.ana, &(shares + 1)),
        Err(Ok(Error::SharesInsuficientes))
    );
    assert_eq!(
        t.v.try_retirar(&t.beto, &1),
        Err(Ok(Error::SharesInsuficientes))
    );
}

#[test]
fn nadie_retira_ni_deposita_por_otro() {
    let t = setup();
    let shares = t.v.depositar(&t.ana, &(100 * USDC));
    for (fn_name, n) in [("retirar", shares), ("depositar", USDC)] {
        t.env.mock_auths(&[MockAuth {
            address: &t.beto,
            invoke: &MockAuthInvoke {
                contract: &t.v.address,
                fn_name,
                args: (t.ana.clone(), n).into_val(&t.env),
                sub_invokes: &[],
            },
        }]);
        let r = if fn_name == "retirar" {
            t.v.try_retirar(&t.ana, &n).is_err()
        } else {
            t.v.try_depositar(&t.ana, &n).is_err()
        };
        assert!(r, "{fn_name}");
    }
    assert_eq!(t.v.shares_de(&t.ana), shares);
}

/// Lo que firma quien deposita: el depósito y una sola transferencia.
#[test]
fn depositar_solo_pide_firmar_una_transferencia() {
    let t = setup();
    let monto = 100 * USDC;
    t.env.mock_auths(&[MockAuth {
        address: &t.ana,
        invoke: &MockAuthInvoke {
            contract: &t.v.address,
            fn_name: "depositar",
            args: (t.ana.clone(), monto).into_val(&t.env),
            sub_invokes: &[MockAuthInvoke {
                contract: &t.usdc.address,
                fn_name: "transfer",
                args: (t.ana.clone(), t.v.address.clone(), monto).into_val(&t.env),
                sub_invokes: &[],
            }],
        },
    }]);
    assert!(t.v.depositar(&t.ana, &monto) > 0);
}

#[test]
#[should_panic]
fn no_se_despliega_con_un_token_que_el_pool_no_tiene() {
    let t = setup();
    let otro = t
        .env
        .register_stellar_asset_contract_v2(Address::generate(&t.env));
    t.env
        .register(VaultBlend, (t.pool.address.clone(), otro.address()));
}

proptest! {
    #![proptest_config(ProptestConfig { cases: 40, failure_persistence: None, ..ProptestConfig::default() })]

    /// Depósitos, retiros y tiempo en cualquier orden: el respaldo nunca queda
    /// corto, el precio nunca baja y al final todos cobran.
    #[test]
    fn el_respaldo_nunca_queda_corto(
        pasos in prop::collection::vec((0u8..3, any::<bool>(), 1i128..500 * USDC, 0u64..90), 1..14)
    ) {
        let t = setup();
        let mut precio = t.v.precio_por_share();
        for (que, es_ana, monto, dias) in pasos {
            let quien = if es_ana { &t.ana } else { &t.beto };
            match que {
                0 => { let _ = t.v.try_depositar(quien, &monto); }
                1 => {
                    let cuanto = monto.min(t.v.shares_de(quien));
                    let _ = t.v.try_retirar(quien, &cuanto);
                }
                _ => pasan(&t, dias),
            }
            respaldado(&t);
            let e = t.v.estado();
            prop_assert_eq!(e.shares, t.v.shares_de(&t.ana) + t.v.shares_de(&t.beto));
            prop_assert!(t.v.precio_por_share() >= precio);
            precio = t.v.precio_por_share();
        }
        for quien in [&t.ana, &t.beto] {
            let s = t.v.shares_de(quien);
            if t.v.valor(&s) > 0 {
                prop_assert_eq!(t.v.retirar(quien, &s), t.v.valor(&s));
            }
        }
        respaldado(&t);
    }
}

// ------------------------------------------------------ SEP-41 y SEP-56

/// Cada `preview` da justo lo que pasa, y el redondeo nunca es contra el vault.
#[test]
fn las_cuatro_operaciones_de_sep_56_dan_lo_que_dice_su_preview() {
    let t = setup();
    pasan(&t, 200);
    let monto = 100 * USDC + 7;
    let espera = t.v.preview_deposit(&monto);
    assert_eq!(t.v.deposit(&monto, &t.beto, &t.ana, &t.ana), espera);
    assert_eq!(
        (t.v.balance(&t.ana), t.v.balance(&t.beto)),
        (0, espera),
        "las shares son de quien recibe"
    );

    let antes = t.usdc.balance(&t.ana);
    let cuesta = t.v.preview_mint(&(33 * USDC + 1));
    assert_eq!(t.v.mint(&(33 * USDC + 1), &t.ana, &t.ana, &t.ana), cuesta);
    assert_eq!(t.v.balance(&t.ana), 33 * USDC + 1);
    assert_eq!(antes - t.usdc.balance(&t.ana), cuesta);
    assert_eq!(t.v.total_supply(), espera + 33 * USDC + 1);
    respaldado(&t);

    pasan(&t, 90);
    let antes = t.usdc.balance(&t.deudor);
    let quema = t.v.preview_withdraw(&(10 * USDC + 3));
    assert_eq!(
        t.v.withdraw(&(10 * USDC + 3), &t.deudor, &t.beto, &t.beto),
        quema
    );
    assert_eq!(t.usdc.balance(&t.deudor) - antes, 10 * USDC + 3);
    assert_eq!(t.v.balance(&t.beto), espera - quema);

    let queda = t.v.balance(&t.beto);
    let paga = t.v.preview_redeem(&queda);
    assert_eq!(t.v.redeem(&queda, &t.beto, &t.beto, &t.beto), paga);
    assert_eq!(t.v.balance(&t.beto), 0);
    respaldado(&t);

    // Para arriba lo que paga quien compra o quema, para abajo el resto.
    assert!(t.v.preview_mint(&7) >= t.v.convert_to_assets(&7));
    assert!(t.v.preview_withdraw(&7) >= t.v.convert_to_shares(&7));
    assert_eq!(t.v.query_asset(), t.usdc.address);
    assert_eq!(t.v.total_assets(), t.v.estado().activos);
}

/// Las dos caras son el mismo vault: lo que entra por una sale por la otra.
#[test]
fn las_shares_son_un_token_que_se_puede_pasar() {
    let t = setup();
    let shares = t.v.depositar(&t.ana, &(100 * USDC));
    assert_eq!((t.v.balance(&t.ana), t.v.decimals()), (shares, 7));
    t.v.transfer(&t.ana, MuxedAddress::from(t.beto.clone()), &shares);
    assert_eq!((t.v.balance(&t.ana), t.v.balance(&t.beto)), (0, shares));
    assert!(t.v.try_retirar(&t.ana, &1).is_err());
    assert!(t.v.retirar(&t.beto, &shares) >= 100 * USDC - 2);
    respaldado(&t);
}

#[test]
fn con_permiso_se_mueve_lo_de_otro_y_solo_hasta_ahi() {
    let t = setup();
    let shares = t.v.depositar(&t.ana, &(100 * USDC));
    let sin_permiso = Error::SinPermiso.into();
    assert_eq!(
        t.v.try_redeem(&1_000, &t.beto, &t.ana, &t.beto),
        Err(Ok(sin_permiso))
    );
    assert_eq!(
        t.v.try_transfer_from(&t.beto, &t.ana, &t.beto, &1),
        Err(Ok(sin_permiso))
    );

    let vence = t.env.ledger().sequence() + 100;
    t.v.approve(&t.ana, &t.beto, &(shares / 2), &vence);
    t.v.redeem(&(shares / 4), &t.beto, &t.ana, &t.beto);
    t.v.transfer_from(&t.beto, &t.ana, &t.beto, &1_000);
    assert_eq!(
        t.v.allowance(&t.ana, &t.beto),
        shares / 2 - shares / 4 - 1_000
    );
    assert_eq!(
        t.v.try_withdraw(&(60 * USDC), &t.beto, &t.ana, &t.beto),
        Err(Ok(sin_permiso))
    );
    // Vencido, no vale más. Y no se puede dar uno que ya nació vencido.
    t.env.ledger().with_mut(|l| l.sequence_number = vence + 1);
    assert_eq!(t.v.allowance(&t.ana, &t.beto), 0);
    assert_eq!(
        t.v.try_approve(&t.ana, &t.beto, &1, &vence),
        Err(Ok(Error::VencimientoInvalido.into()))
    );
    // Tampoco uno que dure más de lo que la red guarda un permiso.
    let hoy = t.env.ledger().sequence();
    let tope = t.env.storage().max_ttl();
    assert_eq!(
        t.v.try_approve(&t.ana, &t.beto, &1, &(hoy + tope + 1)),
        Err(Ok(Error::VencimientoInvalido.into()))
    );
    t.v.approve(&t.ana, &t.beto, &1, &(hoy + tope));
    assert_eq!(t.v.allowance(&t.ana, &t.beto), 1);
    respaldado(&t);
}

/// Depositar plata de otro pide su `approve` en el token.
#[test]
fn un_operador_deposita_solo_lo_que_le_aprobaron() {
    let t = setup();
    assert!(t.v.try_deposit(&USDC, &t.beto, &t.ana, &t.beto).is_err());
    let vence = t.env.ledger().sequence() + 100;
    t.usdc.approve(&t.ana, &t.beto, &USDC, &vence);
    let shares = t.v.deposit(&USDC, &t.beto, &t.ana, &t.beto);
    assert_eq!(t.v.balance(&t.beto), shares);
    assert!(t.v.try_deposit(&USDC, &t.beto, &t.ana, &t.beto).is_err());
}

/// Sin la firma de quien opera no se mueve nada, por ninguna de las puertas.
#[test]
fn sin_firma_no_se_mueve_nada() {
    let t = setup();
    let n = t.v.depositar(&t.ana, &(100 * USDC));
    let (a, b) = (&t.ana, &t.beto);
    t.env.set_auths(&[]);
    assert!(t.v.try_deposit(&USDC, b, a, a).is_err());
    assert!(t.v.try_mint(&USDC, b, a, a).is_err());
    assert!(t.v.try_withdraw(&USDC, b, a, a).is_err());
    assert!(t.v.try_redeem(&n, b, a, a).is_err());
    assert!(t
        .v
        .try_transfer(a, MuxedAddress::from(b.clone()), &n)
        .is_err());
    assert!(t.v.try_transfer_from(b, a, b, &n).is_err());
    assert!(t.v.try_approve(a, b, &n, &1_000).is_err());
    assert!(t.v.try_burn(a, &n).is_err());
    assert!(t.v.try_burn_from(b, a, &n).is_err());
    assert_eq!(t.v.balance(a), n);
}

/// Un monto negativo no puede sumarle shares a nadie.
#[test]
fn los_montos_negativos_no_van() {
    let t = setup();
    t.v.depositar(&t.ana, &(100 * USDC));
    let (a, b) = (&t.ana, &t.beto);
    let malo = Err(Ok(Error::MontoInvalido.into()));
    assert_eq!(
        t.v.try_transfer(a, MuxedAddress::from(b.clone()), &-1),
        malo
    );
    assert_eq!(t.v.try_transfer_from(b, a, b, &-1), malo);
    assert_eq!(t.v.try_burn(a, &-1), malo);
    assert_eq!(t.v.try_burn_from(b, a, &-1), malo);
    assert_eq!(t.v.try_approve(a, b, &-1, &1_000), malo);
    for n in [0, -1] {
        assert!(t.v.try_deposit(&n, a, a, a).is_err());
        assert!(t.v.try_mint(&n, a, a, a).is_err());
        assert!(t.v.try_withdraw(&n, a, a, a).is_err());
        assert!(t.v.try_redeem(&n, a, a, a).is_err());
    }
}

/// Quemar no cobra: lo que valían esas shares queda adentro y no es de nadie.
#[test]
fn quemar_no_paga_ni_le_saca_nada_a_los_demas() {
    let t = setup();
    let ana = t.v.depositar(&t.ana, &(100 * USDC));
    let beto = t.v.depositar(&t.beto, &(100 * USDC));
    let saldo = t.usdc.balance(&t.ana);
    t.v.burn(&t.ana, &ana);
    assert_eq!(t.usdc.balance(&t.ana), saldo);
    assert_eq!(t.v.total_supply(), beto);
    assert!(t.v.retirar(&t.beto, &beto) >= 100 * USDC - 2);
    respaldado(&t);
}

/// Los `max` dicen la verdad: ese monto entra o sale, y uno más no.
#[test]
fn los_maximos_siguen_el_estado_de_blend() {
    let t = setup();
    t.v.depositar(&t.ana, &(10_000 * USDC));
    assert!(t.v.max_deposit(&t.ana) > 1_000_000 * USDC);
    assert!(t.v.max_mint(&t.ana) > 1_000_000 * USDC);
    assert_eq!(t.v.max_redeem(&t.ana), t.v.balance(&t.ana));
    assert_eq!(t.v.max_withdraw(&t.beto), 0);

    // El deudor pone otro token de garantía y saca casi todo lo libre.
    let otro = t
        .env
        .register_stellar_asset_contract_v2(Address::generate(&t.env))
        .address();
    StellarAssetClient::new(&t.env, &otro).mint(&t.deudor, &(50_000 * USDC));
    t.pool.queue_set_reserve(&otro, &reserva());
    // Y al USDC se le pone un tope de 20.100.
    let mut tope = reserva();
    tope.supply_cap = 20_100 * USDC;
    t.pool.queue_set_reserve(&t.usdc.address, &tope);
    pasan(&t, 8);
    t.pool.set_reserve(&otro);
    t.pool.set_reserve(&t.usdc.address);

    let entra = t.v.max_deposit(&t.beto);
    assert!(entra > 90 * USDC && entra <= 100 * USDC, "{entra}");
    assert!(t
        .v
        .try_deposit(&(entra + 10), &t.beto, &t.beto, &t.beto)
        .is_err());
    t.v.deposit(&entra, &t.beto, &t.beto, &t.beto);

    pedir_al_pool(&t, &otro, 2, 50_000 * USDC);
    en_blend(&t, 4, 13_500 * USDC);
    let sale = t.v.max_withdraw(&t.ana);
    assert!(sale > 0 && sale < 2_000 * USDC, "{sale}");
    assert!(t
        .v
        .try_withdraw(&(sale + 10), &t.ana, &t.ana, &t.ana)
        .is_err());
    let shares = t.v.max_redeem(&t.ana);
    assert!(shares < t.v.balance(&t.ana));
    t.v.withdraw(&sale, &t.ana, &t.ana, &t.ana);
    respaldado(&t);

    t.pool.set_status(&4);
    assert_eq!((t.v.max_deposit(&t.ana), t.v.max_mint(&t.ana)), (0, 0));
}

proptest! {
    #![proptest_config(ProptestConfig { cases: 40, failure_persistence: None, ..ProptestConfig::default() })]

    /// Lo mismo que arriba, mezclando las dos caras y pasándose shares.
    #[test]
    fn mezclando_todo_el_respaldo_tampoco_queda_corto(
        pasos in prop::collection::vec((0u8..7, any::<bool>(), 1i128..500 * USDC, 0u64..90), 1..14)
    ) {
        let t = setup();
        let mut precio = t.v.precio_por_share();
        for (que, es_ana, n, dias) in pasos {
            let (a, b) = if es_ana { (&t.ana, &t.beto) } else { (&t.beto, &t.ana) };
            let hay = n.min(t.v.balance(a));
            match que {
                0 => { t.v.depositar(a, &n); }
                1 => { t.v.deposit(&n, b, a, a); }
                2 => { t.v.mint(&n, b, a, a); }
                3 => { let _ = t.v.try_withdraw(&t.v.convert_to_assets(&hay), b, a, a); }
                4 => { let _ = t.v.try_redeem(&hay, b, a, a); }
                5 => t.v.transfer(a, MuxedAddress::from(b.clone()), &hay),
                _ => pasan(&t, dias),
            }
            respaldado(&t);
            prop_assert_eq!(t.v.total_supply(), t.v.balance(&t.ana) + t.v.balance(&t.beto));
            prop_assert!(t.v.precio_por_share() >= precio);
            precio = t.v.precio_por_share();
        }
    }
}

// ------------------------------------------------------ Cuando Blend pierde

const SIN_NADA: Estado = Estado {
    activos: 0,
    shares: 0,
    respaldo: 0,
};

/// Suma al pool un segundo token, que sirve de garantía. Blend hace esperar 7
/// días para aceptarlo: el deudor devuelve antes y vuelve a tomar después, así
/// en esos días no corre interés. La share sigue valiendo 1 justo y los números
/// de estos tests salen exactos.
fn con_otro_token(t: &T) -> Address {
    let otro = t
        .env
        .register_stellar_asset_contract_v2(Address::generate(&t.env))
        .address();
    en_blend(t, 5, 5_000 * USDC);
    t.pool.queue_set_reserve(&otro, &reserva());
    pasan(t, 8);
    t.pool.set_reserve(&otro);
    en_blend(t, 4, 5_000 * USDC);
    assert_eq!(t.v.precio_por_share(), 10_000_000);
    otro
}

/// Una pérdida de verdad: la hace el código de Blend, no el test. Un moroso pone
/// el otro token de garantía y toma `deuda` USDC. Ese token pasa a valer casi
/// nada y lo liquidan tan tarde que quien liquida se queda la garantía sin pagar
/// la deuda. La deuda pasa al seguro del pool y el seguro, vacío, no la cubre:
/// Blend la reparte entre todos los que depositaron bajando `b_rate`.
fn queda_incobrable(t: &T, otro: &Address, deuda: i128) {
    let [moroso, liquidador] = core::array::from_fn(|_| Address::generate(&t.env));
    StellarAssetClient::new(&t.env, otro).mint(&moroso, &(50_000 * USDC));
    pedir_como(t, &moroso, otro, 2, 50_000 * USDC);
    pedir_como(t, &moroso, &t.usdc.address, 4, deuda);

    // El oráculo simulado: el otro token baja de 1 dólar a 0,001.
    let oraculo = t.pool.get_config().oracle;
    t.env.as_contract(&oraculo, || {
        t.env.storage().instance().set(otro, &10_000i128)
    });
    t.pool.new_auction(
        &0,
        &moroso,
        &vec![&t.env, t.usdc.address.clone()],
        &vec![&t.env, otro.clone()],
        &100,
    );
    // Pasados 400 ledgers, la subasta entrega toda la garantía a cambio de nada.
    t.env.ledger().with_mut(|l| l.sequence_number += 401);
    pedir_como(t, &liquidador, &moroso, 6, 100);
    let debe = |quien: &Address| t.pool.get_positions(quien).liabilities.get(0);
    assert_eq!((debe(&moroso), debe(&t.seguro)), (None, Some(deuda)));

    t.env.as_contract(&t.seguro, || {
        t.env.storage().instance().set(&simulados::VACIO, &true)
    });
    t.pool.bad_debt(&t.seguro);
    assert_eq!(debe(&t.seguro), None);
}

/// El otro riesgo que no se puede sacar: si Blend pierde, la share vale menos.
#[test]
fn si_blend_pierde_el_precio_baja_y_quien_retira_cobra_lo_que_vale_y_no_mas() {
    let t = setup();
    let otro = con_otro_token(&t);
    let shares = t.v.depositar(&t.ana, &(6_000 * USDC));
    assert_eq!((shares, t.v.valor(&shares)), (6_000 * USDC, 6_000 * USDC));

    // De los 16.000 que hay en el pool, 4.000 no vuelven: cada share vale 0,75.
    queda_incobrable(&t, &otro, 4_000 * USDC);
    assert_eq!(t.v.precio_por_share(), 7_500_000);
    assert_eq!(t.v.valor(&shares), 4_500 * USDC);
    assert_eq!(t.v.shares_de(&t.ana), shares);
    assert_eq!(
        t.v.estado(),
        Estado {
            activos: 4_500 * USDC,
            shares,
            respaldo: shares,
        }
    );
    assert_eq!(t.v.total_assets(), 4_500 * USDC);
    assert_eq!(t.v.preview_redeem(&shares), 4_500 * USDC);
    assert_eq!(t.v.max_withdraw(&t.ana), 4_500 * USDC);

    // Una unidad más de lo que vale ya no sale: no le alcanzan las shares.
    assert_eq!(
        t.v.try_withdraw(&(4_500 * USDC + 1), &t.ana, &t.ana, &t.ana),
        Err(Ok(Error::SharesInsuficientes.into()))
    );
    // Y una share sola vale menos que una unidad: no se quema a cambio de nada.
    assert_eq!(t.v.try_retirar(&t.ana, &1), Err(Ok(Error::MontoInvalido)));
    assert_eq!(t.v.shares_de(&t.ana), shares);

    let en_pool = t.usdc.balance(&t.pool.address);
    assert_eq!(t.v.retirar(&t.ana, &shares), 4_500 * USDC);
    assert_eq!(t.usdc.balance(&t.ana), 18_500 * USDC);
    assert_eq!(en_pool - t.usdc.balance(&t.pool.address), 4_500 * USDC);
    assert_eq!(t.v.estado(), SIN_NADA);
    respaldado(&t);
}

#[test]
fn dos_inversores_comparten_la_perdida_en_proporcion_y_el_ultimo_tambien_sale() {
    let t = setup();
    let otro = con_otro_token(&t);
    let ana = t.v.depositar(&t.ana, &(1_000 * USDC));
    let beto = t.v.depositar(&t.beto, &(2_000 * USDC));

    // De 13.000 se pierden 3.000: la share queda en 10/13, que no da justo.
    queda_incobrable(&t, &otro, 3_000 * USDC);
    assert_eq!(t.v.precio_por_share(), 7_692_307);
    // 769,2307692 y 1.538,4615384: Beto puso el doble y le queda el doble.
    let (vale_ana, vale_beto) = (7_692_307_692, 15_384_615_384);
    assert_eq!((t.v.valor(&ana), t.v.valor(&beto)), (vale_ana, vale_beto));
    let total = Estado {
        activos: vale_ana + vale_beto,
        shares: 3_000 * USDC,
        respaldo: 3_000 * USDC,
    };
    assert_eq!(t.v.estado(), total);

    // Sale Ana: a Beto no le cambia nada.
    let en_pool = t.usdc.balance(&t.pool.address);
    assert_eq!(t.v.retirar(&t.ana, &ana), vale_ana);
    assert_eq!(t.usdc.balance(&t.ana), 19_000 * USDC + vale_ana);
    assert_eq!(t.v.valor(&beto), vale_beto);
    assert_eq!(
        t.v.estado(),
        Estado {
            activos: vale_beto,
            shares: beto,
            respaldo: beto,
        }
    );

    // El último también sale, con lo suyo: ni se traba ni se lleva de más.
    assert_eq!(t.v.retirar(&t.beto, &beto), vale_beto);
    assert_eq!(t.usdc.balance(&t.beto), 18_000 * USDC + vale_beto);
    // Del pool salió justo lo que `estado` decía que había.
    assert_eq!(en_pool - t.usdc.balance(&t.pool.address), total.activos);
    assert_eq!(t.v.estado(), SIN_NADA);
    // Lo que tienen otros en el pool no se tocó.
    assert_eq!(
        t.pool.get_positions(&t.deudor).collateral.get(0),
        Some(10_000 * USDC)
    );
    respaldado(&t);
}

/// Pérdida y falta de plata libre a la vez: se espera, pero no se pierde más.
#[test]
fn si_tras_la_perdida_blend_no_puede_pagar_el_ultimo_espera_y_cobra_lo_que_vale() {
    let t = setup();
    let otro = con_otro_token(&t);
    let ana = t.v.depositar(&t.ana, &(6_000 * USDC));
    let beto = t.v.depositar(&t.beto, &(4_000 * USDC));

    // De 20.000 se pierden 12.000: cada share vale 0,40. En el pool quedan 3.000
    // sueltos; lo demás son los 5.000 que debe el deudor.
    queda_incobrable(&t, &otro, 12_000 * USDC);
    assert_eq!(t.v.precio_por_share(), 4_000_000);
    assert_eq!(t.usdc.balance(&t.pool.address), 3_000 * USDC);
    assert_eq!(
        (t.v.max_withdraw(&t.ana), t.v.max_withdraw(&t.beto)),
        (2_400 * USDC, 1_600 * USDC)
    );
    assert_eq!(t.v.retirar(&t.ana, &ana), 2_400 * USDC);

    // A Beto le tocan 1.600 y quedan 600: Blend no paga y a él no se le quema nada.
    let libre = t.v.max_withdraw(&t.beto);
    assert!(libre > 599 * USDC && libre < 600 * USDC, "{libre}");
    assert_eq!(
        t.v.try_retirar(&t.beto, &beto),
        Err(Ok(Error::BlendRechazo))
    );
    assert_eq!(
        t.v.try_redeem(&beto, &t.beto, &t.beto, &t.beto),
        Err(Ok(Error::BlendRechazo.into()))
    );
    assert_eq!(
        (t.v.shares_de(&t.beto), t.usdc.balance(&t.beto)),
        (beto, 16_000 * USDC)
    );
    assert_eq!(
        t.v.estado(),
        Estado {
            activos: 1_600 * USDC,
            shares: beto,
            respaldo: beto,
        }
    );

    // Lo que hay libre lo saca ya. El resto, cuando el deudor devuelve: en total
    // cobra sus 1.600, no los 4.000 que puso.
    let quemadas = t.v.withdraw(&libre, &t.beto, &t.beto, &t.beto);
    en_blend(&t, 5, 5_000 * USDC);
    let resto = t.v.retirar(&t.beto, &(beto - quemadas));
    assert_eq!(libre + resto, 1_600 * USDC);
    assert_eq!(t.usdc.balance(&t.beto), 17_600 * USDC);
    assert_eq!(t.v.estado(), SIN_NADA);
    respaldado(&t);
}

#[test]
fn quien_entra_despues_de_la_perdida_no_carga_con_ella() {
    let t = setup();
    let otro = con_otro_token(&t);
    let ana = t.v.depositar(&t.ana, &(6_000 * USDC));
    queda_incobrable(&t, &otro, 4_000 * USDC);

    // Con la share a 0,75, 3.000 compran 4.000 shares y siguen valiendo 3.000.
    assert_eq!(t.v.preview_deposit(&(3_000 * USDC)), 4_000 * USDC);
    let beto = t.v.depositar(&t.beto, &(3_000 * USDC));
    assert_eq!(beto, 4_000 * USDC);
    assert_eq!(
        (t.v.valor(&ana), t.v.valor(&beto)),
        (4_500 * USDC, 3_000 * USDC)
    );
    assert_eq!(
        t.v.estado(),
        Estado {
            activos: 7_500 * USDC,
            shares: 10_000 * USDC,
            respaldo: 10_000 * USDC,
        }
    );
    // Comprar shares justas también sale al precio de hoy, para arriba:
    // 100,0000003 cuestan 75,0000003. A Blend le entra un bToken más que las
    // shares que se dan: el redondeo queda de respaldo.
    assert_eq!(
        t.v.mint(&(100 * USDC + 3), &t.beto, &t.beto, &t.beto),
        75 * USDC + 3
    );
    assert_eq!(
        t.v.estado(),
        Estado {
            activos: 7_575 * USDC + 2,
            shares: 10_100 * USDC + 3,
            respaldo: 10_100 * USDC + 4,
        }
    );

    // Beto recupera lo que puso, menos una unidad de redondeo. La pérdida es de
    // quien estaba cuando pasó: Ana.
    assert_eq!(t.v.retirar(&t.beto, &(4_100 * USDC + 3)), 3_075 * USDC + 2);
    assert_eq!(t.usdc.balance(&t.beto), 20_000 * USDC - 1);
    assert_eq!(t.v.retirar(&t.ana, &ana), 4_500 * USDC);
    assert_eq!(t.usdc.balance(&t.ana), 18_500 * USDC);
    // No queda ninguna share; el bToken de redondeo sigue en el vault.
    assert_eq!(
        t.v.estado(),
        Estado {
            activos: 0,
            shares: 0,
            respaldo: 1,
        }
    );
    respaldado(&t);
}

/// El inversor de la tarea, sin tocar una línea, cuenta la pérdida como es.
#[test]
fn el_inversor_de_la_tarea_muestra_la_perdida_y_paga_lo_que_quedo() {
    let t = setup();
    let otro = con_otro_token(&t);
    let i = t.env.register(Inversor, (t.v.address.clone(),));
    let i = InversorClient::new(&t.env, &i);
    let shares = i.invertir(&t.ana, &(6_000 * USDC));
    queda_incobrable(&t, &otro, 4_000 * USDC);
    assert_eq!(
        i.posicion(&t.ana),
        Posicion {
            shares: 6_000 * USDC,
            precio: 7_500_000,
            invertido: 6_000 * USDC,
            valor: 4_500 * USDC,
            ganancia: -1_500 * USDC,
        }
    );

    // Retira la mitad: cobra la mitad de lo que quedó y sigue debajo de lo puesto.
    assert_eq!(i.retirar(&t.ana, &(shares / 2)), 2_250 * USDC);
    let p = i.posicion(&t.ana);
    assert_eq!(
        (p.invertido, p.valor, p.ganancia),
        (3_000 * USDC, 2_250 * USDC, -750 * USDC)
    );
    assert_eq!(i.retirar(&t.ana, &(shares / 2)), 2_250 * USDC);
    assert_eq!(t.usdc.balance(&t.ana), 18_500 * USDC);
    assert_eq!(t.v.estado(), SIN_NADA);
    respaldado(&t);
}
