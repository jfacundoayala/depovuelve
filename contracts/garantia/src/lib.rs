//! Garantía de alquiler en USDC (v2).
//!
//! Un solo contrato guarda muchas garantías. No tiene admin ni upgrade:
//! ninguna cuenta puede mover la plata por fuera de estas reglas.
//!
//! 1. La administradora (la inmobiliaria, o el dueño si alquila directo) crea
//!    la garantía. La tarifa del servicio entra con `approve` + `transfer_from`
//!    y queda retenida hasta el depósito.
//! 2. El inquilino aprueba al contrato y deposita: el contrato cobra con
//!    `transfer_from`, le acuña recibos por el monto y pasa la tarifa a la
//!    tesorería.
//! 3. La plata queda guardada (o en la bóveda de rendimiento, si el despliegue
//!    tiene una) hasta que una regla la mueve:
//!    - la administradora la libera: todo al inquilino;
//!    - nadie reclama a tiempo: cualquiera devuelve el 100 %;
//!    - la administradora reclama por rubro (renta, servicios, daños, limpieza),
//!      cada uno con su prueba: lo no reclamado vuelve en el acto;
//!    - el inquilino acepta, o calla y el reclamo queda firme;
//!    - las partes firman un acuerdo;
//!    - si el inquilino disputa, hay mediación: el mediador registra el reparto
//!      del acta o certifica que no hubo acuerdo;
//!    - sin acuerdo, decide el árbitro entre 0 y lo reclamado;
//!    - si el árbitro no decide a tiempo, todo vuelve al inquilino.
//!    - mientras dura el alquiler, las dos partes pueden cambiar la fecha de fin
//!      con sus dos firmas: antes (salida anticipada) o después (prórroga).
//! 4. Cada salida quema los recibos del inquilino por el mismo capital. El
//!    rendimiento (o la pérdida) de la bóveda es del inquilino.
//!
//! Cada estado tiene una salida por defecto: nadie traba la plata quedándose
//! callado. Cada cierre suma al historial público de las cuentas, sin datos
//! personales, que el inquilino lleva a su próximo alquiler.

#![no_std]

use soroban_sdk::{
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype,
    panic_with_error, token, Address, BytesN, ContractExecutable, Env, String, Vec,
};

mod test;

/// Plazo mínimo que acepta cualquier despliegue (para la demo en Testnet).
pub const MIN_PLAZO: u64 = 60;
/// Plazo mínimo pensado para producción: 3 días.
pub const MIN_PLAZO_PRODUCCION: u64 = 3 * 24 * 60 * 60;
/// Ningún plazo puede pasar de un año.
pub const MAX_PLAZO: u64 = 365 * 24 * 60 * 60;
/// Un alquiler no puede durar más de 10 años desde que se crea la garantía.
pub const MAX_DURACION: u64 = 10 * 365 * 24 * 60 * 60;
/// La tarifa no puede pasar de 1.000 USDC: un tope contra errores al desplegar.
pub const MAX_TARIFA: i128 = 1_000 * 10_000_000;
/// Tope de rubros por reclamo.
pub const MAX_RUBROS: u32 = 10;

/// Lo mínimo que tiene el árbitro para decidir desde que le llega el caso,
/// aunque la garantía haya pasado tarde al arbitraje.
pub const VENTANA_ARBITRO: u64 = 7 * 24 * 60 * 60;
const DIA_EN_LEDGERS: u32 = 17_280;
const TTL_UMBRAL: u32 = 30 * DIA_EN_LEDGERS;

/// Lo que el contrato de garantías usa del recibo.
#[contractclient(name = "ReciboClient")]
pub trait ReciboI {
    fn mint(env: Env, a: Address, monto: i128);
    fn quemar(env: Env, de: Address, monto: i128);
    fn total(env: Env) -> i128;
}

/// Lo que el contrato de garantías espera de una estrategia de rendimiento.
/// El contrato transfiere el token a la bóveda y después llama a `depositar`.
/// Por eso la bóveda tiene que comprobar que el token llegó (por ejemplo,
/// comparando su saldo con lo que tiene registrado) antes de dar cuotas: si no,
/// cualquiera pide cuotas sin transferir nada.
#[contractclient(name = "BovedaClient")]
pub trait Boveda {
    fn depositar(env: Env, de: Address, monto: i128) -> i128;
    fn retirar(env: Env, a: Address, cuotas: i128) -> i128;
    fn valor(env: Env, cuotas: i128) -> i128;
    /// Si la bóveda es un puente, el vault que tiene detrás. Es opcional.
    fn vault(env: Env) -> Address;
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Config,
    /// Cantidad de garantías creadas (también es el último id).
    Contador,
    Totales,
    Garantia(u64),
    /// Propuesta de acuerdo abierta de una garantía.
    Acuerdo(u64),
    /// Propuesta abierta de otra fecha de fin.
    Fin(u64),
    /// Pagos que no se pudieron transferir y esperan `retirar`.
    Retirable(Address),
    /// Historial público de una cuenta.
    Historial(Address),
}

