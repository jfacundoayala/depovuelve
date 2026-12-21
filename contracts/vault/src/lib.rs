//! Vault con shares: se deposita un token, se reciben shares y cada share vale
//! más cuando el vault rinde.
//!
//! - Precio por share = activos / shares. Arranca en 1,00.
//! - Depositar y retirar no cambian el precio. Solo `accrue` lo sube.
//! - `accrue` simula el rendimiento, pero con tokens de verdad: el admin los
//!   transfiere en la misma llamada. Así el vault siempre puede pagar lo que
//!   dicen las shares.
//! - Los activos se llevan en una cuenta interna. Mandarle tokens al contrato
//!   por fuera de estas funciones no mueve el precio.
//! - Todas las divisiones redondean a favor del vault.
//! - Cada cuenta tiene 0 shares o al menos `MIN_SHARES`. Con muy pocas shares en
//!   circulación, el redondeo alcanzaría para inflar el precio y sacarle plata
//!   al que deposita después. El mínimo es por cuenta para que nadie pueda
//!   trabar el retiro de otro.

#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token::TokenClient,
    Address, Env,
};

/// El precio por share se informa con 7 decimales: 1,00 = 10_000_000.
pub const ESCALA: i128 = 10_000_000;
/// Lo mínimo que puede tener una cuenta que tiene algo: 1 share.
pub const MIN_SHARES: i128 = ESCALA;
/// Tope de cada `accrue`, en por ciento.
pub const MAX_PORCENTAJE: u32 = 100;
/// Se renueva el TTL cuando quedan menos de 30 días (ledgers de ~5 s).
const TTL_UMBRAL: u32 = 30 * 17_280;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    /// El monto es cero o negativo.
    MontoInvalido = 201,
    /// La cuenta no tiene esas shares.
    SharesInsuficientes = 202,
    /// No hay depósitos que puedan rendir.
    SinDepositos = 203,
    /// El porcentaje tiene que estar entre 1 y 100.
    PorcentajeInvalido = 204,
    /// La cuenta quedaría con menos de 1 share, sin llegar a cero.
    MenosDelMinimo = 205,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Admin,
    Token,
    Estado,
    Shares(Address),
}

/// Los números del vault.
#[contracttype]
#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct Estado {
    /// Tokens que respaldan las shares.
    pub activos: i128,
    /// Shares en circulación.
    pub shares: i128,
    /// Cuántas veces rindió desde que el precio era 1,00.
    pub accrues: u32,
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

#[contractevent(topics = ["vault_accrue"])]
pub struct Accrue {
    pub porcentaje: u32,
    pub interes: i128,
    pub precio: i128,
}

#[contract]
pub struct Vault;

#[contractimpl]
impl Vault {
    pub fn __constructor(env: Env, admin: Address, token: Address) {
        let s = env.storage().instance();
        s.set(&DataKey::Admin, &admin);
        s.set(&DataKey::Token, &token);
        s.set(&DataKey::Estado, &Estado::default());
    }

    /// Deposita `monto` y devuelve las shares que recibe `de`.
    pub fn depositar(env: Env, de: Address, monto: i128) -> Result<i128, Error> {
        de.require_auth();
        if monto <= 0 {
            return Err(Error::MontoInvalido);
        }
        let mut e = estado(&env);
        let nuevas = if e.shares == 0 {
            monto
        } else {
            monto * e.shares / e.activos
        };
        let propias = shares(&env, &de) + nuevas;
        if propias < MIN_SHARES {
            return Err(Error::MenosDelMinimo);
        }
        e.activos += monto;
        e.shares += nuevas;
        guardar_estado(&env, &e);
        guardar_shares(&env, &de, propias);

        token(&env).transfer(&de, env.current_contract_address(), &monto);
        Deposito {
            de,
            monto,
            shares: nuevas,
        }
        .publish(&env);
        Ok(nuevas)
    }

