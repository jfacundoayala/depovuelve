//! Recibo del depósito.
//!
//! Token SEP-41 que acuña solo el contrato de garantías (su `admin`, fijado en
//! el constructor). El inquilino lo recibe al depositar y se quema a medida
//! que la plata sale. No se puede transferir: es un comprobante, no un activo.
//!
//! Invariante: el total en circulación es igual al USDC guardado por las
//! garantías abiertas.

#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error,
    token::TokenInterface, Address, Env, MuxedAddress, String,
};

const DIA_EN_LEDGERS: u32 = 17_280;
const TTL_UMBRAL: u32 = 30 * DIA_EN_LEDGERS;

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Admin,
    Nombre,
    Simbolo,
    Total,
    Saldo(Address),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// El recibo no se puede transferir ni aprobar.
    NoTransferible = 1,
    MontoInvalido = 2,
    SaldoInsuficiente = 3,
    /// Falta la configuración. No pasa nunca: la fija el constructor.
    SinConfiguracion = 4,
}

#[contractevent(topics = ["mint"], data_format = "single-value")]
pub struct Acunado {
    #[topic]
    pub a: Address,
    pub monto: i128,
}

#[contractevent(topics = ["burn"], data_format = "single-value")]
pub struct Quemado {
    #[topic]
    pub de: Address,
    pub monto: i128,
}

#[contract]
pub struct Recibo;

#[contractimpl]
impl Recibo {
    pub fn __constructor(env: Env, admin: Address, nombre: String, simbolo: String) {
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Nombre, &nombre);
        env.storage().instance().set(&DataKey::Simbolo, &simbolo);
        // Recién desplegado vive pocos días: se renueva antes del primer uso.
        extender_instancia(&env);
    }

    /// El único que puede acuñar y quemar: el contrato de garantías.
    pub fn admin(env: Env) -> Address {
        leer_config(&env, &DataKey::Admin)
    }

    pub fn total(env: Env) -> i128 {
        env.storage().instance().get(&DataKey::Total).unwrap_or(0)
    }

    pub fn mint(env: Env, a: Address, monto: i128) {
        Self::admin(env.clone()).require_auth();
        if monto <= 0 {
            panic_with_error!(&env, Error::MontoInvalido);
        }
        let saldo = Self::balance(env.clone(), a.clone());
        guardar_saldo(&env, &a, saldo + monto);
        let total = Self::total(env.clone()) + monto;
        env.storage().instance().set(&DataKey::Total, &total);
        extender_instancia(&env);
        Acunado { a, monto }.publish(&env);
    }

    /// Quema recibos de una cuenta cuando su plata sale del contrato.
    pub fn quemar(env: Env, de: Address, monto: i128) {
        Self::admin(env.clone()).require_auth();
        if monto <= 0 {
            panic_with_error!(&env, Error::MontoInvalido);
        }
        let saldo = Self::balance(env.clone(), de.clone());
        if saldo < monto {
            panic_with_error!(&env, Error::SaldoInsuficiente);
        }
        guardar_saldo(&env, &de, saldo - monto);
        let total = Self::total(env.clone()) - monto;
        env.storage().instance().set(&DataKey::Total, &total);
        extender_instancia(&env);
        Quemado { de, monto }.publish(&env);
    }
}

#[contractimpl]
impl TokenInterface for Recibo {
    fn allowance(_env: Env, _from: Address, _spender: Address) -> i128 {
        0
    }

    fn approve(env: Env, _from: Address, _spender: Address, _amount: i128, _exp: u32) {
        panic_with_error!(&env, Error::NoTransferible);
    }

    fn balance(env: Env, id: Address) -> i128 {
        env.storage()
            .persistent()
            .get(&DataKey::Saldo(id))
            .unwrap_or(0)
    }

    fn transfer(env: Env, _from: Address, _to: MuxedAddress, _amount: i128) {
        panic_with_error!(&env, Error::NoTransferible);
    }

    fn transfer_from(env: Env, _spender: Address, _from: Address, _to: Address, _amount: i128) {
        panic_with_error!(&env, Error::NoTransferible);
    }

    fn burn(env: Env, _from: Address, _amount: i128) {
        panic_with_error!(&env, Error::NoTransferible);
    }

    fn burn_from(env: Env, _spender: Address, _from: Address, _amount: i128) {
        panic_with_error!(&env, Error::NoTransferible);
    }

    fn decimals(_env: Env) -> u32 {
        7
    }

    fn name(env: Env) -> String {
        leer_config(&env, &DataKey::Nombre)
    }

    fn symbol(env: Env) -> String {
        leer_config(&env, &DataKey::Simbolo)
    }
}

/// Lee un dato que fijó el constructor.
fn leer_config<V: soroban_sdk::TryFromVal<Env, soroban_sdk::Val>>(env: &Env, k: &DataKey) -> V {
    env.storage()
        .instance()
        .get(k)
        .unwrap_or_else(|| panic_with_error!(env, Error::SinConfiguracion))
}

fn guardar_saldo(env: &Env, a: &Address, saldo: i128) {
    let key = DataKey::Saldo(a.clone());
    if saldo == 0 {
        env.storage().persistent().remove(&key);
    } else {
        env.storage().persistent().set(&key, &saldo);
        env.storage()
            .persistent()
            .extend_ttl(&key, TTL_UMBRAL, env.storage().max_ttl());
    }
}

fn extender_instancia(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(TTL_UMBRAL, env.storage().max_ttl());
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::Address as _;

    #[test]
    fn solo_el_admin_acuna_y_nadie_transfiere() {
        let env = Env::default();
        let admin = Address::generate(&env);
        let id = env.register(
            Recibo,
            (
                admin.clone(),
                String::from_str(&env, "Recibo"),
                String::from_str(&env, "rDEPO"),
            ),
        );
        let r = ReciboClient::new(&env, &id);
        let inquilino = Address::generate(&env);

        // Sin la firma del admin no se acuña.
        assert!(r.try_mint(&inquilino, &10).is_err());

        env.mock_all_auths();
        r.mint(&inquilino, &10);
        assert_eq!(r.balance(&inquilino), 10);
        assert_eq!(r.total(), 10);

        let otro = Address::generate(&env);
        assert!(r
            .try_transfer(&inquilino, MuxedAddress::from(otro.clone()), &1)
            .is_err());
        assert!(r.try_approve(&inquilino, &otro, &1, &100).is_err());
        assert!(r.try_burn(&inquilino, &1).is_err());

        r.quemar(&inquilino, &4);
        assert_eq!((r.balance(&inquilino), r.total()), (6, 6));
        assert!(r.try_quemar(&inquilino, &7).is_err());
    }
}