/// Lo que fija el despliegue. Nadie lo puede cambiar después.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    /// El único token que se acepta (USDC).
    pub token: Address,
    /// Cuenta que cobra la tarifa del servicio.
    pub tesoreria: Address,
    /// Tarifa fija por garantía, en la unidad mínima del token.
    pub tarifa: i128,
    pub min_plazo: u64,
    /// El token recibo, desplegado por este contrato en su constructor.
    pub recibo: Address,
    /// Estrategia de rendimiento, si el despliegue tiene una.
    pub boveda: Option<Address>,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Estado {
    /// Creada, esperando el depósito.
    Creada,
    /// La plata está guardada.
    Activa,
    /// Hay un reclamo y corre el plazo de respuesta del inquilino.
    Reclamada,
    /// El inquilino disputó: corre el plazo de la mediación.
    EnMediacion,
    /// La mediación terminó sin acuerdo: corre el plazo del árbitro.
    EnArbitraje,
    Cerrada,
    Cancelada,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Plazos {
    /// Desde el fin del alquiler, para reclamar.
    pub reclamo: u64,
    /// Desde el reclamo, para que el inquilino acepte o dispute.
    pub respuesta: u64,
    /// Desde la disputa, para que la mediación termine.
    pub mediacion: u64,
    /// Desde que empieza el arbitraje, para que el árbitro decida.
    pub arbitraje: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Terminos {
    /// Quien cobra lo que se reconozca. Puede ser la misma administradora.
    pub propietario: Address,
    pub inquilino: Address,
    /// Si el depósito rinde en la bóveda mientras dura el alquiler. Con `false`
    /// queda quieto en este contrato: sin interés y sin riesgo de la bóveda.
    pub invertir: bool,
    /// Mediador matriculado elegido al firmar. No decide: registra el acta.
    pub mediador: Address,
    /// Árbitro pactado en la cláusula arbitral. Decide si no hubo acuerdo.
    pub arbitro: Address,
    /// Monto del depósito, en la unidad mínima del token (7 decimales).
    pub monto: i128,
    /// Fin del alquiler (segundos Unix).
    pub fin: u64,
    pub plazos: Plazos,
    /// Huella SHA-256 del contrato de alquiler firmado. Nunca el archivo.
    pub hash_contrato: BytesN<32>,
    /// Huella del acta de entrada: el estado del inmueble al empezar, contra
    /// el que se miden los daños y la limpieza. El inquilino la firma al depositar.
    pub acta_entrada: BytesN<32>,
}

/// Lo único que se puede descontar. El desgaste normal nunca se descuenta:
/// los daños y la limpieza se miden contra el acta de entrada.
#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Concepto {
    RentaImpaga,
    /// Agua, luz y otros servicios a cargo del inquilino que quedaron sin pagar.
    Servicios,
    /// Daños mayores al desgaste normal.
    Danos,
    /// Dejar el inmueble limpio como figura en el acta de entrada.
    Limpieza,
}

/// Una parte del reclamo, con la huella de su prueba (foto, recibo, factura).
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Rubro {
    pub concepto: Concepto,
    pub monto: i128,
    pub prueba: BytesN<32>,
}

/// Historial público de una cuenta. Solo cuenta garantías cerradas.
#[contracttype]
#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct Historial {
    /// Garantías cerradas como inquilino.
    pub como_inquilino: u32,
    /// De esas, cuántas volvieron completas, sin ningún descuento.
    pub devueltas_completas: u32,
    /// Garantías cerradas como administradora: la inmobiliaria, o el propietario
    /// si alquila directo. A un propietario que no firmó no se le anota nada.
    pub como_dueno: u32,
    /// De esas, en cuántas hubo un reclamo.
    pub con_reclamo: u32,
    /// Garantías cerradas que pasaron por una disputa, con cualquier rol.
    pub disputas: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Garantia {
    /// La inmobiliaria o el dueño que alquila directo.
    pub administra: Address,
    /// Cuándo se creó: el alquiler termina a lo sumo `MAX_DURACION` después.
    pub creada_en: u64,
    pub terminos: Terminos,
    pub estado: Estado,
    /// Tarifa cobrada al crear (queda fija aunque sea de otro despliegue).
    pub tarifa: i128,
    /// Capital que sigue guardado.
    pub saldo: i128,
    /// Cuotas de la bóveda que respaldan el saldo (0 si no hay bóveda).
    pub cuotas: i128,
    pub reclamado: i128,
    /// El reclamo, rubro por rubro.
    pub rubros: Vec<Rubro>,
    pub reclamo_en: u64,
    pub mediacion_en: u64,
    pub arbitraje_en: u64,
    pub al_propietario: i128,
    pub al_inquilino: i128,
    /// Interés neto que se llevó el inquilino (negativo si la bóveda perdió).
    pub rendimiento: i128,
    /// Huella del acuerdo, del acta o del laudo que cerró la garantía.
    pub hash_cierre: Option<BytesN<32>>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Acuerdo {
    pub por: Address,
    pub al_propietario: i128,
    pub hash: BytesN<32>,
}

/// Otra fecha de fin del alquiler, que vale si la otra parte también la firma.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct FinPropuesto {
    pub por: Address,
    pub fin: u64,
}

/// Sumas públicas de todo el contrato, para la página de transparencia.
#[contracttype]
#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct Totales {
    pub depositado: i128,
    pub al_inquilino: i128,
    pub al_propietario: i128,
    /// Capital guardado ahora. Es igual al total de recibos en circulación.
    pub en_guarda: i128,
    /// Tarifas pasadas a la tesorería.
    pub tarifas: i128,
    /// Interés neto que se llevaron los inquilinos.
    pub rendimiento: i128,
    /// Qué parte de `en_guarda` está en la bóveda. El resto está en el contrato.
    pub invertido: i128,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    MontoInvalido = 1,
    PartesRepetidas = 2,
    PlazoInvalido = 3,
    FinInvalido = 4,
    NoExiste = 5,
    EstadoInvalido = 6,
    TerminosDistintos = 7,
    AntesDelFin = 8,
    FueraDePlazo = 9,
    TodaviaEnPlazo = 10,
    ReclamoExcedeSaldo = 11,
    ExcedeReclamo = 12,
    HashVacio = 13,
    NadaQueRetirar = 14,
    NoEsParte = 15,
    SinAcuerdo = 16,
    AcuerdoDistinto = 17,
    MismaParte = 18,
    TarifaInvalida = 19,
    RubrosInvalidos = 20,
    /// Un rol es el propio contrato, el recibo o la bóveda.
    CuentaInvalida = 21,
    /// La bóveda no entregó cuotas por el depósito.
    BovedaInvalida = 22,
    /// El emisor congeló la cuenta, o le falta la línea de confianza: solo puede
    /// cobrar en ella misma.
    CuentaCongelada = 23,
    /// Falta la configuración del despliegue. No pasa nunca: la fija el constructor.
    SinConfiguracion = 24,
    /// Se pidió invertir el depósito y este despliegue no tiene bóveda.
    SinBoveda = 25,
}

#[contractevent]
pub struct Creada {
    #[topic]
    pub id: u64,
    #[topic]
    pub administra: Address,
    #[topic]
    pub inquilino: Address,
    pub monto: i128,
    pub tarifa: i128,
}

#[contractevent]
pub struct Cancelada {
    #[topic]
    pub id: u64,
}

/// La plata entró al contrato.
#[contractevent]
pub struct Depositada {
    #[topic]
    pub id: u64,
    #[topic]
    pub inquilino: Address,
    pub monto: i128,
}

#[contractevent]
pub struct Reclamo {
    #[topic]
    pub id: u64,
    pub monto: i128,
    pub rubros: Vec<Rubro>,
}

#[contractevent]
pub struct Disputa {
    #[topic]
    pub id: u64,
}

