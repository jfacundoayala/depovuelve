//! Garantía de alquiler en USDC.
//!
//! Un solo contrato guarda muchas garantías. No tiene admin ni upgrade:
//! ninguna cuenta puede mover la plata por fuera de estas reglas.
//!
//! 1. El propietario crea la garantía con el inquilino, un mediador, el monto,
//!    el fin del alquiler y los plazos.
//! 2. El inquilino aprueba al contrato en el token (`approve`) y deposita. El
//!    contrato cobra con `transfer_from`, solo el monto pactado.
//! 3. La plata queda en el contrato hasta que una regla la mueve:
//!    - el propietario la libera antes: todo vuelve al inquilino;
//!    - nadie reclama a tiempo: cualquiera ejecuta la devolución del 100 %;
//!    - el propietario reclama con prueba: lo no reclamado vuelve en el acto;
//!    - el inquilino acepta (se paga lo reclamado) o disputa;
//!    - si el inquilino calla, el reclamo queda firme;
//!    - en disputa, el mediador decide entre 0 y lo reclamado;
//!    - si el mediador no decide a tiempo, todo vuelve al inquilino.
//!
//! Cada estado tiene una salida por defecto: nadie traba la plata quedándose
//! callado.

#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, token,
    Address, BytesN, Env,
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

const DIA_EN_LEDGERS: u32 = 17_280;
const TTL_UMBRAL: u32 = 30 * DIA_EN_LEDGERS;

