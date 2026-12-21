//! Vault con rendimiento real: lo que se deposita se presta en un pool de Blend.
//!
//! Tiene las mismas funciones que el vault de la tarea, así que el inversor y el
//! puente de las garantías trabajan con este sin cambiar una línea. Lo distinto:
//!
//! - No hay admin ni `accrue`. El interés lo pagan quienes toman prestado en
//!   Blend, y el precio sube solo.
//! - Una share es un bToken de Blend, el recibo que da el pool. El precio sale de
//!   la tasa del pool (`b_rate`), no de una cuenta propia: nadie lo puede inflar
//!   mandando tokens a este contrato.
//! - Todas las divisiones redondean a favor del vault, así que los bTokens que
//!   tiene siempre alcanzan para todas las shares.
//! - Se deposita sin usar como garantía de un préstamo (`Supply`, no
//!   `SupplyCollateral`): este contrato nunca puede ser liquidado.
//!
//! Lo que no puede evitar: si casi todo el pool está prestado, hay que esperar
//! para retirar, y si Blend sufre una pérdida, el precio puede bajar. Los BLND
//! que el pool pudiera repartir no se cobran.

#![no_std]

use soroban_sdk::{
    auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation},
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype,
    token::TokenClient,
    vec, Address, Env, IntoVal, Map, Symbol, Vec,
};

/// La tasa de Blend tiene 12 decimales.
const ESCALA_BLEND: i128 = 1_000_000_000_000;
/// El precio por share se informa con 7, igual que en el otro vault.
const DE_12_A_7: i128 = 100_000;
/// Pedidos del pool: depositar y retirar, sin usarlo como garantía.
const SUPPLY: u32 = 0;
const WITHDRAW: u32 = 1;
/// Se renueva el TTL cuando quedan menos de 30 días (ledgers de ~5 s).
const TTL_UMBRAL: u32 = 30 * 17_280;

/// Lo que este contrato usa de un pool de Blend v2.
#[contractclient(name = "PoolClient")]
pub trait Pool {
    fn get_reserve(env: Env, asset: Address) -> Reserve;
    fn get_positions(env: Env, address: Address) -> Positions;
    fn submit(
        env: Env,
        from: Address,
        spender: Address,
        to: Address,
        requests: Vec<Request>,
    ) -> Positions;
}

#[contracttype]
#[derive(Clone)]
pub struct Request {
    pub request_type: u32,
    pub address: Address,
    pub amount: i128,
}

#[contracttype]
#[derive(Clone)]
pub struct Positions {
    pub liabilities: Map<u32, i128>,
    pub collateral: Map<u32, i128>,
    pub supply: Map<u32, i128>,
}

#[contracttype]
#[derive(Clone)]
pub struct Reserve {
    pub asset: Address,
    pub config: ReserveConfig,
    pub data: ReserveData,
    pub scalar: i128,
}

#[contracttype]
#[derive(Clone)]
pub struct ReserveConfig {
    pub index: u32,
    pub decimals: u32,
    pub c_factor: u32,
    pub l_factor: u32,
    pub util: u32,
    pub max_util: u32,
    pub r_base: u32,
    pub r_one: u32,
    pub r_two: u32,
    pub r_three: u32,
    pub reactivity: u32,
    pub supply_cap: i128,
    pub enabled: bool,
}

#[contracttype]
#[derive(Clone)]
pub struct ReserveData {
    pub d_rate: i128,
    pub b_rate: i128,
    pub ir_mod: i128,
    pub b_supply: i128,
    pub d_supply: i128,
    pub backstop_credit: i128,
    pub last_time: u64,
}

/// Los tres primeros comparten código con el otro vault: el inversor los entiende.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    /// El monto es cero o negativo, o tan chico que no compra ni una unidad.
    MontoInvalido = 201,
    /// La cuenta no tiene esas shares.
    SharesInsuficientes = 202,
    /// Blend no aceptó: el pool está congelado, lleno o sin plata libre.
    BlendRechazo = 206,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Pool,
    Token,
    /// El número que le da el pool a este token.
    Indice,
    Total,
    Shares(Address),
}

/// Los números del vault.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Estado {
    /// Lo que valen hoy todas las shares.
    pub activos: i128,
    /// Shares en circulación.
    pub shares: i128,
    /// bTokens que tiene el vault en Blend. Nunca son menos que las shares.
    pub respaldo: i128,
}

#[contractevent(topics = ["vault_deposito"])]
pub struct Deposito {
    #[topic]
    pub de: Address,
    pub monto: i128,
    pub shares: i128,
}

#[contractevent(topics = ["vault_retiro"])]
pub struct Retiro {
    #[topic]
    pub a: Address,
    pub monto: i128,
    pub shares: i128,
}

#[contract]
pub struct VaultBlend;

#[contractimpl]
impl VaultBlend {
    /// El pool y el token quedan fijos. Si el pool no trabaja con ese token, el
    /// despliegue falla.
    pub fn __constructor(env: Env, pool: Address, token: Address) {
        let indice = PoolClient::new(&env, &pool)
            .get_reserve(&token)
            .config
            .index;
        let s = env.storage().instance();
        s.set(&DataKey::Pool, &pool);
        s.set(&DataKey::Token, &token);
        s.set(&DataKey::Indice, &indice);
        s.set(&DataKey::Total, &0i128);
    }