#[contractevent]
pub struct Arbitraje {
    #[topic]
    pub id: u64,
    /// Huella del acta sin acuerdo, si el mediador la registró.
    pub hash: Option<BytesN<32>>,
}

#[contractevent]
pub struct AcuerdoPropuesto {
    #[topic]
    pub id: u64,
    #[topic]
    pub por: Address,
    pub al_propietario: i128,
    pub hash: BytesN<32>,
}

/// Una parte propuso otra fecha de fin.
#[contractevent]
pub struct CambioDeFin {
    #[topic]
    pub id: u64,
    #[topic]
    pub por: Address,
    pub fin: u64,
}

/// Una parte dio de baja la propuesta de otra fecha.
#[contractevent]
pub struct FinDescartado {
    #[topic]
    pub id: u64,
    #[topic]
    pub por: Address,
}

/// Las dos partes firmaron la fecha de fin nueva.
#[contractevent]
pub struct FinCambiado {
    #[topic]
    pub id: u64,
    pub antes: u64,
    pub fin: u64,
}

/// La plata salió del contrato hacia una cuenta.
#[contractevent]
pub struct Pago {
    #[topic]
    pub id: u64,
    #[topic]
    pub a: Address,
    pub monto: i128,
    pub motivo: Motivo,
}

#[contractevent]
pub struct Cerrada {
    #[topic]
    pub id: u64,
    #[topic]
    pub motivo: Motivo,
    pub al_propietario: i128,
    pub al_inquilino: i128,
    pub rendimiento: i128,
}

/// Un pago que no se pudo transferir y quedó a nombre de la cuenta.
#[contractevent]
pub struct PagoRetenido {
    #[topic]
    pub id: u64,
    #[topic]
    pub cuenta: Address,
    pub monto: i128,
    pub motivo: Motivo,
}

#[contractevent]
pub struct Retirado {
    #[topic]
    pub cuenta: Address,
    pub destino: Address,
    pub monto: i128,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Motivo {
    /// La administradora liberó la garantía.
    Liberada,
    /// Nadie reclamó a tiempo.
    SinReclamo,
    /// La parte que no se reclamó.
    NoReclamado,
    ReclamoAceptado,
    /// El inquilino no respondió a tiempo.
    ReclamoFirme,
    /// Las partes firmaron un acuerdo.
    Acuerdo,
    /// El mediador registró el acta de acuerdo.
    ActaMediacion,
    Laudo,
    /// El árbitro no decidió a tiempo.
    ArbitroSinDecidir,
    /// La tarifa pasó a la tesorería.
    Tarifa,
    /// La tarifa volvió porque se canceló la garantía.
    TarifaDevuelta,
}

#[contract]
pub struct GarantiaContract;

#[contractimpl]
impl GarantiaContract {
    /// Fija token, tesorería, tarifa, plazo mínimo y bóveda, y despliega el
    /// token recibo con este contrato como único admin. Nada de esto se puede
    /// cambiar después.
    pub fn __constructor(
        env: Env,
        token: Address,
        tesoreria: Address,
        tarifa: i128,
        min_plazo: u64,
        recibo_wasm: BytesN<32>,
        boveda: Option<Address>,
    ) {
        if !(MIN_PLAZO..=MAX_PLAZO).contains(&min_plazo) {
            panic_with_error!(&env, Error::PlazoInvalido);
        }
        if !(0..=MAX_TARIFA).contains(&tarifa) {
            panic_with_error!(&env, Error::TarifaInvalida);
        }
        let recibo = env
            .deployer()
            .with_current_contract(BytesN::from_array(&env, &[0; 32]))
            .deploy_contract(
                ContractExecutable::Wasm(recibo_wasm),
                (
                    env.current_contract_address(),
                    String::from_str(&env, "Recibo DepoVuelve"),
                    String::from_str(&env, "rDEPO"),
                ),
            );
        let config = Config {
            token,
            tesoreria,
            tarifa,
            min_plazo,
            recibo,
            boveda,
        };
        env.storage().instance().set(&DataKey::Config, &config);
        // Recién desplegado vive pocos días: se renueva antes del primer uso.
        extender_instancia(&env);
    }

    pub fn config(env: Env) -> Config {
        config(&env)
    }

    /// Cuántas garantías se crearon. Los ids van de 1 a este número.
    pub fn cantidad(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&DataKey::Contador)
            .unwrap_or(0)
    }

    pub fn totales(env: Env) -> Totales {
        env.storage()
            .instance()
            .get(&DataKey::Totales)
            .unwrap_or_default()
    }

    pub fn obtener(env: Env, id: u64) -> Result<Garantia, Error> {
        cargar(&env, id)
    }

    /// La propuesta de acuerdo abierta, si hay una.
    pub fn acuerdo(env: Env, id: u64) -> Option<Acuerdo> {
        env.storage().persistent().get(&DataKey::Acuerdo(id))
    }

    /// La propuesta abierta de otra fecha de fin, si hay una.
    pub fn fin_propuesto(env: Env, id: u64) -> Option<FinPropuesto> {
        env.storage().persistent().get(&DataKey::Fin(id))
    }

    /// Cuánto vale hoy lo guardado de una garantía, con su rendimiento.
    pub fn valor_actual(env: Env, id: u64) -> Result<i128, Error> {
        let g = cargar(&env, id)?;
        Ok(match (config(&env).boveda, g.cuotas) {
            (Some(b), c) if c > 0 => BovedaClient::new(&env, &b).valor(&c),
            _ => g.saldo,
        })
    }

    // ------------------------------------------------------------- inicio

    /// La administradora crea la garantía y paga la tarifa, que queda
    /// retenida hasta el depósito. Antes tiene que aprobar al contrato por la
    /// tarifa en el token. Devuelve el id.
    pub fn crear(env: Env, administra: Address, terminos: Terminos) -> Result<u64, Error> {
        administra.require_auth();
        validar(&env, &administra, &terminos)?;
        let cfg = config(&env);

        let id = Self::cantidad(env.clone()) + 1;
        env.storage().instance().set(&DataKey::Contador, &id);
        extender_instancia(&env);

        if cfg.tarifa > 0 {
            let contrato = env.current_contract_address();
            token::TokenClient::new(&env, &cfg.token).transfer_from(
                &contrato,
                &administra,
                &contrato,
                &cfg.tarifa,
            );
        }

        let g = Garantia {
            administra: administra.clone(),
            creada_en: ahora(&env),
            terminos: terminos.clone(),
            estado: Estado::Creada,
            tarifa: cfg.tarifa,
            saldo: 0,
            cuotas: 0,
            reclamado: 0,
            rubros: Vec::new(&env),
            reclamo_en: 0,
            mediacion_en: 0,
            arbitraje_en: 0,
            al_propietario: 0,
            al_inquilino: 0,
            rendimiento: 0,
            hash_cierre: None,
        };
        guardar(&env, id, &g);
        Creada {
            id,
            administra,
            inquilino: terminos.inquilino,
            monto: terminos.monto,
            tarifa: cfg.tarifa,
        }
        .publish(&env);
        Ok(id)
    }