#[contracttype]
#[derive(Clone)]
enum DataKey {
    /// El único token que acepta este despliegue (USDC).
    Token,
    /// Plazo mínimo de este despliegue, fijado en el constructor.
    MinPlazo,
    /// Cantidad de garantías creadas (también es el último id).
    Contador,
    /// Sumas de todo lo que entró y salió del contrato.
    Totales,
    Garantia(u64),
    /// Pagos que no se pudieron transferir y esperan `retirar`.
    Retirable(Address),
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Estado {
    /// Creada por el propietario, esperando el depósito.
    Creada,
    /// La plata está en el contrato.
    Activa,
    /// El propietario reclamó una parte y corre el plazo de respuesta.
    Reclamada,
    /// El inquilino disputó y decide el mediador.
    EnDisputa,
    Cerrada,
    Cancelada,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Plazos {
    /// Desde el fin del alquiler, para que el propietario reclame.
    pub reclamo: u64,
    /// Desde el reclamo, para que el inquilino acepte o dispute.
    pub respuesta: u64,
    /// Desde la disputa, para que el mediador decida.
    pub mediador: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Terminos {
    pub inquilino: Address,
    /// Quien decide si hay disputa. Puede ser una inmobiliaria, un colegio
    /// de corredores o un centro de mediación que las dos partes aceptan.
    pub mediador: Address,
    /// Monto de la garantía en la unidad mínima del token (7 decimales).
    pub monto: i128,
    /// Fin del alquiler (segundos Unix).
    pub fin: u64,
    pub plazos: Plazos,
    /// Huella SHA-256 del contrato de alquiler firmado. Nunca el archivo.
    pub hash_contrato: BytesN<32>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Garantia {
    pub propietario: Address,
    pub terminos: Terminos,
    pub estado: Estado,
    /// Lo que todavía está guardado en el contrato para esta garantía.
    pub saldo: i128,
    /// Lo que reclamó el propietario.
    pub reclamado: i128,
    pub hash_prueba: Option<BytesN<32>>,
    pub reclamo_en: u64,
    pub disputa_en: u64,
    pub al_propietario: i128,
    pub al_inquilino: i128,
}

/// Sumas públicas de todo el contrato, para la página de transparencia.
#[contracttype]
#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct Totales {
    pub depositado: i128,
    pub al_inquilino: i128,
    pub al_propietario: i128,
    /// Lo que está guardado ahora: depositado menos lo pagado.
    pub en_guarda: i128,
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
    LaudoExcedeReclamo = 12,
    HashVacio = 13,
    NadaQueRetirar = 14,
}

#[contractevent]
pub struct Creada {
    #[topic]
    pub id: u64,
    #[topic]
    pub propietario: Address,
    #[topic]
    pub inquilino: Address,
    pub monto: i128,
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
    pub hash_prueba: BytesN<32>,
}

#[contractevent]
pub struct Disputa {
    #[topic]
    pub id: u64,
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
}

/// Un pago que no se pudo transferir y quedó a nombre de la cuenta.
#[contractevent]
pub struct PagoRetenido {
    #[topic]
    pub cuenta: Address,
    pub monto: i128,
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
    /// El propietario liberó la garantía.
    Liberada,
    /// Nadie reclamó a tiempo.
    SinReclamo,
    /// La parte que el propietario no reclamó.
    NoReclamado,
    ReclamoAceptado,
    /// El inquilino no respondió a tiempo.
    ReclamoFirme,
    Laudo,
    /// El mediador no decidió a tiempo.
    MediadorSinDecidir,
}

#[contract]
pub struct GarantiaContract;

#[contractimpl]
impl GarantiaContract {
    /// Al desplegar se fija el único token que se acepta (USDC) y el plazo
    /// mínimo. Quedan grabados y nadie los puede cambiar.
    pub fn __constructor(env: Env, token: Address, min_plazo: u64) {
        if !(MIN_PLAZO..=MAX_PLAZO).contains(&min_plazo) {
            panic_with_error!(&env, Error::PlazoInvalido);
        }
        env.storage().instance().set(&DataKey::Token, &token);
        env.storage().instance().set(&DataKey::MinPlazo, &min_plazo);
    }

    pub fn token(env: Env) -> Address {
        env.storage().instance().get(&DataKey::Token).unwrap()
    }

    pub fn min_plazo(env: Env) -> u64 {
        env.storage().instance().get(&DataKey::MinPlazo).unwrap()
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

    /// El propietario crea la garantía. Devuelve el id.
    pub fn crear(env: Env, propietario: Address, terminos: Terminos) -> Result<u64, Error> {
        propietario.require_auth();
        validar(&env, &propietario, &terminos)?;

        let id = Self::cantidad(env.clone()) + 1;
        env.storage().instance().set(&DataKey::Contador, &id);
        extender_instancia(&env);

        let g = Garantia {
            propietario: propietario.clone(),
            terminos: terminos.clone(),
            estado: Estado::Creada,
            saldo: 0,
            reclamado: 0,
            hash_prueba: None,
            reclamo_en: 0,
            disputa_en: 0,
            al_propietario: 0,
            al_inquilino: 0,
        };
        guardar(&env, id, &g);
        Creada {
            id,
            propietario,
            inquilino: terminos.inquilino,
            monto: terminos.monto,
        }
        .publish(&env);
        Ok(id)
    }

    /// El propietario cancela una garantía que todavía no se depositó.
    pub fn cancelar(env: Env, id: u64) -> Result<(), Error> {
        let mut g = cargar(&env, id)?;
        g.propietario.require_auth();
        exigir(&g, Estado::Creada)?;
        g.estado = Estado::Cancelada;
        guardar(&env, id, &g);
        Cancelada { id }.publish(&env);
        Ok(())
    }

    /// El inquilino deposita. Antes tiene que haber aprobado al contrato en
    /// el token por al menos el monto (`approve`). El contrato cobra con
    /// `transfer_from` y solo el monto pactado.
    ///
    /// El inquilino manda los mismos términos que leyó: si el propietario
    /// creó otra cosa, el depósito falla.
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

        let contrato = env.current_contract_address();
        token::TokenClient::new(&env, &token_de(&env)).transfer_from(
            &contrato,
            &g.terminos.inquilino,
            &contrato,
            &g.terminos.monto,
        );

        g.saldo = g.terminos.monto;
        g.estado = Estado::Activa;
        guardar(&env, id, &g);

        let mut t = Self::totales(env.clone());
        t.depositado += g.terminos.monto;
        t.en_guarda += g.terminos.monto;
        guardar_totales(&env, &t);

        Depositada {
            id,
            inquilino: g.terminos.inquilino.clone(),
            monto: g.terminos.monto,
        }
        .publish(&env);
        Ok(())
    }

    /// El propietario devuelve toda la garantía, cuando quiera.
    pub fn liberar(env: Env, id: u64) -> Result<(), Error> {
        let mut g = cargar(&env, id)?;
        g.propietario.require_auth();
        exigir(&g, Estado::Activa)?;
        cerrar(&env, id, &mut g, 0, Motivo::Liberada);
        Ok(())
    }

    /// Terminado el alquiler y dentro del plazo de reclamo, el propietario
    /// reclama una parte con la huella de su prueba (fotos, facturas, acta).
    /// Lo que no reclama vuelve al inquilino en el acto.
    pub fn reclamar(env: Env, id: u64, monto: i128, hash_prueba: BytesN<32>) -> Result<(), Error> {
        let mut g = cargar(&env, id)?;
        g.propietario.require_auth();
        exigir(&g, Estado::Activa)?;
        let t = ahora(&env);
        if t < g.terminos.fin {
            return Err(Error::AntesDelFin);
        }
        if t >= g.terminos.fin + g.terminos.plazos.reclamo {
            return Err(Error::FueraDePlazo);
        }
        if monto <= 0 {
            return Err(Error::MontoInvalido);
        }
        if monto > g.saldo {
            return Err(Error::ReclamoExcedeSaldo);
        }
        if es_vacio(&hash_prueba) {
            return Err(Error::HashVacio);
        }

        let devolver = g.saldo - monto;
        g.saldo = monto;
        g.reclamado = monto;
        g.hash_prueba = Some(hash_prueba.clone());
        g.reclamo_en = t;
        g.estado = Estado::Reclamada;
        g.al_inquilino += devolver;
        guardar(&env, id, &g);

        Reclamo {
            id,
            monto,
            hash_prueba,
        }
        .publish(&env);
        pagar(
            &env,
            id,
            &g.terminos.inquilino,
            devolver,
            Motivo::NoReclamado,
            false,
        );
        Ok(())
    }

    /// Si el propietario no reclamó a tiempo, cualquiera puede ejecutar la
    /// devolución del 100 % al inquilino.
    pub fn devolver_sin_reclamo(env: Env, id: u64) -> Result<(), Error> {
        let mut g = cargar(&env, id)?;
        exigir(&g, Estado::Activa)?;
        if ahora(&env) < g.terminos.fin + g.terminos.plazos.reclamo {
            return Err(Error::TodaviaEnPlazo);
        }
        cerrar(&env, id, &mut g, 0, Motivo::SinReclamo);
        Ok(())
    }

    /// El inquilino acepta el reclamo: lo reclamado va al propietario.
    pub fn aceptar_reclamo(env: Env, id: u64) -> Result<(), Error> {
        let mut g = cargar(&env, id)?;
        g.terminos.inquilino.require_auth();
        exigir(&g, Estado::Reclamada)?;
        let reclamado = g.reclamado;
        cerrar(&env, id, &mut g, reclamado, Motivo::ReclamoAceptado);
        Ok(())
    }

    /// El inquilino disputa el reclamo dentro del plazo de respuesta.
    pub fn disputar(env: Env, id: u64) -> Result<(), Error> {
        let mut g = cargar(&env, id)?;
        g.terminos.inquilino.require_auth();
        exigir(&g, Estado::Reclamada)?;
        let t = ahora(&env);
        if t >= g.reclamo_en + g.terminos.plazos.respuesta {
            return Err(Error::FueraDePlazo);
        }
        g.estado = Estado::EnDisputa;
        g.disputa_en = t;
        guardar(&env, id, &g);
        Disputa { id }.publish(&env);
        Ok(())
    }

    /// Si el inquilino no respondió a tiempo, el reclamo queda firme y
    /// cualquiera puede ejecutar el pago al propietario.
    pub fn ejecutar_reclamo_firme(env: Env, id: u64) -> Result<(), Error> {
        let mut g = cargar(&env, id)?;
        exigir(&g, Estado::Reclamada)?;
        if ahora(&env) < g.reclamo_en + g.terminos.plazos.respuesta {
            return Err(Error::TodaviaEnPlazo);
        }
        let reclamado = g.reclamado;
        cerrar(&env, id, &mut g, reclamado, Motivo::ReclamoFirme);
        Ok(())
    }

    /// El mediador decide cuánto va al propietario, entre 0 y lo reclamado.
    /// El resto vuelve al inquilino.
    pub fn laudar(env: Env, id: u64, al_propietario: i128) -> Result<(), Error> {
        let mut g = cargar(&env, id)?;
        g.terminos.mediador.require_auth();
        exigir(&g, Estado::EnDisputa)?;
        if ahora(&env) >= g.disputa_en + g.terminos.plazos.mediador {
            return Err(Error::FueraDePlazo);
        }
        if al_propietario < 0 {
            return Err(Error::MontoInvalido);
        }
        if al_propietario > g.reclamado {
            return Err(Error::LaudoExcedeReclamo);
        }
        cerrar(&env, id, &mut g, al_propietario, Motivo::Laudo);
        Ok(())
    }

    /// Si el mediador no decidió a tiempo, cualquiera puede devolver todo
    /// al inquilino.
    pub fn liquidar_sin_laudo(env: Env, id: u64) -> Result<(), Error> {
        let mut g = cargar(&env, id)?;
        exigir(&g, Estado::EnDisputa)?;
        if ahora(&env) < g.disputa_en + g.terminos.plazos.mediador {
            return Err(Error::TodaviaEnPlazo);
        }
        cerrar(&env, id, &mut g, 0, Motivo::MediadorSinDecidir);
        Ok(())
    }

    /// Cobra un pago que quedó retenido porque la cuenta no podía recibir
    /// USDC (por ejemplo, borró su línea de confianza). Lo manda a `destino`.
    pub fn retirar(env: Env, cuenta: Address, destino: Address) -> Result<i128, Error> {
        cuenta.require_auth();
        let key = DataKey::Retirable(cuenta.clone());
        let monto: i128 = env.storage().persistent().get(&key).unwrap_or(0);
        if monto <= 0 {
            return Err(Error::NadaQueRetirar);
        }
        // Primero se borra el saldo y después se transfiere.
        env.storage().persistent().remove(&key);
        token::TokenClient::new(&env, &token_de(&env)).transfer(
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

    pub fn retirable(env: Env, cuenta: Address) -> i128 {
        env.storage()
            .persistent()
            .get(&DataKey::Retirable(cuenta))
            .unwrap_or(0)
    }

    /// Cualquiera puede renovar el almacenamiento de una garantía para que
    /// no se archive en un alquiler de años.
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

fn ahora(env: &Env) -> u64 {
    env.ledger().timestamp()
}

fn token_de(env: &Env) -> Address {
    env.storage().instance().get(&DataKey::Token).unwrap()
}

fn es_vacio(h: &BytesN<32>) -> bool {
    h.to_array() == [0u8; 32]
}

fn validar(env: &Env, propietario: &Address, t: &Terminos) -> Result<(), Error> {
    if t.monto <= 0 {
        return Err(Error::MontoInvalido);
    }
    if *propietario == t.inquilino || *propietario == t.mediador || t.inquilino == t.mediador {
        return Err(Error::PartesRepetidas);
    }
    let min: u64 = env.storage().instance().get(&DataKey::MinPlazo).unwrap();
    for p in [t.plazos.reclamo, t.plazos.respuesta, t.plazos.mediador] {
        if p < min || p > MAX_PLAZO {
            return Err(Error::PlazoInvalido);
        }
    }
    let now = ahora(env);
    if t.fin <= now || t.fin > now + MAX_DURACION {
        return Err(Error::FinInvalido);
    }
    if es_vacio(&t.hash_contrato) {
        return Err(Error::HashVacio);
    }
    Ok(())
}

fn exigir(g: &Garantia, estado: Estado) -> Result<(), Error> {
    if g.estado == estado {
        Ok(())
    } else {
        Err(Error::EstadoInvalido)
    }
}

fn cargar(env: &Env, id: u64) -> Result<Garantia, Error> {
    env.storage()
        .persistent()
        .get(&DataKey::Garantia(id))
        .ok_or(Error::NoExiste)
}

fn guardar(env: &Env, id: u64, g: &Garantia) {
    let key = DataKey::Garantia(id);
    env.storage().persistent().set(&key, g);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_UMBRAL, env.storage().max_ttl());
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

/// Transfiere `monto` desde el contrato y lo suma a los totales. Si la
/// transferencia falla (la cuenta no puede recibir USDC), el monto queda a
/// su nombre para `retirar`: así un pago nunca traba el cierre.
fn pagar(env: &Env, id: u64, a: &Address, monto: i128, motivo: Motivo, al_propietario: bool) {
    if monto <= 0 {
        return;
    }
    let mut t: Totales = env
        .storage()
        .instance()
        .get(&DataKey::Totales)
        .unwrap_or_default();
    t.en_guarda -= monto;
    if al_propietario {
        t.al_propietario += monto;
    } else {
        t.al_inquilino += monto;
    }
    guardar_totales(env, &t);

    let pagado = matches!(
        token::TokenClient::new(env, &token_de(env)).try_transfer(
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
            cuenta: a.clone(),
            monto,
        }
        .publish(env);
    }
}

/// Paga `al_propietario` al propietario y el resto del saldo al inquilino,
/// y cierra. El estado se guarda antes de transferir.
fn cerrar(env: &Env, id: u64, g: &mut Garantia, al_propietario: i128, motivo: Motivo) {
    let al_inquilino = g.saldo - al_propietario;
    g.saldo = 0;
    g.al_propietario += al_propietario;
    g.al_inquilino += al_inquilino;
    g.estado = Estado::Cerrada;
    guardar(env, id, g);

    pagar(env, id, &g.propietario, al_propietario, motivo, true);
    pagar(env, id, &g.terminos.inquilino, al_inquilino, motivo, false);

    Cerrada {
        id,
        motivo,
        al_propietario: g.al_propietario,
        al_inquilino: g.al_inquilino,
    }
    .publish(env);
}
