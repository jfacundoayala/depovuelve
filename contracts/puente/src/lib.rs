//! Puente: une la garantía del alquiler con el vault.
//!
//! El contrato de garantías sabe trabajar con una bóveda: le transfiere el
//! depósito, le pide cuotas y al final las cambia por lo que valen. El vault
//! trabaja distinto: cobra él mismo a quien deposita. Este contrato traduce uno
//! al otro, sin tocar ninguno de los dos. Una cuota del puente es una share.
//!
//! Para el vault, todo lo que entra por acá es una sola cuenta, y el vault no
//! deja cuentas con menos de 1 share. Por eso el puente arranca con una
//! **semilla** que nadie puede retirar: siempre queda al menos 1 share, y el
//! resto de una garantía nunca traba el cierre de otra.

#![no_std]

use soroban_sdk::{
    auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation},
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype,
    token::TokenClient,
    vec, Address, Env, IntoVal, Symbol,
};

/// Se renueva el TTL cuando quedan menos de 30 días (ledgers de ~5 s).
const TTL_UMBRAL: u32 = 30 * 17_280;

/// Lo que este contrato necesita del vault.
#[contractclient(name = "VaultClient")]
pub trait Vault {
    fn depositar(env: Env, de: Address, monto: i128) -> i128;
    fn retirar(env: Env, a: Address, cantidad: i128) -> i128;
    fn valor(env: Env, cantidad: i128) -> i128;
    fn token(env: Env) -> Address;
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    /// El monto es cero o negativo.
    MontoInvalido = 301,
    /// Se pidieron cuotas por un monto que no llegó al puente.
    DepositoSinFondos = 302,
    /// Cero cuotas, o más de las que tiene la cuenta.
    CuotasInvalidas = 303,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Vault,
    Token,
    Cuotas(Address),
}

#[contractevent(topics = ["puente_deposito"])]
pub struct Deposito {
    #[topic]
    pub de: Address,
    pub monto: i128,
    pub cuotas: i128,
}

#[contractevent(topics = ["puente_retiro"])]
pub struct Retiro {
    #[topic]
    pub a: Address,
    pub monto: i128,
    pub cuotas: i128,
}

#[contract]
pub struct Puente;

#[contractimpl]
impl Puente {
    /// El vault queda fijo. `padrino` pone la semilla, que se queda para
    /// siempre: tiene que alcanzar para 1 share o el vault rechaza el despliegue.
    pub fn __constructor(env: Env, vault: Address, padrino: Address, semilla: i128) {
        padrino.require_auth();
        let token = VaultClient::new(&env, &vault).token();
        let s = env.storage().instance();
        s.set(&DataKey::Vault, &vault);
        s.set(&DataKey::Token, &token);
        TokenClient::new(&env, &token).transfer(&padrino, env.current_contract_address(), &semilla);
        invertir(&env, semilla);
        // Recién desplegado vive pocos días: se renueva antes del primer uso.
        s.extend_ttl(TTL_UMBRAL, env.storage().max_ttl());
    }

    /// Invierte `monto`, que `de` ya transfirió a este contrato, y le anota las
    /// shares que dio el vault. Entre llamadas el puente no guarda tokens, así
    /// que sin una transferencia previa no hay nada para invertir.
    pub fn depositar(env: Env, de: Address, monto: i128) -> Result<i128, Error> {
        de.require_auth();
        if monto <= 0 {
            return Err(Error::MontoInvalido);
        }
        let yo = env.current_contract_address();
        if TokenClient::new(&env, &Self::token(env.clone())).balance(&yo) < monto {
            return Err(Error::DepositoSinFondos);
        }
        let cuotas = invertir(&env, monto);
        if cuotas <= 0 {
            return Err(Error::MontoInvalido);
        }
        guardar(&env, &de, Self::cuotas_de(env.clone(), de.clone()) + cuotas);
        Deposito { de, monto, cuotas }.publish(&env);
        Ok(cuotas)
    }

    /// Cambia `cuotas` de `a` por lo que valen hoy, con su rendimiento.
    pub fn retirar(env: Env, a: Address, cuotas: i128) -> Result<i128, Error> {
        a.require_auth();
        let propias = Self::cuotas_de(env.clone(), a.clone());
        if cuotas <= 0 || cuotas > propias {
            return Err(Error::CuotasInvalidas);
        }
        guardar(&env, &a, propias - cuotas);
        let yo = env.current_contract_address();
        let monto = VaultClient::new(&env, &Self::vault(env.clone())).retirar(&yo, &cuotas);
        TokenClient::new(&env, &Self::token(env.clone())).transfer(&yo, &a, &monto);
        Retiro { a, monto, cuotas }.publish(&env);
        Ok(monto)
    }

    /// Cuánto valen hoy `cuotas`.
    pub fn valor(env: Env, cuotas: i128) -> i128 {
        VaultClient::new(&env, &Self::vault(env.clone())).valor(&cuotas)
    }

    pub fn cuotas_de(env: Env, cuenta: Address) -> i128 {
        env.storage()
            .persistent()
            .get(&DataKey::Cuotas(cuenta))
            .unwrap_or(0)
    }

    pub fn vault(env: Env) -> Address {
        env.storage().instance().get(&DataKey::Vault).unwrap()
    }

    pub fn token(env: Env) -> Address {
        env.storage().instance().get(&DataKey::Token).unwrap()
    }
}

/// Deposita en el vault a nombre del puente. El vault cobra con `transfer`, una
/// llamada más adentro: se le autoriza solo esa transferencia, por ese monto.
fn invertir(env: &Env, monto: i128) -> i128 {
    let yo = env.current_contract_address();
    let vault = Puente::vault(env.clone());
    env.authorize_as_current_contract(vec![
        env,
        InvokerContractAuthEntry::Contract(SubContractInvocation {
            context: ContractContext {
                contract: Puente::token(env.clone()),
                fn_name: Symbol::new(env, "transfer"),
                args: (yo.clone(), vault.clone(), monto).into_val(env),
            },
            sub_invocations: vec![env],
        }),
    ]);
    VaultClient::new(env, &vault).depositar(&yo, &monto)
}

/// Guarda las cuotas de una cuenta (sin cuotas, la borra) y renueva los TTL.
fn guardar(env: &Env, cuenta: &Address, cuotas: i128) {
    let key = DataKey::Cuotas(cuenta.clone());
    let s = env.storage().persistent();
    if cuotas == 0 {
        s.remove(&key);
    } else {
        s.set(&key, &cuotas);
        s.extend_ttl(&key, TTL_UMBRAL, env.storage().max_ttl());
    }
    env.storage()
        .instance()
        .extend_ttl(TTL_UMBRAL, env.storage().max_ttl());
}

#[cfg(test)]
extern crate std;

mod invariantes;
mod test;