    /// La administradora cancela antes del depósito. La tarifa vuelve.
    pub fn cancelar(env: Env, id: u64) -> Result<(), Error> {
        let mut g = cargar(&env, id)?;
        g.administra.require_auth();
        exigir(&g, Estado::Creada)?;
        g.estado = Estado::Cancelada;
        guardar(&env, id, &g);
        Cancelada { id }.publish(&env);
        pagar(&env, id, &g.administra, g.tarifa, Motivo::TarifaDevuelta);
        Ok(())
    }

    /// El inquilino deposita. Antes tiene que haber aprobado al contrato en el
    /// token por al menos el monto. El contrato cobra con `transfer_from` solo
    /// el monto pactado, le acuña recibos y pasa la tarifa a la tesorería.
    pub fn depositar(env: Env, id: u64, terminos: Terminos) -> Result<(), Error> {
        let mut g = cargar(&env, id)?;
        g.terminos.inquilino.require_auth();
        exigir(&g, Estado::Creada)?;
        if terminos != g.terminos {
            return Err(Error::TerminosDistintos);
        }
        if ahora(&env) >= g.terminos.fin {
            return Err(Error::FinInvalido);
        }
        let cfg = config(&env);
        let contrato = env.current_contract_address();
        let usdc = token::TokenClient::new(&env, &cfg.token);
        let monto = g.terminos.monto;
        usdc.transfer_from(&contrato, &g.terminos.inquilino, &contrato, &monto);

        if g.terminos.invertir {
            let b = cfg.boveda.as_ref().ok_or(Error::SinBoveda)?;
            usdc.transfer(&contrato, b, &monto);
            g.cuotas = BovedaClient::new(&env, b).depositar(&contrato, &monto);
            if g.cuotas <= 0 {
                return Err(Error::BovedaInvalida);
            }
        }
        g.saldo = monto;
        g.estado = Estado::Activa;
        guardar(&env, id, &g);

        ReciboClient::new(&env, &cfg.recibo).mint(&g.terminos.inquilino, &monto);
        let mut t = Self::totales(env.clone());
        t.depositado += monto;
        t.en_guarda += monto;
        if g.terminos.invertir {
            t.invertido += monto;
        }
        t.tarifas += g.tarifa;
        guardar_totales(&env, &t);

        Depositada {
            id,
            inquilino: g.terminos.inquilino.clone(),
            monto,
        }
        .publish(&env);
        pagar(&env, id, &cfg.tesoreria, g.tarifa, Motivo::Tarifa);
        Ok(())
    }

    // ------------------------------------------------------------- salidas

    /// La administradora devuelve toda la garantía, cuando quiera.
    pub fn liberar(env: Env, id: u64) -> Result<(), Error> {
        let mut g = cargar(&env, id)?;
        g.administra.require_auth();
        exigir(&g, Estado::Activa)?;
        cerrar(&env, id, &mut g, 0, Motivo::Liberada, None);
        Ok(())
    }

    /// Durante el alquiler, una de las partes propone otra fecha de fin: antes
    /// (salida anticipada) o después (prórroga). Otra propuesta la reemplaza.
    pub fn proponer_fin(env: Env, id: u64, por: Address, fin: u64) -> Result<(), Error> {
        por.require_auth();
        let g = cargar(&env, id)?;
        lado(&g, &por)?;
        fin_valido(&env, &g, fin)?;
        let key = DataKey::Fin(id);
        env.storage().persistent().set(
            &key,
            &FinPropuesto {
                por: por.clone(),
                fin,
            },
        );
        env.storage()
            .persistent()
            .extend_ttl(&key, TTL_UMBRAL, env.storage().max_ttl());
        extender_instancia(&env);
        CambioDeFin { id, por, fin }.publish(&env);
        Ok(())
    }

    /// La otra parte firma la misma fecha y el alquiler pasa a terminar ese
    /// día. Una propuesta vence cuando llega su fecha: aceptarla después le
    /// comería a la administradora el plazo para reclamar.
    pub fn aceptar_fin(env: Env, id: u64, por: Address, fin: u64) -> Result<(), Error> {
        por.require_auth();
        let mut g = cargar(&env, id)?;
        let p = Self::fin_propuesto(env.clone(), id).ok_or(Error::SinAcuerdo)?;
        if lado(&g, &por)? == lado(&g, &p.por)? {
            return Err(Error::MismaParte);
        }
        if p.fin != fin {
            return Err(Error::AcuerdoDistinto);
        }
        fin_valido(&env, &g, fin)?;
        let antes = g.terminos.fin;
        g.terminos.fin = fin;
        guardar(&env, id, &g);
        env.storage().persistent().remove(&DataKey::Fin(id));
        FinCambiado { id, antes, fin }.publish(&env);
        Ok(())
    }

    /// Da de baja la propuesta de otra fecha: quien la hizo la retira, o la otra
    /// parte la rechaza. El alquiler sigue terminando cuando decía.
    pub fn cancelar_fin(env: Env, id: u64, por: Address) -> Result<(), Error> {
        por.require_auth();
        let g = cargar(&env, id)?;
        lado(&g, &por)?;
        Self::fin_propuesto(env.clone(), id).ok_or(Error::SinAcuerdo)?;
        env.storage().persistent().remove(&DataKey::Fin(id));
        extender_instancia(&env);
        FinDescartado { id, por }.publish(&env);
        Ok(())
    }

    /// Si nadie reclamó a tiempo, cualquiera devuelve el 100 % al inquilino.
    pub fn devolver_sin_reclamo(env: Env, id: u64) -> Result<(), Error> {
        let mut g = cargar(&env, id)?;
        exigir(&g, Estado::Activa)?;
        if ahora(&env) < g.terminos.fin + g.terminos.plazos.reclamo {
            return Err(Error::TodaviaEnPlazo);
        }
        cerrar(&env, id, &mut g, 0, Motivo::SinReclamo, None);
        Ok(())
    }

