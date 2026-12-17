#![cfg(test)]

use super::*;
use depovuelve_vault::{Vault as VaultReal, VaultClient as VaultRealClient};
use soroban_sdk::{
    testutils::{Address as _, MockAuth, MockAuthInvoke},
    token::StellarAssetClient,
};

const USDC: i128 = 10_000_000;

/// Un vault que dice que no a todo, o que se corta.
mod vault_roto {
    use super::{Address, Env, VaultError};
    use soroban_sdk::{contract, contractimpl, contracttype};

    #[contracttype]
    #[derive(Clone, Copy, PartialEq)]
    pub enum Falla {
        Rechaza,
        SeCorta,
    }

    #[contract]
    pub struct VaultRoto;

    #[contractimpl]
    impl VaultRoto {
        pub fn __constructor(env: Env, token: Address, falla: Falla) {
            env.storage().instance().set(&0u32, &token);
            env.storage().instance().set(&1u32, &falla);
        }
        pub fn token(env: Env) -> Address {
            env.storage().instance().get(&0u32).unwrap()
        }
        pub fn depositar(env: Env, _de: Address, _monto: i128) -> Result<i128, VaultError> {
            let falla: Falla = env.storage().instance().get(&1u32).unwrap();
            if falla == Falla::SeCorta {
                panic!("vault cortado");
            }
            Err(VaultError::MontoInvalido)
        }
        pub fn precio_por_share(_env: Env) -> i128 {
            panic!("vault cortado")
        }
    }
}
use vault_roto::{Falla, VaultRoto};

struct T<'a> {
    env: Env,
    i: InversorClient<'a>,
    v: VaultRealClient<'a>,
    usdc: TokenClient<'a>,
    ana: Address,
    beto: Address,
}

fn setup<'a>() -> T<'a> {
    let env = Env::default();
    env.mock_all_auths();
    let sac = env.register_stellar_asset_contract_v2(Address::generate(&env));
    let [admin, ana, beto] = core::array::from_fn(|_| Address::generate(&env));
    for c in [&admin, &ana, &beto] {
        StellarAssetClient::new(&env, &sac.address()).mint(c, &(1_000 * USDC));
    }
    let v = env.register(VaultReal, (admin, sac.address()));
    let i = env.register(Inversor, (v.clone(),));
    T {
        i: InversorClient::new(&env, &i),
        v: VaultRealClient::new(&env, &v),
        usdc: TokenClient::new(&env, &sac.address()),
        env,
        ana,
        beto,
    }
}

/// El test que pide la consigna: invertir, correr accrue y ver subir la posición.
#[test]
fn invierte_corre_accrue_y_la_posicion_sube() {
    let t = setup();
    assert_eq!(t.i.invertir(&t.ana, &(100 * USDC)), 100 * USDC);
    let antes = t.i.posicion(&t.ana);
    assert_eq!(antes.precio, 10_000_000);
    assert_eq!(antes.valor, 100 * USDC);
    assert_eq!(antes.ganancia, 0);

    t.v.accrue(&5);

    assert_eq!(
        t.i.posicion(&t.ana),
        Posicion {
            shares: 100 * USDC,
            precio: 10_500_000,
            invertido: 100 * USDC,
            valor: 105 * USDC,
            ganancia: 5 * USDC,
        }
    );
    assert_eq!(t.i.retirar(&t.ana, &(100 * USDC)), 105 * USDC);
    assert_eq!(t.usdc.balance(&t.ana), 1_005 * USDC);
    assert_eq!(t.usdc.balance(&t.i.address), 0);
}

/// El otro test que pide la consigna: algo falla, y la plata vuelve a su lugar.
#[test]
fn si_el_vault_falla_la_plata_no_se_mueve() {
    let t = setup();
    for (falla, error) in [
        (Falla::Rechaza, Error::VaultRechazo),
        (Falla::SeCorta, Error::VaultNoResponde),
    ] {
        let roto = t.env.register(VaultRoto, (t.usdc.address.clone(), falla));
        let i = InversorClient::new(&t.env, &t.env.register(Inversor, (roto,)));
        assert_eq!(i.try_invertir(&t.ana, &(100 * USDC)), Err(Ok(error)));
        assert_eq!(t.usdc.balance(&t.ana), 1_000 * USDC);
        assert_eq!(t.usdc.balance(&i.address), 0);
        assert_eq!(i.try_posicion(&t.ana), Err(Ok(Error::VaultNoResponde)));
    }
}

