#![cfg(test)]

use super::*;
use depovuelve_vault::{Vault as VaultReal, VaultClient as VaultRealClient};
use soroban_sdk::{
    testutils::{
        storage::{Instance as _, Persistent as _},
        Address as _, Ledger, MockAuth, MockAuthInvoke,
    },
    token::StellarAssetClient,
};

const USDC: i128 = 10_000_000;
/// Un día en ledgers de ~5 s.
const DIA_EN_LEDGERS: u32 = 17_280;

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

/// Los ledgers que le quedan a la entrada de una cuenta antes de archivarse.
fn vida_de_la_cuenta(t: &T, de: &Address) -> u32 {
    let key = DataKey::Cuenta(de.clone());
    t.env
        .as_contract(&t.i.address, || t.env.storage().persistent().get_ttl(&key))
}

/// Lo mismo para la instancia, donde están el vault y el token.
fn vida_de_la_instancia(t: &T) -> u32 {
    t.env
        .as_contract(&t.i.address, || t.env.storage().instance().get_ttl())
}

fn tiene_entrada(t: &T, de: &Address) -> bool {
    let key = DataKey::Cuenta(de.clone());
    t.env
        .as_contract(&t.i.address, || t.env.storage().persistent().has(&key))
}

fn pasan(t: &T, ledgers: u32) {
    t.env.ledger().with_mut(|l| l.sequence_number += ledgers);
}

#[test]
fn invertir_renueva_la_cuenta_y_la_instancia_solo_si_quedan_menos_de_30_dias() {
    let t = setup();
    let max = t.env.storage().max_ttl();
    // Recién desplegado y sin usar, la instancia ya vive el máximo.
    assert_eq!(vida_de_la_instancia(&t), max);
    t.i.invertir(&t.ana, &(100 * USDC));
    t.i.invertir(&t.beto, &(100 * USDC));
    assert_eq!(vida_de_la_cuenta(&t, &t.ana), max);

    // Con 31 días por delante no hace falta: no se paga una renovación de más.
    pasan(&t, max - 31 * DIA_EN_LEDGERS);
    t.i.invertir(&t.ana, &USDC);
    assert_eq!(vida_de_la_cuenta(&t, &t.ana), 31 * DIA_EN_LEDGERS);
    assert_eq!(vida_de_la_instancia(&t), 31 * DIA_EN_LEDGERS);

    // Con 29, la cuenta y la instancia vuelven al máximo.
    pasan(&t, 2 * DIA_EN_LEDGERS);
    t.i.invertir(&t.ana, &USDC);
    assert_eq!(vida_de_la_cuenta(&t, &t.ana), max);
    assert_eq!(vida_de_la_instancia(&t), max);
    // Beto no hizo nada: su cuenta sigue como estaba.
    assert_eq!(vida_de_la_cuenta(&t, &t.beto), 29 * DIA_EN_LEDGERS);
}

#[test]
fn retirar_todo_borra_la_cuenta_y_retirar_una_parte_la_renueva() {
    let t = setup();
    let max = t.env.storage().max_ttl();
    t.i.invertir(&t.ana, &(100 * USDC));
    t.i.invertir(&t.beto, &(100 * USDC));
    pasan(&t, max - 29 * DIA_EN_LEDGERS);

    // Ana se lleva todo: no queda una entrada en cero pagando alquiler.
    assert_eq!(t.i.retirar(&t.ana, &(100 * USDC)), 100 * USDC);
    assert!(!tiene_entrada(&t, &t.ana));
    assert_eq!(t.i.posicion(&t.ana).shares, 0);
    // Aunque no quedó cuenta que renovar, la instancia se renueva igual.
    assert_eq!(vida_de_la_instancia(&t), max);

    // Beto retira una parte: su cuenta sigue ahí, renovada.
    assert_eq!(vida_de_la_cuenta(&t, &t.beto), 29 * DIA_EN_LEDGERS);
    t.i.retirar(&t.beto, &(40 * USDC));
    assert_eq!(vida_de_la_cuenta(&t, &t.beto), max);
    assert_eq!(t.i.posicion(&t.beto).shares, 60 * USDC);

    // Ana vuelve a invertir y arranca de cero, con una entrada nueva.
    t.i.invertir(&t.ana, &(10 * USDC));
    assert_eq!(t.i.posicion(&t.ana).invertido, 10 * USDC);
    assert_eq!(vida_de_la_cuenta(&t, &t.ana), max);
}

/// Quien invierte y se olvida no pierde nada: una sola inversión alcanza para
/// todo el plazo máximo, y al final todavía retira con su ganancia.
#[test]
fn una_cuenta_que_nadie_toca_conserva_su_posicion_hasta_el_ultimo_ledger() {
    let t = setup();
    t.i.invertir(&t.ana, &(100 * USDC));
    t.v.accrue(&5);
    let antes = t.i.posicion(&t.ana);

    pasan(&t, t.env.storage().max_ttl() - 1);
    assert_eq!(vida_de_la_cuenta(&t, &t.ana), 1);
    assert_eq!(vida_de_la_instancia(&t), 1);
    assert_eq!(t.i.posicion(&t.ana), antes);
    assert_eq!(t.i.retirar(&t.ana, &(100 * USDC)), 105 * USDC);
    assert_eq!(t.usdc.balance(&t.ana), 1_005 * USDC);
}