    /// Terminado el alquiler y dentro del plazo, la administradora reclama por
    /// rubros, cada uno con la huella de su prueba. Lo que no reclama vuelve en
    /// el acto (con bóveda, lo que respaldan las cuotas enteras; el resto llega
    /// al cierre).
    pub fn reclamar(env: Env, id: u64, rubros: Vec<Rubro>) -> Result<(), Error> {
        let mut g = cargar(&env, id)?;
        g.administra.require_auth();
        exigir(&g, Estado::Activa)?;
        let t = ahora(&env);
        if t < g.terminos.fin {
            return Err(Error::AntesDelFin);
        }
        if t >= g.terminos.fin + g.terminos.plazos.reclamo {
            return Err(Error::FueraDePlazo);
        }
        if rubros.is_empty() || rubros.len() > MAX_RUBROS {
            return Err(Error::RubrosInvalidos);
        }
        let mut monto: i128 = 0;
        for (i, r) in rubros.iter().enumerate() {
            if r.monto <= 0 {
                return Err(Error::MontoInvalido);
            }
            no_vacio(&r.prueba)?;
            // La misma prueba no puede sostener dos rubros.
            if rubros.iter().skip(i + 1).any(|o| o.prueba == r.prueba) {
                return Err(Error::RubrosInvalidos);
            }
            monto = monto
                .checked_add(r.monto)
                .ok_or(Error::ReclamoExcedeSaldo)?;
        }
        if monto > g.saldo {
            return Err(Error::ReclamoExcedeSaldo);
        }

        g.reclamado = monto;
        g.rubros = rubros.clone();
        g.reclamo_en = t;
        g.estado = Estado::Reclamada;
        Reclamo { id, monto, rubros }.publish(&env);

        let capital = g.saldo - monto;
        if capital > 0 {
            let real = sacar(&env, &mut g, capital);
            let rend = real - capital;
            g.al_inquilino += real;
            g.rendimiento += rend;
            guardar(&env, id, &g);
            let mut tt = Self::totales(env.clone());
            tt.en_guarda -= capital;
            if g.terminos.invertir {
                tt.invertido -= capital;
            }
            tt.al_inquilino += real;
            tt.rendimiento += rend;
            guardar_totales(&env, &tt);
            pagar(&env, id, &g.terminos.inquilino, real, Motivo::NoReclamado);
        } else {
            guardar(&env, id, &g);
        }
        Ok(())
    }

    /// El inquilino acepta el reclamo: lo reclamado va al propietario.
    pub fn aceptar_reclamo(env: Env, id: u64) -> Result<(), Error> {
        let mut g = cargar(&env, id)?;
        g.terminos.inquilino.require_auth();
        exigir(&g, Estado::Reclamada)?;
        let r = g.reclamado;
        cerrar(&env, id, &mut g, r, Motivo::ReclamoAceptado, None);
        Ok(())
    }

    /// Si el inquilino no respondió a tiempo, el reclamo queda firme y
    /// cualquiera ejecuta el pago.
    pub fn ejecutar_reclamo_firme(env: Env, id: u64) -> Result<(), Error> {
        let mut g = cargar(&env, id)?;
        exigir(&g, Estado::Reclamada)?;
        if ahora(&env) < g.reclamo_en + g.terminos.plazos.respuesta {
            return Err(Error::TodaviaEnPlazo);
        }
        let r = g.reclamado;
        cerrar(&env, id, &mut g, r, Motivo::ReclamoFirme, None);
        Ok(())
    }

    /// El inquilino disputa dentro del plazo de respuesta: empieza la mediación.
    pub fn disputar(env: Env, id: u64) -> Result<(), Error> {
        let mut g = cargar(&env, id)?;
        g.terminos.inquilino.require_auth();
        exigir(&g, Estado::Reclamada)?;
        let t = ahora(&env);
        if t >= g.reclamo_en + g.terminos.plazos.respuesta {
            return Err(Error::FueraDePlazo);
        }
        g.estado = Estado::EnMediacion;
        g.mediacion_en = t;
        guardar(&env, id, &g);
        borrar_acuerdo(&env, id);
        Disputa { id }.publish(&env);
        Ok(())
    }

    // ------------------------------------------------- acuerdo de las partes

    /// Una parte propone un reparto (entre 0 y lo reclamado para el
    /// propietario) con la huella del acuerdo firmado. Se puede hacer desde el
    /// reclamo hasta el cierre. Una propuesta nueva reemplaza a la anterior, y
    /// vale solo en la etapa en que se hizo: al pasar a mediación, a arbitraje
    /// o al cerrar, se borra.
    pub fn proponer_acuerdo(
        env: Env,
        id: u64,
        por: Address,
        al_propietario: i128,
        hash: BytesN<32>,
    ) -> Result<(), Error> {
        por.require_auth();
        let g = cargar(&env, id)?;
        en_disputa(&g)?;
        lado(&g, &por)?;
        if al_propietario < 0 || al_propietario > g.reclamado {
            return Err(Error::ExcedeReclamo);
        }
        no_vacio(&hash)?;
        let a = Acuerdo {
            por: por.clone(),
            al_propietario,
            hash: hash.clone(),
        };
        let key = DataKey::Acuerdo(id);
        env.storage().persistent().set(&key, &a);
        env.storage()
            .persistent()
            .extend_ttl(&key, TTL_UMBRAL, env.storage().max_ttl());
        extender_instancia(&env);
        AcuerdoPropuesto {
            id,
            por,
            al_propietario,
            hash,
        }
        .publish(&env);
        Ok(())
    }

    /// La otra parte acepta la propuesta con los mismos valores y se cierra.
    pub fn aceptar_acuerdo(
        env: Env,
        id: u64,
        por: Address,
        al_propietario: i128,
        hash: BytesN<32>,
    ) -> Result<(), Error> {
        por.require_auth();
        let mut g = cargar(&env, id)?;
        en_disputa(&g)?;
        let key = DataKey::Acuerdo(id);
        let a: Acuerdo = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(Error::SinAcuerdo)?;
        if lado(&g, &por)? == lado(&g, &a.por)? {
            return Err(Error::MismaParte);
        }
        if a.al_propietario != al_propietario || a.hash != hash {
            return Err(Error::AcuerdoDistinto);
        }
        cerrar(
            &env,
            id,
            &mut g,
            al_propietario,
            Motivo::Acuerdo,
            Some(hash),
        );
        Ok(())
    }

