#![cfg(test)]

use super::*;
use soroban_sdk::{
    testutils::{Address as _, MockAuth, MockAuthInvoke},
    token::StellarAssetClient,
    IntoVal,
};

const USDC: i128 = 10_000_000;

struct T<'a> {
    env: Env,
    v: VaultClient<'a>,
    usdc: TokenClient<'a>,
    admin: Address,
    ana: Address,
    beto: Address,
}

fn setup<'a>() -> T<'a> {
    let env = Env::default();
    env.mock_all_auths();
    let sac = env.register_stellar_asset_contract_v2(Address::generate(&env));
    let [admin, ana, beto] = core::array::from_fn(|_| Address::generate(&env));
    for c in [&admin, &ana, &beto] {
        StellarAssetClient::new(&env, &sac.address()).mint(c, &(10_000 * USDC));
    }
    let id = env.register(Vault, (admin.clone(), sac.address()));
    T {
        v: VaultClient::new(&env, &id),
        usdc: TokenClient::new(&env, &sac.address()),
        env,
        admin,
        ana,
        beto,
    }
}

/// La plata del contrato siempre cubre lo que dicen sus cuentas.
fn solvente(t: &T) {
    assert!(t.usdc.balance(&t.v.address) >= t.v.estado().activos);
}

/// El ejemplo de la consigna, número por número.
#[test]
fn deposita_100_y_con_accrue_5_vale_105() {
    let t = setup();
    assert_eq!(t.v.precio_por_share(), ESCALA);
    assert_eq!(t.v.depositar(&t.ana, &(100 * USDC)), 100 * USDC);
    assert_eq!(t.v.shares_de(&t.ana), 100 * USDC);
    assert_eq!(t.v.precio_por_share(), ESCALA);

    assert_eq!(t.v.accrue(&5), 10_500_000);
    assert_eq!(t.v.precio_por_share(), 10_500_000);
    assert_eq!(t.v.shares_de(&t.ana), 100 * USDC);
    assert_eq!(t.v.valor(&(100 * USDC)), 105 * USDC);
    solvente(&t);

    // Y los 105 se pueden cobrar de verdad.
    assert_eq!(t.v.retirar(&t.ana, &(100 * USDC)), 105 * USDC);
    assert_eq!(t.usdc.balance(&t.ana), 10_005 * USDC);
    assert_eq!(t.usdc.balance(&t.v.address), 0);
}

#[test]
fn quien_entra_despues_no_se_lleva_el_rendimiento_anterior() {
    let t = setup();
    t.v.depositar(&t.ana, &(100 * USDC));
    t.v.accrue(&10);
    let shares = t.v.depositar(&t.beto, &(110 * USDC));
    assert_eq!(shares, 100 * USDC);
    assert_eq!(t.v.precio_por_share(), 11_000_000);
    t.v.accrue(&10);
    assert_eq!(t.v.valor(&t.v.shares_de(&t.ana)), 121 * USDC);
    assert_eq!(t.v.valor(&t.v.shares_de(&t.beto)), 121 * USDC);
    solvente(&t);
}

#[test]
fn retirar_una_parte_no_cambia_el_precio() {
    let t = setup();
    t.v.depositar(&t.ana, &(100 * USDC));
    t.v.accrue(&5);
    assert_eq!(t.v.retirar(&t.ana, &(40 * USDC)), 42 * USDC);
    assert_eq!(t.v.precio_por_share(), 10_500_000);
    assert_eq!(t.v.shares_de(&t.ana), 60 * USDC);
    solvente(&t);
}

#[test]
fn el_redondeo_nunca_deja_al_vault_sin_plata() {
    let t = setup();
    t.v.depositar(&t.ana, &(7 * USDC + 3));
    for p in [3, 7, 11, 1] {
        t.v.accrue(&p);
        t.v.depositar(&t.beto, &(3 * USDC + 1));
        t.v.retirar(&t.beto, &(t.v.shares_de(&t.beto) / 3));
        solvente(&t);
    }
    t.v.retirar(&t.beto, &t.v.shares_de(&t.beto));
    t.v.retirar(&t.ana, &t.v.shares_de(&t.ana));
    assert_eq!(t.v.estado(), Estado::default());
    assert_eq!(t.usdc.balance(&t.v.address), 0);
}

#[test]
fn mandar_tokens_por_fuera_no_mueve_el_precio() {
    let t = setup();
    t.v.depositar(&t.ana, &USDC);
    t.usdc.transfer(&t.ana, &t.v.address, &(1_000 * USDC));
    assert_eq!(t.v.precio_por_share(), ESCALA);
    assert_eq!(t.v.depositar(&t.beto, &(50 * USDC)), 50 * USDC);
}

