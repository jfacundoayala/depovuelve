//! La cara estándar del vault: sus shares son un token SEP-41 y el vault habla
//! SEP-56, así que cualquier wallet o contrato que conozca esos estándares lo
//! puede usar sin código a medida.
//!
//! Reglas de SEP-56 que se cumplen acá: las conversiones redondean siempre a
//! favor del vault (`mint` y `withdraw` para arriba, el resto para abajo), cada
//! `preview_*` da lo mismo que la operación en el mismo ledger, y los `max_*`
//! miran el estado real del pool de Blend.
//!
//! Quien firma es `operator`. Si mueve plata de otra cuenta, necesita su permiso:
//! `approve` en el token para depositar, `approve` de las shares para retirar.

use super::*;
use soroban_sdk::{panic_with_error, token::TokenInterface, MuxedAddress, String};

#[contractevent(topics = ["transfer"], data_format = "single-value")]
pub struct Transfer {
    #[topic]
    pub from: Address,
    #[topic]
    pub to: Address,
    pub amount: i128,
}

/// La misma transferencia, a una cuenta con número de cliente (muxed).
#[contractevent(topics = ["transfer"])]
pub struct TransferMuxed {
    #[topic]
    pub from: Address,
    #[topic]
    pub to: Address,
    pub amount: i128,
    pub to_muxed_id: u64,
}

#[contractevent(topics = ["approve"], data_format = "vec")]
pub struct Approve {
    #[topic]
    pub from: Address,
    #[topic]
    pub spender: Address,
    pub amount: i128,
    pub live_until_ledger: u32,
}

/// Shares nuevas: nacen con cada depósito.
#[contractevent(topics = ["mint"], data_format = "single-value")]
pub struct Mint {
    #[topic]
    pub to: Address,
    pub amount: i128,
}

/// Shares que se queman: con cada retiro, o porque su dueño quiso.
#[contractevent(topics = ["burn"], data_format = "single-value")]
pub struct Burn {
    #[topic]
    pub from: Address,
    pub amount: i128,
}

/// Permiso de `from` para que otra cuenta mueva sus shares, hasta un ledger.
#[contracttype]
#[derive(Clone)]
pub struct Permiso {
    pub amount: i128,
    pub live_until_ledger: u32,
}

#[contractimpl]
impl TokenInterface for VaultBlend {
    fn allowance(env: Env, from: Address, spender: Address) -> i128 {
        permiso(&env, &from, &spender)
    }

    fn approve(env: Env, from: Address, spender: Address, amount: i128, live_until_ledger: u32) {
        from.require_auth();
        if amount < 0 {
            panic_with_error!(&env, Error::MontoInvalido);
        }
        let hoy = env.ledger().sequence();
        // Ni vencido ni más lejos de lo que la red deja guardar un permiso.
        if amount > 0
            && (live_until_ledger < hoy || live_until_ledger - hoy > env.storage().max_ttl())
        {
            panic_with_error!(&env, Error::VencimientoInvalido);
        }
        let key = DataKey::Permiso(from.clone(), spender.clone());
        let s = env.storage().temporary();
        if amount == 0 {
            s.remove(&key);
        } else {
            s.set(
                &key,
                &Permiso {
                    amount,
                    live_until_ledger,
                },
            );
            let dura = live_until_ledger - hoy;
            s.extend_ttl(&key, dura, dura);
        }
        Approve {
            from,
            spender,
            amount,
            live_until_ledger,
        }
        .publish(&env);
    }

    fn balance(env: Env, id: Address) -> i128 {
        Self::shares_de(env, id)
    }

    fn transfer(env: Env, from: Address, to: MuxedAddress, amount: i128) {
        from.require_auth();
        let destino = to.address();
        o_falla(&env, mover(&env, &from, &destino, amount));
        match to.id() {
            Some(to_muxed_id) => TransferMuxed {
                from,
                to: destino,
                amount,
                to_muxed_id,
            }
            .publish(&env),
            None => Transfer {
                from,
                to: destino,
                amount,
            }
            .publish(&env),
        }
    }

    fn transfer_from(env: Env, spender: Address, from: Address, to: Address, amount: i128) {
        spender.require_auth();
        o_falla(&env, gastar_permiso(&env, &from, &spender, amount));
        o_falla(&env, mover(&env, &from, &to, amount));
        Transfer { from, to, amount }.publish(&env);
    }

    /// Quema shares sin cobrar nada: lo que valían queda en el vault para siempre.
    /// Para cobrar, es `retirar`, `withdraw` o `redeem`.
    fn burn(env: Env, from: Address, amount: i128) {
        from.require_auth();
        o_falla(&env, quemar(&env, &from, amount));
    }

    fn burn_from(env: Env, spender: Address, from: Address, amount: i128) {
        spender.require_auth();
        o_falla(&env, gastar_permiso(&env, &from, &spender, amount));
        o_falla(&env, quemar(&env, &from, amount));
    }

    fn decimals(env: Env) -> u32 {
        TokenClient::new(&env, &Self::token(env.clone())).decimals()
    }

    fn name(env: Env) -> String {
        String::from_str(&env, "DepoVuelve en Blend")
    }

    fn symbol(env: Env) -> String {
        String::from_str(&env, "dvBLEND")
    }
}

#[contractimpl]
impl VaultBlend {
    /// Shares en circulación.
    pub fn total_supply(env: Env) -> i128 {
        total(&env)
    }

    /// El token que se deposita. Es el mismo que `token`.
    pub fn query_asset(env: Env) -> Address {
        Self::token(env)
    }

    /// Lo que valen hoy todas las shares, con el interés de Blend.
    pub fn total_assets(env: Env) -> i128 {
        Self::valor(env.clone(), total(&env))
    }

