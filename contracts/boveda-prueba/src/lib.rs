//! Bóveda de prueba para el rendimiento.
//!
//! Imita la interfaz que el contrato de garantías espera de una estrategia de
//! rendimiento (en mainnet, un adaptador a Blend). Solo sirve para tests: su
//! admin puede sumar interés (`rendir`) o simular una pérdida (`perder`).
//!
//! Quien deposita primero transfiere el token a la bóveda y después llama a
//! `depositar`, que le asigna cuotas. Al retirar, cada cuota vale
//! activos / cuotas totales.

#![no_std]

use soroban_sdk::{contract, contractimpl, contracttype, token, Address, Env};

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Token,
    Admin,
    Activos,
    Cuotas,
    CuotasDe(Address),
}

#[contract]
pub struct BovedaPrueba;

#[contractimpl]
impl BovedaPrueba {
    pub fn __constructor(env: Env, token: Address, admin: Address) {
        env.storage().instance().set(&DataKey::Token, &token);
        env.storage().instance().set(&DataKey::Admin, &admin);
    }

    /// Asigna cuotas por `monto`, que `de` ya transfirió a la bóveda.
    pub fn depositar(env: Env, de: Address, monto: i128) -> i128 {
        de.require_auth();
        let activos = leer(&env, &DataKey::Activos);
        let cuotas_tot = leer(&env, &DataKey::Cuotas);
        let cuotas = if cuotas_tot == 0 || activos == 0 {
            monto
        } else {
            monto * cuotas_tot / activos
        };
        escribir(&env, &DataKey::Activos, activos + monto);
        escribir(&env, &DataKey::Cuotas, cuotas_tot + cuotas);
        let key = DataKey::CuotasDe(de);
        escribir(&env, &key, leer(&env, &key) + cuotas);
        cuotas
    }

    /// Quema `cuotas` de `a` y le transfiere lo que valen. Devuelve el monto.
    pub fn retirar(env: Env, a: Address, cuotas: i128) -> i128 {
        a.require_auth();
        let key = DataKey::CuotasDe(a.clone());
        let propias = leer(&env, &key);
        assert!(cuotas > 0 && cuotas <= propias, "cuotas invalidas");
        let monto = Self::valor(env.clone(), cuotas);
        escribir(&env, &key, propias - cuotas);
        escribir(
            &env,
            &DataKey::Cuotas,
            leer(&env, &DataKey::Cuotas) - cuotas,
        );
        escribir(
            &env,
            &DataKey::Activos,
            leer(&env, &DataKey::Activos) - monto,
        );
        token::TokenClient::new(&env, &token_de(&env)).transfer(
            &env.current_contract_address(),
            &a,
            &monto,
        );
        monto
    }

    /// Cuánto valen hoy `cuotas`.
    pub fn valor(env: Env, cuotas: i128) -> i128 {
        let cuotas_tot = leer(&env, &DataKey::Cuotas);
        if cuotas_tot == 0 {
            return 0;
        }
        cuotas * leer(&env, &DataKey::Activos) / cuotas_tot
    }

    /// Solo tests: el admin suma interés.
    pub fn rendir(env: Env, monto: i128) {
        let admin = admin_de(&env);
        admin.require_auth();
        token::TokenClient::new(&env, &token_de(&env)).transfer(
            &admin,
            env.current_contract_address(),
            &monto,
        );
        escribir(
            &env,
            &DataKey::Activos,
            leer(&env, &DataKey::Activos) + monto,
        );
    }

    /// Solo tests: el admin simula una pérdida.
    pub fn perder(env: Env, monto: i128) {
        let admin = admin_de(&env);
        admin.require_auth();
        token::TokenClient::new(&env, &token_de(&env)).transfer(
            &env.current_contract_address(),
            &admin,
            &monto,
        );
        escribir(
            &env,
            &DataKey::Activos,
            leer(&env, &DataKey::Activos) - monto,
        );
    }
}

fn leer(env: &Env, k: &DataKey) -> i128 {
    match k {
        DataKey::CuotasDe(_) => env.storage().persistent().get(k).unwrap_or(0),
        _ => env.storage().instance().get(k).unwrap_or(0),
    }
}

fn escribir(env: &Env, k: &DataKey, v: i128) {
    match k {
        DataKey::CuotasDe(_) => env.storage().persistent().set(k, &v),
        _ => env.storage().instance().set(k, &v),
    }
}

fn token_de(env: &Env) -> Address {
    env.storage().instance().get(&DataKey::Token).unwrap()
}

fn admin_de(env: &Env) -> Address {
    env.storage().instance().get(&DataKey::Admin).unwrap()
}