    /// Presta `monto` en Blend a nombre del vault y devuelve las shares de `de`.
    pub fn depositar(env: Env, de: Address, monto: i128) -> Result<i128, Error> {
        de.require_auth();
        if monto <= 0 {
            return Err(Error::MontoInvalido);
        }
        let yo = env.current_contract_address();
        let pool = Self::pool(env.clone());
        let token = Self::token(env.clone());
        TokenClient::new(&env, &token).transfer(&de, &yo, &monto);

        let antes = respaldo(&env);
        // El pool cobra con `transfer`: se le autoriza solo esa, por ese monto. El
        // permiso vale para la llamada que sigue, así que no va nada en el medio.
        env.authorize_as_current_contract(vec![
            &env,
            InvokerContractAuthEntry::Contract(SubContractInvocation {
                context: ContractContext {
                    contract: token,
                    fn_name: Symbol::new(&env, "transfer"),
                    args: (yo.clone(), pool, monto).into_val(&env),
                },
                sub_invocations: vec![&env],
            }),
        ]);
        let shares = pedir(&env, SUPPLY, monto, &yo)? - antes;
        if shares <= 0 {
            return Err(Error::MontoInvalido);
        }
        guardar(&env, &de, Self::shares_de(env.clone(), de.clone()) + shares);
        guardar_total(&env, total(&env) + shares);
        Deposito { de, monto, shares }.publish(&env);
        Ok(shares)
    }

    /// Quema `cantidad` de shares de `a`. Blend le paga directo lo que valen hoy.
    pub fn retirar(env: Env, a: Address, cantidad: i128) -> Result<i128, Error> {
        a.require_auth();
        if cantidad <= 0 {
            return Err(Error::MontoInvalido);
        }
        let propias = Self::shares_de(env.clone(), a.clone());
        if cantidad > propias {
            return Err(Error::SharesInsuficientes);
        }
        let monto = Self::valor(env.clone(), cantidad);
        if monto == 0 {
            return Err(Error::MontoInvalido);
        }
        guardar(&env, &a, propias - cantidad);
        guardar_total(&env, total(&env) - cantidad);
        // Blend redondea para arriba los bTokens que quema, pero `monto` ya está
        // redondeado para abajo: nunca quema más que `cantidad`.
        pedir(&env, WITHDRAW, monto, &a)?;
        Retiro {
            a,
            monto,
            shares: cantidad,
        }
        .publish(&env);
        Ok(monto)
    }

    /// Shares de una cuenta.
    pub fn shares_de(env: Env, cuenta: Address) -> i128 {
        env.storage()
            .persistent()
            .get(&DataKey::Shares(cuenta))
            .unwrap_or(0)
    }

    /// Cuánto vale una share, con 7 decimales. Sube con cada segundo de interés.
    pub fn precio_por_share(env: Env) -> i128 {
        tasa(&env) / DE_12_A_7
    }

    /// Cuánto se cobraría hoy por `cantidad` de shares.
    pub fn valor(env: Env, cantidad: i128) -> i128 {
        cantidad * tasa(&env) / ESCALA_BLEND
    }

    pub fn estado(env: Env) -> Estado {
        let shares = total(&env);
        Estado {
            activos: Self::valor(env.clone(), shares),
            shares,
            respaldo: respaldo(&env),
        }
    }

    pub fn token(env: Env) -> Address {
        env.storage().instance().get(&DataKey::Token).unwrap()
    }

    pub fn pool(env: Env) -> Address {
        env.storage().instance().get(&DataKey::Pool).unwrap()
    }
}

fn pool(env: &Env) -> PoolClient<'_> {
    PoolClient::new(env, &VaultBlend::pool(env.clone()))
}

/// Cuánto vale un bToken, con el interés al día de hoy.
fn tasa(env: &Env) -> i128 {
    pool(env)
        .get_reserve(&VaultBlend::token(env.clone()))
        .data
        .b_rate
}

/// Los bTokens que tiene este contrato en una posición del pool.
fn btokens(env: &Env, p: &Positions) -> i128 {
    let indice: u32 = env.storage().instance().get(&DataKey::Indice).unwrap();
    p.supply.get(indice).unwrap_or(0)
}

fn respaldo(env: &Env) -> i128 {
    btokens(
        env,
        &pool(env).get_positions(&env.current_contract_address()),
    )
}

/// Un pedido al pool a nombre del vault. Devuelve los bTokens que quedan.
fn pedir(env: &Env, tipo: u32, monto: i128, a: &Address) -> Result<i128, Error> {
    let yo = env.current_contract_address();
    let pedido = Request {
        request_type: tipo,
        address: VaultBlend::token(env.clone()),
        amount: monto,
    };
    match pool(env).try_submit(&yo, &yo, a, &vec![env, pedido]) {
        Ok(Ok(p)) => Ok(btokens(env, &p)),
        _ => Err(Error::BlendRechazo),
    }
}

fn total(env: &Env) -> i128 {
    env.storage().instance().get(&DataKey::Total).unwrap()
}

fn guardar_total(env: &Env, shares: i128) {
    let s = env.storage().instance();
    s.set(&DataKey::Total, &shares);
    s.extend_ttl(TTL_UMBRAL, env.storage().max_ttl());
}

/// Guarda las shares de una cuenta (sin shares, la borra) y renueva su TTL.
fn guardar(env: &Env, cuenta: &Address, shares: i128) {
    let key = DataKey::Shares(cuenta.clone());
    let s = env.storage().persistent();
    if shares == 0 {
        s.remove(&key);
        return;
    }
    s.set(&key, &shares);
    s.extend_ttl(&key, TTL_UMBRAL, env.storage().max_ttl());
}

#[cfg(test)]
extern crate std;

#[cfg(test)]
mod test;
