//! Inversor: pone a rendir el depósito de un alquiler en el vault y muestra
//! cuánto vale.
//!
//! Habla con el vault solo por su interfaz (`#[contractclient]`) y siempre con
//! las variantes `try_`: si el vault rechaza algo o no responde, este contrato
//! devuelve un error propio y Soroban deshace toda la llamada. La plata nunca
//! queda a mitad de camino.

#![no_std]

use soroban_sdk::{
    auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation},
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype,
    token::TokenClient,
    vec, Address, Env, IntoVal, InvokeError, Symbol,
};

/// Lo mínimo que puede tener una cuenta que tiene algo: 1 share, igual que en el
/// vault. Para el vault todos los inversores son una sola cuenta: sin este mínimo
/// por persona, los restos de una podrían trabar el retiro de otra.
pub const MIN_SHARES: i128 = 10_000_000;
/// Se renueva el TTL cuando quedan menos de 30 días (ledgers de ~5 s).
const TTL_UMBRAL: u32 = 30 * 17_280;

/// Lo que este contrato necesita de un vault.
#[contractclient(name = "VaultClient")]
pub trait Vault {
    fn depositar(env: Env, de: Address, monto: i128) -> Result<i128, VaultError>;
    fn retirar(env: Env, a: Address, cantidad: i128) -> Result<i128, VaultError>;
    fn precio_por_share(env: Env) -> i128;
    fn valor(env: Env, cantidad: i128) -> i128;
    fn token(env: Env) -> Address;
}

/// Los errores del vault, con los mismos códigos.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum VaultError {
    MontoInvalido = 201,
    SharesInsuficientes = 202,
    SinDepositos = 203,
    PorcentajeInvalido = 204,
    MenosDelMinimo = 205,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    /// El monto o las shares tienen que ser mayores que cero.
    MontoInvalido = 101,
    /// La cuenta no tiene esas shares invertidas.
    SharesInsuficientes = 102,
    /// El vault contestó que no.
    VaultRechazo = 103,
    /// El vault no existe, se cortó o contestó algo que no se entiende.
    VaultNoResponde = 104,
    /// La cuenta quedaría con menos de 1 share, sin llegar a cero.
    MenosDelMinimo = 105,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Vault,
    Token,
    Cuenta(Address),
}

/// Lo que se guarda de cada persona.
#[contracttype]
#[derive(Clone, Default)]
struct Cuenta {
    shares: i128,
    /// Lo que puso, descontado lo que ya retiró.
    invertido: i128,
}

/// Lo que se muestra de cada persona.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Posicion {
    pub shares: i128,
    /// Precio por share, con 7 decimales.
    pub precio: i128,
    pub invertido: i128,
    /// Lo que cobraría si retirara todo hoy.
    pub valor: i128,
    pub ganancia: i128,
}

#[contractevent(topics = ["invirtio"])]
pub struct Invirtio {
    #[topic]
    pub de: Address,
    pub monto: i128,
    pub shares: i128,
}

#[contractevent(topics = ["retiro"])]
pub struct Retiro {
    #[topic]
    pub a: Address,
    pub monto: i128,
    pub shares: i128,
}

#[contract]
pub struct Inversor;

#[contractimpl]
impl Inversor {
    /// El vault queda fijo. El token se lo pregunta al propio vault.
    pub fn __constructor(env: Env, vault: Address) {
        let token = VaultClient::new(&env, &vault).token();
        let s = env.storage().instance();
        s.set(&DataKey::Vault, &vault);
        s.set(&DataKey::Token, &token);
        // Recién desplegado vive pocos días: se renueva antes del primer uso.
        s.extend_ttl(TTL_UMBRAL, env.storage().max_ttl());
    }

