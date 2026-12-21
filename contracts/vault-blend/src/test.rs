//! Los tests corren contra el contrato real del pool de Blend v2 (el mismo wasm
//! que está en Testnet). Solo se simulan el oráculo de precios y el seguro del
//! pool (backstop), que acá no hacen nada.

use super::*;
use depovuelve_inversor::{Inversor, InversorClient};
use depovuelve_puente::{Puente, PuenteClient};
use proptest::prelude::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger, MockAuth, MockAuthInvoke},
    token::StellarAssetClient,
    String,
};

// Las funciones del pool llegan a 9 argumentos: así las publica Blend.
#[allow(clippy::too_many_arguments)]
mod blend {
    soroban_sdk::contractimport!(file = "pruebas/blend_pool.wasm");
}

mod simulados {
    use soroban_sdk::{contract, contractimpl, contracttype, Address, Env, Symbol};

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
    /// Todo vale 1 dólar.
    #[contract]
    pub struct Oraculo;
    #[contractimpl]
    impl Oraculo {
        pub fn decimals(_env: Env) -> u32 {
            7
        }
        pub fn lastprice(env: Env, _asset: Activo) -> Option<PriceData> {
            Some(PriceData {
                price: 10_000_000,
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
    /// Un seguro con fondos de sobra, para que el pool quede activo.
    #[contract]
    pub struct Seguro;
    #[contractimpl]
    impl Seguro {
        pub fn pool_data(_env: Env, _pool: Address) -> PoolBackstopData {
            let mucho = 1_000_000 * 10_000_000;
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
            seguro,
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
    let pedido = blend::Request {
        request_type: tipo,
        address: token.clone(),
        amount: monto,
    };
    t.pool
        .submit(&t.deudor, &t.deudor, &t.deudor, &vec![&t.env, pedido]);
}

fn pasan(t: &T, dias: u64) {
    t.env.ledger().with_mut(|l| l.timestamp += dias * DIA);
}

/// Lo que hay en Blend siempre cubre las shares, y acá no queda plata suelta.
fn respaldado(t: &T) {
    let e = t.v.estado();
    assert!(e.respaldo >= e.shares, "{e:?}");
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