/// Hallazgo de la auditoría: con 1 sola unidad en circulación, depositar y
/// retirar en ronda multiplicaba el precio y el siguiente perdía plata.
#[test]
fn nadie_infla_el_precio_con_restos_de_shares() {
    let t = setup();
    t.v.depositar(&t.ana, &(2 * USDC));
    t.v.accrue(&5);
    // No se puede dejar un resto…
    assert_eq!(
        t.v.try_retirar(&t.ana, &(2 * USDC - 1)),
        Err(Ok(Error::MenosDelMinimo))
    );
    // …ni entrar con uno.
    assert_eq!(
        t.v.try_depositar(&t.beto, &100),
        Err(Ok(Error::MenosDelMinimo))
    );
    // Aun con el mínimo en circulación, repetir la ronda no mueve el precio.
    t.v.retirar(&t.ana, &USDC);
    t.env.cost_estimate().budget().reset_unlimited();
    // `-1` es lo que más pierde quien deposita, y por eso lo que más infla.
    for resto in [1, -1] {
        for _ in 0..100 {
            let p = t.v.valor(&1);
            t.v.depositar(&t.ana, &(2 * p + resto));
            let sobran = t.v.shares_de(&t.ana) - USDC;
            if sobran > 0 {
                t.v.retirar(&t.ana, &sobran);
            }
        }
    }
    assert!(t.v.precio_por_share() - 10_500_000 < 1_000);
    let shares = t.v.depositar(&t.beto, &(3_000 * USDC));
    assert!(3_000 * USDC - t.v.valor(&shares) <= 2);
    solvente(&t);
}

#[test]
fn los_restos_de_uno_no_traban_el_retiro_de_otro() {
    let t = setup();
    t.v.depositar(&t.ana, &USDC);
    t.v.depositar(&t.beto, &(50 * USDC));
    assert_eq!(t.v.retirar(&t.beto, &(50 * USDC)), 50 * USDC);
    assert_eq!(t.v.retirar(&t.ana, &USDC), USDC);
}

#[test]
fn rechaza_montos_shares_y_porcentajes_invalidos() {
    let t = setup();
    assert_eq!(t.v.try_accrue(&5), Err(Ok(Error::SinDepositos)));
    for m in [0, -1] {
        assert_eq!(t.v.try_depositar(&t.ana, &m), Err(Ok(Error::MontoInvalido)));
        assert_eq!(t.v.try_retirar(&t.ana, &m), Err(Ok(Error::MontoInvalido)));
    }
    t.v.depositar(&t.ana, &(100 * USDC));
    assert_eq!(
        t.v.try_retirar(&t.ana, &(100 * USDC + 1)),
        Err(Ok(Error::SharesInsuficientes))
    );
    assert_eq!(
        t.v.try_retirar(&t.beto, &1),
        Err(Ok(Error::SharesInsuficientes))
    );
    for p in [0, 101] {
        assert_eq!(t.v.try_accrue(&p), Err(Ok(Error::PorcentajeInvalido)));
    }
}

/// Con la firma real de cada uno: la de un intruso no alcanza, la del admin sí.
#[test]
fn solo_el_admin_puede_llamar_a_accrue() {
    let t = setup();
    t.v.depositar(&t.ana, &(100 * USDC));
    let con_firma_de = |quien: &Address| {
        t.v.mock_auths(&[MockAuth {
            address: quien,
            invoke: &MockAuthInvoke {
                contract: &t.v.address,
                fn_name: "accrue",
                args: (5u32,).into_val(&t.env),
                sub_invokes: &[MockAuthInvoke {
                    contract: &t.usdc.address,
                    fn_name: "transfer",
                    args: (quien.clone(), t.v.address.clone(), 5 * USDC).into_val(&t.env),
                    sub_invokes: &[],
                }],
            },
        }])
        .try_accrue(&5)
    };
    assert!(con_firma_de(&t.beto).is_err());
    // Aunque el admin haya autorizado la transferencia, sin su firma para
    // `accrue` no alcanza.
    let solo_la_transferencia =
        t.v.mock_auths(&[MockAuth {
            address: &t.admin,
            invoke: &MockAuthInvoke {
                contract: &t.usdc.address,
                fn_name: "transfer",
                args: (t.admin.clone(), t.v.address.clone(), 5 * USDC).into_val(&t.env),
                sub_invokes: &[],
            },
        }])
        .try_accrue(&5);
    assert!(solo_la_transferencia.is_err());
    assert_eq!(t.v.precio_por_share(), ESCALA);
    assert_eq!(con_firma_de(&t.admin), Ok(Ok(10_500_000)));
}

#[test]
fn nadie_retira_las_shares_de_otro() {
    let t = setup();
    t.v.depositar(&t.ana, &(100 * USDC));
    let r =
        t.v.mock_auths(&[MockAuth {
            address: &t.beto,
            invoke: &MockAuthInvoke {
                contract: &t.v.address,
                fn_name: "retirar",
                args: (t.ana.clone(), 100 * USDC).into_val(&t.env),
                sub_invokes: &[],
            },
        }])
        .try_retirar(&t.ana, &(100 * USDC));
    assert!(r.is_err());
    assert_eq!(t.v.shares_de(&t.ana), 100 * USDC);
}