    /// Cobra `monto` a `de` y lo deposita en el vault. Devuelve las shares.
    pub fn invertir(env: Env, de: Address, monto: i128) -> Result<i128, Error> {
        de.require_auth();
        if monto <= 0 {
            return Err(Error::MontoInvalido);
        }
        let yo = env.current_contract_address();
        let vault = Self::vault(env.clone());
        let token = Self::token(env.clone());
        TokenClient::new(&env, &token).transfer(&de, &yo, &monto);

        // El vault cobra con `transfer`, una llamada más adentro: se le autoriza
        // solo esa transferencia, por ese monto.
        env.authorize_as_current_contract(vec![
            &env,
            InvokerContractAuthEntry::Contract(SubContractInvocation {
                context: ContractContext {
                    contract: token,
                    fn_name: Symbol::new(&env, "transfer"),
                    args: (yo.clone(), vault.clone(), monto).into_val(&env),
                },
                sub_invocations: vec![&env],
            }),
        ]);
        let shares = respuesta(VaultClient::new(&env, &vault).try_depositar(&yo, &monto))?;
        if shares <= 0 {
            return Err(Error::VaultRechazo);
        }

        let mut c = cuenta(&env, &de);
        c.shares += shares;
        if c.shares < MIN_SHARES {
            return Err(Error::MenosDelMinimo);
        }
        c.invertido += monto;
        guardar(&env, &de, &c);
        Invirtio { de, monto, shares }.publish(&env);
        Ok(shares)
    }

    /// Retira `shares` del vault y le paga a `a` lo que valen. Devuelve el monto.
    pub fn retirar(env: Env, a: Address, shares: i128) -> Result<i128, Error> {
        a.require_auth();
        if shares <= 0 {
            return Err(Error::MontoInvalido);
        }
        let mut c = cuenta(&env, &a);
        if shares > c.shares {
            return Err(Error::SharesInsuficientes);
        }
        // Lo retirado se descuenta de lo invertido en la misma proporción.
        c.invertido -= c.invertido * shares / c.shares;
        c.shares -= shares;
        if c.shares != 0 && c.shares < MIN_SHARES {
            return Err(Error::MenosDelMinimo);
        }
        guardar(&env, &a, &c);

        let yo = env.current_contract_address();
        let token = TokenClient::new(&env, &Self::token(env.clone()));
        let antes = token.balance(&yo);
        respuesta(VaultClient::new(&env, &Self::vault(env.clone())).try_retirar(&yo, &shares))?;
        // Se paga lo que llegó de verdad, no lo que el vault dice que pagó.
        let monto = token.balance(&yo) - antes;
        token.transfer(&yo, &a, &monto);
        Retiro { a, monto, shares }.publish(&env);
        Ok(monto)
    }

    /// Cuánto tiene invertido una cuenta y cuánto vale hoy.
    pub fn posicion(env: Env, de: Address) -> Result<Posicion, Error> {
        let c = cuenta(&env, &de);
        let vault = VaultClient::new(&env, &Self::vault(env.clone()));
        let precio = lectura(vault.try_precio_por_share())?;
        let valor = lectura(vault.try_valor(&c.shares))?;
        Ok(Posicion {
            shares: c.shares,
            precio,
            invertido: c.invertido,
            valor,
            ganancia: valor - c.invertido,
        })
    }

    pub fn vault(env: Env) -> Address {
        env.storage().instance().get(&DataKey::Vault).unwrap()
    }

    pub fn token(env: Env) -> Address {
        env.storage().instance().get(&DataKey::Token).unwrap()
    }
}

/// Lo que devuelve una llamada `try_`: por fuera, si la llamada terminó bien;
/// por dentro, si el valor o el error se pudieron leer.
type Intento<T, E> = Result<Result<T, soroban_sdk::Error>, Result<E, InvokeError>>;

/// Traduce la respuesta de una función del vault que puede decir que no.
fn respuesta(r: Intento<i128, VaultError>) -> Result<i128, Error> {
    match r {
        Ok(Ok(v)) => Ok(v),
        Err(Ok(_)) => Err(Error::VaultRechazo),
        Ok(Err(_)) | Err(Err(_)) => Err(Error::VaultNoResponde),
    }
}

/// Traduce una lectura del vault.
fn lectura(r: Intento<i128, soroban_sdk::Error>) -> Result<i128, Error> {
    match r {
        Ok(Ok(v)) => Ok(v),
        _ => Err(Error::VaultNoResponde),
    }
}

fn cuenta(env: &Env, de: &Address) -> Cuenta {
    env.storage()
        .persistent()
        .get(&DataKey::Cuenta(de.clone()))
        .unwrap_or_default()
}

fn guardar(env: &Env, de: &Address, c: &Cuenta) {
    let key = DataKey::Cuenta(de.clone());
    let s = env.storage().persistent();
    if c.shares == 0 {
        s.remove(&key);
    } else {
        s.set(&key, c);
        s.extend_ttl(&key, TTL_UMBRAL, env.storage().max_ttl());
    }
    env.storage()
        .instance()
        .extend_ttl(TTL_UMBRAL, env.storage().max_ttl());
}

mod test;