    pub fn convert_to_shares(env: Env, assets: i128) -> i128 {
        a_shares(&env, no_negativo(&env, assets), false)
    }

    pub fn convert_to_assets(env: Env, shares: i128) -> i128 {
        a_monto(&env, no_negativo(&env, shares), false)
    }

    /// Cuánto se puede depositar ahora: cero si el pool está congelado, y si no,
    /// lo que falta para el tope que Blend le pone a este token.
    pub fn max_deposit(env: Env, _receiver: Address) -> i128 {
        lugar(&env)
    }

    pub fn preview_deposit(env: Env, assets: i128) -> i128 {
        Self::convert_to_shares(env, assets)
    }

    /// Deposita `assets` de `from` y le da las shares a `receiver`.
    pub fn deposit(
        env: Env,
        assets: i128,
        receiver: Address,
        from: Address,
        operator: Address,
    ) -> i128 {
        operator.require_auth();
        o_falla(&env, meter(&env, &operator, &from, &receiver, assets, None))
    }

    pub fn max_mint(env: Env, _receiver: Address) -> i128 {
        a_shares(&env, lugar(&env), false)
    }

    pub fn preview_mint(env: Env, shares: i128) -> i128 {
        a_monto(&env, no_negativo(&env, shares), true)
    }

    /// Compra justo `shares` para `receiver`, con plata de `from`. Devuelve lo
    /// que costaron.
    pub fn mint(
        env: Env,
        shares: i128,
        receiver: Address,
        from: Address,
        operator: Address,
    ) -> i128 {
        operator.require_auth();
        let assets = Self::preview_mint(env.clone(), shares);
        o_falla(
            &env,
            meter(&env, &operator, &from, &receiver, assets, Some(shares)),
        );
        assets
    }

    /// Cuánto puede retirar `owner` ahora: lo suyo, o lo que Blend tenga libre si
    /// el resto está prestado.
    pub fn max_withdraw(env: Env, owner: Address) -> i128 {
        Self::valor(env.clone(), Self::shares_de(env.clone(), owner)).min(libre(&env))
    }

    pub fn preview_withdraw(env: Env, assets: i128) -> i128 {
        a_shares(&env, no_negativo(&env, assets), true)
    }

    /// Le paga justo `assets` a `receiver` quemando shares de `owner`. Devuelve
    /// cuántas quemó.
    pub fn withdraw(
        env: Env,
        assets: i128,
        receiver: Address,
        owner: Address,
        operator: Address,
    ) -> i128 {
        operator.require_auth();
        let shares = Self::preview_withdraw(env.clone(), assets);
        o_falla(
            &env,
            sacar(&env, &operator, &owner, &receiver, assets, shares),
        );
        shares
    }

    pub fn max_redeem(env: Env, owner: Address) -> i128 {
        Self::shares_de(env.clone(), owner).min(a_shares(&env, libre(&env), false))
    }

    pub fn preview_redeem(env: Env, shares: i128) -> i128 {
        Self::convert_to_assets(env, shares)
    }

    /// Quema justo `shares` de `owner` y le paga a `receiver` lo que valen.
    pub fn redeem(
        env: Env,
        shares: i128,
        receiver: Address,
        owner: Address,
        operator: Address,
    ) -> i128 {
        operator.require_auth();
        let assets = Self::preview_redeem(env.clone(), shares);
        o_falla(
            &env,
            sacar(&env, &operator, &owner, &receiver, assets, shares),
        );
        assets
    }
}

/// Los estándares piden que estas funciones devuelvan el valor solo: si algo no
/// va, la llamada falla con el error del contrato.
fn o_falla<T>(env: &Env, r: Result<T, Error>) -> T {
    r.unwrap_or_else(|e| panic_with_error!(env, e))
}

fn no_negativo(env: &Env, n: i128) -> i128 {
    if n < 0 {
        panic_with_error!(env, Error::MontoInvalido);
    }
    n
}

fn mover(env: &Env, de: &Address, a: &Address, shares: i128) -> Result<(), Error> {
    restar(env, de, shares)?;
    guardar(
        env,
        a,
        VaultBlend::shares_de(env.clone(), a.clone()) + shares,
    );
    Ok(())
}

/// Quema shares sin tocar lo que hay en Blend.
fn quemar(env: &Env, de: &Address, shares: i128) -> Result<(), Error> {
    restar(env, de, shares)?;
    guardar_total(env, total(env) - shares);
    Burn {
        from: de.clone(),
        amount: shares,
    }
    .publish(env);
    Ok(())
}

fn permiso(env: &Env, de: &Address, quien: &Address) -> i128 {
    env.storage()
        .temporary()
        .get::<_, Permiso>(&DataKey::Permiso(de.clone(), quien.clone()))
        .filter(|p| p.live_until_ledger >= env.ledger().sequence())
        .map_or(0, |p| p.amount)
}

/// Descuenta `shares` del permiso que `de` le dio a `quien`.
pub(super) fn gastar_permiso(
    env: &Env,
    de: &Address,
    quien: &Address,
    shares: i128,
) -> Result<(), Error> {
    if shares < 0 {
        return Err(Error::MontoInvalido);
    }
    let queda = permiso(env, de, quien) - shares;
    if queda < 0 {
        return Err(Error::SinPermiso);
    }
    let key = DataKey::Permiso(de.clone(), quien.clone());
    let s = env.storage().temporary();
    if queda == 0 {
        s.remove(&key);
    } else if let Some(p) = s.get::<_, Permiso>(&key) {
        s.set(&key, &Permiso { amount: queda, ..p });
    }
    Ok(())
}