#[test]
fn cada_uno_tiene_su_posicion() {
    let t = setup();
    t.i.invertir(&t.ana, &(100 * USDC));
    t.v.accrue(&10);
    t.i.invertir(&t.beto, &(220 * USDC));
    t.v.accrue(&10);
    assert_eq!(t.i.posicion(&t.ana).ganancia, 21 * USDC);
    assert_eq!(t.i.posicion(&t.beto).ganancia, 22 * USDC);
    // Beto no puede retirar más shares que las suyas, aunque el inversor tenga más.
    assert_eq!(
        t.i.try_retirar(&t.beto, &(201 * USDC)),
        Err(Ok(Error::SharesInsuficientes))
    );
}

#[test]
fn retirar_la_mitad_descuenta_la_mitad_de_lo_invertido() {
    let t = setup();
    t.i.invertir(&t.ana, &(100 * USDC));
    t.v.accrue(&10);
    assert_eq!(t.i.retirar(&t.ana, &(50 * USDC)), 55 * USDC);
    let p = t.i.posicion(&t.ana);
    assert_eq!(
        (p.invertido, p.valor, p.ganancia),
        (50 * USDC, 55 * USDC, 5 * USDC)
    );
}

/// Para el vault, Ana y Beto son una sola cuenta: el mínimo tiene que valer por
/// persona, o los restos de una dejarían encerrada la plata del otro.
#[test]
fn los_restos_de_uno_no_traban_el_retiro_de_otro() {
    let t = setup();
    t.i.invertir(&t.beto, &(50 * USDC));
    assert_eq!(
        t.i.try_invertir(&t.ana, &100),
        Err(Ok(Error::MenosDelMinimo))
    );
    t.i.invertir(&t.ana, &(2 * USDC));
    assert_eq!(
        t.i.try_retirar(&t.ana, &(2 * USDC - 1)),
        Err(Ok(Error::MenosDelMinimo))
    );
    t.i.retirar(&t.ana, &USDC);
    assert_eq!(t.i.retirar(&t.beto, &(50 * USDC)), 50 * USDC);
    assert_eq!(t.i.retirar(&t.ana, &USDC), USDC);
}

#[test]
fn rechaza_montos_invalidos() {
    let t = setup();
    for m in [0, -1] {
        assert_eq!(t.i.try_invertir(&t.ana, &m), Err(Ok(Error::MontoInvalido)));
        assert_eq!(t.i.try_retirar(&t.ana, &m), Err(Ok(Error::MontoInvalido)));
    }
}

/// Solo con la firma de Ana, sin `mock_all_auths`: prueba que el permiso que el
/// inversor le da al vault alcanza, y que la firma de otro no sirve.
#[test]
fn alcanza_con_la_firma_de_quien_invierte_y_no_sirve_la_de_otro() {
    let t = setup();
    let con_firma_de = |quien: &Address| {
        t.i.mock_auths(&[MockAuth {
            address: quien,
            invoke: &MockAuthInvoke {
                contract: &t.i.address,
                fn_name: "invertir",
                args: (t.ana.clone(), 100 * USDC).into_val(&t.env),
                sub_invokes: &[MockAuthInvoke {
                    contract: &t.usdc.address,
                    fn_name: "transfer",
                    args: (t.ana.clone(), t.i.address.clone(), 100 * USDC).into_val(&t.env),
                    sub_invokes: &[],
                }],
            },
        }])
        .try_invertir(&t.ana, &(100 * USDC))
    };
    assert!(con_firma_de(&t.beto).is_err());
    assert_eq!(t.usdc.balance(&t.ana), 1_000 * USDC);
    assert_eq!(con_firma_de(&t.ana), Ok(Ok(100 * USDC)));
}
