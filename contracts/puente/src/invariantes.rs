//! El sistema entero (garantía, puente y vault de verdad) con montos, reclamos,
//! rendimientos y órdenes de cierre al azar.
#![cfg(test)]

use super::test::{activa_eligiendo, reclamar, setup, terminar_alquiler, MONTO, USDC};
use proptest::prelude::*;
use std::vec::Vec;

#[derive(Clone, Debug)]
struct Caso {
    monto: i128,
    /// Si las partes eligieron invertir el depósito.
    invertir: bool,
    /// Lo que se reclama, en milésimas del depósito.
    reclamo: i128,
    /// Rendimiento que llega después de este depósito.
    accrue: Option<u32>,
}

fn caso() -> impl Strategy<Value = Caso> {
    (
        2 * USDC..MONTO,
        any::<bool>(),
        1..=1_000i128,
        prop::option::of(1..=20u32),
    )
        .prop_map(|(monto, invertir, reclamo, accrue)| Caso {
            monto,
            invertir,
            reclamo,
            accrue,
        })
}

proptest! {
    #![proptest_config(ProptestConfig { cases: 128, failure_persistence: None, ..ProptestConfig::default() })]

    #[test]
    fn toda_garantia_cierra_y_cada_uno_cobra_lo_suyo(
        casos in prop::collection::vec(caso(), 1..5),
        al_reves in any::<bool>(),
        rinde_al_final in prop::option::of(1..=20u32),
    ) {
        let t = setup();
        t.env.cost_estimate().budget().reset_unlimited();
        let inquilino_al_principio = t.usdc.balance(&t.inquilino);
        let mut ids: Vec<(u64, i128)> = Vec::new();
        for c in &casos {
            ids.push((activa_eligiendo(&t, c.monto, c.invertir), c.monto * c.reclamo / 1_000));
            if let Some(p) = c.accrue {
                t.v.accrue(&p);
            }
            // El puente tiene en el vault, como mínimo, lo que le debe a la garantía.
            prop_assert!(t.v.shares_de(&t.p.address) >= t.p.cuotas_de(&t.g.address) + USDC);
            // Y lo que no se invirtió está quieto en la garantía, ni un centavo menos.
            let tot = t.g.totales();
            prop_assert_eq!(t.usdc.balance(&t.g.address), tot.en_guarda - tot.invertido);
        }
        terminar_alquiler(&t);
        for (id, monto) in &ids {
            reclamar(&t, *id, *monto);
        }
        if let Some(p) = rinde_al_final {
            t.v.accrue(&p);
        }
        if al_reves {
            ids.reverse();
        }
        for (id, _) in &ids {
            t.g.aceptar_reclamo(id);
        }

        // El propietario cobra lo reconocido, ni más ni menos: el rendimiento no es suyo.
        let reclamado: i128 = ids.iter().map(|(_, m)| m).sum();
        let polvo = 2 * casos.len() as i128;
        let cobro = t.usdc.balance(&t.propietario);
        prop_assert!(cobro <= reclamado && cobro >= reclamado - polvo, "{} de {}", cobro, reclamado);
        // El inquilino recupera el resto, y nunca pierde más que el redondeo.
        prop_assert!(t.usdc.balance(&t.inquilino) >= inquilino_al_principio - reclamado - polvo);
        // No queda plata de nadie adentro: solo la semilla del puente.
        prop_assert_eq!(t.p.cuotas_de(&t.g.address), 0);
        prop_assert_eq!(t.v.shares_de(&t.p.address), USDC);
        prop_assert_eq!(t.usdc.balance(&t.p.address), 0);
        let tot = t.g.totales();
        prop_assert_eq!((tot.en_guarda, tot.invertido), (0, 0));
        prop_assert_eq!(t.usdc.balance(&t.g.address), 0);
    }
}