    /// Quema `cantidad` de shares de `a` y le paga lo que valen hoy.
    pub fn retirar(env: Env, a: Address, cantidad: i128) -> Result<i128, Error> {
        a.require_auth();
        if cantidad <= 0 {
            return Err(Error::MontoInvalido);
        }
        let propias = shares(&env, &a);
        if cantidad > propias {
            return Err(Error::SharesInsuficientes);
        }
        let quedan = propias - cantidad;
        if quedan != 0 && quedan < MIN_SHARES {
            return Err(Error::MenosDelMinimo);
        }
        let mut e = estado(&env);
        let monto = cantidad * e.activos / e.shares;
        e.activos -= monto;
        e.shares -= cantidad;
        if e.shares == 0 {
            // Vault vacío: el precio vuelve a 1,00 y la cuenta de accrues también.
            e = Estado::default();
        }
        guardar_estado(&env, &e);
        guardar_shares(&env, &a, quedan);

        token(&env).transfer(&env.current_contract_address(), &a, &monto);
        Retiro {
            a,
            monto,
            shares: cantidad,
        }
        .publish(&env);
        Ok(monto)
    }

    /// Solo el admin. Simula un período de rendimiento: `accrue(5)` sube 5 % los
    /// activos, y con ellos el precio. El admin pone el interés en el acto.
    /// Devuelve el precio por share nuevo.
    pub fn accrue(env: Env, porcentaje: u32) -> Result<i128, Error> {
        let admin = Self::admin(env.clone());
        admin.require_auth();
        if porcentaje == 0 || porcentaje > MAX_PORCENTAJE {
            return Err(Error::PorcentajeInvalido);
        }
        let mut e = estado(&env);
        let interes = e.activos * i128::from(porcentaje) / 100;
        if interes == 0 {
            return Err(Error::SinDepositos);
        }
        e.activos += interes;
        e.accrues += 1;
        guardar_estado(&env, &e);

        token(&env).transfer(&admin, env.current_contract_address(), &interes);
        let precio = precio(&e);
        Accrue {
            porcentaje,
            interes,
            precio,
        }
        .publish(&env);
        Ok(precio)
    }

    /// Shares de una cuenta.
    pub fn shares_de(env: Env, cuenta: Address) -> i128 {
        shares(&env, &cuenta)
    }

    /// Cuánto vale una share, con 7 decimales.
    pub fn precio_por_share(env: Env) -> i128 {
        precio(&estado(&env))
    }

    /// Cuánto se cobraría hoy por `cantidad` de shares.
    pub fn valor(env: Env, cantidad: i128) -> i128 {
        let e = estado(&env);
        if e.shares == 0 {
            return 0;
        }
        cantidad * e.activos / e.shares
    }

    pub fn estado(env: Env) -> Estado {
        estado(&env)
    }

    pub fn token(env: Env) -> Address {
        env.storage().instance().get(&DataKey::Token).unwrap()
    }

    pub fn admin(env: Env) -> Address {
        env.storage().instance().get(&DataKey::Admin).unwrap()
    }
}

fn precio(e: &Estado) -> i128 {
    if e.shares == 0 {
        ESCALA
    } else {
        e.activos * ESCALA / e.shares
    }
}

fn token(env: &Env) -> TokenClient<'_> {
    TokenClient::new(env, &Vault::token(env.clone()))
}

fn estado(env: &Env) -> Estado {
    env.storage().instance().get(&DataKey::Estado).unwrap()
}

fn guardar_estado(env: &Env, e: &Estado) {
    let s = env.storage().instance();
    s.set(&DataKey::Estado, e);
    s.extend_ttl(TTL_UMBRAL, env.storage().max_ttl());
}

fn shares(env: &Env, cuenta: &Address) -> i128 {
    env.storage()
        .persistent()
        .get(&DataKey::Shares(cuenta.clone()))
        .unwrap_or(0)
}

fn guardar_shares(env: &Env, cuenta: &Address, cantidad: i128) {
    let s = env.storage().persistent();
    let key = DataKey::Shares(cuenta.clone());
    if cantidad == 0 {
        s.remove(&key);
        return;
    }
    s.set(&key, &cantidad);
    s.extend_ttl(&key, TTL_UMBRAL, env.storage().max_ttl());
}

#[cfg(test)]
extern crate std;

mod invariantes;
mod test;