    // ------------------------------------------------------------ mediación

    /// El mediador registra el reparto del acta de acuerdo que las partes
    /// firmaron ante él, entre 0 y lo reclamado.
    pub fn registrar_acta(
        env: Env,
        id: u64,
        al_propietario: i128,
        hash_acta: BytesN<32>,
    ) -> Result<(), Error> {
        let mut g = cargar(&env, id)?;
        g.terminos.mediador.require_auth();
        exigir(&g, Estado::EnMediacion)?;
        if ahora(&env) >= g.mediacion_en + g.terminos.plazos.mediacion {
            return Err(Error::FueraDePlazo);
        }
        if al_propietario < 0 || al_propietario > g.reclamado {
            return Err(Error::ExcedeReclamo);
        }
        no_vacio(&hash_acta)?;
        cerrar(
            &env,
            id,
            &mut g,
            al_propietario,
            Motivo::ActaMediacion,
            Some(hash_acta),
        );
        Ok(())
    }

    /// El mediador certifica que no hubo acuerdo: empieza el arbitraje.
    pub fn sin_acuerdo(env: Env, id: u64, hash_acta: BytesN<32>) -> Result<(), Error> {
        let mut g = cargar(&env, id)?;
        g.terminos.mediador.require_auth();
        exigir(&g, Estado::EnMediacion)?;
        no_vacio(&hash_acta)?;
        a_arbitraje(&env, id, &mut g, Some(hash_acta));
        Ok(())
    }

    /// Si la mediación venció sin acta, cualquiera pasa la garantía al arbitraje.
    pub fn pasar_a_arbitraje(env: Env, id: u64) -> Result<(), Error> {
        let mut g = cargar(&env, id)?;
        exigir(&g, Estado::EnMediacion)?;
        if ahora(&env) < g.mediacion_en + g.terminos.plazos.mediacion {
            return Err(Error::TodaviaEnPlazo);
        }
        a_arbitraje(&env, id, &mut g, None);
        Ok(())
    }

    // ------------------------------------------------------------ arbitraje

    /// El árbitro decide cuánto va al propietario, entre 0 y lo reclamado.
    pub fn laudar(
        env: Env,
        id: u64,
        al_propietario: i128,
        hash_laudo: BytesN<32>,
    ) -> Result<(), Error> {
        let mut g = cargar(&env, id)?;
        g.terminos.arbitro.require_auth();
        exigir(&g, Estado::EnArbitraje)?;
        if ahora(&env) >= g.arbitraje_en + g.terminos.plazos.arbitraje {
            return Err(Error::FueraDePlazo);
        }
        if al_propietario < 0 || al_propietario > g.reclamado {
            return Err(Error::ExcedeReclamo);
        }
        no_vacio(&hash_laudo)?;
        cerrar(
            &env,
            id,
            &mut g,
            al_propietario,
            Motivo::Laudo,
            Some(hash_laudo),
        );
        Ok(())
    }

    /// Si el árbitro no decidió a tiempo, cualquiera devuelve todo al inquilino.
    pub fn liquidar_sin_laudo(env: Env, id: u64) -> Result<(), Error> {
        let mut g = cargar(&env, id)?;
        exigir(&g, Estado::EnArbitraje)?;
        if ahora(&env) < g.arbitraje_en + g.terminos.plazos.arbitraje {
            return Err(Error::TodaviaEnPlazo);
        }
        cerrar(&env, id, &mut g, 0, Motivo::ArbitroSinDecidir, None);
        Ok(())
    }

    // --------------------------------------------------------------- varios

    /// Cobra un pago que quedó retenido porque la cuenta no podía recibir el
    /// token (por ejemplo, borró su línea de confianza). Lo manda a `destino`.
    /// Una cuenta que el emisor congeló solo puede cobrar en ella misma: el
    /// contrato no sirve para saltear un congelamiento. El chequeo usa la
    /// interfaz de un Stellar Asset Contract, como el USDC del despliegue.
    pub fn retirar(env: Env, cuenta: Address, destino: Address) -> Result<i128, Error> {
        cuenta.require_auth();
        let cfg = config(&env);
        // Sin línea de confianza el token no contesta: tampoco vale para otra cuenta.
        if destino != cuenta
            && token::StellarAssetClient::new(&env, &cfg.token).try_authorized(&cuenta)
                != Ok(Ok(true))
        {
            return Err(Error::CuentaCongelada);
        }
        let key = DataKey::Retirable(cuenta.clone());
        let monto: i128 = env.storage().persistent().get(&key).unwrap_or(0);
        if monto <= 0 {
            return Err(Error::NadaQueRetirar);
        }
        // Primero se borra el saldo y después se transfiere.
        env.storage().persistent().remove(&key);
        extender_instancia(&env);
        token::TokenClient::new(&env, &cfg.token).transfer(
            &env.current_contract_address(),
            &destino,
            &monto,
        );
        Retirado {
            cuenta,
            destino,
            monto,
        }
        .publish(&env);
        Ok(monto)
    }

    /// Historial público de una cuenta: garantías cerradas como inquilino y
    /// como administradora. Sin datos personales.
    pub fn historial(env: Env, cuenta: Address) -> Historial {
        env.storage()
            .persistent()
            .get(&DataKey::Historial(cuenta))
            .unwrap_or_default()
    }

    /// Cualquiera puede renovar el almacenamiento del historial de una cuenta.
    pub fn extender_historial(env: Env, cuenta: Address) {
        let key = DataKey::Historial(cuenta);
        if env.storage().persistent().has(&key) {
            env.storage()
                .persistent()
                .extend_ttl(&key, TTL_UMBRAL, env.storage().max_ttl());
        }
    }

    pub fn retirable(env: Env, cuenta: Address) -> i128 {
        env.storage()
            .persistent()
            .get(&DataKey::Retirable(cuenta))
            .unwrap_or(0)
    }

    /// Cualquiera puede renovar el almacenamiento de una garantía para que no
    /// se archive en un alquiler de años.
    pub fn extender(env: Env, id: u64) -> Result<(), Error> {
        cargar(&env, id)?;
        env.storage().persistent().extend_ttl(
            &DataKey::Garantia(id),
            TTL_UMBRAL,
            env.storage().max_ttl(),
        );
        extender_instancia(&env);
        Ok(())
    }
}

// ------------------------------------------------------------------ ayudas

