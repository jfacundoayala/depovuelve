//! Bóveda de prueba para el rendimiento.
//!
//! Imita la interfaz que el contrato de garantías espera de una estrategia de
//! rendimiento (en mainnet, un adaptador a Blend). Solo sirve para tests: su
//! admin puede sumar interés (`rendir`) o simular una pérdida (`perder`).
//!
//! Quien deposita primero transfiere el token a la bóveda y después llama a
//! `depositar`, que le asigna cuotas solo si el token llegó de verdad: el saldo
//! de la bóveda tiene que pasar lo registrado en al menos el monto. Al retirar,
//! cada cuota vale activos / cuotas totales.

#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, token,
    Address, Env,
};

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Token,
    Admin,
    Activos,
    Cuotas,
    CuotasDe(Address),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    MontoInvalido = 1,
    /// Se pidieron cuotas por un monto que no llegó a la bóveda.
    DepositoSinFondos = 2,
    /// Cero cuotas o más de las que tiene la cuenta.
    CuotasInvalidas = 3,
    /// Falta la configuración. No pasa nunca: la fija el constructor.
    SinConfiguracion = 4,
}

#[contractevent]
pub struct Depositado {
    #[topic]
    pub de: Address,
    pub monto: i128,
    pub cuotas: i128,
}

#[contractevent]
pub struct Retirado {
    #[topic]
    pub a: Address,
    pub cuotas: i128,
    pub monto: i128,
}

#[contractevent]
pub struct Rendido {
    pub monto: i128,
}

#[contractevent]
pub struct Perdido {
    pub monto: i128,
}

#[contract]
pub struct BovedaPrueba;

#[contractimpl]
impl BovedaPrueba {
    pub fn __constructor(env: Env, token: Address, admin: Address) {
        env.storage().instance().set(&DataKey::Token, &token);
        env.storage().instance().set(&DataKey::Admin, &admin);
    }

    /// Asigna cuotas por `monto`, que `de` ya transfirió a la bóveda. Lo que
    /// no se registró todavía tiene que alcanzar: sin eso, nadie recibe cuotas
    /// por plata que no puso.
    pub fn depositar(env: Env, de: Address, monto: i128) -> Result<i128, Error> {
        de.require_auth();
        if monto <= 0 {
            return Err(Error::MontoInvalido);
        }
        let activos = leer(&env, &DataKey::Activos);
        let saldo =
            token::TokenClient::new(&env, &token_de(&env)).balance(&env.current_contract_address());
        if saldo - activos < monto {
            return Err(Error::DepositoSinFondos);
        }
        let cuotas_tot = leer(&env, &DataKey::Cuotas);
        let cuotas = if cuotas_tot == 0 || activos == 0 {
            monto
        } else {
            monto * cuotas_tot / activos
        };
        escribir(&env, &DataKey::Activos, activos + monto);
        escribir(&env, &DataKey::Cuotas, cuotas_tot + cuotas);
        let key = DataKey::CuotasDe(de.clone());
        escribir(&env, &key, leer(&env, &key) + cuotas);
        Depositado { de, monto, cuotas }.publish(&env);
        Ok(cuotas)
    }

    /// Quema `cuotas` de `a` y le transfiere lo que valen. Devuelve el monto.
    pub fn retirar(env: Env, a: Address, cuotas: i128) -> Result<i128, Error> {
        a.require_auth();
        let key = DataKey::CuotasDe(a.clone());
        let propias = leer(&env, &key);
        if cuotas <= 0 || cuotas > propias {
            return Err(Error::CuotasInvalidas);
        }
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
        Retirado { a, cuotas, monto }.publish(&env);
        Ok(monto)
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
    pub fn rendir(env: Env, monto: i128) -> Result<(), Error> {
        let admin = admin_de(&env);
        admin.require_auth();
        if monto <= 0 {
            return Err(Error::MontoInvalido);
        }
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
        Rendido { monto }.publish(&env);
        Ok(())
    }

    /// Solo tests: el admin simula una pérdida.
    pub fn perder(env: Env, monto: i128) -> Result<(), Error> {
        let admin = admin_de(&env);
        admin.require_auth();
        if monto <= 0 {
            return Err(Error::MontoInvalido);
        }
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
        Perdido { monto }.publish(&env);
        Ok(())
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
    env.storage()
        .instance()
        .get(&DataKey::Token)
        .unwrap_or_else(|| panic_with_error!(env, Error::SinConfiguracion))
}

fn admin_de(env: &Env) -> Address {
    env.storage()
        .instance()
        .get(&DataKey::Admin)
        .unwrap_or_else(|| panic_with_error!(env, Error::SinConfiguracion))
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{
        testutils::{Address as _, MockAuth, MockAuthInvoke},
        token::StellarAssetClient,
        IntoVal,
    };

    fn armar(env: &Env) -> (BovedaPruebaClient<'_>, token::TokenClient<'_>, Address) {
        env.mock_all_auths();
        let sac = env.register_stellar_asset_contract_v2(Address::generate(env));
        let quien = Address::generate(env);
        StellarAssetClient::new(env, &sac.address()).mint(&quien, &1_000);
        let id = env.register(BovedaPrueba, (sac.address(), Address::generate(env)));
        (
            BovedaPruebaClient::new(env, &id),
            token::TokenClient::new(env, &sac.address()),
            quien,
        )
    }

    #[test]
    fn depositar_sin_transferir_no_da_cuotas() {
        let env = Env::default();
        let (b, usdc, quien) = armar(&env);
        // Pide cuotas sin haber transferido nada.
        assert_eq!(
            b.try_depositar(&quien, &500),
            Err(Ok(Error::DepositoSinFondos))
        );
        // Transfiere 100 y pide por 500: tampoco.
        usdc.transfer(&quien, &b.address, &100);
        assert_eq!(
            b.try_depositar(&quien, &500),
            Err(Ok(Error::DepositoSinFondos))
        );
        // Por lo que llegó, sí.
        assert_eq!(b.depositar(&quien, &100), 100);
        // Lo ya registrado no se puede volver a pedir.
        assert_eq!(
            b.try_depositar(&quien, &100),
            Err(Ok(Error::DepositoSinFondos))
        );
    }

    #[test]
    fn nadie_retira_mas_cuotas_que_las_propias() {
        let env = Env::default();
        let (b, usdc, quien) = armar(&env);
        usdc.transfer(&quien, &b.address, &100);
        b.depositar(&quien, &100);
        let otro = Address::generate(&env);
        assert_eq!(b.try_retirar(&otro, &1), Err(Ok(Error::CuotasInvalidas)));
        assert_eq!(b.try_retirar(&quien, &0), Err(Ok(Error::CuotasInvalidas)));
        assert_eq!(b.try_retirar(&quien, &101), Err(Ok(Error::CuotasInvalidas)));
        // Las cuotas de `quien` no las retira otro con su firma.
        env.mock_auths(&[MockAuth {
            address: &otro,
            invoke: &MockAuthInvoke {
                contract: &b.address,
                fn_name: "retirar",
                args: (quien.clone(), 100_i128).into_val(&env),
                sub_invokes: &[],
            },
        }]);
        assert!(b.try_retirar(&quien, &100).is_err());
        env.mock_all_auths();
        assert_eq!(b.retirar(&quien, &100), 100);
        assert_eq!(usdc.balance(&quien), 1_000);
    }
}
