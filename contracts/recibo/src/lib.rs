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
    use soroban_sdk::{
        symbol_short,
        testutils::{
            storage::{Instance as _, Persistent as _},
            Address as _, Events as _, Ledger as _, MockAuth, MockAuthInvoke,
        },
        vec, IntoVal, InvokeError, Val, Vec,
    };

    /// 1 rDEPO con sus 7 decimales, igual que el USDC que respalda.
    const UNO: i128 = 10_000_000;

    struct T<'a> {
        env: Env,
        r: ReciboClient<'a>,
        /// El contrato de garantías: el único que acuña y quema.
        garantia: Address,
        inquilino: Address,
    }

    /// Recibo recién desplegado. No firma nadie: cada test dice quién firma.
    fn armar<'a>() -> T<'a> {
        let env = Env::default();
        let garantia = Address::generate(&env);
        let id = env.register(
            Recibo,
            (
                garantia.clone(),
                String::from_str(&env, "Recibo DepoVuelve"),
                String::from_str(&env, "rDEPO"),
            ),
        );
        T {
            r: ReciboClient::new(&env, &id),
            inquilino: Address::generate(&env),
            garantia,
            env,
        }
    }

    /// Firma solo `quien`, para la llamada `fn_name(cuenta, monto)` del recibo.
    fn firma(t: &T, quien: &Address, fn_name: &str, cuenta: &Address, monto: i128) {
        t.env.mock_auths(&[MockAuth {
            address: quien,
            invoke: &MockAuthInvoke {
                contract: &t.r.address,
                fn_name,
                args: (cuenta, monto).into_val(&t.env),
                sub_invokes: &[],
            },
        }]);
    }

    /// La llamada falló con ese error del contrato, y no con otro.
    #[track_caller]
    fn falla<V: core::fmt::Debug + PartialEq>(
        r: Result<V, Result<soroban_sdk::Error, InvokeError>>,
        e: Error,
    ) {
        assert_eq!(r, Err(Ok(e.into())));
    }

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

    #[test]
    fn con_la_firma_del_inquilino_no_se_acuna_ni_se_quema_solo_con_la_de_la_garantia() {
        let t = armar();
        assert_eq!(t.r.admin(), t.garantia);

        // El inquilino firma su propia emisión: no alcanza.
        firma(&t, &t.inquilino, "mint", &t.inquilino, 10 * UNO);
        assert!(t.r.try_mint(&t.inquilino, &(10 * UNO)).is_err());
        assert_eq!((t.r.balance(&t.inquilino), t.r.total()), (0, 0));

        firma(&t, &t.garantia, "mint", &t.inquilino, 10 * UNO);
        t.r.mint(&t.inquilino, &(10 * UNO));
        assert_eq!(t.r.balance(&t.inquilino), 10 * UNO);

        // Tampoco puede quemar lo suyo: el recibo se quema cuando sale la plata.
        firma(&t, &t.inquilino, "quemar", &t.inquilino, 4 * UNO);
        assert!(t.r.try_quemar(&t.inquilino, &(4 * UNO)).is_err());
        assert_eq!(t.r.balance(&t.inquilino), 10 * UNO);

        firma(&t, &t.garantia, "quemar", &t.inquilino, 4 * UNO);
        t.r.quemar(&t.inquilino, &(4 * UNO));
        assert_eq!((t.r.balance(&t.inquilino), t.r.total()), (6 * UNO, 6 * UNO));
    }

    #[test]
    fn el_recibo_no_se_transfiere_ni_se_aprueba_ni_lo_quema_el_tenedor() {
        let t = armar();
        // Firman todos: no falla por falta de firma, falla porque no se puede.
        t.env.mock_all_auths();
        t.r.mint(&t.inquilino, &(10 * UNO));
        let otro = Address::generate(&t.env);

        falla(
            t.r.try_transfer(&t.inquilino, MuxedAddress::from(otro.clone()), &UNO),
            Error::NoTransferible,
        );
        falla(
            t.r.try_approve(&t.inquilino, &otro, &UNO, &1_000),
            Error::NoTransferible,
        );
        falla(
            t.r.try_transfer_from(&otro, &t.inquilino, &otro, &UNO),
            Error::NoTransferible,
        );
        falla(t.r.try_burn(&t.inquilino, &UNO), Error::NoTransferible);
        falla(
            t.r.try_burn_from(&otro, &t.inquilino, &UNO),
            Error::NoTransferible,
        );

        assert_eq!(t.r.allowance(&t.inquilino, &otro), 0);
        assert_eq!(t.r.balance(&t.inquilino), 10 * UNO);
        assert_eq!((t.r.balance(&otro), t.r.total()), (0, 10 * UNO));
    }

    #[test]
    fn saldo_y_total_siguen_a_cada_emision_y_quema_y_avisan_con_eventos_sep41() {
        let t = armar();
        t.env.mock_all_auths();
        let otro = Address::generate(&t.env);
        let evento = |nombre, cuenta: &Address, monto: i128| -> Vec<(Address, Vec<Val>, Val)> {
            vec![
                &t.env,
                (
                    t.r.address.clone(),
                    (nombre, cuenta.clone()).into_val(&t.env),
                    monto.into_val(&t.env),
                ),
            ]
        };

        t.r.mint(&t.inquilino, &(10 * UNO));
        assert_eq!(
            t.env.events().all(),
            evento(symbol_short!("mint"), &t.inquilino, 10 * UNO)
        );
        t.r.mint(&otro, &(5 * UNO));
        t.r.mint(&t.inquilino, &UNO);
        assert_eq!(t.r.balance(&t.inquilino), 11 * UNO);
        assert_eq!((t.r.balance(&otro), t.r.total()), (5 * UNO, 16 * UNO));

        t.r.quemar(&t.inquilino, &(4 * UNO));
        assert_eq!(
            t.env.events().all(),
            evento(symbol_short!("burn"), &t.inquilino, 4 * UNO)
        );
        assert_eq!(t.r.balance(&t.inquilino), 7 * UNO);
        assert_eq!((t.r.balance(&otro), t.r.total()), (5 * UNO, 12 * UNO));

        // Quemar todo deja al otro en cero sin tocar al inquilino.
        t.r.quemar(&otro, &(5 * UNO));
        assert_eq!((t.r.balance(&otro), t.r.total()), (0, 7 * UNO));
        assert_eq!(t.r.balance(&t.inquilino), 7 * UNO);
        let guardado = t.env.as_contract(&t.r.address, || {
            t.env
                .storage()
                .persistent()
                .has(&DataKey::Saldo(otro.clone()))
        });
        assert!(!guardado);
    }

    #[test]
    fn no_se_quema_mas_de_lo_que_hay_ni_se_mueven_montos_en_cero_o_negativos() {
        let t = armar();
        t.env.mock_all_auths();
        t.r.mint(&t.inquilino, &(10 * UNO));
        let otro = Address::generate(&t.env);

        falla(
            t.r.try_quemar(&t.inquilino, &(10 * UNO + 1)),
            Error::SaldoInsuficiente,
        );
        // Los recibos de un inquilino no cubren la quema de otro.
        falla(t.r.try_quemar(&otro, &1), Error::SaldoInsuficiente);

        falla(t.r.try_mint(&t.inquilino, &0), Error::MontoInvalido);
        falla(t.r.try_mint(&t.inquilino, &-UNO), Error::MontoInvalido);
        falla(t.r.try_quemar(&t.inquilino, &0), Error::MontoInvalido);
        // Quemar un negativo sería acuñar por la puerta de atrás.
        falla(t.r.try_quemar(&t.inquilino, &-UNO), Error::MontoInvalido);

        assert_eq!(
            (t.r.balance(&t.inquilino), t.r.total()),
            (10 * UNO, 10 * UNO)
        );
        // Justo lo que hay sí se quema.
        t.r.quemar(&t.inquilino, &(10 * UNO));
        assert_eq!((t.r.balance(&t.inquilino), t.r.total()), (0, 0));
    }

    #[test]
    fn nombre_simbolo_y_decimales_son_los_del_constructor_y_los_del_usdc() {
        let t = armar();
        assert_eq!(t.r.name(), String::from_str(&t.env, "Recibo DepoVuelve"));
        assert_eq!(t.r.symbol(), String::from_str(&t.env, "rDEPO"));
        // Mismos decimales que el USDC: un recibo vale un USDC guardado.
        assert_eq!(t.r.decimals(), 7);
        assert_eq!(t.r.admin(), t.garantia);
        assert_eq!(t.r.total(), 0);
    }

    #[test]
    fn el_constructor_y_cada_emision_o_quema_renuevan_la_instancia() {
        let t = armar();
        t.env.mock_all_auths();
        let ttl = || {
            t.env
                .as_contract(&t.r.address, || t.env.storage().instance().get_ttl())
        };
        // Pasa el tiempo hasta que a la instancia le quedan 100 ledgers.
        let casi_vencer = || {
            let resto = ttl();
            t.env
                .ledger()
                .with_mut(|l| l.sequence_number += resto - 100);
            assert_eq!(ttl(), 100);
        };
        // Recién desplegado ya vive el máximo, no los pocos días de fábrica.
        assert_eq!(ttl(), t.env.storage().max_ttl());

        casi_vencer();
        t.r.mint(&t.inquilino, &(10 * UNO));
        assert_eq!(ttl(), t.env.storage().max_ttl());

        casi_vencer();
        t.r.quemar(&t.inquilino, &UNO);
        assert_eq!(ttl(), t.env.storage().max_ttl());
    }

    #[test]
    fn cada_emision_o_quema_renueva_el_saldo_de_esa_cuenta() {
        let t = armar();
        t.env.mock_all_auths();
        let key = DataKey::Saldo(t.inquilino.clone());
        let ttl = || {
            t.env
                .as_contract(&t.r.address, || t.env.storage().persistent().get_ttl(&key))
        };
        let casi_vencer = || {
            let resto = ttl();
            t.env
                .ledger()
                .with_mut(|l| l.sequence_number += resto - 100);
            assert_eq!(ttl(), 100);
        };

        t.r.mint(&t.inquilino, &(10 * UNO));
        assert_eq!(ttl(), t.env.storage().max_ttl());

        casi_vencer();
        t.r.quemar(&t.inquilino, &UNO);
        assert_eq!(ttl(), t.env.storage().max_ttl());

        casi_vencer();
        t.r.mint(&t.inquilino, &UNO);
        assert_eq!(ttl(), t.env.storage().max_ttl());
        assert_eq!(t.r.balance(&t.inquilino), 10 * UNO);
    }
}