fn ahora(env: &Env) -> u64 {
    env.ledger().timestamp()
}

fn config(env: &Env) -> Config {
    env.storage()
        .instance()
        .get(&DataKey::Config)
        .unwrap_or_else(|| panic_with_error!(env, Error::SinConfiguracion))
}

fn no_vacio(h: &BytesN<32>) -> Result<(), Error> {
    if h.to_array() == [0u8; 32] {
        Err(Error::HashVacio)
    } else {
        Ok(())
    }
}

fn validar(env: &Env, administra: &Address, t: &Terminos) -> Result<(), Error> {
    if t.monto <= 0 {
        return Err(Error::MontoInvalido);
    }
    // La administradora puede ser el propietario (dueño que alquila directo).
    // Fuera de eso, cada rol es una cuenta distinta.
    let lado_dueno = [administra, &t.propietario];
    if lado_dueno.contains(&&t.inquilino)
        || lado_dueno.contains(&&t.mediador)
        || lado_dueno.contains(&&t.arbitro)
        || t.inquilino == t.mediador
        || t.inquilino == t.arbitro
        || t.mediador == t.arbitro
    {
        return Err(Error::PartesRepetidas);
    }
    // Ningún rol puede ser el propio contrato, el recibo o la bóveda: lo que
    // se les pagara quedaría trabado o regalado.
    let cfg = config(env);
    if t.invertir && cfg.boveda.is_none() {
        return Err(Error::SinBoveda);
    }
    let mut internas = Vec::new(env);
    internas.push_back(env.current_contract_address());
    internas.push_back(cfg.recibo.clone());
    if let Some(b) = &cfg.boveda {
        internas.push_back(b.clone());
        if let Ok(Ok(v)) = BovedaClient::new(env, b).try_vault() {
            internas.push_back(v);
        }
    }
    for rol in [&t.propietario, &t.inquilino, &t.mediador, &t.arbitro] {
        if internas.contains(rol) {
            return Err(Error::CuentaInvalida);
        }
    }
    let p = &t.plazos;
    for x in [p.reclamo, p.respuesta, p.mediacion, p.arbitraje] {
        if x < cfg.min_plazo || x > MAX_PLAZO {
            return Err(Error::PlazoInvalido);
        }
    }
    // Las acciones del alquiler prescriben en un año (art. 120, Ley 7527):
    // reclamo, respuesta, conciliación y arbitraje tienen que entrar en ese año.
    if p.reclamo + p.respuesta + p.mediacion + p.arbitraje > MAX_PLAZO {
        return Err(Error::PlazoInvalido);
    }
    let now = ahora(env);
    if t.fin <= now || t.fin > now + MAX_DURACION {
        return Err(Error::FinInvalido);
    }
    no_vacio(&t.hash_contrato)?;
    no_vacio(&t.acta_entrada)
}

fn exigir(g: &Garantia, estado: Estado) -> Result<(), Error> {
    if g.estado == estado {
        Ok(())
    } else {
        Err(Error::EstadoInvalido)
    }
}

/// La fecha de fin se cambia solo con la plata guardada y antes de que termine
/// el alquiler, y por una fecha futura distinta.
fn fin_valido(env: &Env, g: &Garantia, fin: u64) -> Result<(), Error> {
    exigir(g, Estado::Activa)?;
    let t = ahora(env);
    if t >= g.terminos.fin || fin <= t || fin > g.creada_en + MAX_DURACION || fin == g.terminos.fin
    {
        return Err(Error::FinInvalido);
    }
    Ok(())
}

/// Un acuerdo solo tiene sentido con un reclamo abierto.
fn en_disputa(g: &Garantia) -> Result<(), Error> {
    match g.estado {
        Estado::Reclamada | Estado::EnMediacion | Estado::EnArbitraje => Ok(()),
        _ => Err(Error::EstadoInvalido),
    }
}

/// `true` para el lado del dueño (administradora o propietario), `false` para
/// el inquilino. Cualquier otra cuenta no es parte.
fn lado(g: &Garantia, quien: &Address) -> Result<bool, Error> {
    if *quien == g.administra || *quien == g.terminos.propietario {
        Ok(true)
    } else if *quien == g.terminos.inquilino {
        Ok(false)
    } else {
        Err(Error::NoEsParte)
    }
}

/// Empieza el arbitraje. Su plazo corre desde que vence la mediación, aunque
/// nadie haya movido el estado a tiempo: así la disputa entra en la suma de los
/// plazos, que `validar` limita a un año.
///
/// Si la garantía pasa tarde, el árbitro igual tiene `VENTANA_ARBITRO` (o su
/// plazo entero, si es más corto) desde este momento: demorar el pase no deja
/// al propietario sin laudo. Solo en ese caso el total puede pasarse del año:
/// la ventana corre desde el pase, que puede hacer cualquiera apenas vence la
/// conciliación.
fn a_arbitraje(env: &Env, id: u64, g: &mut Garantia, hash: Option<BytesN<32>>) {
    let p = &g.terminos.plazos;
    let t = ahora(env);
    let ya_corrido_como_mucho = p.arbitraje - p.arbitraje.min(VENTANA_ARBITRO);
    g.estado = Estado::EnArbitraje;
    g.arbitraje_en = t
        .min(g.mediacion_en + p.mediacion)
        .max(t.saturating_sub(ya_corrido_como_mucho));
    guardar(env, id, g);
    borrar_acuerdo(env, id);
    Arbitraje { id, hash }.publish(env);
}

/// Borra la propuesta de acuerdo abierta, si hay una.
fn borrar_acuerdo(env: &Env, id: u64) {
    env.storage().persistent().remove(&DataKey::Acuerdo(id));
}

fn cargar(env: &Env, id: u64) -> Result<Garantia, Error> {
    env.storage()
        .persistent()
        .get(&DataKey::Garantia(id))
        .ok_or(Error::NoExiste)
}

/// Guarda la garantía y renueva su almacenamiento y el de la instancia (la
/// configuración y los totales), que cualquier cambio de estado necesita.
fn guardar(env: &Env, id: u64, g: &Garantia) {
    let key = DataKey::Garantia(id);
    env.storage().persistent().set(&key, g);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_UMBRAL, env.storage().max_ttl());
    extender_instancia(env);
}

fn guardar_totales(env: &Env, t: &Totales) {
    env.storage().instance().set(&DataKey::Totales, t);
    extender_instancia(env);
}

fn extender_instancia(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(TTL_UMBRAL, env.storage().max_ttl());
}

