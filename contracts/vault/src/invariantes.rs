//! Lo que tiene que valer siempre, con cualquier secuencia de operaciones.
//! `proptest` arma las secuencias al azar y, si una falla, la achica hasta el
//! caso más corto que rompe la regla.
#![cfg(test)]

use super::*;
use proptest::prelude::*;
use soroban_sdk::{
    testutils::{Address as _, EnvTestConfig},
    token::StellarAssetClient,
};
use std::vec::Vec;

const USDC: i128 = 10_000_000;
const PERSONAS: usize = 3;
const SALDO: i128 = 1_000_000 * USDC;

#[derive(Clone, Debug)]
enum Paso {
    Depositar {
        quien: usize,
        monto: i128,
    },
    /// Retira esa parte de lo que tiene, en milésimas.
    Retirar {
        quien: usize,
        milesimas: i128,
    },
    Accrue {
        porcentaje: u32,
    },
    /// Manda tokens al contrato por fuera de `depositar`.
    Donar {
        quien: usize,
        monto: i128,
    },
}

/// Montos chicos y raros (donde pega el redondeo) y montos normales.
fn monto() -> impl Strategy<Value = i128> {
    prop_oneof![1..3 * USDC, USDC..5_000 * USDC]
}

fn paso() -> impl Strategy<Value = Paso> {
    prop_oneof![
        4 => (0..PERSONAS, monto()).prop_map(|(quien, monto)| Paso::Depositar { quien, monto }),
        4 => (0..PERSONAS, 1..=1_000i128).prop_map(|(quien, milesimas)| Paso::Retirar { quien, milesimas }),
        1 => (1..=100u32).prop_map(|porcentaje| Paso::Accrue { porcentaje }),
        1 => (0..PERSONAS, monto()).prop_map(|(quien, monto)| Paso::Donar { quien, monto }),
    ]
}

struct Mundo<'a> {
    v: VaultClient<'a>,
    usdc: TokenClient<'a>,
    gente: Vec<Address>,
}

impl Mundo<'_> {
    fn nuevo() -> Self {
        // Sin guardar una foto por caso: son miles y nadie las lee.
        let env = Env::new_with_config(EnvTestConfig {
            capture_snapshot_at_drop: false,
        });
        env.mock_all_auths();
        env.cost_estimate().budget().reset_unlimited();
        let sac = env.register_stellar_asset_contract_v2(Address::generate(&env));
        let mint = StellarAssetClient::new(&env, &sac.address());
        let admin = Address::generate(&env);
        mint.mint(&admin, &(SALDO * 1_000_000_000));
        let gente: Vec<Address> = (0..PERSONAS).map(|_| Address::generate(&env)).collect();
        gente.iter().for_each(|p| {
            mint.mint(p, &SALDO);
        });
        let id = env.register(Vault, (admin, sac.address()));
        Mundo {
            v: VaultClient::new(&env, &id),
            usdc: TokenClient::new(&env, &sac.address()),
            gente,
        }
    }

    /// Hace el paso. Si el contrato lo rechaza, no cambia nada y se sigue.
    fn hacer(&self, p: &Paso) {
        match *p {
            Paso::Depositar { quien, monto } => {
                let _ = self.v.try_depositar(&self.gente[quien], &monto);
            }
            Paso::Retirar { quien, milesimas } => {
                let cantidad = self.v.shares_de(&self.gente[quien]) * milesimas / 1_000;
                let _ = self.v.try_retirar(&self.gente[quien], &cantidad);
            }
            Paso::Accrue { porcentaje } => {
                let _ = self.v.try_accrue(&porcentaje);
            }
            Paso::Donar { quien, monto } => {
                let _ = self
                    .usdc
                    .try_transfer(&self.gente[quien], &self.v.address, &monto);
            }
        }
    }

    fn shares(&self) -> i128 {
        self.gente.iter().map(|p| self.v.shares_de(p)).sum()
    }
}

proptest! {
    #![proptest_config(ProptestConfig { cases: 256, failure_persistence: None, ..ProptestConfig::default() })]

    #[test]
    fn solvente_con_las_shares_cuadradas_y_un_precio_que_no_baja(pasos in prop::collection::vec(paso(), 1..40)) {
        let m = Mundo::nuevo();
        let mut antes = ESCALA;
        for p in &pasos {
            m.hacer(p);
            let e = m.v.estado();
            // La plata del contrato cubre lo que dicen sus cuentas.
            prop_assert!(m.usdc.balance(&m.v.address) >= e.activos);
            // Las shares de cada uno suman las que hay en circulación.
            prop_assert_eq!(m.shares(), e.shares);
            // Nadie queda con un resto que pueda inflar el precio.
            for q in &m.gente {
                let s = m.v.shares_de(q);
                prop_assert!(s == 0 || s >= MIN_SHARES);
            }
            // El precio solo sube. Si se fueron todos, arranca de nuevo en 1,00.
            let precio = m.v.precio_por_share();
            prop_assert!(e.shares == 0 || precio >= antes, "bajó de {} a {}", antes, precio);
            antes = precio;
        }
    }

    #[test]
    fn siempre_pueden_salir_todos(pasos in prop::collection::vec(paso(), 1..40)) {
        let m = Mundo::nuevo();
        pasos.iter().for_each(|p| m.hacer(p));
        for q in &m.gente {
            let s = m.v.shares_de(q);
            if s > 0 {
                let vale = m.v.valor(&s);
                prop_assert_eq!(m.v.retirar(q, &s), vale);
            }
        }
        prop_assert_eq!(m.v.estado(), Estado::default());
    }

    #[test]
    fn sin_rendimiento_nadie_gana_a_costa_de_otro(
        pasos in prop::collection::vec(paso().prop_filter("sin accrue", |p| !matches!(p, Paso::Accrue { .. })), 1..40),
        inicial in 1..=100u32,
    ) {
        let m = Mundo::nuevo();
        // Un precio con decimales, que es donde el redondeo puede fallar.
        m.v.depositar(&m.gente[0], &(777 * USDC));
        m.v.accrue(&inicial);
        let patrimonio = |q: &Address| m.usdc.balance(q) + m.v.valor(&m.v.shares_de(q));
        let antes: Vec<i128> = m.gente.iter().map(patrimonio).collect();
        for p in &pasos {
            m.hacer(p);
        }
        // Cada retiro o depósito puede dejar en el vault una fracción de la unidad
        // mínima, que se reparte entre los que siguen adentro.
        let polvo = 2 * pasos.len() as i128;
        for (q, a) in m.gente.iter().zip(antes) {
            prop_assert!(patrimonio(q) <= a + polvo, "ganó {}", patrimonio(q) - a);
        }
    }
}