/// Saca `capital` de lo guardado de la garantía y quema los recibos por ese
/// capital. Devuelve lo que se obtuvo de verdad: con bóveda incluye el
/// interés (o la pérdida) de esa parte.
///
/// Si está invertida, un retiro parcial redondea las cuotas hacia abajo: lo que sigue
/// guardado conserva siempre al menos su parte de cuotas, y nunca se paga
/// capital sin cuotas que lo respalden. Si la parte da 0 cuotas, no se toca la
/// bóveda y esa plata llega al cierre, que reparte todo lo que queda.
///
/// Si la bóveda perdió, lo que sigue guardado (lo reclamado) se cubre primero:
/// solo sale lo que sobra después de dejar cuotas que valgan ese capital. Así
/// la pérdida es del inquilino también cuando el reclamo es parcial.
fn sacar(env: &Env, g: &mut Garantia, capital: i128) -> i128 {
    let cfg = config(env);
    // Si las partes eligieron no invertir, la plata está en este contrato aunque
    // el despliegue tenga bóveda.
    let real = match cfg.boveda.as_ref().filter(|_| g.terminos.invertir) {
        Some(b) => {
            let cuotas = if capital == g.saldo {
                g.cuotas
            } else {
                let parte = g.cuotas * capital / g.saldo;
                let vale = BovedaClient::new(env, b).valor(&g.cuotas);
                let queda = g.saldo - capital;
                if vale >= g.saldo {
                    parte
                } else if vale > queda {
                    // Con pérdida, primero se cubre lo que queda guardado.
                    parte.min(g.cuotas * (vale - queda) / vale)
                } else {
                    0
                }
            };
            if cuotas > 0 {
                g.cuotas -= cuotas;
                // Lo que vale es el USDC que llegó de verdad, no lo que dice la bóveda.
                let contrato = env.current_contract_address();
                let usdc = token::TokenClient::new(env, &cfg.token);
                let antes = usdc.balance(&contrato);
                BovedaClient::new(env, b).retirar(&contrato, &cuotas);
                usdc.balance(&contrato) - antes
            } else {
                // Sin cuotas no hay USDC que respalde ese capital: no se paga
                // con plata de otras garantías.
                0
            }
        }
        None => capital,
    };
    g.saldo -= capital;
    ReciboClient::new(env, &cfg.recibo).quemar(&g.terminos.inquilino, &capital);
    real
}

/// Transfiere `monto` desde el contrato. Si la transferencia falla (la cuenta
/// no puede recibir el token), el monto queda a su nombre para `retirar`: así
/// un pago nunca traba un cierre.
fn pagar(env: &Env, id: u64, a: &Address, monto: i128, motivo: Motivo) {
    if monto <= 0 {
        return;
    }
    let pagado = matches!(
        token::TokenClient::new(env, &config(env).token).try_transfer(
            &env.current_contract_address(),
            a,
            &monto,
        ),
        Ok(Ok(()))
    );
    if pagado {
        Pago {
            id,
            a: a.clone(),
            monto,
            motivo,
        }
        .publish(env);
    } else {
        let key = DataKey::Retirable(a.clone());
        let previo: i128 = env.storage().persistent().get(&key).unwrap_or(0);
        env.storage().persistent().set(&key, &(previo + monto));
        env.storage()
            .persistent()
            .extend_ttl(&key, TTL_UMBRAL, env.storage().max_ttl());
        PagoRetenido {
            id,
            cuenta: a.clone(),
            monto,
            motivo,
        }
        .publish(env);
    }
}

/// Saca todo lo guardado, paga `al_propietario` (o lo que alcance, si la
/// bóveda perdió) al propietario y el resto al inquilino, y cierra. El estado
/// se guarda antes de transferir.
fn cerrar(
    env: &Env,
    id: u64,
    g: &mut Garantia,
    al_propietario: i128,
    motivo: Motivo,
    hash: Option<BytesN<32>>,
) {
    let capital = g.saldo;
    let real = if capital > 0 {
        sacar(env, g, capital)
    } else {
        0
    };
    let al_prop = al_propietario.min(real);
    let al_inq = real - al_prop;
    let rend = real - capital;

    g.al_propietario += al_prop;
    g.al_inquilino += al_inq;
    g.rendimiento += rend;
    g.estado = Estado::Cerrada;
    g.hash_cierre = hash;
    guardar(env, id, g);
    borrar_acuerdo(env, id);
    env.storage().persistent().remove(&DataKey::Fin(id));

    let mut t: Totales = env
        .storage()
        .instance()
        .get(&DataKey::Totales)
        .unwrap_or_default();
    t.en_guarda -= capital;
    if g.terminos.invertir {
        t.invertido -= capital;
    }
    t.al_propietario += al_prop;
    t.al_inquilino += al_inq;
    t.rendimiento += rend;
    guardar_totales(env, &t);

    anotar_historial(env, g);
    pagar(env, id, &g.terminos.propietario, al_prop, motivo);
    pagar(env, id, &g.terminos.inquilino, al_inq, motivo);
    Cerrada {
        id,
        motivo,
        al_propietario: g.al_propietario,
        al_inquilino: g.al_inquilino,
        rendimiento: g.rendimiento,
    }
    .publish(env);
}

/// Suma una garantía cerrada al historial del inquilino y de la administradora,
/// las dos cuentas que firmaron. El propietario no firma al crear, así que no
/// se le anota nada: nadie puede ensuciar el historial de un tercero.
fn anotar_historial(env: &Env, g: &Garantia) {
    let disputa = g.mediacion_en > 0;
    let reclamo = g.reclamado > 0;

    anotar(env, &g.terminos.inquilino, |h| {
        h.como_inquilino += 1;
        if g.al_propietario == 0 {
            h.devueltas_completas += 1;
        }
        if disputa {
            h.disputas += 1;
        }
    });
    anotar(env, &g.administra, |h| {
        h.como_dueno += 1;
        if reclamo {
            h.con_reclamo += 1;
        }
        if disputa {
            h.disputas += 1;
        }
    });
}

fn anotar(env: &Env, cuenta: &Address, cambio: impl FnOnce(&mut Historial)) {
    let key = DataKey::Historial(cuenta.clone());
    let mut h: Historial = env.storage().persistent().get(&key).unwrap_or_default();
    cambio(&mut h);
    env.storage().persistent().set(&key, &h);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_UMBRAL, env.storage().max_ttl());
}
