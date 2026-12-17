const express = require("express");
const cors = require("cors");
const { google } = require("googleapis");
const crypto = require("crypto");
const fs = require("fs");
const webpush = require("web-push");
const path = require("path");
require("dotenv").config();
const { query, verificarConexionPostgres, cerrarPostgres } = require("./db");
const { leerNovedadesInicio, guardarNovedadesInicio } = require("./db-novedades");
const {
  asegurarEsquemaUsuariosSectores,
  migracionDatosCompletada,
  listarUsuariosDb,
  listarSectoresDb,
  guardarUsuarioDb,
  guardarSectorDb,
  eliminarUsuarioConSupervisionDb,
  eliminarSectorConHorariosDb,
} = require("./db-usuarios-sectores");
const {
  asegurarEsquemaHorarios,
  conTransaccionHorarios,
  listarTurnosFilas,
  reemplazarTurnosSector,
  listarUsoTurnosSector,
  guardarSnapshotsTurnosMes,
  obtenerSnapshotsTurnosMes,
  congelarTurnosHistoricosAntesDeEditar,
  listarCalendarioFilas,
  listarDetallesFilas,
  reemplazarCalendarioDetallesPorAlcances,
  listarOrdenFilas,
  reemplazarOrdenSector,
  guardarVisibilidadOrden,
  guardarDescansoOrden,
  registrarAuditoriaFilas,
} = require("./db-horarios");
const {
  asegurarEsquemaTareasBano,
  conTransaccionTareasBano,
  listarTareasDb,
  guardarTareaDb,
  eliminarTareasDb,
  guardarAsignacionTareaDb,
  eliminarAsignacionTareaDb,
  guardarFijasTareasDb,
  actualizarOrdenTareasDb,
  leerBanoDb,
  guardarConfiguracionBanoDb,
  guardarRegistroBanoDb,
} = require("./db-tareas-bano");
const {
  asegurarEsquemaInventarioProductos,
  listarInventarioDb,
  buscarInventarioPorCodigoDb,
  sumarInventarioDb,
  corregirInventarioDb,
  listarInventarioPendienteSheetsDb,
  confirmarInventarioSheetsDb,
  registrarErrorInventarioSheetsDb,
  actualizarFilaGoogleInventarioDb,
  listarCatalogoDb,
  buscarCatalogoPorCodigoDb,
  reemplazarCatalogoDb,
  conTransaccionInventarioProductos,
} = require("./db-inventario-productos");
const {
  asegurarEsquemaCatalogoPublico,
  obtenerEstadoCatalogoPublicoDb,
  listarRubrosPublicosDb,
  listarProductosPublicosDb,
  importarMasVendidosDb,
  obtenerEstadoCatalogoAdminDb,
  listarRubrosAdminDb,
  listarSubrubrosCatalogoDb,
  clasificarSubrubrosAutomaticamenteCatalogoDb,
  crearSubrubroCatalogoDb,
  actualizarSubrubroCatalogoDb,
  eliminarSubrubroCatalogoDb,
  crearRubroCatalogoAdminDb,
  actualizarRubroCatalogoAdminDb,
  eliminarRubroCatalogoAdminDb,
  listarProductosCatalogoAdminDb,
  listarProductosSinImagenDb,
  obtenerProductoCatalogoAdminDb,
  actualizarProductoCatalogoAdminDb,
  actualizarVisibilidadProductoCatalogoAdminDb,
  actualizarVisibilidadMasivaCatalogoAdminDb,
  confirmarCandidatoImagenCatalogoDb,
  obtenerImagenCatalogoDb,
  quitarImagenCatalogoDb,
  quitarImagenesMasivamenteCatalogoDb,
  sincronizarVisibilidadStockCatalogoDb,
  obtenerAutoStockCatalogoDb,
  guardarAutoStockCatalogoDb,
  sincronizarRubrosImportadosCatalogoDb,
} = require("./db-catalogo-publico");
const {
  asegurarEsquemaCatalogoPedidos,
  crearPedidoCatalogoDb,
  marcarWhatsappAbiertoPedidoDb,
  listarPedidosCatalogoDb,
  obtenerPedidoCatalogoAdminDb,
  actualizarEstadoPedidoCatalogoDb,
  actualizarObservacionesPedidoCatalogoDb,
  archivarPedidosDiasAnterioresDb,
  eliminarPedidoArchivadoCatalogoDb,
  obtenerResumenPedidosCatalogoDb,
  listarPedidosClienteCatalogoDb,
} = require("./db-catalogo-pedidos");
const { buscarImagenProducto, obtenerImagenNormalizadaProducto, importarImagenManual, importarImagenArchivoManual } = require("./catalogo-imagenes");
const { seleccionarImagenesImportables } = require("./catalogo-imagenes-importacion");
const {
  iniciarProcesoImagenes,
  pausarProcesoImagenes,
  obtenerEstadoProcesoImagenes,
  reanudarProcesoPendienteAlIniciar,
} = require("./catalogo-imagenes-proceso");
const {
  asegurarEsquemaVencimientos,
  listarVencimientosDb,
  establecerPrioridadManualVencimientoDb,
  crearVencimientoDb,
  actualizarVencimientoDb,
  eliminarVencimientoDb,
  buscarVencimientoPorLoteIdDb,
} = require("./db-vencimientos");
const { asegurarEsquemaLotes, listarLotesDb, listarLotesProductoDb, crearLoteDb, reemplazarLoteDb, eliminarLoteDb, eliminarLotesProductoDb, listarAlertasProductoDb, guardarAlertaLoteDb, cancelarAlertaLoteDb, listarAlertasVencidasDb, marcarAlertaEnviadaDb } = require("./db-lotes");
const { asegurarEsquemaLiquidacionHoras, guardarPeriodoLiquidacionDb, actualizarPeriodoLiquidacionDb, listarPeriodosLiquidacionDb, obtenerPeriodoLiquidacionDb, eliminarPeriodoLiquidacionDb } = require("./db-liquidacion-horas");
const { asegurarEsquemaCompras, listarFacturasComprasDb, guardarFacturaCompraDb, eliminarFacturaCompraDb, listarProveedoresComprasDb, guardarProveedorCompraDb, migrarComprasDb } = require("./db-compras");
const { asegurarEsquemaProductosProvisionales, buscarProductoProvisionalDb, listarProductosProvisionalesPendientesDb, crearProductoProvisionalDb, conciliarProductosProvisionalesDb } = require("./db-productos-provisionales");
const {
  asegurarEsquemaListasReposicion,
  conTransaccionListasReposicion,
  listarListasReposicionDb,
  reemplazarListasReposicionDb,
} = require("./db-listas-reposicion");
const {
  asegurarEsquemaAuxiliares,
  registrarActividadAdminDb,
  listarActividadAdminDb,
  reservarOperacionOfflineDb,
  finalizarOperacionOfflineDb,
  listarSuscripcionesPushDb,
  guardarSuscripcionPushDb,
  desactivarSuscripcionPushDb,
  obtenerPreferenciasNotificacionesDb,
  listarPreferenciasNotificacionesDb,
  guardarPreferenciasNotificacionesDb,
  obtenerListaEtiquetasDb,
  guardarListaEtiquetasDb,
  notificacionHorarioEjecutadaDb,
  registrarNotificacionHorarioEjecutadaDb,
  clavesNotificacionesDb,
  registrarNotificacionEnviadaDb,
  existeCentroNotificacionDb,
  registrarCentroNotificacionDb,
  listarCentroNotificacionesDb,
  marcarCentroNotificacionDb,
  registrarHistorialVencimientoDb,
  listarHistorialVencimientosDb,
} = require("./db-auxiliares");

const app = express();
app.set("trust proxy", 1);
const APP_VERSION = "19.6.0";
const APP_BUILD = "D21";
const TIME_ZONE = "America/Argentina/Buenos_Aires";
const PORT = process.env.PORT || 3000;
const SPREADSHEET_ID = normalizarTexto(process.env.SPREADSHEET_ID);
const SHEET_NAME = "Stock";
const GOOGLE_CLIENT_EMAIL = normalizarTexto(process.env.GOOGLE_CLIENT_EMAIL);
const GOOGLE_LOGIN_CLIENT_ID = normalizarTexto(process.env.GOOGLE_LOGIN_CLIENT_ID);
const GOOGLE_LOGIN_DOMAIN = normalizarTexto(process.env.GOOGLE_LOGIN_DOMAIN).toLowerCase();
const GOOGLE_PRIVATE_KEY = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n") || ""
const ADMIN_KEY = normalizarTexto(process.env.ADMIN_KEY);
const ADMIN_TOKEN_SECRET = normalizarTexto(process.env.ADMIN_TOKEN_SECRET);
const USER_SESSION_DAYS = Math.max(1, Math.min(30, Number(process.env.USER_SESSION_DAYS) || 7));
const VAPID_PUBLIC_KEY = normalizarTexto(process.env.VAPID_PUBLIC_KEY);
const VAPID_PRIVATE_KEY = normalizarTexto(process.env.VAPID_PRIVATE_KEY);
const VAPID_SUBJECT = normalizarTexto(
  process.env.VAPID_SUBJECT || "mailto:administracion@autoserviciovictor.com",
);
const PUSH_CONFIGURED = Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);
if (PUSH_CONFIGURED)
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
const ADMIN_USERNAME = normalizarTexto(
  process.env.ADMIN_USERNAME || "admin",
).toLowerCase();
const OPENAI_API_KEY = normalizarTexto(process.env.OPENAI_API_KEY);
const OPENAI_INVOICE_MODEL = normalizarTexto(process.env.OPENAI_INVOICE_MODEL || "gpt-5.6-luna");
const ES_PRODUCCION = process.env.NODE_ENV === "production";
const ALLOWED_ORIGINS = normalizarTexto(process.env.ALLOWED_ORIGINS)
  .split(",")
  .map((origen) => origen.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origen, callback) {
      if (
        !origen ||
        ALLOWED_ORIGINS.includes(origen) ||
        (!ES_PRODUCCION && ALLOWED_ORIGINS.length === 0)
      ) {
        return callback(null, true);
      }
      return callback(new Error("Origen no permitido por CORS"));
    },
  }),
);
app.disable("x-powered-by");
app.use(express.json({ limit: "12mb" }));
app.use((req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(self), microphone=(), geolocation=()",
    "Content-Security-Policy": "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  });
  if (process.env.NODE_ENV === "production") {
    res.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  next();
});

// PostgreSQL sigue siendo la fuente de datos de la app. Google Sheets se usa
// únicamente como salida operativa de Inventario para el posterior traspaso a Toro.
const INVENTORY_SHEETS_CONFIGURED = Boolean(
  SPREADSHEET_ID && GOOGLE_CLIENT_EMAIL && GOOGLE_PRIVATE_KEY,
);
const inventorySheetsAuth = INVENTORY_SHEETS_CONFIGURED
  ? new google.auth.JWT(
      GOOGLE_CLIENT_EMAIL,
      null,
      GOOGLE_PRIVATE_KEY,
      ["https://www.googleapis.com/auth/spreadsheets"],
    )
  : null;
const sheets = INVENTORY_SHEETS_CONFIGURED
  ? google.sheets({ version: "v4", auth: inventorySheetsAuth })
  : null;
const googleLoginAuth = new google.auth.OAuth2();

// V5.1.1 - Caché breve y deduplicación de lecturas para no exceder la cuota de Google Sheets.
const cacheLecturas = new Map();
const promesasLectura = new Map();
const CACHE_TTL = {
  productos: 15000,
  productosMaestros: 60000,
  vencimientos: 20000,
  reposicion: 15000,
  metadata: 300000,
  usuarios: 15000,
  sectores: 20000,
  turnosHorarios: 20000,
  calendarioHorarios: 15000,
  suscripcionesPush: 60000,
  clavesNotificaciones: 60000,
  centroNotificaciones: 30000,
};

async function leerConCache(clave, ttl, lector) {
  const ahora = Date.now();
  const guardado = cacheLecturas.get(clave);
  if (guardado && ahora - guardado.fecha < ttl) return guardado.valor;
  if (promesasLectura.has(clave)) return promesasLectura.get(clave);

  const promesa = (async () => {
    try {
      const valor = await lector();
      cacheLecturas.set(clave, { fecha: Date.now(), valor });
      return valor;
    } catch (error) {
      // Si Google limita temporalmente las lecturas, conservar el último dato conocido.
      if (guardado) return guardado.valor;
      throw error;
    } finally {
      promesasLectura.delete(clave);
    }
  })();

  promesasLectura.set(clave, promesa);
  return promesa;
}

function invalidarCache(...claves) {
  claves.forEach((clave) => cacheLecturas.delete(clave));
}

// Cola simple por recurso para soportar varios celulares sin pisar escrituras.
// Si dos dispositivos guardan el mismo producto al mismo tiempo, el segundo espera
// a que el primero termine y luego vuelve a leer el valor actualizado.
const colasPorCodigo = new Map();

async function ejecutarEnCola(codigo, tarea) {
  const clave = normalizarCodigo(codigo);
  const colaAnterior = colasPorCodigo.get(clave) || Promise.resolve();

  let liberar;
  const colaActual = new Promise((resolve) => {
    liberar = resolve;
  });
  const colaEncadenada = colaAnterior.catch(() => {}).then(() => colaActual);
  colasPorCodigo.set(clave, colaEncadenada);

  try {
    await colaAnterior.catch(() => {});
    return await tarea();
  } finally {
    liberar();
    setTimeout(() => {
      if (colasPorCodigo.get(clave) === colaEncadenada) {
        colasPorCodigo.delete(clave);
      }
    }, 100);
  }
}

function normalizarTexto(valor) {
  return String(valor ?? "").trim();
}

function expandirNotacionCientificaCodigo(texto) {
  const coincidencia = String(texto).match(
    /^([+-]?)(\d+)(?:[.,](\d+))?[eE]([+-]?\d+)$/,
  );
  if (!coincidencia) return String(texto);
  const signo = coincidencia[1] === "-" ? "-" : "";
  const enteros = coincidencia[2];
  const decimales = coincidencia[3] || "";
  const exponente = Number(coincidencia[4]);
  if (!Number.isInteger(exponente) || Math.abs(exponente) > 100)
    return String(texto);
  const digitos = enteros + decimales;
  const posicion = enteros.length + exponente;
  if (posicion <= 0) return signo + "0".repeat(-posicion) + digitos;
  if (posicion >= digitos.length)
    return signo + digitos + "0".repeat(posicion - digitos.length);
  return signo + digitos.slice(0, posicion) + "." + digitos.slice(posicion);
}

function normalizarCodigo(codigo) {
  if (codigo === null || codigo === undefined) return "";
  let texto = String(codigo)
    .replace(/\u00a0/g, " ")
    .trim()
    .replace(/^'+/, "")
    .replace(/\s+/g, "");
  if (!texto) return "";
  texto = expandirNotacionCientificaCodigo(texto);
  texto = texto.replace(/^(\d+)[.,]0+$/, "$1");
  return texto;
}


function numero(valor) {
  const n = Number(valor);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function numeroPrecio(valor) {
  if (valor === null || valor === undefined || valor === "") return null;
  if (typeof valor === "number")
    return Number.isFinite(valor) && valor >= 0 ? valor : null;
  let texto = String(valor).trim().replace(/\s/g, "").replace(/\$/g, "");
  if (!texto) return null;
  if (texto.includes(",") && texto.includes(".")) {
    texto =
      texto.lastIndexOf(",") > texto.lastIndexOf(".")
        ? texto.replace(/\./g, "").replace(",", ".")
        : texto.replace(/,/g, "");
  } else if (texto.includes(",")) {
    texto = texto.replace(/\./g, "").replace(",", ".");
  }
  const numero = Number(texto);
  return Number.isFinite(numero) && numero >= 0 ? numero : null;
}

function enteroNoNegativo(valor) {
  const n = Number(valor);
  return Number.isInteger(n) && n >= 0 ? n : null;
}

function enteroPositivo(valor) {
  const n = enteroNoNegativo(valor);
  return n !== null && n > 0 ? n : null;
}

function fechaArgentina(fecha = new Date()) {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(fecha);
  const obtener = (tipo) => partes.find((parte) => parte.type === tipo)?.value;
  return `${obtener("year")}-${obtener("month")}-${obtener("day")}`;
}

function horaMinutoArgentina(fecha = new Date()) {
  const partes = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(fecha);
  const obtener = (tipo) =>
    Number(partes.find((parte) => parte.type === tipo)?.value || 0);
  return { hora: obtener("hour"), minuto: obtener("minute") };
}

function diasDesdeHoyArgentina(fechaIso) {
  const valor = normalizarTexto(fechaIso);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return null;
  const hoy = fechaArgentina();
  const [hy, hm, hd] = hoy.split("-").map(Number);
  const [vy, vm, vd] = valor.split("-").map(Number);
  return Math.round(
    (Date.UTC(vy, vm - 1, vd) - Date.UTC(hy, hm - 1, hd)) / 86400000,
  );
}

function fechaNoAnteriorAHoy(fechaIso) {
  const dias = diasDesdeHoyArgentina(fechaIso);
  return dias !== null && dias >= 0;
}

function fechaHoraArgentinaIso(fecha = new Date()) {
  const partes = new Intl.DateTimeFormat("sv-SE", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  })
    .format(fecha)
    .replace(" ", "T");
  return `${partes}-03:00`;
}

function base64Url(valor) {
  return Buffer.from(valor).toString("base64url");
}

function firmarTokenAdmin(payload) {
  if (!ADMIN_TOKEN_SECRET) return "";
  const cuerpo = base64Url(JSON.stringify(payload));
  const firma = crypto
    .createHmac("sha256", ADMIN_TOKEN_SECRET)
    .update(cuerpo)
    .digest("base64url");
  return `${cuerpo}.${firma}`;
}

function verificarTokenAdmin(token) {
  try {
    if (!ADMIN_TOKEN_SECRET || !token || !token.includes(".")) return null;
    const [cuerpo, firma] = token.split(".");
    const esperada = crypto
      .createHmac("sha256", ADMIN_TOKEN_SECRET)
      .update(cuerpo)
      .digest("base64url");
    if (
      firma.length !== esperada.length ||
      !crypto.timingSafeEqual(Buffer.from(firma), Buffer.from(esperada))
    )
      return null;
    const payload = JSON.parse(
      Buffer.from(cuerpo, "base64url").toString("utf8"),
    );
    if (!payload.exp || Date.now() >= payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

function obtenerTokenAdmin(req) {
  const authorization = normalizarTexto(req.get("authorization"));
  return authorization.toLowerCase().startsWith("bearer ")
    ? authorization.slice(7).trim()
    : "";
}


function normalizarUsuario(valor) {
  return normalizarTexto(valor).toLowerCase().replace(/\s+/g, "");
}

function normalizarEmail(valor) {
  return normalizarTexto(valor).trim().toLowerCase();
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

function verificarPassword(password, guardado) {
  try {
    const [metodo, salt, hashHex] = normalizarTexto(guardado).split("$");
    if (metodo !== "scrypt" || !salt || !hashHex) return false;
    const calculado = crypto.scryptSync(String(password), salt, 64);
    const esperado = Buffer.from(hashHex, "hex");
    return (
      calculado.length === esperado.length &&
      crypto.timingSafeEqual(calculado, esperado)
    );
  } catch {
    return false;
  }
}

const MODULOS_PERMITIDOS = [
  "inventario",
  "vencimientos",
  "lotes",
  "anotar",
  "precios",
  "etiquetas",
  "horarios",
  "tareas",
  "catalogo",
  "proveedores",
];
function normalizarRol(valor) {
  const rol = normalizarTexto(valor).toLowerCase();
  return rol === "repositor"
    ? "personal"
    : ["administrador", "administracion", "supervisor", "personal"].includes(
          rol,
        )
      ? rol
      : "personal";
}
function permisosPorDefecto() {
  return { ...Object.fromEntries(MODULOS_PERMITIDOS.map((m) => [m, true])), confirmarLimpiezaBano: false };
}
function permisosAdministrador() {
  return { ...Object.fromEntries(MODULOS_PERMITIDOS.map((m) => [m, true])), confirmarLimpiezaBano: true };
}
function permisosDenegados() {
  return { ...Object.fromEntries(MODULOS_PERMITIDOS.map((m) => [m, false])), confirmarLimpiezaBano: false };
}
function normalizarPermisos(valor, rol = "personal") {
  if (rol === "administrador") return permisosAdministrador();

  // Compatibilidad con usuarios históricos que tenían la celda vacía:
  // se conservan sus módulos actuales. En cambio, JSON inválido u objetos
  // incompletos quedan cerrados por defecto para evitar permisos "fail-open".
  const esVacio =
    valor === undefined ||
    valor === null ||
    (typeof valor === "string" && !valor.trim());
  if (esVacio) return permisosPorDefecto();

  let entrada = valor;
  if (typeof valor === "string") {
    try {
      entrada = JSON.parse(valor);
    } catch {
      return permisosDenegados();
    }
  }
  if (!entrada || typeof entrada !== "object" || Array.isArray(entrada))
    return permisosDenegados();

  return {
    ...Object.fromEntries(MODULOS_PERMITIDOS.map((m) => [m, entrada[m] === true])),
    confirmarLimpiezaBano: entrada.confirmarLimpiezaBano === true,
  };
}
// PostgreSQL es la fuente canónica de datos. Las marcas de migración se validan
// al iniciar para impedir que la aplicación opere sobre una base incompleta.
async function exigirMigracionPostgres(clave, modulo) {
  const completa = await migracionDatosCompletada(clave);
  if (!completa) {
    throw new Error(
      `Etapa 9: ${modulo} no tiene registrada su migración en PostgreSQL (${clave}). ` +
      "Google Sheets ya no se utiliza como fallback; restaurá/verificá la base antes de iniciar.",
    );
  }
}

const MIGRACION_USUARIOS_SECTORES = "2026-08-27-usuarios-sectores-v1";

async function asegurarUsuariosSectoresPostgres() {
  await asegurarEsquemaUsuariosSectores();
  await exigirMigracionPostgres(MIGRACION_USUARIOS_SECTORES, "Usuarios y Sectores");
}

async function obtenerUsuarios() {
  await asegurarUsuariosSectoresPostgres();
  return leerConCache("usuarios", CACHE_TTL.usuarios, async () => {
    const filas = await listarUsuariosDb();
    return filas.map((fila) => ({
      usuario: normalizarUsuario(fila.username),
      nombre: normalizarTexto(fila.name) || normalizarUsuario(fila.username),
      passwordHash: normalizarTexto(fila.password_hash),
      passwordChangedAt: fila.password_changed_at || null,
      rol: normalizarRol(fila.role), activo: Boolean(fila.active),
      creado: normalizarTexto(fila.created_text),
      permisos: normalizarPermisos(fila.permissions, normalizarRol(fila.role)),
      sector: normalizarTexto(fila.sector_id),
      sectores: Array.isArray(fila.managed_sectors) ? fila.managed_sectors.map(normalizarTexto).filter(Boolean) : [],
      sessionVersion: Math.max(1, Number.parseInt(fila.session_version, 10) || 1),
      googleEmail: normalizarEmail(fila.google_email),
      idReloj: normalizarTexto(fila.clock_id),
    })).filter((u) => u.usuario);
  });
}

async function requerirSesion(req, res, next) {
  try {
    const sesion = verificarTokenAdmin(obtenerTokenAdmin(req));
    if (!sesion?.usuario)
      return res
        .status(401)
        .json({ ok: false, mensaje: "Iniciá sesión para continuar" });
    const usuarios = await obtenerUsuarios();
    const usuario = usuarios.find((u) => u.usuario === sesion.usuario);
    if (!usuario || !usuario.activo)
      return res
        .status(401)
        .json({ ok: false, mensaje: "Usuario inexistente o desactivado" });
    const versionToken = Math.max(1, Number.parseInt(sesion.sv, 10) || 1);
    if (versionToken !== usuario.sessionVersion)
      return res.status(401).json({
        ok: false,
        mensaje: "La sesión fue invalidada. Volvé a iniciar sesión.",
      });
    req.usuario = {
      usuario: usuario.usuario,
      nombre: usuario.nombre,
      rol: usuario.rol,
      permisos: usuario.permisos,
      sector: usuario.sector || "",
      sectores: usuario.sectores || [],
    };
    next();
  } catch (error) {
    res.status(500).json({
      ok: false,
      mensaje: error.message || "No se pudo validar la sesión",
    });
  }
}

function requerirAdministrador(req, res, next) {
  const autorizar = () => {
    if (!["administrador", "administracion"].includes(req.usuario?.rol))
      return res
        .status(403)
        .json({ ok: false, mensaje: "Acceso exclusivo para Administración" });
    req.admin = req.usuario;
    return next();
  };
  if (req.usuario) return autorizar();
  return requerirSesion(req, res, autorizar);
}

function requerirAlgunModulo(...modulos) {
  const permitidos = modulos.filter((m) => MODULOS_PERMITIDOS.includes(m));
  return (req, res, next) => {
    if (["administrador", "administracion"].includes(req.usuario?.rol)) return next();
    if (permitidos.some((m) => req.usuario?.permisos?.[m] === true)) return next();
    return res.status(403).json({
      ok: false,
      mensaje: `No tenés permiso para acceder a ${permitidos.join(" / ")}`,
    });
  };
}


async function obtenerProductos() {
  await asegurarInventarioProductosPostgres();
  return leerConCache("productos", CACHE_TTL.productos, () => listarInventarioDb());
}

async function buscarProductoPorCodigo(codigoBuscado) {
  await asegurarInventarioProductosPostgres();
  return buscarInventarioPorCodigoDb(normalizarCodigo(codigoBuscado));
}

const MIGRACION_INVENTARIO_PRODUCTOS = "2026-08-28-inventario-productos-v1";
async function asegurarInventarioProductosPostgres() {
  await asegurarEsquemaUsuariosSectores();
  await asegurarEsquemaInventarioProductos();
  await exigirMigracionPostgres(MIGRACION_INVENTARIO_PRODUCTOS, "Inventario y Productos");
}

function validarConfiguracionInventarioSheets() {
  if (!INVENTORY_SHEETS_CONFIGURED) {
    throw new Error(
      "La integración de Inventario con Google Sheets requiere SPREADSHEET_ID, GOOGLE_CLIENT_EMAIL y GOOGLE_PRIVATE_KEY",
    );
  }
}

let promesaSincronizacionInventarioSheets = null;
let inventarioStockSheetsAsegurado = false;
let inventarioSheetsBloqueadoHasta = 0;
let inventarioSheetsErroresCuotaConsecutivos = 0;
let temporizadorInventarioSheets = null;

async function asegurarHojaStockInventario() {
  validarConfiguracionInventarioSheets();
  if (inventarioStockSheetsAsegurado) return;
  const meta = await sheets.spreadsheets.get({
    spreadsheetId: SPREADSHEET_ID,
    fields: "sheets(properties(title))",
  });
  const existe = (meta.data.sheets || []).some(
    (hoja) => hoja.properties?.title === SHEET_NAME,
  );
  if (!existe) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: SPREADSHEET_ID,
      requestBody: { requests: [{ addSheet: { properties: { title: SHEET_NAME } } }] },
    });
  }
  await sheets.spreadsheets.values.update({
    spreadsheetId: SPREADSHEET_ID,
    range: `${SHEET_NAME}!A1:E1`,
    valueInputOption: "RAW",
    requestBody: { values: [["codigo", "articulo", "stock", "salon", "deposito"]] },
  });
  inventarioStockSheetsAsegurado = true;
}

function valoresInventarioParaSheets(producto) {
  return [
    producto.codigo || "",
    producto.articulo || "",
    numero(producto.stock),
    numero(producto.salon),
    numero(producto.deposito),
  ];
}

async function mapaFilasInventarioSheets() {
  // Una sola lectura por lote. Antes se hacía una lectura puntual y, a menudo,
  // otra lectura completa por cada producto, agotando rápidamente la cuota.
  const respuesta = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: `${SHEET_NAME}!A2:A`,
  });
  const mapa = new Map();
  (respuesta.data.values || []).forEach((fila, indice) => {
    const codigo = normalizarCodigo(fila?.[0]);
    if (codigo && !mapa.has(codigo)) mapa.set(codigo, indice + 2);
  });
  return mapa;
}

function primeraFilaRangoSheets(rango) {
  const texto = normalizarTexto(rango);
  const match = texto.match(/![A-Z]+(\d+)(?::[A-Z]+\d+)?$/i);
  return match ? Number(match[1]) : 0;
}

function activarEsperaCuotaInventarioSheets(error) {
  if (!esErrorCuotaSheets(error)) return false;
  inventarioSheetsErroresCuotaConsecutivos += 1;
  const demora = Math.min(
    10 * 60 * 1000,
    60 * 1000 * 2 ** Math.min(3, inventarioSheetsErroresCuotaConsecutivos - 1),
  );
  inventarioSheetsBloqueadoHasta = Date.now() + demora;
  console.warn(
    `Google Sheets Inventario: cuota alcanzada; próximo intento en ${Math.ceil(demora / 1000)} s`,
  );
  return true;
}

async function registrarErrorLoteInventarioSheets(productos, error) {
  const mensaje = error?.message || error || "Error de sincronización con Google Sheets";
  await Promise.allSettled(
    (productos || []).map((producto) =>
      registrarErrorInventarioSheetsDb(producto.inventoryId, mensaje),
    ),
  );
}

async function escribirLoteInventarioSheets(productos) {
  await asegurarHojaStockInventario();
  const mapaFilas = await mapaFilasInventarioSheets();
  const existentes = [];
  const nuevos = [];

  for (const producto of productos) {
    const fila = mapaFilas.get(normalizarCodigo(producto.codigo)) || 0;
    if (fila >= 2) existentes.push({ producto, fila });
    else nuevos.push(producto);
  }

  if (existentes.length) {
    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId: SPREADSHEET_ID,
      requestBody: {
        valueInputOption: "USER_ENTERED",
        data: existentes.map(({ producto, fila }) => ({
          range: `${SHEET_NAME}!A${fila}:E${fila}`,
          values: [valoresInventarioParaSheets(producto)],
        })),
      },
    });
  }

  let filaInicialNuevos = 0;
  if (nuevos.length) {
    const respuesta = await sheets.spreadsheets.values.append({
      spreadsheetId: SPREADSHEET_ID,
      range: `${SHEET_NAME}!A:E`,
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: nuevos.map(valoresInventarioParaSheets) },
    });
    filaInicialNuevos = primeraFilaRangoSheets(
      respuesta?.data?.updates?.updatedRange,
    );
    if (!filaInicialNuevos) {
      throw new Error("Google Sheets no informó la fila de las nuevas altas de Inventario");
    }
  }

  const asignaciones = [
    ...existentes.map(({ producto, fila }) => ({ producto, fila })),
    ...nuevos.map((producto, indice) => ({
      producto,
      fila: filaInicialNuevos + indice,
    })),
  ];

  for (const { producto, fila } of asignaciones) {
    if (fila >= 2 && fila !== Number(producto.filaGoogle)) {
      await actualizarFilaGoogleInventarioDb(producto.inventoryId, fila);
    }
    await confirmarInventarioSheetsDb(producto.inventoryId);
  }
  return asignaciones.length;
}

async function sincronizarInventarioPendienteSheets({ limite = 100 } = {}) {
  if (!INVENTORY_SHEETS_CONFIGURED) return { procesados: 0, pendientes: true };
  if (Date.now() < inventarioSheetsBloqueadoHasta) {
    return { procesados: 0, pendientes: true, esperaCuota: true };
  }
  if (promesaSincronizacionInventarioSheets) return promesaSincronizacionInventarioSheets;
  promesaSincronizacionInventarioSheets = (async () => {
    const pendientes = await listarInventarioPendienteSheetsDb(limite);
    if (!pendientes.length) return { procesados: 0, pendientes: false };
    try {
      const procesados = await escribirLoteInventarioSheets(pendientes);
      inventarioSheetsErroresCuotaConsecutivos = 0;
      inventarioSheetsBloqueadoHasta = 0;
      return { procesados, pendientes: pendientes.length >= limite };
    } catch (error) {
      await registrarErrorLoteInventarioSheets(pendientes, error);
      const cuota = activarEsperaCuotaInventarioSheets(error);
      if (!cuota) {
        console.error(
          "Error sincronizando lote de Inventario con Google Sheets:",
          error.message || error,
        );
      }
      return {
        procesados: 0,
        pendientes: true,
        esperaCuota: cuota,
        error: error.message || String(error),
      };
    }
  })();
  try {
    return await promesaSincronizacionInventarioSheets;
  } finally {
    promesaSincronizacionInventarioSheets = null;
  }
}

function dispararSincronizacionInventarioSheets(limite = 100) {
  if (!INVENTORY_SHEETS_CONFIGURED) return;
  // Agrupa las cargas rápidas en una sola sincronización para no consumir una
  // petición de Google Sheets por cada escaneo. PostgreSQL responde de inmediato.
  if (temporizadorInventarioSheets) clearTimeout(temporizadorInventarioSheets);
  temporizadorInventarioSheets = setTimeout(() => {
    temporizadorInventarioSheets = null;
    sincronizarInventarioPendienteSheets({ limite }).catch((error) =>
      console.error(
        "Error sincronizando Inventario con Google Sheets en segundo plano:",
        error.message || error,
      ),
    );
  }, 1800);
  temporizadorInventarioSheets.unref?.();
}

async function obtenerProductosMaestros() {
  await asegurarInventarioProductosPostgres();
  return leerConCache(
    "productosMaestros",
    CACHE_TTL.productosMaestros,
    () => listarCatalogoDb(),
  );
}

async function buscarProductoMaestroPorCodigo(codigoBuscado) {
  await asegurarInventarioProductosPostgres();
  return buscarCatalogoPorCodigoDb(normalizarCodigo(codigoBuscado));
}

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 8;
const intentosLogin = new Map();
const limpiezaIntentosLogin = setInterval(() => {
  const ahora = Date.now();
  for (const [clave, estado] of intentosLogin) {
    if (!estado?.inicio || ahora - estado.inicio >= LOGIN_WINDOW_MS)
      intentosLogin.delete(clave);
  }
}, LOGIN_WINDOW_MS);
limpiezaIntentosLogin.unref?.();

function claveLimiteLogin(req) {
  const identidad = normalizarUsuario(req.body?.usuario) || (req.body?.credential ? "google" : "anon");
  return `${req.ip || req.socket?.remoteAddress || "ip"}:${identidad}`;
}

function limitarLogin(req, res, next) {
  const ahora = Date.now();
  const clave = claveLimiteLogin(req);
  const actual = intentosLogin.get(clave);
  const estado = !actual || ahora - actual.inicio >= LOGIN_WINDOW_MS
    ? { inicio: ahora, intentos: 0 }
    : actual;
  if (estado.intentos >= LOGIN_MAX_ATTEMPTS) {
    const espera = Math.max(1, Math.ceil((LOGIN_WINDOW_MS - (ahora - estado.inicio)) / 1000));
    res.set("Retry-After", String(espera));
    return res.status(429).json({
      ok: false,
      mensaje: "Demasiados intentos de ingreso. Esperá unos minutos y volvé a probar.",
    });
  }
  estado.intentos += 1;
  intentosLogin.set(clave, estado);
  next();
}

function limpiarLimiteLogin(req) {
  intentosLogin.delete(claveLimiteLogin(req));
}

function datosSesionUsuario(usuario) {
  return {
    usuario: usuario.usuario,
    nombre: usuario.nombre,
    rol: usuario.rol,
    permisos: usuario.permisos,
    sector: usuario.sector || "",
    sectores: usuario.sectores || [],
  };
}

function responderSesion(res, usuario, extra = {}) {
  if (!ADMIN_TOKEN_SECRET)
    return res
      .status(503)
      .json({ ok: false, mensaje: "Configurá ADMIN_TOKEN_SECRET en Render" });

  const ahora = Date.now();
  const exp = ahora + USER_SESSION_DAYS * 24 * 60 * 60 * 1000;
  const token = firmarTokenAdmin({
    usuario: usuario.usuario,
    nombre: usuario.nombre,
    rol: usuario.rol,
    sv: usuario.sessionVersion,
    iat: ahora,
    exp,
  });

  return res.json({
    ok: true,
    token,
    usuario: datosSesionUsuario(usuario),
    expira: new Date(exp).toISOString(),
    ...extra,
  });
}

async function verificarCredencialGoogle(credential) {
  if (!GOOGLE_LOGIN_CLIENT_ID) {
    const error = new Error("El acceso con Google todavía no está configurado");
    error.status = 503;
    throw error;
  }
  const token = normalizarTexto(credential);
  if (!token) {
    const error = new Error("Falta la credencial de Google");
    error.status = 400;
    throw error;
  }

  try {
    const ticket = await googleLoginAuth.verifyIdToken({
      idToken: token,
      audience: GOOGLE_LOGIN_CLIENT_ID,
    });
    const payload = ticket.getPayload() || {};
    const email = normalizarEmail(payload.email);
    if (!email || payload.email_verified !== true) {
      const error = new Error("Google no pudo verificar el correo de la cuenta");
      error.status = 401;
      throw error;
    }
    if (
      GOOGLE_LOGIN_DOMAIN &&
      !email.endsWith(`@${GOOGLE_LOGIN_DOMAIN}`)
    ) {
      const error = new Error(
        `Usá una cuenta de Google del dominio ${GOOGLE_LOGIN_DOMAIN}`,
      );
      error.status = 403;
      throw error;
    }
    return {
      email,
      nombre: normalizarTexto(payload.name),
      subject: normalizarTexto(payload.sub),
    };
  } catch (error) {
    if (error?.status) throw error;
    const authError = new Error("La sesión de Google no es válida o venció");
    authError.status = 401;
    throw authError;
  }
}

const { obtenerRevisionCatalogoDb, consultarPreciosCarritoDb } = require("./db-catalogo-publico");

// Catálogo público: estas rutas son deliberadamente anónimas y se declaran
// antes del middleware global de sesión. Solo exponen productos marcados como
// visibles; la administración del catálogo se implementa en la Etapa 2.
app.use("/catalogo/api", (req, res, next) => {
  res.set({
    "Cache-Control": "no-store, no-cache, must-revalidate",
    "X-Robots-Tag": "noindex",
  });
  next();
});

app.get("/catalogo/api/revision", async (req, res) => {
  try { res.json({ ok: true, revision: await obtenerRevisionCatalogoDb() }); }
  catch (error) { res.status(500).json({ ok: false, mensaje: "No se pudo consultar la revisión" }); }
});

app.post("/catalogo/api/precios-carrito", async (req, res) => {
  try {
    const codigos = req.body?.codigos;
    if (!Array.isArray(codigos) || codigos.length > 100 ||
        codigos.some((c) => typeof c !== "string" || c.length > 160))
      return res.status(400).json({ ok: false, mensaje: "Códigos inválidos" });
    res.json({ ok: true, productos: await consultarPreciosCarritoDb(codigos) });
  } catch (error) {
    res.status(500).json({ ok: false, mensaje: "No se pudieron consultar los precios" });
  }
});

app.get("/catalogo/api/estado", async (req, res) => {
  try {
    const estado = await obtenerEstadoCatalogoPublicoDb();
    res.json({
      ok: true,
      nombre: "Autoservicio Victor",
      eslogan: "Brindamos calidad y atención",
      ...estado,
    });
  } catch (error) {
    console.error("Error consultando estado del catálogo público:", error);
    res.status(500).json({ ok: false, mensaje: "No se pudo consultar el catálogo" });
  }
});

app.get("/catalogo/api/rubros", async (req, res) => {
  try {
    const rubros = await listarRubrosPublicosDb();
    res.json({ ok: true, rubros });
  } catch (error) {
    console.error("Error listando rubros públicos:", error);
    res.status(500).json({ ok: false, mensaje: "No se pudieron cargar los rubros" });
  }
});

app.get("/catalogo/api/productos", async (req, res) => {
  try {
    const resultado = await listarProductosPublicosDb({
      pagina: req.query.pagina,
      limite: req.query.limite,
      busqueda: req.query.q,
      rubro: req.query.rubro,
      subrubro: req.query.subrubro,
      destacado: String(req.query.destacado || "") === "1",
      masVendidos: req.query.masVendidos === "1",
    });
    res.json({ ok: true, ...resultado });
  } catch (error) {
    console.error("Error listando productos públicos:", error);
    res.status(500).json({ ok: false, mensaje: "No se pudieron cargar los productos" });
  }
});

app.get("/catalogo/api/productos/:codigo/imagen", async (req, res) => {
  try {
    // Fuente única para imágenes del catálogo. Además de devolver las imágenes
    // binarias actuales, migra en el primer acceso las imágenes confirmadas
    // antiguas que todavía existen únicamente como URL. Así administración y
    // catálogo público no dependen de hotlinks externos ni muestran miniaturas rotas.
    const imagen = await obtenerImagenNormalizadaProducto(req.params.codigo, "confirmada");
    if (!imagen?.buffer?.length) return res.status(404).end();
    res.set({
      "Content-Type": imagen.mime || "image/jpeg",
      "Cache-Control": "public, max-age=86400",
      "Content-Disposition": "inline",
    });
    res.send(imagen.buffer);
  } catch (error) {
    console.error("Error sirviendo imagen pública del catálogo:", error);
    res.status(404).end();
  }
});


const PEDIDO_PUBLICO_WINDOW_MS = 60 * 1000;
const PEDIDO_PUBLICO_MAX = 12;
const pedidosPublicosPorIp = new Map();

function limitarPedidosCatalogo(req, res, next) {
  const ahora = Date.now();
  const clave = req.ip || req.socket?.remoteAddress || "ip";
  const actual = pedidosPublicosPorIp.get(clave);
  const estado = !actual || ahora - actual.inicio >= PEDIDO_PUBLICO_WINDOW_MS
    ? { inicio: ahora, cantidad: 0 }
    : actual;
  if (estado.cantidad >= PEDIDO_PUBLICO_MAX) {
    return res.status(429).json({ ok: false, mensaje: "Demasiados pedidos en poco tiempo. Esperá un minuto y volvé a intentar." });
  }
  estado.cantidad += 1;
  pedidosPublicosPorIp.set(clave, estado);
  next();
}

app.post("/catalogo/api/pedidos", limitarPedidosCatalogo, async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    const pedido = await crearPedidoCatalogoDb(req.body || {});
    res.status(pedido.existente ? 200 : 201).json({ ok: true, pedido });
  } catch (error) {
    console.error("Error guardando pedido del catálogo:", error);
    res.status(Number(error?.status) || 500).json({
      ok: false,
      mensaje: Number(error?.status) ? error.message : "No se pudo registrar el pedido",
    });
  }
});

app.get("/catalogo/api/mis-pedidos", async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    const pedidos = await listarPedidosClienteCatalogoDb(req.query?.clienteToken);
    res.json({ ok: true, pedidos });
  } catch (error) {
    res.status(Number(error?.status) || 500).json({ ok: false, mensaje: Number(error?.status) ? error.message : "No se pudieron consultar los pedidos" });
  }
});

app.post("/catalogo/api/pedidos/:numero/whatsapp-abierto", async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    await marcarWhatsappAbiertoPedidoDb(req.params.numero);
    res.json({ ok: true });
  } catch {
    res.json({ ok: true });
  }
});


// Catálogo público independiente.
// Se sirve únicamente la carpeta /catalogo en esta ruta; la aplicación interna
// no queda expuesta por este enlace.
const CATALOGO_PUBLIC_DIR = path.join(__dirname, "catalogo");

app.use("/catalogo", (req, res, next) => {
  res.set({
    "Content-Security-Policy": [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "connect-src 'self' https://inventario-victor-api.onrender.com",
      "font-src 'self' data:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join("; "),
    "X-Robots-Tag": "index, follow",
  });
  next();
});

app.use(
  "/catalogo",
  express.static(CATALOGO_PUBLIC_DIR, {
    index: "index.html",
    fallthrough: true,
    maxAge: ES_PRODUCCION ? "1h" : 0,
    setHeaders(res, filePath) {
      // El HTML no debe quedar cacheado entre deploys: referencia las versiones
      // vigentes de CSS/JS. Los assets versionados sí pueden conservar caché.
      if (path.extname(filePath).toLowerCase() === ".html") {
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      }
    },
  }),
);

app.get("/auth/google/config", (req, res) => {
  res.json({
    ok: true,
    enabled: Boolean(GOOGLE_LOGIN_CLIENT_ID),
    clientId: GOOGLE_LOGIN_CLIENT_ID || "",
  });
});

app.use("/auth", (req, res, next) => {
  res.set({
    "Cache-Control": "no-store, no-cache, must-revalidate, private",
    Pragma: "no-cache",
    Expires: "0",
  });
  next();
});

app.post("/auth/google", limitarLogin, async (req, res) => {
  try {
    const cuentaGoogle = await verificarCredencialGoogle(req.body?.credential);
    const usuarios = await obtenerUsuarios();
    const usuario = usuarios.find(
      (item) => normalizarEmail(item.googleEmail) === cuentaGoogle.email,
    );

    if (!usuario) {
      return res.status(409).json({
        ok: false,
        vinculacionRequerida: true,
        email: cuentaGoogle.email,
        mensaje:
          "Esta cuenta de Google todavía no está vinculada. Ingresá una vez con tu usuario y contraseña para vincularla.",
      });
    }
    if (!usuario.activo)
      return res
        .status(403)
        .json({ ok: false, mensaje: "Este usuario está desactivado" });

    limpiarLimiteLogin(req);
    return responderSesion(res, usuario, { metodo: "google" });
  } catch (error) {
    console.error("Error en /auth/google:", error);
    return res.status(error?.status || 500).json({
      ok: false,
      mensaje: error.message || "No se pudo iniciar sesión con Google",
    });
  }
});

app.post("/auth/login", limitarLogin, async (req, res) => {
  try {
    const usuarioBuscado = normalizarUsuario(req.body?.usuario);
    const password = String(req.body?.password ?? "");
    const googleCredential = normalizarTexto(req.body?.googleCredential);

    if (!usuarioBuscado || !password)
      return res
        .status(400)
        .json({ ok: false, mensaje: "Ingresá usuario y contraseña" });

    const usuarios = await obtenerUsuarios();
    const usuario = usuarios.find((item) => item.usuario === usuarioBuscado);
    if (
      !usuario ||
      !usuario.activo ||
      !verificarPassword(password, usuario.passwordHash)
    ) {
      return res
        .status(401)
        .json({ ok: false, mensaje: "Usuario o contraseña incorrectos" });
    }

    let googleVinculado = false;
    if (googleCredential) {
      const cuentaGoogle = await verificarCredencialGoogle(googleCredential);
      const otroUsuario = usuarios.find(
        (item) =>
          item.usuario !== usuario.usuario &&
          normalizarEmail(item.googleEmail) === cuentaGoogle.email,
      );
      if (otroUsuario)
        return res.status(409).json({
          ok: false,
          mensaje: "Esa cuenta de Google ya está vinculada a otro usuario",
        });

      const emailActual = normalizarEmail(usuario.googleEmail);
      if (emailActual && emailActual !== cuentaGoogle.email)
        return res.status(409).json({
          ok: false,
          mensaje:
            "Este usuario ya está vinculado a otra cuenta de Google. Contactá a un administrador para cambiarla.",
        });

      if (!emailActual) {
        await guardarUsuarioDb({ ...usuario, googleEmail: cuentaGoogle.email });
        invalidarCache("usuarios");
        usuario.googleEmail = cuentaGoogle.email;
        googleVinculado = true;
      }
    }

    limpiarLimiteLogin(req);
    return responderSesion(res, usuario, {
      metodo: "usuario",
      googleVinculado,
    });
  } catch (error) {
    console.error("Error en /auth/login:", error);
    return res.status(error?.status || 500).json({
      ok: false,
      mensaje: error.message || "No se pudo iniciar sesión",
    });
  }
});

app.post("/auth/password", requerirSesion, (req, res, next) => {
  req.body = { ...req.body, usuario: req.usuario.usuario };
  limitarLogin(req, res, next);
}, async (req, res) => {
  try {
    const { actual, nueva, confirmar } = req.body;
    if ([actual, nueva, confirmar].some(v => typeof v !== "string" || v.length > 256) || !actual || nueva.length < 6 || nueva !== confirmar || actual === nueva)
      return res.status(400).json({ok:false, mensaje:"Ingresá la contraseña actual y una nueva distinta, de al menos 6 caracteres, con su confirmación."});
    const usuario = (await obtenerUsuarios()).find(u => u.usuario === req.usuario.usuario);
    if (!usuario || !verificarPassword(actual, usuario.passwordHash))
      return res.status(400).json({ok:false, mensaje:"La contraseña actual es incorrecta."});
    const resultado = await query(`UPDATE users SET password_hash=$1, session_version=session_version+1, password_changed_at=NOW(), updated_at=NOW() WHERE username=$2 AND password_hash=$3 AND session_version=$4 AND active=TRUE RETURNING session_version`, [hashPassword(nueva), usuario.usuario, usuario.passwordHash, usuario.sessionVersion]);
    if (!resultado.rowCount) return res.status(409).json({ok:false,mensaje:"La cuenta cambió. Volvé a iniciar sesión."});
    invalidarCache("usuarios");
    limpiarLimiteLogin(req);
    await registrarHistorialAdministracion(req,"Cambió contraseña","Usuario",usuario.usuario,"Contraseña actualizada").catch(() => {});
    return responderSesion(res,{...usuario,sessionVersion:resultado.rows[0].session_version});
  } catch (error) {
    return res.status(500).json({ok:false,mensaje:"No se pudo cambiar la contraseña."});
  }
});

app.get("/auth/session", requerirSesion, (req, res) => {
  res.json({ ok: true, usuario: req.usuario, version: APP_VERSION, build: APP_BUILD });
});

// Desde aquí, toda la API de trabajo requiere una sesión válida.
app.use((req, res, next) => {
  if (req.path === "/") return next();
  return requerirSesion(req, res, next);
});

// Novedades compartidas: lectura para usuarios autenticados; edición exclusiva de Administración.
app.get("/inicio/novedades", async (_req, res) => {
  try { res.json({ ok: true, mensajes: await leerNovedadesInicio() }); }
  catch (error) { console.error("Error leyendo novedades:", error); res.status(500).json({ ok: false, mensaje: "No se pudieron cargar las novedades" }); }
});
app.put("/inicio/novedades", requerirAdministrador, async (req, res) => {
  const mensajes = req.body?.mensajes;
  if (!Array.isArray(mensajes) || mensajes.length > 8 || mensajes.some((m) => typeof m !== "string" || !m.trim() || m.trim().length > 200))
    return res.status(400).json({ ok: false, mensaje: "Ingresá hasta 8 novedades de 200 caracteres como máximo" });
  const limpios = mensajes.map((m) => m.trim());
  try {
    await guardarNovedadesInicio(limpios, req.usuario.usuario);
    res.json({ ok: true, mensajes: limpios });
  } catch (error) { console.error("Error guardando novedades:", error); res.status(500).json({ ok: false, mensaje: "No se pudieron guardar las novedades" }); }
});



async function reservarOperacionOffline(id, req) {
  await asegurarAuxiliaresPostgres();
  return reservarOperacionOfflineDb({
    id,
    usuario: req.usuario?.usuario || "",
    fecha: fechaHoraArgentinaIso(),
    metodo: req.method,
    ruta: req.originalUrl,
  });
}

async function finalizarOperacionOffline(id, usuario, statusCode, payload) {
  await asegurarAuxiliaresPostgres();
  try {
    const respuesta = JSON.stringify(payload ?? {}).slice(0, 45000);
    await finalizarOperacionOfflineDb(
      id,
      usuario,
      statusCode >= 200 && statusCode < 300 ? "Completada" : "Error",
      respuesta,
    );
  } catch (error) {
    console.error("No se pudo finalizar la operación offline idempotente:", error);
  }
}

async function protegerOperacionOffline(req, res, next) {
  if (!['POST','PUT','PATCH','DELETE'].includes(req.method)) return next();
  const id = normalizarTexto(req.get("X-Offline-Operation-Id"));
  if (!id) return next();
  if (!/^[A-Za-z0-9._:-]{8,120}$/.test(id))
    return res.status(400).json({ ok: false, mensaje: "Identificador offline inválido" });
  try {
    const existente = await reservarOperacionOffline(id, req);
    if (existente) {
      if (existente.estado === "Completada" && existente.respuesta) {
        try {
          const payload = JSON.parse(existente.respuesta);
          return res.status(200).json({ ...payload, offlineReplay: true });
        } catch {}
      }
      return res.status(202).json({
        ok: true, offlineReplay: true, pendiente: existente.estado === "En proceso",
        mensaje: "Esta operación offline ya fue recibida y no se ejecutará nuevamente.",
      });
    }
    const usuario = req.usuario?.usuario || "";
    const originalJson = res.json.bind(res);
    res.json = (payload) => {
      finalizarOperacionOffline(id, usuario, res.statusCode, payload);
      return originalJson(payload);
    };
    next();
  } catch (error) {
    console.error("Error al proteger operación offline:", error);
    res.status(503).json({ ok: false, mensaje: "No se pudo reservar la operación offline; reintentá luego" });
  }
}

app.use(protegerOperacionOffline);


function minutosDeHoraHorario(valor) {
  const normalizada = normalizarHoraHorario(valor);
  if (!normalizada) return null;
  const [hora, minuto] = normalizada.split(":").map(Number);
  return hora * 60 + minuto;
}

function minutoDentroDeRango(minutoActual, inicio, fin) {
  const desde = minutosDeHoraHorario(inicio);
  const hasta = minutosDeHoraHorario(fin);
  if (desde === null || hasta === null || desde === hasta) return false;
  // También soporta turnos que cruzan medianoche (por ejemplo 22:00-06:00).
  return hasta > desde
    ? minutoActual >= desde && minutoActual < hasta
    : minutoActual >= desde || minutoActual < hasta;
}

function turnoActivoEnMinuto(valorTurno, turnosSector, minutoActual) {
  const valor = normalizarTexto(valorTurno);
  const clave = valor.toLowerCase();
  if (!clave || ["franco", "vacaciones", "ausente", "licencia"].includes(clave))
    return false;

  const configurado = (turnosSector || []).find(
    (turno) => normalizarTexto(turno.id).toLowerCase() === clave,
  );
  if (configurado) {
    if (minutoDentroDeRango(minutoActual, configurado.inicio, configurado.fin))
      return true;
    return configurado.tipo === "cortado" &&
      minutoDentroDeRango(minutoActual, configurado.inicio2, configurado.fin2);
  }

  const directo = valor.match(
    /^\s*(\d{1,2}(?::\d{2})?)\s*-\s*(\d{1,2}(?::\d{2})?)\s*$/,
  );
  return directo
    ? minutoDentroDeRango(minutoActual, directo[1], directo[2])
    : false;
}

async function contarPersonalEnTurnoActual() {
  const fecha = fechaArgentina();
  const mes = fecha.slice(0, 7);
  const dia = Number(fecha.slice(8, 10));
  const ahora = horaMinutoArgentina();
  const minutoActual = ahora.hora * 60 + ahora.minuto;
  const bloqueCincoMinutos = Math.floor(minutoActual / 5);

  return leerConCache(
    `dashboardPersonal:${fecha}:${bloqueCincoMinutos}`,
    30_000,
    async () => {
      await asegurarHorariosPostgres();
      const [filasCalendario, usuarios] = await Promise.all([
        listarCalendarioFilas(), obtenerUsuarios(),
      ]);
      const usuariosActivos = new Set();
      usuarios
        .filter((usuario) => usuario.activo !== false)
        .forEach((usuario) => {
          [usuario.nombre, usuario.usuario]
            .map(normalizarUsuario)
            .filter(Boolean)
            .forEach((clave) => usuariosActivos.add(clave));
        });

      const filasHoy = filasCalendario.filter(
          (fila) =>
            normalizarTexto(fila[1]) === mes &&
            Number(fila[3]) === dia &&
            normalizarTexto(fila[0]) &&
            normalizarTexto(fila[2]) &&
            normalizarTexto(fila[4]),
        );
      const sectores = [...new Set(filasHoy.map((fila) => normalizarTexto(fila[0])))];
      const turnosPorSector = new Map(
        await Promise.all(
          sectores.map(async (sector) => [sector, await obtenerTurnosSector(sector)]),
        ),
      );
      const presentes = new Set();
      for (const fila of filasHoy) {
        const sector = normalizarTexto(fila[0]);
        const empleado = normalizarUsuario(fila[2]);
        if (!usuariosActivos.has(empleado)) continue;
        if (turnoActivoEnMinuto(fila[4], turnosPorSector.get(sector), minutoActual))
          presentes.add(empleado);
      }
      return presentes.size;
    },
  );
}

function sumarDiasIso(fechaIso, dias) {
  const [y, m, d] = String(fechaIso).split("-").map(Number);
  const fecha = new Date(Date.UTC(y, m - 1, d));
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return fecha.toISOString().slice(0, 10);
}

function fechasSemanaActualArgentina() {
  const hoy = fechaArgentina();
  const [y, m, d] = hoy.split("-").map(Number);
  const fecha = new Date(Date.UTC(y, m - 1, d));
  const diaSemana = fecha.getUTCDay();
  const desplazamientoLunes = diaSemana === 0 ? -6 : 1 - diaSemana;
  const lunes = sumarDiasIso(hoy, desplazamientoLunes);
  return new Set(Array.from({ length: 7 }, (_, i) => sumarDiasIso(lunes, i)));
}

function resumirTareasDia(tareas, fecha = fechaArgentina()) {
  let total = 0;
  let completadas = 0;
  for (const tarea of tareas || []) {
    const asignacionesDia = tarea?.asignaciones?.[fecha];
    if (!asignacionesDia || typeof asignacionesDia !== "object") continue;
    for (const asignacion of Object.values(asignacionesDia)) {
      if (!asignacion || typeof asignacion !== "object") continue;
      total += 1;
      if (normalizarTexto(asignacion.estado).toLowerCase() === "completada") completadas += 1;
    }
  }
  return {
    total,
    completadas,
    porcentaje: total ? Math.round((completadas / total) * 100) : 0,
  };
}

function resumirTareasSemana(tareas) {
  const fechasSemana = fechasSemanaActualArgentina();
  let total = 0;
  let completadas = 0;
  for (const tarea of tareas || []) {
    for (const [fecha, asignacionesDia] of Object.entries(tarea.asignaciones || {})) {
      if (!fechasSemana.has(fecha) || !asignacionesDia || typeof asignacionesDia !== "object")
        continue;
      for (const asignacion of Object.values(asignacionesDia)) {
        if (!asignacion || typeof asignacion !== "object") continue;
        const responsables = Array.isArray(asignacion.responsables)
          ? asignacion.responsables.map(normalizarTexto).filter(Boolean)
          : [];
        const cantidad = responsables.length;
        total += cantidad;
        if (normalizarTexto(asignacion.estado).toLowerCase() === "completada")
          completadas += cantidad;
      }
    }
  }
  return {
    total,
    completadas,
    porcentaje: total ? Math.round((completadas / total) * 100) : 0,
  };
}

async function obtenerResumenDashboard(usuario) {
  const esAdmin = usuario?.rol === "administrador";
  const puede = (modulo) => esAdmin || usuario?.permisos?.[modulo] === true;
  const rolesSelectorGlobal = new Set(["administrador", "administracion", "supervisor"]);
  const puedeVerTareasInicio = rolesSelectorGlobal.has(usuario?.rol) || puede("tareas");
  const [productos, vencimientos, tareas, personalEnTurno, sectoresActivos] = await Promise.all([
    puede("inventario") ? obtenerProductos() : Promise.resolve(null),
    puede("vencimientos") ? obtenerVencimientos() : Promise.resolve(null),
    puedeVerTareasInicio ? obtenerTareasServidor() : Promise.resolve(null),
    puede("horarios") ? contarPersonalEnTurnoActual() : Promise.resolve(null),
    puedeVerTareasInicio ? obtenerSectores().then((lista) => lista.filter((sector) => sector.activo)) : Promise.resolve([]),
  ]);
  const hoy = fechaArgentina();
  const tareasSemana = tareas ? resumirTareasSemana(tareas) : null;
  const tareasHoy = tareas ? resumirTareasDia(tareas, hoy) : null;
  const stockContado = productos
    ? productos.filter((producto) => Number(producto.stock) > 0).length
    : null;
  const vencimientosCriticos = vencimientos
    ? vencimientos.filter((item) => {
        const dias = diasDesdeHoyArgentina(item.vencimiento);
        return dias !== null && dias >= 0 && dias <= 7;
      }).length
    : null;
  const vencimientosHoyDetalle = vencimientos
    ? vencimientos
        .filter((item) => normalizarTexto(item.vencimiento) === hoy)
        .map((item) => ({
          id: item.id,
          articulo: item.articulo,
          codigo: item.codigo,
          cantidad: Math.max(0, Number(item.cantidad) || 0),
          rubro: item.rubro || "Sin clasificar",
        }))
    : [];

  const puedeElegirSectorTareasInicio = rolesSelectorGlobal.has(usuario?.rol);
  const sectoresTareasInicio = puedeElegirSectorTareasInicio
    ? sectoresActivos
    : sectoresActivos.filter((sector) => normalizarTexto(sector.id) === normalizarTexto(usuario?.sector));
  const sectoresNormalizados = sectoresTareasInicio.map((sector) => ({
    id: sector.id,
    nombre: sector.nombre || sector.id,
    color: sector.color || "#718096",
  }));
  const permitidos = new Set(
    sectoresNormalizados.flatMap((sector) => [normalizarTexto(sector.id), normalizarTexto(sector.nombre)]),
  );
  const tareasHoyDetalle = [];
  for (const tarea of tareas || []) {
    if (!permitidos.has(normalizarTexto(tarea.sector))) continue;
    const asignacionesDia = tarea?.asignaciones?.[hoy];
    if (!asignacionesDia || typeof asignacionesDia !== "object") continue;
    for (const [turno, asignacion] of Object.entries(asignacionesDia)) {
      if (!asignacion || typeof asignacion !== "object") continue;
      tareasHoyDetalle.push({
        id: tarea.id,
        nombre: tarea.nombre || "Tarea",
        sector: tarea.sector || "General",
        turno,
        estado: normalizarTexto(asignacion.estado).toLowerCase() === "completada" ? "completada" : "pendiente",
        responsables: Array.isArray(asignacion.responsables)
          ? asignacion.responsables.map(normalizarTexto).filter(Boolean)
          : [],
      });
    }
  }

  return {
    stockContado,
    vencimientosCriticos,
    vencimientosHoy: vencimientosHoyDetalle.length,
    vencimientosHoyDetalle,
    personalEnTurno,
    tareasCompletadasHoy: tareasHoy?.completadas ?? null,
    tareasAsignadasHoy: tareasHoy?.total ?? null,
    tareasPorcentajeHoy: tareasHoy?.porcentaje ?? null,
    // Compatibilidad: otros consumidores todavía pueden usar el resumen semanal.
    tareasCompletadasSemana: tareasSemana?.completadas ?? null,
    tareasAsignadasSemana: tareasSemana?.total ?? null,
    tareasPorcentajeSemana: tareasSemana?.porcentaje ?? null,
    puedeElegirSectorTareasInicio,
    sectoresTareasInicio: sectoresNormalizados,
    tareasHoyDetalle,
  };
}


// Compras y proveedores — PostgreSQL es la fuente principal.
app.get("/admin/compras/datos", requerirAdministrador, async (req,res)=>{
  try{await asegurarEsquemaCompras();res.json({ok:true,facturas:await listarFacturasComprasDb(),proveedores:await listarProveedoresComprasDb()});}
  catch(error){res.status(500).json({ok:false,mensaje:error.message||"No se pudieron cargar compras"});}
});
app.post("/admin/compras/migrar", requerirAdministrador, express.json({limit:"12mb"}), async (req,res)=>{
  try{await migrarComprasDb({facturas:Array.isArray(req.body?.facturas)?req.body.facturas:[],proveedores:Array.isArray(req.body?.proveedores)?req.body.proveedores:[]});res.json({ok:true});}
  catch(error){res.status(500).json({ok:false,mensaje:error.message||"No se pudieron migrar compras"});}
});
app.put("/admin/compras/facturas/:id", requerirAdministrador, express.json({limit:"2mb"}), async (req,res)=>{
  try{const factura={...(req.body||{}),id:req.params.id};await guardarFacturaCompraDb(factura);res.json({ok:true,factura});}
  catch(error){res.status(500).json({ok:false,mensaje:error.message||"No se pudo guardar la factura"});}
});
app.delete("/admin/compras/facturas/:id", requerirAdministrador, async (req,res)=>{
  try{await eliminarFacturaCompraDb(req.params.id);res.json({ok:true});}
  catch(error){res.status(500).json({ok:false,mensaje:error.message||"No se pudo eliminar la factura"});}
});
app.get("/admin/compras/proveedores", requerirAdministrador, async (req,res)=>{
  try{res.json({ok:true,proveedores:await listarProveedoresComprasDb()});}
  catch(error){res.status(500).json({ok:false,mensaje:"No se pudo consultar el registro oficial de proveedores"});}
});
app.put("/admin/compras/proveedores/:id", requerirAdministrador, (req,res)=>{
  res.status(409).json({ok:false,mensaje:"Las altas y ediciones se realizan en el módulo Proveedores."});
});

// Compras y Facturas — lectura automática de comprobantes.
// La clave queda exclusivamente en el servidor; nunca se expone al navegador.
// Cache efímera: evita volver a enviar exactamente la misma factura a la IA
// durante pruebas, recargas o reintentos. No se persisten archivos en disco.
const cacheLecturaFacturas = new Map();
const FACTURA_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const FACTURA_PARSER_VERSION = "2026-11-25-fiscal-v3";
const FACTURA_CACHE_MAX = 40;
function guardarCacheLecturaFactura(clave, factura) {
  cacheLecturaFacturas.set(clave, { factura, ts: Date.now() });
  if (cacheLecturaFacturas.size > FACTURA_CACHE_MAX) {
    const masVieja = [...cacheLecturaFacturas.entries()].sort((a,b) => a[1].ts - b[1].ts)[0]?.[0];
    if (masVieja) cacheLecturaFacturas.delete(masVieja);
  }
}
// Solo elegimos la vía de texto cuando el PDF contiene información fiscal y
// totales reconocibles. En PDFs escaneados o con extracción dudosa mantenemos
// el archivo original para que el modelo pueda interpretar su disposición visual.
function textoFacturaPdfConfiable(textoRecibido) {
  const texto = typeof textoRecibido === "string" ? textoRecibido.replace(/\u0000/g, "").trim() : "";
  const normalizado = texto.replace(/\s+/g, " ");
  if (texto.length < 280 || texto.length > 55000) return "";
  const identificacion = /\b(?:CUIT|C\.?U\.?I\.?T\.?)\s*:?\s*\d{2}[-\s]?\d{8}[-\s]?\d\b/i.test(normalizado);
  const comprobante = /\b(?:factura|remito|nota\s+de\s+(?:cr[eé]dito|d[eé]bito)|ticket)\b/i.test(normalizado);
  const total = /\btotal\b/i.test(normalizado) && /\d[.,]\d{2}\b/.test(normalizado);
  return identificacion && comprobante && total ? texto : "";
}
async function analizarFacturaRequest(req, res) {
  try {
    if (!OPENAI_API_KEY) {
      return res.status(503).json({ error: "La lectura automática no está configurada. Falta OPENAI_API_KEY en el servidor." });
    }
    const { nombre, tipo, base64, textoPdf: textoPdfRecibido } = req.body || {};
    const mime = normalizarTexto(tipo).toLowerCase();
    const archivoBase64 = normalizarTexto(base64);
    if (!archivoBase64 || !["application/pdf", "image/jpeg", "image/png"].includes(mime)) {
      return res.status(400).json({ error: "Archivo inválido. Usá PDF, JPG o PNG." });
    }
    if (archivoBase64.length > 20_000_000) {
      return res.status(413).json({ error: "La factura es demasiado grande para analizarla." });
    }

    const claveCache = crypto.createHash("sha256").update(FACTURA_PARSER_VERSION).update("|").update(mime).update("|").update(archivoBase64).digest("hex");
    const cache = cacheLecturaFacturas.get(claveCache);
    if (cache && Date.now() - cache.ts < FACTURA_CACHE_TTL_MS) {
      return res.json({ ok: true, factura: cache.factura, cache: true, tiempo_ms: 0 });
    }
    if (cache) cacheLecturaFacturas.delete(claveCache);
    const inicioIA = Date.now();

    const instrucciones = `Leé este comprobante argentino de compra con máxima precisión y transcribí lo impreso, sin reconstruir importes. REGLAS CRÍTICAS:
1) El proveedor/emisor es quien EMITE la factura (encabezado, junto a su CUIT/domicilio). Nunca uses localidad, provincia ni datos del cliente/comprador como proveedor. "SEÑOR/ES", "CLIENTE" o "RECEPTOR" identifican al comprador, no al proveedor.
2) Conservá exactamente los importes impresos a 2 decimales. No recalcules, no redondees ni corrijas netos, IVA o total aunque matemáticamente difieran por centavos.
3) No extraigas el detalle de productos o ítems: esta pantalla solo necesita datos generales, impuestos y totales.
4) subtotal/neto_gravado/iva_total/total deben venir de los totales explícitamente impresos. En alicuotas_iva devolvé cada alícuota explícitamente discriminada con su neto e IVA; si no se discrimina, devolvé []. Los cálculos sirven solo para detectar una posible inconsistencia; nunca para reemplazar el valor leído.
5) Si un campo no es legible o no es inequívoco, devolvé vacío/0 y agregá su nombre a campos_revision. No completes con una palabra cercana.
6) Fechas YYYY-MM-DD. Separá punto de venta y número preservando ceros a la izquierda. En comprobante CONSERVÁ la letra si está impresa: Factura A/B/C, Nota de crédito A/B/C, Nota de débito A/B/C o Remito. condicion_fiscal: Responsable Inscripto, Monotributo, Exento, Consumidor Final o vacío. condicion_pago: Contado, Cuenta corriente, Transferencia, Tarjeta, Cheque o vacío. moneda: Pesos o Dólares.
7) Para tickets/fotos, prestá especial atención a encabezado, CUIT del emisor, número, fecha y bloque final de neto/IVA/TOTAL.
8) Revisá especialmente el PIE de página y los recuadros finales del comprobante. vencimiento_cae es EXCLUSIVAMENTE el vencimiento de CAE/CAEA (por ejemplo Vto. CAE). Si no está impreso, devolvé cadena vacía.
9) No infieras condicion_pago. Texto como "Pesos $..." o "FORMA DE PAGO" sin medio explícito NO significa transferencia ni contado: devolvé vacío.
10) No asumas IVA 21%. En Factura C o cuando no se discrimine alícuota, no inventes alícuotas ni importes. Si se imprimen neto e IVA, transcribilos aunque el cálculo difiera por centavos.
11) Separá SIEMPRE los impuestos/percepciones impresos: iibb = percepción/retención de Ingresos Brutos (IIBB); percepcion_iva = percepción IVA; ganancias = percepción/retención de Ganancias; otros_impuestos = únicamente conceptos impositivos que no entren en esos campos. NUNCA sumes IIBB + percepción IVA dentro de otros_impuestos.
12) Si el comprobante imprime "Perc. IIBB NQN", "Percepción IIBB" o equivalente, cargalo en iibb. Si imprime "Perc. IVA", "Percepción IVA" o equivalente, cargalo en percepcion_iva.
13) El IVA discriminado (por ejemplo "Total IVA 21%") va en iva_21/iva_total y NO en percepcion_iva. Son conceptos diferentes.
14) Antes de responder, verificá visualmente el bloque de totales una segunda vez. Si están impresos subtotal, IIBB, percepción IVA, IVA y total, transcribí cada uno por separado exactamente como figura.
15) campos_revision debe contener solo nombres de campos realmente dudosos. observaciones puede explicar brevemente por qué.`;

    const textoPdf = mime === "application/pdf" ? textoFacturaPdfConfiable(textoPdfRecibido) : "";
    const contenidoArchivo = mime === "application/pdf"
      ? { type: "input_file", filename: normalizarTexto(nombre) || "factura.pdf", file_data: `data:application/pdf;base64,${archivoBase64}` }
      : { type: "input_image", image_url: `data:${mime};base64,${archivoBase64}`, detail: "auto" };
    // En documentos digitales evitamos transferir/renderizar páginas completas.
    // Conservamos saltos de línea para facilitar la lectura de totales e impuestos.
    const contenidoTexto = textoPdf
      ? { type: "input_text", text: `Texto extraído directamente del PDF (transcribí solo los valores explícitos; si el orden de las columnas es ambiguo, marcá el campo para revisión):\n\n${textoPdf}` }
      : null;

    const schema = {
      type: "object", additionalProperties: false,
      properties: {
        proveedor: {type:"string"}, razon_social:{type:"string"}, cuit:{type:"string"}, condicion_fiscal:{type:"string"},
        comprobante:{type:"string"}, punto_venta:{type:"string"}, numero:{type:"string"}, fecha:{type:"string"}, vencimiento_cae:{type:"string"},
        condicion_pago:{type:"string"}, moneda:{type:"string"}, descuentos:{type:"number"}, iibb:{type:"number"}, percepcion_iva:{type:"number"}, ganancias:{type:"number"}, otros_impuestos:{type:"number"},
        subtotal:{type:"number"}, neto_gravado:{type:"number"}, neto_gravado_21:{type:"number"}, iva_total:{type:"number"}, iva_21:{type:"number"}, total:{type:"number"},
        alicuotas_iva:{type:"array",items:{type:"object",additionalProperties:false,properties:{tasa:{type:"number"},neto:{type:"number"},iva:{type:"number"}},required:["tasa","neto","iva"]}},
        observaciones:{type:"string"}, campos_revision:{type:"array",items:{type:"string"}}
      },
      required:["proveedor","razon_social","cuit","condicion_fiscal","comprobante","punto_venta","numero","fecha","vencimiento_cae","condicion_pago","moneda","descuentos","iibb","percepcion_iva","ganancias","otros_impuestos","subtotal","neto_gravado","neto_gravado_21","iva_total","iva_21","total","alicuotas_iva","observaciones","campos_revision"]
    };

    const consultarIA = async (usarTexto) => {
      const respuesta = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: { "Authorization": `Bearer ${OPENAI_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: OPENAI_INVOICE_MODEL, store: false,
          input: [{ role: "user", content: [{ type: "input_text", text: instrucciones }, usarTexto ? contenidoTexto : contenidoArchivo] }],
          text: { format: { type: "json_schema", name: "factura_extraida", strict: true, schema } }
        })
      });
      return { respuesta, data: await respuesta.json() };
    };
    let { respuesta, data } = await consultarIA(Boolean(contenidoTexto));
    let modoLectura = contenidoTexto ? "texto" : "visual";
    // Si la extracción textual perdió los datos esenciales, se reintenta con el
    // PDF completo sin exponer resultados incompletos ni guardarlos en caché.
    const extraerRespuesta = (datos) => {
      const contenido = datos?.output?.flatMap((o) => o?.content || []).find((c) => c?.type === "output_text")?.text;
      if (!contenido) return null;
      try { return JSON.parse(contenido); } catch { return null; }
    };
    let factura = respuesta.ok ? extraerRespuesta(data) : null;
    const incompleta = (f) => !f || !(Number(f.total) > 0) || !String(f.proveedor || f.razon_social || "").trim() || !String(f.fecha || "").trim();
    if (contenidoTexto && ( !respuesta.ok || incompleta(factura))) {
      console.log("[Facturas] Extracción de texto insuficiente; reintento visual del PDF.");
      ({ respuesta, data } = await consultarIA(false));
      modoLectura = "visual-respaldo";
      factura = respuesta.ok ? extraerRespuesta(data) : null;
    }
    if (!respuesta.ok) {
      console.error("Error OpenAI al leer factura:", data?.error?.message || respuesta.status);
      return res.status(502).json({ error: `No se pudo analizar la factura: ${normalizarTexto(data?.error?.message) || `HTTP ${respuesta.status}`}` });
    }
    if (!factura) return res.status(502).json({ error: "El analizador no devolvió datos válidos de la factura." });

    const tiempoMs = Date.now() - inicioIA;
    guardarCacheLecturaFactura(claveCache, factura);
    console.log(`[Facturas] IA ${mime} (${modoLectura}) ${Math.round(archivoBase64.length * 0.75 / 1024)} KB: ${tiempoMs} ms`);
    return res.json({ ok: true, factura, cache: false, tiempo_ms: tiempoMs });
  } catch (error) {
    console.error("Error extrayendo factura:", error);
    return res.status(500).json({ error: `No se pudo procesar la factura: ${normalizarTexto(error?.message) || "error interno"}` });
  }
}
app.post("/compras/facturas/extraer", requerirSesion, express.json({ limit: "24mb" }), analizarFacturaRequest);
// La cola se almacena en PostgreSQL y se procesa en el servidor, aun sin navegador abierto.
require("./compras-pendientes").instalarColaFacturas({ app, requerirAdministrador, analizarFacturaRequest });

app.get("/dashboard/resumen", requerirSesion, async (req, res) => {
  try {
    const resumen = await obtenerResumenDashboard(req.usuario);
    res.set("Cache-Control", "private, max-age=20, must-revalidate");
    res.json({ ok: true, ...resumen, actualizado: fechaHoraArgentinaIso() });
  } catch (error) {
    console.error("Error en /dashboard/resumen:", error);
    res.status(500).json({
      ok: false,
      mensaje: error.message || "No se pudo cargar el resumen del inicio",
    });
  }
});



app.get("/admin/catalogo/pedidos/resumen", requerirAdministrador, async (_req, res) => {
  try {
    res.json({ ok: true, ...(await obtenerResumenPedidosCatalogoDb()) });
  } catch (error) {
    console.error("Error consultando resumen de pedidos del catálogo:", error);
    res.status(500).json({ ok: false, mensaje: error.message || "No se pudo consultar el resumen de pedidos" });
  }
});

app.get("/admin/catalogo/pedidos", requerirAdministrador, async (req, res) => {
  try {
    const resultado = await listarPedidosCatalogoDb({
      pagina: req.query.pagina,
      limite: req.query.limite,
      estado: req.query.estado,
      busqueda: req.query.q,
      fecha: req.query.fecha,
      archivados: req.query.archivados,
    });
    res.json({ ok: true, ...resultado });
  } catch (error) {
    console.error("Error listando pedidos del catálogo:", error);
    res.status(error.status || 500).json({ ok: false, mensaje: error.message || "No se pudieron cargar los pedidos" });
  }
});

app.get("/admin/catalogo/pedidos/:numero", requerirAdministrador, async (req, res) => {
  try {
    const pedido = await obtenerPedidoCatalogoAdminDb(req.params.numero);
    if (!pedido) return res.status(404).json({ ok: false, mensaje: "Pedido no encontrado" });
    res.json({ ok: true, pedido });
  } catch (error) {
    console.error("Error consultando pedido del catálogo:", error);
    res.status(error.status || 500).json({ ok: false, mensaje: error.message || "No se pudo consultar el pedido" });
  }
});

app.patch("/admin/catalogo/pedidos/:numero/estado", requerirAdministrador, async (req, res) => {
  try {
    const pedido = await actualizarEstadoPedidoCatalogoDb(
      req.params.numero,
      req.body?.estado,
      req.admin || req.usuario || {},
    );
    res.json({ ok: true, pedido });
  } catch (error) {
    console.error("Error actualizando estado de pedido:", error);
    res.status(error.status || 400).json({ ok: false, mensaje: error.message || "No se pudo actualizar el estado" });
  }
});



app.delete("/admin/catalogo/pedidos/:numero", requerirAdministrador, async (req, res) => {
  try {
    const pedido = await eliminarPedidoArchivadoCatalogoDb(req.params.numero);
    res.json({ ok: true, pedido });
  } catch (error) {
    console.error("Error eliminando pedido archivado:", error);
    res.status(error.status || 400).json({
      ok: false,
      mensaje: error.message || "No se pudo eliminar el pedido archivado",
    });
  }
});


app.patch("/admin/catalogo/pedidos/:numero/observaciones", requerirAdministrador, async (req, res) => {
  try {
    const pedido = await actualizarObservacionesPedidoCatalogoDb(
      req.params.numero,
      req.body?.observaciones || "",
    );
    res.json({ ok: true, pedido });
  } catch (error) {
    console.error("Error actualizando observaciones del pedido:", error);
    res.status(error.status || 400).json({
      ok: false,
      mensaje: error.message || "No se pudieron guardar las observaciones",
    });
  }
});

const { listarHistorialCatalogo, registrarAccionCatalogo, asegurarHistorialCatalogo } = require('./db-catalogo-historial');
// Se instala el registro al iniciar el servidor, antes de recibir nuevas importaciones.
asegurarEsquemaCatalogoPublico().then(() => asegurarHistorialCatalogo()).catch(e => console.error('No se pudo iniciar historial catálogo:',e));
app.get('/admin/catalogo/historial', requerirAdministrador, async (req,res) => {
  try { res.json({ok:true,...await listarHistorialCatalogo(req.query)}); }
  catch(e) { console.error(e); res.status(500).json({ok:false,mensaje:'No se pudo cargar el historial'}); }
});
app.post("/admin/catalogo/mas-vendidos", requerirAdministrador, async (req,res) => {
  const nombres = req.body?.nombres;
  if (!Array.isArray(nombres) || !nombres.length || nombres.length > 25 || nombres.some(n => typeof n !== 'string' || !n.trim() || n.length > 500)) return res.status(400).json({ok:false,mensaje:'Ranking inválido'});
  try { await asegurarEsquemaCatalogoPublico(); const resultado = await conTransaccionInventarioProductos(cliente => importarMasVendidosDb(nombres,cliente)); res.json({ok:true,...resultado}); }
  catch(e) { res.status(400).json({ok:false,mensaje:e.message}); }
});
app.get("/admin/catalogo/auto-stock", requerirAdministrador, async (req, res) => {
  try { res.json({ ok: true, ...await obtenerAutoStockCatalogoDb() }); }
  catch (error) { res.status(500).json({ ok: false, mensaje: error.message }); }
});
app.put("/admin/catalogo/auto-stock", requerirAdministrador, async (req, res) => {
  const {habilitado, stockMinimo, requiereImagen, ocultarSinStock} = req.body || {};
  if ([habilitado, requiereImagen, ocultarSinStock].some(v => typeof v !== "boolean") || typeof stockMinimo !== "number" || !Number.isFinite(stockMinimo) || stockMinimo < 0) return res.status(400).json({ok:false,mensaje:"Configuración inválida"});
  try {
    await asegurarEsquemaCatalogoPublico();
    const config = await conTransaccionInventarioProductos(async cliente => {
      const config = await guardarAutoStockCatalogoDb({habilitado,stockMinimo,requiereImagen,ocultarSinStock},cliente);
      await sincronizarVisibilidadStockCatalogoDb([],cliente);
      return config;
    });
    res.json({ok:true,...config});
  } catch (error) { res.status(500).json({ok:false,mensaje:error.message}); }
});

app.get("/admin/catalogo/estado", requerirAdministrador, async (req, res) => {
  try {
    const estado = await obtenerEstadoCatalogoAdminDb();
    res.json({ ok: true, ...estado });
  } catch (error) {
    console.error("Error consultando estado administrativo del catálogo:", error);
    res.status(500).json({ ok: false, mensaje: error.message || "No se pudo consultar el catálogo" });
  }
});

app.get("/admin/catalogo/rubros", requerirAdministrador, async (req, res) => {
  try {
    res.json({ ok: true, rubros: await listarRubrosAdminDb() });
  } catch (error) {
    console.error("Error listando rubros del catálogo:", error);
    res.status(500).json({ ok: false, mensaje: error.message || "No se pudieron cargar los rubros" });
  }
});

app.get("/admin/catalogo/rubros/:id/subrubros", requerirAdministrador, async (req,res) => {
  try { res.json({ok:true,subrubros:await listarSubrubrosCatalogoDb(req.params.id)}); }
  catch(e) { res.status(400).json({ok:false,mensaje:e.message}); }
});
app.post("/admin/catalogo/rubros/:id/subrubros", requerirAdministrador, async (req,res) => {
  try { await crearSubrubroCatalogoDb(req.params.id,req.body?.nombre); res.status(201).json({ok:true,subrubros:await listarSubrubrosCatalogoDb(req.params.id)}); }
  catch(e) { res.status(400).json({ok:false,mensaje:e.message}); }
});
app.put("/admin/catalogo/rubros/:id/subrubros/:subId", requerirAdministrador, async (req,res) => {
  try { await actualizarSubrubroCatalogoDb(req.params.id,req.params.subId,req.body?.nombre); res.json({ok:true,subrubros:await listarSubrubrosCatalogoDb(req.params.id)}); }
  catch(e) { res.status(400).json({ok:false,mensaje:e.message}); }
});
app.delete("/admin/catalogo/rubros/:id/subrubros/:subId", requerirAdministrador, async (req,res) => {
  try { await eliminarSubrubroCatalogoDb(req.params.id,req.params.subId); res.json({ok:true,subrubros:await listarSubrubrosCatalogoDb(req.params.id)}); }
  catch(e) { res.status(400).json({ok:false,mensaje:e.message}); }
});

app.post("/admin/catalogo/rubros", requerirAdministrador, async (req, res) => {
  try {
    const id = await crearRubroCatalogoAdminDb(req.body || {});
    res.status(201).json({ ok: true, id, rubros: await listarRubrosAdminDb() });
  } catch (error) {
    console.error("Error creando rubro del catálogo:", error);
    res.status(error.status || 400).json({ ok: false, mensaje: error.message || "No se pudo crear el rubro" });
  }
});

app.put("/admin/catalogo/rubros/:id", requerirAdministrador, async (req, res) => {
  try {
    await actualizarRubroCatalogoAdminDb(req.params.id, req.body || {});
    res.json({ ok: true, rubros: await listarRubrosAdminDb() });
  } catch (error) {
    console.error("Error actualizando rubro del catálogo:", error);
    res.status(error.status || 400).json({ ok: false, mensaje: error.message || "No se pudo actualizar el rubro" });
  }
});

app.delete("/admin/catalogo/rubros/:id", requerirAdministrador, async (req, res) => {
  try {
    await eliminarRubroCatalogoAdminDb(req.params.id);
    res.json({ ok: true, rubros: await listarRubrosAdminDb() });
  } catch (error) {
    console.error("Error eliminando rubro del catálogo:", error);
    res.status(error.status || 400).json({ ok: false, mensaje: error.message || "No se pudo eliminar el rubro" });
  }
});

app.get("/admin/catalogo/productos", requerirAdministrador, async (req, res) => {
  try {
    const resultado = await listarProductosCatalogoAdminDb({
      pagina: req.query.pagina,
      limite: req.query.limite,
      busqueda: req.query.q,
      rubro: req.query.rubro,
      subrubro: req.query.subrubro,
      estado: req.query.estado,
      estadoImagen: req.query.imagen,
      destacado: req.query.destacado,
      ordenStock: req.query.ordenStock,
    });
    res.json({ ok: true, ...resultado });
  } catch (error) {
    console.error("Error listando productos administrativos del catálogo:", error);
    res.status(500).json({ ok: false, mensaje: error.message || "No se pudieron cargar los productos" });
  }
});

app.get("/admin/catalogo/productos-sin-imagen", requerirAdministrador, async (req, res) => {
  try {
    const productos = await listarProductosSinImagenDb();
    res.json({ ok: true, total: productos.length, productos });
  } catch (error) {
    console.error("Error exportando productos sin imagen:", error);
    res.status(500).json({ ok: false, mensaje: error.message || "No se pudo generar el listado" });
  }
});

app.get("/admin/catalogo/productos/:codigo", requerirAdministrador, async (req, res) => {
  try {
    const producto = await obtenerProductoCatalogoAdminDb(req.params.codigo);
    if (!producto) return res.status(404).json({ ok: false, mensaje: "Producto no encontrado" });
    res.json({ ok: true, producto });
  } catch (error) {
    console.error("Error consultando producto del catálogo:", error);
    res.status(500).json({ ok: false, mensaje: error.message || "No se pudo consultar el producto" });
  }
});

app.put("/admin/catalogo/productos/:codigo", requerirAdministrador, async (req, res) => {
  try {
    const producto = await actualizarProductoCatalogoAdminDb(req.params.codigo, req.body || {});
    res.json({ ok: true, producto });
  } catch (error) {
    console.error("Error actualizando producto del catálogo:", error);
    res.status(error.status || 400).json({ ok: false, mensaje: error.message || "No se pudo actualizar el producto" });
  }
});

app.patch("/admin/catalogo/productos/:codigo/visibilidad", requerirAdministrador, async (req, res) => {
  try {
    const producto = await actualizarVisibilidadProductoCatalogoAdminDb(req.params.codigo, req.body?.visible);
    await registrarAccionCatalogo({codigo:req.params.codigo,accion:producto.visible?'Publicado':'Ocultado',usuario:req.usuario?.usuario,detalle:'Cambio manual de visibilidad'});
    res.json({ ok: true, producto });
  } catch (error) {
    console.error("Error actualizando visibilidad del catálogo:", error);
    res.status(error.status || 400).json({ ok: false, mensaje: error.message || "No se pudo cambiar la visibilidad" });
  }
});

app.post("/admin/catalogo/productos/visibilidad-masiva", requerirAdministrador, async (req, res) => {
  try {
    const resultado = await actualizarVisibilidadMasivaCatalogoAdminDb({
      visible: req.body?.visible,
      rubroId: req.body?.rubroId ?? null,
      busqueda: req.body?.q,
      rubro: req.body?.rubro,
      estado: req.body?.estado,
      estadoImagen: req.body?.imagen,
    });
    res.json({ ok: true, ...resultado });
  } catch (error) {
    console.error("Error actualizando visibilidad masiva del catálogo:", error);
    res.status(error.status || 400).json({ ok: false, mensaje: error.message || "No se pudo actualizar la publicación masiva" });
  }
});

app.post("/admin/catalogo/productos/quitar-imagenes-masivo", requerirAdministrador, async (req, res) => {
  try {
    const filtros = {
      busqueda: req.body?.q, rubro: req.body?.rubro, subrubro: req.body?.subrubro,
      estado: req.body?.estado, estadoImagen: req.body?.imagen, destacado: req.body?.destacado,
      soloContar: req.body?.soloContar === true,
    };
    const resultado = await quitarImagenesMasivamenteCatalogoDb(filtros);
    res.json({ ok: true, ...resultado });
  } catch (error) {
    console.error("Error quitando imágenes masivamente:", error);
    res.status(error.status || 400).json({ ok: false, mensaje: error.message || "No se pudieron quitar las imágenes" });
  }
});

app.get("/admin/catalogo/productos/:codigo/imagen/candidatos", requerirAdministrador, async (req, res) => {
  try {
    const producto = await obtenerProductoCatalogoAdminDb(req.params.codigo);
    if (!producto) return res.status(404).json({ ok: false, mensaje: "Producto no encontrado" });
    res.json({
      ok: true,
      codigo: producto.codigo,
      estadoImagen: producto.estadoImagen,
      candidatos: Array.isArray(producto.candidatosImagen) ? producto.candidatosImagen : [],
    });
  } catch (error) {
    console.error("Error consultando candidatos de imagen:", error);
    res.status(500).json({ ok: false, mensaje: error.message || "No se pudieron consultar los candidatos" });
  }
});

app.post("/admin/catalogo/productos/:codigo/imagen/buscar", requerirAdministrador, async (req, res) => {
  try {
    const resultado = await buscarImagenProducto(req.params.codigo);
    res.json({ ok: true, ...resultado });
  } catch (error) {
    console.error("Error buscando imagen del catálogo:", error);
    res.status(error.status || 400).json({ ok: false, mensaje: error.message || "No se pudo buscar la imagen" });
  }
});


app.get("/admin/catalogo/imagenes/proceso", requerirAdministrador, async (_req, res) => {
  try {
    res.json({ ok: true, proceso: await obtenerEstadoProcesoImagenes() });
  } catch (error) {
    res.status(500).json({ ok: false, mensaje: error.message || "No se pudo consultar el proceso de imágenes" });
  }
});

app.post("/admin/catalogo/imagenes/proceso/iniciar", requerirAdministrador, async (req, res) => {
  try {
    const proceso = await iniciarProcesoImagenes({ reanudar: Boolean(req.body?.reanudar) });
    res.json({ ok: true, proceso });
  } catch (error) {
    console.error("Error iniciando proceso masivo de imágenes:", error);
    res.status(error.status || 500).json({ ok: false, mensaje: error.message || "No se pudo iniciar el proceso de imágenes" });
  }
});

app.post("/admin/catalogo/imagenes/proceso/pausar", requerirAdministrador, async (_req, res) => {
  try {
    res.json({ ok: true, proceso: await pausarProcesoImagenes() });
  } catch (error) {
    res.status(error.status || 500).json({ ok: false, mensaje: error.message || "No se pudo pausar el proceso de imágenes" });
  }
});

app.get("/admin/catalogo/productos/:codigo/imagen/contenido", requerirAdministrador, async (req, res) => {
  try {
    const tipo = req.query?.tipo === "confirmada" ? "confirmada" : "candidato";
    const imagen = await obtenerImagenNormalizadaProducto(req.params.codigo, tipo);
    res.set({
      "Content-Type": imagen.mime || "image/jpeg",
      "Cache-Control": "private, max-age=300",
      "Content-Disposition": "inline; filename=producto-catalogo.jpg",
    });
    res.send(imagen.buffer);
  } catch (error) {
    console.error("Error preparando vista previa normalizada del catálogo:", error);
    res.status(error.status || 422).json({ ok: false, mensaje: error.message || "No se pudo preparar la vista previa" });
  }
});

app.post("/admin/catalogo/productos/:codigo/imagen/confirmar", requerirAdministrador, async (req, res) => {
  try {
    const producto = await confirmarCandidatoImagenCatalogoDb(req.params.codigo);
    res.json({ ok: true, producto });
  } catch (error) {
    res.status(error.status || 400).json({ ok: false, mensaje: error.message || "No se pudo confirmar la imagen" });
  }
});

app.post(
  "/admin/catalogo/imagenes/importar-zip",
  requerirAdministrador,
  express.raw({ type: ["application/zip", "application/octet-stream", "application/x-zip-compressed"], limit: "120mb" }),
  async (req, res) => {
    try {
      const archivo = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (!archivo.length) return res.status(400).json({ ok: false, mensaje: "Seleccioná un archivo ZIP con las imágenes." });

      const reemplazar = String(req.headers["x-reemplazar-imagenes"] || "").trim() === "1";
      const seleccion = seleccionarImagenesImportables(archivo);
      const resultados = [];
      let importadas = 0;
      let omitidasExistentes = 0;
      let productosNoEncontrados = 0;
      let rechazadas = 0;

      // Se procesa de a pocas imágenes a la vez para no saturar memoria/CPU en Render.
      const cola = [...seleccion.items];
      const workers = Array.from({ length: Math.min(3, cola.length) }, async () => {
        while (cola.length) {
          const item = cola.shift();
          if (!item) break;
          try {
            const actual = await obtenerProductoCatalogoAdminDb(item.codigo);
            if (!actual) {
              productosNoEncontrados += 1;
              resultados.push({ codigo: item.codigo, estado: "no_encontrado", mensaje: "No existe un producto con este código." });
              continue;
            }
            if (!reemplazar && actual.estadoImagen === "confirmada") {
              omitidasExistentes += 1;
              resultados.push({ codigo: item.codigo, estado: "omitida", mensaje: "Ya tiene una imagen confirmada." });
              continue;
            }

            const buffer = item.obtenerBuffer();
            await importarImagenArchivoManual(item.codigo, buffer, item.mime);
            importadas += 1;
            resultados.push({ codigo: item.codigo, estado: "importada", mensaje: "Imagen asociada correctamente." });
          } catch (error) {
            rechazadas += 1;
            resultados.push({ codigo: item.codigo, estado: "rechazada", mensaje: error?.message || "No se pudo importar la imagen." });
          }
        }
      });
      await Promise.all(workers);

      res.json({
        ok: true,
        resumen: {
          detectadas: seleccion.items.length,
          importadas,
          omitidasExistentes,
          productosNoEncontrados,
          rechazadas,
          usaCarpetaListas: seleccion.usaCarpetaListas,
          ignoradasNombre: seleccion.ignoradasNombre,
        },
        resultados,
      });
    } catch (error) {
      console.error("Error importando imágenes masivas del catálogo:", error);
      res.status(error.status || 400).json({ ok: false, mensaje: error.message || "No se pudo importar el ZIP de imágenes." });
    }
  },
);

app.post("/admin/catalogo/productos/:codigo/imagen/subir", requerirAdministrador, async (req, res) => {
  try {
    const dataUrl = String(req.body?.imagen || "");
    const match = dataUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i);
    if (!match) return res.status(400).json({ ok: false, mensaje: "Archivo de imagen inválido." });
    const buffer = Buffer.from(match[2], "base64");
    if (!buffer.length || buffer.length > 8 * 1024 * 1024) return res.status(413).json({ ok: false, mensaje: "La imagen está vacía o supera los 8 MB." });
    const producto = await importarImagenArchivoManual(req.params.codigo, buffer, match[1].toLowerCase());
    res.json({ ok: true, producto });
  } catch (error) {
    console.error("Error subiendo imagen manual del catálogo:", error);
    res.status(error.status || 400).json({ ok: false, mensaje: error.message || "No se pudo subir la imagen" });
  }
});

app.put("/admin/catalogo/productos/:codigo/imagen", requerirAdministrador, async (req, res) => {
  try {
    const producto = await importarImagenManual(req.params.codigo, req.body?.imagen);
    res.json({ ok: true, producto });
  } catch (error) {
    res.status(error.status || 400).json({ ok: false, mensaje: error.message || "No se pudo guardar la imagen" });
  }
});

app.delete("/admin/catalogo/productos/:codigo/imagen", requerirAdministrador, async (req, res) => {
  try {
    const producto = await quitarImagenCatalogoDb(req.params.codigo);
    res.json({ ok: true, producto });
  } catch (error) {
    res.status(error.status || 400).json({ ok: false, mensaje: error.message || "No se pudo quitar la imagen" });
  }
});

app.get("/admin/resumen", requerirAdministrador, async (req, res) => {
  try {
    // El panel general cuenta el catálogo maestro de la hoja Productos.
    // La hoja Stock queda reservada exclusivamente para el módulo Inventario.
    const [productosCatalogo, productosInventario, vencimientos] =
      await Promise.all([
        obtenerProductosMaestros(),
        obtenerProductos(),
        obtenerVencimientos(),
      ]);
    const hoyIso = fechaArgentina();
    const vencimientosHoy = vencimientos.filter((item) => normalizarTexto(item.vencimiento) === hoyIso).length;
    const vencimientosProximos30 = vencimientos.filter((item) => {
      const dias = diasDesdeHoyArgentina(item.vencimiento);
      return dias !== null && dias >= 0 && dias <= 30;
    }).length;
    res.json({
      ok: true,
      version: APP_VERSION,
      build: APP_BUILD,
      productos: productosCatalogo.length,
      productosCatalogo: productosCatalogo.length,
      productosInventario: productosInventario.length,
      vencimientos: vencimientos.length,
      vencimientosHoy,
      vencimientosProximos30,
      servidor: "conectado",
    });
  } catch (error) {
    res.status(500).json({
      ok: false,
      mensaje: error.message || "No se pudo cargar el panel",
    });
  }
});

async function registrarHistorialAdministracion(req, accion, entidad, identificador = "", detalle = "") {
  await asegurarAuxiliaresPostgres();
  try {
    const ahora = new Date();
    const partes = new Intl.DateTimeFormat("es-AR", {
      timeZone: TIME_ZONE, day: "2-digit", month: "2-digit", year: "numeric",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
    }).formatToParts(ahora);
    const get = (tipo) => partes.find((p) => p.type === tipo)?.value || "";
    await registrarActividadAdminDb({
      fecha: `${get("day")}/${get("month")}/${get("year")}`,
      hora: `${get("hour")}:${get("minute")}:${get("second")}`,
      usuario: req.usuario?.usuario || "desconocido",
      nombre: req.usuario?.nombre || "",
      accion: normalizarTexto(accion),
      entidad: normalizarTexto(entidad),
      identificador: normalizarTexto(identificador),
      detalle: String(detalle || "").slice(0, 500),
    });
  } catch (error) {
    console.error("No se pudo registrar el historial de Administración:", error);
  }
}

// Historial compartido de Liquidación de Horas. Se guarda una foto inmutable del período
// para que cambios posteriores de horarios/configuración no alteren liquidaciones históricas.
app.get("/admin/liquidacion-horas/periodos", requerirAdministrador, async (req, res) => {
  try {
    await asegurarEsquemaLiquidacionHoras();
    res.json({ ok: true, periodos: await listarPeriodosLiquidacionDb() });
  } catch (error) {
    res.status(500).json({ ok: false, mensaje: error.message || "No se pudo obtener el historial de liquidaciones" });
  }
});
app.get("/admin/liquidacion-horas/periodos/:id", requerirAdministrador, async (req, res) => {
  try {
    const periodo = await obtenerPeriodoLiquidacionDb(req.params.id);
    if (!periodo) return res.status(404).json({ ok: false, mensaje: "Período no encontrado" });
    res.json({ ok: true, periodo });
  } catch (error) {
    res.status(500).json({ ok: false, mensaje: error.message || "No se pudo abrir el período" });
  }
});
app.delete("/admin/liquidacion-horas/periodos/:id", requerirAdministrador, async (req, res) => {
  try {
    const eliminado = await eliminarPeriodoLiquidacionDb(req.params.id);
    if (!eliminado) return res.status(404).json({ ok: false, mensaje: "Período no encontrado" });
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ ok: false, mensaje: error.message || "No se pudo eliminar el período" });
  }
});
app.put("/admin/liquidacion-horas/periodos/:id", requerirAdministrador, async (req, res) => {
  try {
    const snapshot=req.body?.snapshot||{};
    const periodo=Array.isArray(snapshot.period)?snapshot.period:[];
    if(!periodo[0]||!periodo[1]||!Array.isArray(snapshot.rows)||!snapshot.rows.length)
      return res.status(400).json({ok:false,mensaje:"No hay una liquidación válida para guardar"});
    const actualizado=await actualizarPeriodoLiquidacionDb({id:req.params.id,desde:periodo[0],hasta:periodo[1],archivo:snapshot.fileMeta?.name||'',editadoPor:req.usuario?.usuario||'',snapshot});
    if(!actualizado) return res.status(404).json({ok:false,mensaje:"Período no encontrado"});
    res.json({ok:true,periodo:actualizado});
  } catch (error) {
    res.status(500).json({ok:false,mensaje:error.message||"No se pudo actualizar el período"});
  }
});
app.post("/admin/liquidacion-horas/periodos", requerirAdministrador, async (req, res) => {
  try {
    const snapshot=req.body?.snapshot||{};
    const periodo=Array.isArray(snapshot.period)?snapshot.period:[];
    if(!periodo[0]||!periodo[1]||!Array.isArray(snapshot.rows)||!snapshot.rows.length)
      return res.status(400).json({ok:false,mensaje:"No hay una liquidación válida para guardar"});
    const id=`LH-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
    const guardado=await guardarPeriodoLiquidacionDb({id,desde:periodo[0],hasta:periodo[1],archivo:snapshot.fileMeta?.name||'',guardadoPor:req.usuario?.usuario||'',snapshot});
    res.json({ok:true,periodo:guardado});
  } catch (error) {
    res.status(500).json({ok:false,mensaje:error.message||"No se pudo guardar el período"});
  }
});

app.get("/admin/historial-administracion", requerirAdministrador, async (req, res) => {
  try {
    await asegurarAuxiliaresPostgres();
    res.json({ ok: true, historial: await listarActividadAdminDb(100) });
  } catch (error) {
    res.status(500).json({ ok: false, mensaje: error.message || "No se pudo obtener la actividad administrativa" });
  }
});

function idSector(nombre) {
  return normalizarTexto(nombre)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}
async function obtenerSectores() {
  await asegurarUsuariosSectoresPostgres();
  return leerConCache("sectores", CACHE_TTL.sectores, async () => {
    const [filas, usuarios] = await Promise.all([listarSectoresDb(), obtenerUsuarios()]);
    return filas.map((f) => ({
      id: normalizarTexto(f.id), nombre: normalizarTexto(f.name),
      color: /^#[0-9a-f]{6}$/i.test(f.color || "") ? f.color : "#b72e35",
      supervisor: normalizarUsuario(f.supervisor_username),
      supervisorNombre: usuarios.find((u) => u.usuario === normalizarUsuario(f.supervisor_username))?.nombre || "",
      activo: Boolean(f.active),
    })).filter((sector) => sector.id);
  });
}
function usuarioPuedeVerHorarios(usuario) {
  return (
    ["administrador", "administracion"].includes(usuario?.rol) || usuario?.permisos?.horarios === true
  );
}
function sectoresACargo(usuario) {
  return Array.isArray(usuario?.sectores) ? usuario.sectores : [];
}
function rolGestionGlobal(usuario) {
  return ["administrador", "administracion"].includes(usuario?.rol);
}
function rolGestionSector(usuario) {
  return ["administrador", "administracion", "supervisor"].includes(
    usuario?.rol,
  );
}
async function sectoresSupervisorPermitidos(usuario) {
  const ids = new Set(
    [usuario?.sector, ...sectoresACargo(usuario)]
      .map(normalizarTexto)
      .filter(Boolean),
  );
  if (usuario?.rol === "supervisor") {
    const sectores = await obtenerSectores();
    sectores
      .filter(
        (s) =>
          s.activo &&
          normalizarUsuario(s.supervisor) ===
            normalizarUsuario(usuario?.usuario),
      )
      .forEach((s) => ids.add(s.id));
  }
  return ids;
}
async function puedeAccederSectorHorarios(usuario, sectorId) {
  const sector = normalizarTexto(sectorId);
  if (!sector) return false;
  if (rolGestionGlobal(usuario)) return true;
  // El supervisor puede consultar todos los sectores, pero la edición sigue
  // limitada a los sectores que tiene formalmente a cargo.
  if (usuario?.rol === "supervisor") return true;
  // Personal puede consultar su sector y Administración en modo solo lectura.
  return (
    sector === "administracion" ||
    (Boolean(usuario?.sector) && normalizarTexto(usuario.sector) === sector)
  );
}

function empleadosHorarioDelSector(sectorId, usuarios, sectores) {
  const sector = normalizarTexto(sectorId);
  const sec = sectores.find((s) => s.id === sector && s.activo);
  if (!sec) return [];
  const lista = usuarios.filter(
    (u) =>
      u.activo &&
      (u.sector === sector ||
        normalizarUsuario(u.usuario) === normalizarUsuario(sec.supervisor) ||
        (sector === "administracion" && u.rol === "supervisor")),
  );
  return lista.filter(
    (u, i, arr) =>
      arr.findIndex(
        (x) => normalizarUsuario(x.usuario) === normalizarUsuario(u.usuario),
      ) === i,
  );
}

// Una asignación adicional se guarda en el orden del sector. No modifica
// el rol ni el sector principal del usuario.
function personalAdicionalHorarios(sector, usuarios, filasOrden) {
  const nombres = new Set((filasOrden || []).filter(f => normalizarTexto(f[0]) === sector).map(f => normalizarTexto(f[1])));
  return usuarios.filter(u => u.activo && nombres.has(u.nombre || u.usuario));
}
function empleadosHorarioConAdicionales(sector, usuarios, sectores, filasOrden) {
  const base = empleadosHorarioDelSector(sector, usuarios, sectores);
  const vistos = new Set(base.map(u => normalizarUsuario(u.usuario)));
  for (const u of personalAdicionalHorarios(sector, usuarios, filasOrden)) {
    if (!vistos.has(normalizarUsuario(u.usuario))) { base.push(u); vistos.add(normalizarUsuario(u.usuario)); }
  }
  return base;
}
function sectoresCompartidosHorario(nombre, usuarios, sectores, filasOrden) {
  const usuario = usuarios.find(u => u.activo && (u.nombre || u.usuario) === nombre);
  if (!usuario) return [];
  return sectores.filter(s => s.activo && empleadosHorarioConAdicionales(s.id, usuarios, sectores, filasOrden).some(u => normalizarUsuario(u.usuario) === normalizarUsuario(usuario.usuario))).map(s => s.id);
}
function habilitadoCalendarioHorarios(valor) {
  const estado = normalizarTexto(valor).toLowerCase();
  // Compatibilidad hacia atrás: filas anteriores no tienen la columna E.
  if (!estado) return true;
  return !["no", "false", "0", "inactivo", "deshabilitado", "oculto"].includes(estado);
}

function sectoresHorarioSupervisor(usuarioSupervisor, sectores) {
  const ids = new Set(
    ["administracion", normalizarTexto(usuarioSupervisor?.sector)].filter(
      Boolean,
    ),
  );
  for (const id of Array.isArray(usuarioSupervisor?.sectores)
    ? usuarioSupervisor.sectores
    : []) {
    const normalizado = normalizarTexto(id);
    if (normalizado) ids.add(normalizado);
  }
  sectores
    .filter(
      (s) =>
        s.activo &&
        normalizarUsuario(s.supervisor) ===
          normalizarUsuario(usuarioSupervisor?.usuario),
    )
    .forEach((s) => ids.add(s.id));
  return [...ids].filter((id) => sectores.some((s) => s.activo && s.id === id));
}
async function puedeModificarSectorHorarios(usuario, sectorId) {
  const sector = normalizarTexto(sectorId);
  if (rolGestionGlobal(usuario)) return true;
  if (usuario?.rol !== "supervisor") return false;
  return (await sectoresSupervisorPermitidos(usuario)).has(sector);
}
function requerirAccesoHorarios(req, res, next) {
  const autorizar = () => {
    if (!usuarioPuedeVerHorarios(req.usuario))
      return res.status(403).json({
        ok: false,
        mensaje: "No tenés permiso para acceder a Horarios",
      });
    return next();
  };
  if (req.usuario) return autorizar();
  return requerirSesion(req, res, autorizar);
}

const MIGRACION_HORARIOS = "2026-08-27-horarios-v1";
async function asegurarHorariosPostgres() {
  await asegurarEsquemaUsuariosSectores();
  await asegurarEsquemaHorarios();
  await exigirMigracionPostgres(MIGRACION_HORARIOS, "Horarios y Turnos");
}

function mesHorariosValido(valor) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(normalizarTexto(valor));
}
function diasEnMesHorarios(mes) {
  if (!mesHorariosValido(mes)) return 0;
  const [anio, numeroMes] = mes.split("-").map(Number);
  return new Date(Date.UTC(anio, numeroMes, 0)).getUTCDate();
}
function horaHorarioFlexibleValida(valor) {
  const texto = normalizarTexto(valor);
  const match = texto.match(/^(\d{1,2})(?::(\d{2}))?$/);
  if (!match) return false;
  const hora = Number(match[1]);
  const minuto = Number(match[2] || 0);
  return hora >= 0 && hora <= 23 && minuto >= 0 && minuto <= 59;
}
function turnoHorarioValido(valor) {
  const texto = normalizarTexto(valor);
  const clave = texto.toLowerCase();
  if (["franco", "vacaciones", "ausente", "licencia"].includes(clave))
    return true;
  const rango = texto.match(/^(\d{1,2}(?::\d{2})?)\s*-\s*(\d{1,2}(?::\d{2})?)$/);
  if (rango)
    return horaHorarioFlexibleValida(rango[1]) && horaHorarioFlexibleValida(rango[2]);
  return /^[a-z0-9_-]{1,80}$/i.test(texto);
}
function normalizarHoraHorario(valor) {
  const texto = normalizarTexto(valor).toUpperCase();
  const m = texto.match(/^(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*([AP]M))?$/);
  if (!m) return "";
  let hora = Number(m[1]);
  const minutos = Number(m[2]);
  if (m[3] === "PM" && hora < 12) hora += 12;
  if (m[3] === "AM" && hora === 12) hora = 0;
  if (hora < 0 || hora > 23 || minutos < 0 || minutos > 59) return "";
  return `${String(hora).padStart(2, "0")}:${String(minutos).padStart(2, "0")}`;
}
async function obtenerTurnosSector(sector) {
  await asegurarHorariosPostgres();
  return leerConCache(
    `turnosHorarios:${sector}`,
    CACHE_TTL.turnosHorarios,
    async () => {
      const filasTurnos = await listarTurnosFilas();
      return filasTurnos
        .filter(
          (f) =>
            normalizarTexto(f[0]) === sector &&
            !["no", "false", "0", "inactivo"].includes(
              normalizarTexto(f[5]).toLowerCase(),
            ),
        )
        .map((f) => ({
          id: normalizarTexto(f[1]),
          inicio: normalizarHoraHorario(f[2]),
          fin: normalizarHoraHorario(f[3]),
          color: /^#[0-9a-f]{6}$/i.test(f[4] || "") ? f[4] : "#64748b",
          tipo:
            normalizarTexto(f[7]).toLowerCase() === "cortado"
              ? "cortado"
              : "continuo",
          inicio2: normalizarHoraHorario(f[8]),
          fin2: normalizarHoraHorario(f[9]),
        }))
        .filter(
          (t) =>
            t.id &&
            t.inicio &&
            t.fin &&
            (t.tipo !== "cortado" || (t.inicio2 && t.fin2)),
        );
    },
  );
}
async function registrarAuditoriaHorario(usuario, sectorNombre, mes, accion) {
  await asegurarHorariosPostgres();
  await registrarAuditoriaFilas([[fechaHoraArgentinaIso(), usuario.usuario, usuario.nombre, usuario.rol, sectorNombre, mes, accion]]);
}

app.get("/horarios/turnos", requerirAccesoHorarios, async (req, res) => {
  try {
    const sector = normalizarTexto(req.query.sector);
    if (!(await puedeAccederSectorHorarios(req.usuario, sector)))
      return res
        .status(403)
        .json({ ok: false, mensaje: "No tenés acceso a ese sector" });
    const turnos = await obtenerTurnosSector(sector);
    const usos = await listarUsoTurnosSector(sector);
    res.json({ ok: true, sector, turnos: turnos.map((t) => ({ ...t, enUso: (usos.get(t.id) || 0) > 0, usos: usos.get(t.id) || 0 })) });
  } catch (e) {
    res.status(500).json({
      ok: false,
      mensaje: e.message || "No se pudieron cargar los horarios del sector",
    });
  }
});
app.put("/horarios/turnos", requerirAccesoHorarios, async (req, res) => {
  try {
    const sector = normalizarTexto(req.body?.sector);
    if (!(await puedeModificarSectorHorarios(req.usuario, sector)))
      return res.status(403).json({
        ok: false,
        mensaje: "No tenés permiso para configurar los horarios de este sector",
      });
    const sectores = await obtenerSectores();
    if (!sectores.some((s) => s.id === sector))
      return res.status(404).json({ ok: false, mensaje: "Sector inexistente" });
    const turnos = Array.isArray(req.body?.turnos)
      ? req.body.turnos.map((t) => ({
          id: normalizarTexto(t.id),
          tipo:
            normalizarTexto(t.tipo).toLowerCase() === "cortado"
              ? "cortado"
              : "continuo",
          inicio: normalizarTexto(t.inicio).slice(0, 5),
          fin: normalizarTexto(t.fin).slice(0, 5),
          inicio2: normalizarTexto(t.inicio2).slice(0, 5),
          fin2: normalizarTexto(t.fin2).slice(0, 5),
          color: /^#[0-9a-f]{6}$/i.test(t.color || "") ? t.color : "#64748b",
        }))
      : [];
    const idsTurnos = turnos.map((t) => t.id.toLowerCase());
    if (
      !turnos.length ||
      new Set(idsTurnos).size !== idsTurnos.length ||
      turnos.some(
        (t) =>
          !/^[a-z0-9_-]{1,80}$/i.test(t.id) ||
          !normalizarHoraHorario(t.inicio) ||
          !normalizarHoraHorario(t.fin) ||
          (t.tipo === "cortado" &&
            (!normalizarHoraHorario(t.inicio2) ||
              !normalizarHoraHorario(t.fin2))),
      )
    )
      return res.status(400).json({
        ok: false,
        mensaje: "Configuración de horarios inválida o con identificadores repetidos",
      });
    await asegurarHorariosPostgres();
    const actuales = await obtenerTurnosSector(sector);
    const claveHorario = t => [t.tipo === "cortado" ? "cortado" : "continuo", t.inicio, t.fin,
      t.tipo === "cortado" ? t.inicio2 : "", t.tipo === "cortado" ? t.fin2 : ""].join("|");
    const anterioresPorId = new Map(actuales.map(t => [t.id, claveHorario(t)]));
    const cantidades = new Map();
    for (const t of turnos) {
      const clave = claveHorario(t);
      cantidades.set(clave, (cantidades.get(clave) || 0) + 1);
    }
    // Los duplicados históricos no bloquean altas o cambios ajenos.
    if (turnos.some(t => cantidades.get(claveHorario(t)) > 1 && anterioresPorId.get(t.id) !== claveHorario(t)))
      return res.status(409).json({ ok:false, mensaje:"Ese horario ya existe en este sector." });
    const idsNuevos = new Set(turnos.map((t) => t.id));
    const eliminados = actuales.filter((t) => !idsNuevos.has(t.id));
    if (eliminados.length) {
      const usos = await listarUsoTurnosSector(sector);
      const bloqueados = eliminados.filter((t) => (usos.get(t.id) || 0) > 0);
      if (bloqueados.length)
        return res.status(409).json({ ok:false, mensaje:`No se puede eliminar ${bloqueados.map((t)=>t.inicio+"-"+t.fin).join(", ")} porque está en uso en el calendario.` });
    }
    await ejecutarEnCola("horarios-global", async () => {
      const ahora = fechaHoraArgentinaIso();
      const nuevas = turnos.map((t) => [sector,t.id,t.inicio,t.fin,t.color,"Sí",ahora,t.tipo,t.inicio2 || "",t.fin2 || ""]);
      await conTransaccionHorarios(async (clienteHorarios) => {
        await congelarTurnosHistoricosAntesDeEditar(sector, fechaArgentina().slice(0,7), actuales, clienteHorarios);
        await clienteHorarios.query("DELETE FROM schedule_shifts WHERE sector_id=$1", [sector]);
        for (const f of nuevas) await clienteHorarios.query(
          `INSERT INTO schedule_shifts(sector_id,shift_id,start_time,end_time,color,active,updated_text,shift_type,second_start_time,second_end_time) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [f[0],f[1],f[2],f[3],f[4],String(f[5]).toLowerCase()!=="no",f[6]||"",f[7]||"continuo",f[8]||"",f[9]||""]
        );
      });
    });
    invalidarCache(`turnosHorarios:${sector}`);
    const usosFinales = await listarUsoTurnosSector(sector);
    res.json({ ok: true, turnos: turnos.map((t) => ({ ...t, enUso:(usosFinales.get(t.id)||0)>0, usos:usosFinales.get(t.id)||0 })) });
  } catch (e) {
    res.status(500).json({
      ok: false,
      mensaje: e.message || "No se pudieron guardar los horarios",
    });
  }
});
// Bloqueo preventivo: no eliminar definiciones mientras se auditan referencias compartidas.
app.post("/horarios/turnos/unificar-duplicados", requerirAccesoHorarios, (req, res) => {
  res.status(409).json({ ok: false, mensaje: "Unificación suspendida temporalmente para proteger las asignaciones del calendario." });
});

app.get("/horarios/calendario", requerirAccesoHorarios, async (req, res) => {
  try {
    const sector = normalizarTexto(req.query.sector),
      mes = normalizarTexto(req.query.mes);
    if (!(await puedeAccederSectorHorarios(req.usuario, sector)))
      return res
        .status(403)
        .json({ ok: false, mensaje: "No tenés acceso a ese sector" });
    if (!mesHorariosValido(mes))
      return res.status(400).json({ ok: false, mensaje: "Mes inválido" });
    await asegurarHorariosPostgres();
    res.set(
      "Cache-Control",
      "no-store, no-cache, must-revalidate, proxy-revalidate",
    );
    const [filasCalendario, filasDetalles, usuarios, sectores] = await Promise.all([
      listarCalendarioFilas(), listarDetallesFilas(), obtenerUsuarios(), obtenerSectores(),
    ]);
    const propias = filasCalendario.filter(
      (f) => normalizarTexto(f[0]) === sector && normalizarTexto(f[1]) === mes,
    );
    const propiosDetalles = filasDetalles.filter(
      (f) => normalizarTexto(f[0]) === sector && normalizarTexto(f[1]) === mes,
    );
    const celdasMapa = new Map();
    propias
      .map((f) => ({
        empleado: normalizarTexto(f[2]),
        dia: Number(f[3]),
        turno: normalizarTexto(f[4]),
      }))
      .filter(
        (x) =>
          x.empleado &&
          Number.isInteger(x.dia) &&
          x.dia >= 1 &&
          x.dia <= 31 &&
          x.turno,
      )
      .forEach((x) => celdasMapa.set(`${x.empleado}::${x.dia}`, x));
    const detallesMapa = new Map();
    propiosDetalles
      .map((f) => ({
        empleado: normalizarTexto(f[2]),
        dia: Number(f[3]),
        tipo: normalizarTexto(f[4]),
        motivo: normalizarTexto(f[5]),
        observacion: normalizarTexto(f[6]),
      }))
      .filter((x) => x.empleado && x.dia >= 1 && x.dia <= 31)
      .forEach((x) => detallesMapa.set(`${x.empleado}::${x.dia}`, x));

    // Compatibilidad con calendarios anteriores: al consultar Administración,
    // si todavía no existe la copia sincronizada de un supervisor, se completa
    // visualmente desde su sector propio. Las futuras ediciones quedan guardadas
    // en ambos sectores por el PUT de calendario.
    {
      const filasOrden = await listarOrdenFilas();
      const personal = empleadosHorarioConAdicionales(sector, usuarios, sectores, filasOrden);
      for (const usuarioCompartido of personal) {
        const nombre = usuarioCompartido.nombre || usuarioCompartido.usuario;
        const sectoresFuente = sectoresCompartidosHorario(nombre, usuarios, sectores, filasOrden).filter(id => id !== sector);
        for (const sectorFuente of sectoresFuente) {
          filasCalendario
            .filter(
              (f) =>
                normalizarTexto(f[0]) === sectorFuente &&
                normalizarTexto(f[1]) === mes &&
                normalizarTexto(f[2]) === nombre,
            )
            .forEach((f) => {
              const dia = Number(f[3]),
                turno = normalizarTexto(f[4]);
              const key = `${nombre}::${dia}`;
              if (
                !celdasMapa.has(key) &&
                Number.isInteger(dia) &&
                dia >= 1 &&
                dia <= 31 &&
                turno
              )
                celdasMapa.set(key, { empleado: nombre, dia, turno });
            });
          filasDetalles
            .filter(
              (f) =>
                normalizarTexto(f[0]) === sectorFuente &&
                normalizarTexto(f[1]) === mes &&
                normalizarTexto(f[2]) === nombre,
            )
            .forEach((f) => {
              const dia = Number(f[3]),
                key = `${nombre}::${dia}`;
              if (!detallesMapa.has(key) && dia >= 1 && dia <= 31)
                detallesMapa.set(key, {
                  empleado: nombre,
                  dia,
                  tipo: normalizarTexto(f[4]),
                  motivo: normalizarTexto(f[5]),
                  observacion: normalizarTexto(f[6]),
                });
            });
        }
      }
    }

    let turnos = await obtenerTurnosSector(sector);
    {
      const filasOrden = await listarOrdenFilas();
      const personal = empleadosHorarioConAdicionales(sector, usuarios, sectores, filasOrden);
      const fuentes = new Set(personal.flatMap(u => sectoresCompartidosHorario(u.nombre || u.usuario, usuarios, sectores, filasOrden)).filter(id => id !== sector));
      const ids = new Set(turnos.map(t => t.id));
      for (const id of fuentes) for (const turno of await obtenerTurnosSector(id)) {
        if (!ids.has(turno.id)) { turnos.push(turno); ids.add(turno.id); }
      }
    }
    const mesActual = fechaArgentina().slice(0, 7);
    if (mes < mesActual) {
      const historicos = await obtenerSnapshotsTurnosMes(sector, mes);
      if (historicos.length) {
        const porId = new Map(turnos.map((t) => [t.id, t]));
        for (const t of historicos) porId.set(t.id, t);
        turnos = [...porId.values()];
      }
    }
    res.json({
      ok: true,
      sector,
      mes,
      celdas: [...celdasMapa.values()],
      detalles: [...detallesMapa.values()],
      reemplazos: [],
      turnos,
    });
  } catch (e) {
    res.status(500).json({
      ok: false,
      mensaje: e.message || "No se pudo cargar el calendario",
    });
  }
});
app.put("/horarios/calendario", requerirAccesoHorarios, async (req, res) => {
  try {
    const sector = normalizarTexto(req.body?.sector),
      mes = normalizarTexto(req.body?.mes);
    if (!(await puedeModificarSectorHorarios(req.usuario, sector)))
      return res.status(403).json({
        ok: false,
        mensaje: "No tenés permiso para modificar este calendario",
      });
    if (!mesHorariosValido(mes))
      return res.status(400).json({ ok: false, mensaje: "Mes inválido" });
    const [sectores, usuarios] = await Promise.all([
      obtenerSectores(),
      obtenerUsuarios(),
    ]);
    const sec = sectores.find((s) => s.id === sector && s.activo);
    if (!sec)
      return res
        .status(404)
        .json({ ok: false, mensaje: "Sector inexistente o inactivo" });

    const filasOrdenCompartidas = await listarOrdenFilas();
    const empleadosBase = empleadosHorarioConAdicionales(sector, usuarios, sectores, filasOrdenCompartidas);
    const empleadosPermitidos = new Set(
      empleadosBase.map((u) => u.nombre || u.usuario),
    );
    const supervisorPorNombre = new Map(
      usuarios
        .filter((u) => u.activo && u.rol === "supervisor")
        .map((u) => [u.nombre || u.usuario, u]),
    );

    let celdas = (Array.isArray(req.body?.celdas) ? req.body.celdas : [])
      .map((x) => ({
        empleado: normalizarTexto(x.empleado),
        dia: Number(x.dia),
        turno: normalizarTexto(x.turno),
      }))
      .filter(
        (x) =>
          x.empleado &&
          Number.isInteger(x.dia) &&
          x.dia >= 1 &&
          x.dia <= 31 &&
          x.turno,
      );
    let baseCeldas = (
      Array.isArray(req.body?.baseCeldas) ? req.body.baseCeldas : []
    )
      .map((x) => ({
        empleado: normalizarTexto(x.empleado),
        dia: Number(x.dia),
        turno: normalizarTexto(x.turno),
      }))
      .filter(
        (x) =>
          x.empleado &&
          Number.isInteger(x.dia) &&
          x.dia >= 1 &&
          x.dia <= 31 &&
          x.turno,
      );
    const clienteConBase = Array.isArray(req.body?.baseCeldas);
    let detalles = (Array.isArray(req.body?.detalles) ? req.body.detalles : [])
      .map((x) => ({
        empleado: normalizarTexto(x.empleado),
        dia: Number(x.dia),
        tipo: normalizarTexto(x.tipo).slice(0, 30),
        motivo: normalizarTexto(x.motivo).slice(0, 80),
        observacion: normalizarTexto(x.observacion).slice(0, 300),
      }))
      .filter(
        (x) =>
          x.empleado &&
          Number.isInteger(x.dia) &&
          x.dia >= 1 &&
          x.dia <= 31 &&
          (x.tipo || x.motivo || x.observacion),
      );

    const ultimoDiaMes = diasEnMesHorarios(mes);
    const claveCelda = (x) => `${x.empleado}::${x.dia}`;
    if (
      celdas.some((x) => x.dia > ultimoDiaMes) ||
      baseCeldas.some((x) => x.dia > ultimoDiaMes) ||
      detalles.some((x) => x.dia > ultimoDiaMes)
    )
      return res.status(400).json({
        ok: false,
        mensaje: "El calendario contiene un día que no existe en el mes seleccionado",
      });
    if (
      new Set(celdas.map(claveCelda)).size !== celdas.length ||
      new Set(baseCeldas.map(claveCelda)).size !== baseCeldas.length ||
      new Set(detalles.map(claveCelda)).size !== detalles.length
    )
      return res.status(400).json({
        ok: false,
        mensaje: "El calendario contiene registros duplicados para un mismo empleado y día",
      });

    if (
      celdas.some((x) => !empleadosPermitidos.has(x.empleado)) ||
      detalles.some((x) => !empleadosPermitidos.has(x.empleado))
    ) {
      return res.status(400).json({
        ok: false,
        mensaje: "El calendario contiene empleados que no pertenecen al sector",
      });
    }
    if (celdas.some((x) => !turnoHorarioValido(x.turno)))
      return res.status(400).json({
        ok: false,
        mensaje: "El calendario contiene un turno inválido",
      });

    await asegurarHorariosPostgres();
    await ejecutarEnCola("horarios-global", async () => {
      await conTransaccionHorarios(async (clienteHorarios) => {
      const [todasCalendarioPrevias, todosDetallesPrevios] = await Promise.all([
        listarCalendarioFilas(clienteHorarios),
        listarDetallesFilas(clienteHorarios),
      ]);
      const alcancesEscritura = new Map([
        [`${sector}||${mes}`, { sector, mes }],
      ]);
      const filasAnteriores = todasCalendarioPrevias.filter(
        (f) =>
          normalizarTexto(f[0]) === sector && normalizarTexto(f[1]) === mes,
      );
      const anterior = new Map(
        filasAnteriores.map((f) => [
          `${normalizarTexto(f[2])}::${Number(f[3])}`,
          normalizarTexto(f[4]),
        ]),
      );
      const enviado = new Map(
        celdas.map((x) => [`${x.empleado}::${x.dia}`, x.turno]),
      );
      const base = new Map(
        baseCeldas.map((x) => [`${x.empleado}::${x.dia}`, x.turno]),
      );
      const nuevoCompleto = new Map(anterior);
      const clavesModificadas = clienteConBase
        ? [...new Set([...base.keys(), ...enviado.keys()])].filter(
            (k) => (base.get(k) || "") !== (enviado.get(k) || ""),
          )
        : [...enviado.keys()];

      if (clienteConBase) {
        const conflictos = clavesModificadas.filter((k) => {
          const valorServidor = anterior.get(k) || "",
            valorBase = base.get(k) || "",
            valorCliente = enviado.get(k) || "";
          return valorServidor !== valorBase && valorServidor !== valorCliente;
        });
        if (conflictos.length) {
          const error = new Error(
            "El calendario fue modificado desde otro dispositivo. Volvé a cargarlo antes de guardar para no perder horarios.",
          );
          error.statusCode = 409;
          throw error;
        }
      }

      for (const k of clavesModificadas) {
        const valor = enviado.get(k) || "";
        if (valor) nuevoCompleto.set(k, valor);
        else nuevoCompleto.delete(k);
      }

      const ahora = fechaHoraArgentinaIso();
      const mapaFilas = new Map();
      for (const f of todasCalendarioPrevias) {
        const secId = normalizarTexto(f[0]),
          mesId = normalizarTexto(f[1]),
          emp = normalizarTexto(f[2]),
          dia = Number(f[3]);
        if (secId && mesId && emp && Number.isInteger(dia))
          mapaFilas.set(`${secId}||${mesId}||${emp}||${dia}`, f);
      }
      // Reemplaza el sector/mes editado por la versión fusionada.
      for (const key of [...mapaFilas.keys()])
        if (key.startsWith(`${sector}||${mes}||`)) mapaFilas.delete(key);
      for (const [k, turno] of nuevoCompleto.entries()) {
        const pos = k.lastIndexOf("::"),
          empleado = k.slice(0, pos),
          dia = Number(k.slice(pos + 2));
        mapaFilas.set(`${sector}||${mes}||${empleado}||${dia}`, [
          sector,
          mes,
          empleado,
          dia,
          turno,
          ahora,
          req.usuario.usuario,
          req.usuario.nombre,
        ]);
      }

      // Un supervisor tiene un único horario funcional. Todo cambio sobre su fila
      // se replica en Administración y en sus sectores propios, sin requerir una
      // segunda petición desde el navegador.
      for (const k of clavesModificadas) {
        const pos = k.lastIndexOf("::"),
          empleado = k.slice(0, pos),
          dia = Number(k.slice(pos + 2));
        const destinos = sectoresCompartidosHorario(empleado, usuarios, sectores, filasOrdenCompartidas);
        if (!destinos.length) continue;
        const valor = nuevoCompleto.get(k) || "";
        for (const destino of destinos) {
          alcancesEscritura.set(`${destino}||${mes}`, { sector: destino, mes });
          const claveDestino = `${destino}||${mes}||${empleado}||${dia}`;
          if (valor)
            mapaFilas.set(claveDestino, [
              destino,
              mes,
              empleado,
              dia,
              valor,
              ahora,
              req.usuario.usuario,
              req.usuario.nombre,
            ]);
          else mapaFilas.delete(claveDestino);
        }
      }

      const mapaDetalles = new Map();
      for (const f of todosDetallesPrevios) {
        const secId = normalizarTexto(f[0]),
          mesId = normalizarTexto(f[1]),
          emp = normalizarTexto(f[2]),
          dia = Number(f[3]);
        if (secId && mesId && emp && Number.isInteger(dia))
          mapaDetalles.set(`${secId}||${mesId}||${emp}||${dia}`, f);
      }
      for (const key of [...mapaDetalles.keys()])
        if (key.startsWith(`${sector}||${mes}||`)) mapaDetalles.delete(key);
      for (const x of detalles)
        mapaDetalles.set(`${sector}||${mes}||${x.empleado}||${x.dia}`, [
          sector,
          mes,
          x.empleado,
          x.dia,
          x.tipo,
          x.motivo,
          x.observacion,
          ahora,
          req.usuario.usuario,
        ]);

      // Para supervisores sincroniza también licencias/motivos/observaciones.
      for (const usuarioCompartido of empleadosBase) {
        const empleado = usuarioCompartido.nombre || usuarioCompartido.usuario;
        const detalleEmpleado = detalles.filter((x) => x.empleado === empleado);
        for (const destino of sectoresCompartidosHorario(empleado, usuarios, sectores, filasOrdenCompartidas)) {
          alcancesEscritura.set(`${destino}||${mes}`, { sector: destino, mes });
          for (const key of [...mapaDetalles.keys()]) {
            if (key.startsWith(`${destino}||${mes}||${empleado}||`))
              mapaDetalles.delete(key);
          }
          for (const x of detalleEmpleado)
            mapaDetalles.set(`${destino}||${mes}||${empleado}||${x.dia}`, [
              destino,
              mes,
              empleado,
              x.dia,
              x.tipo,
              x.motivo,
              x.observacion,
              ahora,
              req.usuario.usuario,
            ]);
        }
      }

      const todas = [...mapaFilas.values()];
      const todosDetalles = [...mapaDetalles.values()];
      // Congela la definición de los horarios usados en este mes. ON CONFLICT DO NOTHING
      // garantiza que editar un horario en el futuro no reescriba meses ya guardados.
      for (const alcance of alcancesEscritura.values()) {
        const defs = await obtenerTurnosSector(alcance.sector);
        await guardarSnapshotsTurnosMes(alcance.sector, alcance.mes, defs, clienteHorarios);
      }
      await reemplazarCalendarioDetallesPorAlcances(
        todas,
        todosDetalles,
        [...alcancesEscritura.values()],
        clienteHorarios,
      );

      const claves = new Set([...anterior.keys(), ...nuevoCompleto.keys()]);
      const cambios = [...claves].filter(
        (k) => (anterior.get(k) || "") !== (nuevoCompleto.get(k) || ""),
      );
      if (cambios.length) {
        const filas = cambios.map((k) => {
          const [empleado, dia] = k.split("::");
          return [
            ahora,
            req.usuario.usuario,
            req.usuario.nombre,
            req.usuario.rol,
            sec.nombre,
            mes,
            `Cambió ${empleado} día ${dia}: ${anterior.get(k) || "Sin asignar"} → ${nuevoCompleto.get(k) || "Sin asignar"}`,
          ];
        });
        await registrarAuditoriaFilas(filas, clienteHorarios);
      }
      });
    });

    await registrarAuditoriaHorario(
      req.usuario,
      sec.nombre,
      mes,
      "Guardó calendario del sector",
    );
    invalidarCache(`calendarioHorarios:${sector}:${mes}`);
    res.json({ ok: true, guardadas: celdas.length });
  } catch (e) {
    res.status(e.statusCode || 500).json({
      ok: false,
      mensaje: e.message || "No se pudo guardar el calendario",
    });
  }
});

app.get("/horarios/contexto", requerirAccesoHorarios, async (req, res) => {
  try {
    res.set(
      "Cache-Control",
      "no-store, no-cache, must-revalidate, proxy-revalidate",
    );
    const [sectores, usuarios] = await Promise.all([
      obtenerSectores(),
      obtenerUsuarios(),
    ]);
    const activos = sectores.filter((s) => s.activo);
    if (!rolGestionSector(req.usuario) && !req.usuario.sector)
      return res
        .status(403)
        .json({ ok: false, mensaje: "Tu usuario no tiene un sector asignado" });

    const sectoresSupervisor =
      req.usuario.rol === "supervisor"
        ? await sectoresSupervisorPermitidos(req.usuario)
        : new Set();

    const visibles =
      rolGestionGlobal(req.usuario) || req.usuario.rol === "supervisor"
        ? activos
        : activos.filter(
            (s) => s.id === req.usuario.sector || s.id === "administracion",
          );

    if (!visibles.length)
      return res
        .status(403)
        .json({ ok: false, mensaje: "No tenés acceso a un sector activo" });

    await asegurarHorariosPostgres();
    const filasOrden = await listarOrdenFilas();
    const ordenPorSector = new Map();
    const habilitadosPorSector = new Map();
    const descansosPorSector = new Map();
    filasOrden.forEach((f) => {
      const sec = normalizarTexto(f[0]),
        emp = normalizarTexto(f[1]),
        ord = Number(f[2]);
      if (!sec || !emp) return;
      if (Number.isFinite(ord)) {
        if (!ordenPorSector.has(sec)) ordenPorSector.set(sec, new Map());
        ordenPorSector.get(sec).set(emp, ord);
      }
      if (!habilitadosPorSector.has(sec)) habilitadosPorSector.set(sec, new Map());
      habilitadosPorSector.get(sec).set(emp, habilitadoCalendarioHorarios(f[4]));
      if (!descansosPorSector.has(sec)) descansosPorSector.set(sec, new Map());
      descansosPorSector.get(sec).set(emp, { inicio: normalizarTexto(f[5]), fin: normalizarTexto(f[6]) });
    });

    const respuesta = visibles.map((s) => {
      const empleadosSector = empleadosHorarioConAdicionales(
        s.id,
        usuarios,
        activos,
        filasOrden,
      ).sort((a, b) => {
        const mapa = ordenPorSector.get(s.id);
        const an = a.nombre || a.usuario,
          bn = b.nombre || b.usuario;
        const ao = mapa?.get(an),
          bo = mapa?.get(bn);
        if (Number.isFinite(ao) || Number.isFinite(bo))
          return (
            (Number.isFinite(ao) ? ao : 9999) -
            (Number.isFinite(bo) ? bo : 9999)
          );
        return String(an).localeCompare(String(bn), "es", {
          sensitivity: "base",
        });
      });
      const habilitados = habilitadosPorSector.get(s.id);
      const descansos = descansosPorSector.get(s.id);
      const personalConfig = empleadosSector.map((u) => {
        const nombre = u.nombre || u.usuario;
        return {
          nombre,
          rol: u.rol,
          usuario: u.usuario,
          esAdicional: !empleadosHorarioDelSector(s.id, usuarios, sectores).some(base => normalizarUsuario(base.usuario) === normalizarUsuario(u.usuario)),
          idReloj: u.idReloj || "",
          habilitadoCalendario: habilitados?.get(nombre) !== false,
          descansoInicio: descansos?.get(nombre)?.inicio || "",
          descansoFin: descansos?.get(nombre)?.fin || "",
        };
      });
      return {
        id: s.id,
        nombre: s.nombre,
        color: s.color,
        activo: s.activo,
        puedeEditar:
          rolGestionGlobal(req.usuario) ||
          (req.usuario.rol === "supervisor" && sectoresSupervisor.has(s.id)),
        empleados: personalConfig
          .filter((u) => u.habilitadoCalendario)
          .map((u) => u.nombre),
        empleadosConfiguracion: personalConfig.map((u) => u.nombre),
        empleadosInfo: personalConfig,
      };
    });

    res.json({
      ok: true,
      sectores: respuesta,
      sectorUsuario: req.usuario.sector || "",
      puedeEditar: rolGestionSector(req.usuario),
      rol: req.usuario.rol,
    });
  } catch (error) {
    res.status(500).json({
      ok: false,
      mensaje: error.message || "No se pudo cargar el contexto de horarios",
    });
  }
});

app.get("/horarios/orden", requerirAccesoHorarios, async (req, res) => {
  try {
    const sector = normalizarTexto(req.query.sector);
    if (!(await puedeAccederSectorHorarios(req.usuario, sector)))
      return res
        .status(403)
        .json({ ok: false, mensaje: "No tenés acceso a ese sector" });
    await asegurarHorariosPostgres();
    const filasOrden = await listarOrdenFilas();
    const orden = filasOrden
      .filter((f) => normalizarTexto(f[0]) === sector)
      .sort((a, b) => Number(a[2]) - Number(b[2]))
      .map((f) => normalizarTexto(f[1]))
      .filter(Boolean);
    res.json({ ok: true, sector, orden });
  } catch (e) {
    res
      .status(500)
      .json({ ok: false, mensaje: e.message || "No se pudo cargar el orden" });
  }
});
app.get("/horarios/personal-disponible", requerirAccesoHorarios, async (req, res) => {
  try {
    const sector = normalizarTexto(req.query.sector);
    if (!(await puedeModificarSectorHorarios(req.usuario, sector))) return res.status(403).json({ok:false,mensaje:"Sin permiso"});
    const [usuarios, sectores, filas] = await Promise.all([obtenerUsuarios(), obtenerSectores(), listarOrdenFilas()]);
    const existentes = new Set(empleadosHorarioConAdicionales(sector, usuarios, sectores, filas).map(u => normalizarUsuario(u.usuario)));
    res.json({ok:true, usuarios: usuarios.filter(u => u.activo && !existentes.has(normalizarUsuario(u.usuario))).map(u => ({usuario:u.usuario,nombre:u.nombre || u.usuario,sector:u.sector,rol:u.rol}))});
  } catch(e) { res.status(500).json({ok:false,mensaje:e.message}); }
});
app.post("/horarios/personal-adicional", requerirAccesoHorarios, async (req,res) => {
  try {
    const sector = normalizarTexto(req.body?.sector), codigo = normalizarUsuario(req.body?.usuario);
    if (!(await puedeModificarSectorHorarios(req.usuario, sector))) return res.status(403).json({ok:false,mensaje:"Sin permiso"});
    const [usuarios, sectores] = await Promise.all([obtenerUsuarios(), obtenerSectores()]);
    if (!sectores.some(s => s.id === sector && s.activo)) return res.status(404).json({ok:false,mensaje:"Sector inexistente"});
    const usuario = usuarios.find(u => u.activo && normalizarUsuario(u.usuario) === codigo);
    if (!usuario) return res.status(404).json({ok:false,mensaje:"Usuario inexistente o inactivo"});
    await asegurarHorariosPostgres();
    await ejecutarEnCola("horarios-global", async () => conTransaccionHorarios(async cliente => {
      const filas = await listarOrdenFilas(cliente);
      const nombre = usuario.nombre || usuario.usuario;
      if (empleadosHorarioConAdicionales(sector, usuarios, sectores, filas).some(u => normalizarUsuario(u.usuario) === codigo)) return;
      const previas = filas.filter(f => normalizarTexto(f[0]) === sector);
      await reemplazarOrdenSector(sector, [...previas, [sector,nombre,previas.length+1,fechaHoraArgentinaIso(),"Sí","",""]], cliente);
    }));
    res.json({ok:true});
  } catch(e) {res.status(500).json({ok:false,mensaje:e.message});}
});
app.delete("/horarios/personal-adicional", requerirAccesoHorarios, async (req,res) => {
  try {
    const sector = normalizarTexto(req.body?.sector), nombre = normalizarTexto(req.body?.nombre);
    if (!(await puedeModificarSectorHorarios(req.usuario,sector))) return res.status(403).json({ok:false,mensaje:"Sin permiso"});
    const [usuarios,sectores] = await Promise.all([obtenerUsuarios(),obtenerSectores()]);
    if (empleadosHorarioDelSector(sector,usuarios,sectores).some(u => (u.nombre || u.usuario) === nombre)) return res.status(400).json({ok:false,mensaje:"Este usuario pertenece a la planilla original del sector"});
    const usuario = usuarios.find(u => (u.nombre || u.usuario) === nombre);
    if (!usuario) return res.status(404).json({ok:false,mensaje:"Usuario no encontrado"});
    await asegurarHorariosPostgres();
    await ejecutarEnCola("horarios-global",async () => conTransaccionHorarios(async cliente => {
      const filas = await listarOrdenFilas(cliente);
      const previas = filas.filter(f => normalizarTexto(f[0]) === sector);
      if (!previas.some(f => normalizarTexto(f[1]) === nombre)) return;
      const nuevas = previas.filter(f => normalizarTexto(f[1]) !== nombre).map((f,i) => [f[0],f[1],i+1,...f.slice(3)]);
      await reemplazarOrdenSector(sector,nuevas,cliente);
    }));
    res.json({ok:true});
  } catch(e) {res.status(500).json({ok:false,mensaje:e.message});}
});
app.put("/horarios/orden", requerirAccesoHorarios, async (req, res) => {
  try {
    const sector = normalizarTexto(req.body?.sector);
    if (!(await puedeModificarSectorHorarios(req.usuario, sector)))
      return res.status(403).json({
        ok: false,
        mensaje: "No tenés permiso para ordenar el personal de este sector",
      });
    const orden = (Array.isArray(req.body?.orden) ? req.body.orden : [])
      .map(normalizarTexto)
      .filter(Boolean);
    if (!orden.length || new Set(orden).size !== orden.length)
      return res
        .status(400)
        .json({ ok: false, mensaje: "Orden de personal inválido" });
    const sectores = await obtenerSectores(),
      usuarios = await obtenerUsuarios(),
      sec = sectores.find((s) => s.id === sector && s.activo);
    if (!sec)
      return res.status(404).json({ ok: false, mensaje: "Sector inexistente" });
    const permitidos = new Set(
      empleadosHorarioConAdicionales(sector, usuarios, sectores, await listarOrdenFilas()).map(
        (u) => u.nombre || u.usuario,
      ),
    );
    if (
      orden.some((x) => !permitidos.has(x)) ||
      orden.length !== permitidos.size
    )
      return res.status(400).json({
        ok: false,
        mensaje: "El orden debe incluir una vez a todo el personal del sector",
      });
    await asegurarHorariosPostgres();
    await ejecutarEnCola("horarios-global", async () => {
      await conTransaccionHorarios(async (clienteHorarios) => {
        const filasPrevias = await listarOrdenFilas(clienteHorarios);
        const configuracionPrevia = new Map(
          filasPrevias
            .filter((f) => normalizarTexto(f[0]) === sector)
            .map((f) => [normalizarTexto(f[1]), { habilitado: f[4] || "Sí", descansoInicio: f[5] || "", descansoFin: f[6] || "" }]),
        );
        const ahora = fechaHoraArgentinaIso();
        const nuevas = orden.map((e, i) => [
          sector,
          e,
          i + 1,
          ahora,
          configuracionPrevia.get(e)?.habilitado || "Sí",
          configuracionPrevia.get(e)?.descansoInicio || "",
          configuracionPrevia.get(e)?.descansoFin || "",
        ]);
        await reemplazarOrdenSector(sector, nuevas, clienteHorarios);
      });
    });
    res.json({ ok: true, sector, orden });
  } catch (e) {
    res
      .status(500)
      .json({ ok: false, mensaje: e.message || "No se pudo guardar el orden" });
  }
});


app.put("/horarios/descanso", requerirAccesoHorarios, async (req, res) => {
  try {
    const sector = normalizarTexto(req.body?.sector);
    const empleado = normalizarTexto(req.body?.empleado);
    const inicio = normalizarTexto(req.body?.inicio);
    const fin = normalizarTexto(req.body?.fin);
    if (!(await puedeModificarSectorHorarios(req.usuario, sector)))
      return res.status(403).json({ ok: false, mensaje: "No tenés permiso para modificar los descansos de este sector" });
    if (!empleado) return res.status(400).json({ ok: false, mensaje: "Empleado inválido" });
    if ((inicio || fin) && (!inicio || !fin || !normalizarHoraHorario(inicio) || !normalizarHoraHorario(fin)))
      return res.status(400).json({ ok: false, mensaje: "Completá correctamente el inicio y fin del descanso" });
    if (inicio && fin && inicio >= fin)
      return res.status(400).json({ ok: false, mensaje: "El fin del descanso debe ser posterior al inicio" });
    const [sectores, usuarios] = await Promise.all([obtenerSectores(), obtenerUsuarios()]);
    const permitidos = empleadosHorarioDelSector(sector, usuarios, sectores).map((u) => u.nombre || u.usuario);
    if (!permitidos.includes(empleado))
      return res.status(400).json({ ok: false, mensaje: "El usuario no pertenece al sector seleccionado" });
    await asegurarHorariosPostgres();
    await guardarDescansoOrden(sector, empleado, inicio, fin, fechaHoraArgentinaIso());
    res.json({ ok: true, sector, empleado, inicio, fin });
  } catch (e) {
    res.status(500).json({ ok: false, mensaje: e.message || "No se pudo guardar el horario de descanso" });
  }
});

app.put("/horarios/personal-visibilidad", requerirAccesoHorarios, async (req, res) => {
  try {
    const sector = normalizarTexto(req.body?.sector);
    const empleado = normalizarTexto(req.body?.empleado);
    const habilitado = req.body?.habilitado !== false;
    if (!(await puedeModificarSectorHorarios(req.usuario, sector)))
      return res.status(403).json({
        ok: false,
        mensaje: "No tenés permiso para modificar el personal de este sector",
      });
    if (!empleado)
      return res.status(400).json({ ok: false, mensaje: "Empleado inválido" });

    const [sectores, usuarios] = await Promise.all([obtenerSectores(), obtenerUsuarios()]);
    const permitidos = empleadosHorarioDelSector(sector, usuarios, sectores).map(
      (u) => u.nombre || u.usuario,
    );
    if (!permitidos.includes(empleado))
      return res.status(400).json({
        ok: false,
        mensaje: "El usuario no pertenece al sector seleccionado",
      });

    await asegurarHorariosPostgres();
    await ejecutarEnCola("horarios-global", async () => {
      await guardarVisibilidadOrden(sector, empleado, habilitado, fechaHoraArgentinaIso());
    });

    res.json({ ok: true, sector, empleado, habilitado });
  } catch (e) {
    res.status(500).json({
      ok: false,
      mensaje: e.message || "No se pudo actualizar la visibilidad del usuario",
    });
  }
});

app.post("/horarios/auditoria", requerirAccesoHorarios, async (req, res) => {
  try {
    const sector = normalizarTexto(req.body?.sector);
    if (!(await puedeModificarSectorHorarios(req.usuario, sector)))
      return res.status(403).json({
        ok: false,
        mensaje:
          "Solo Administración, Administrador o el Supervisor asignado pueden modificar este sector",
      });
    if (!rolGestionSector(req.usuario))
      return res.status(403).json({
        ok: false,
        mensaje: "Tu usuario tiene acceso de solo lectura",
      });
    const sectores = await obtenerSectores();
    const sectorEncontrado = sectores.find((s) => s.id === sector && s.activo);
    if (!sectorEncontrado)
      return res
        .status(404)
        .json({ ok: false, mensaje: "Sector inexistente o inactivo" });
    await asegurarHorariosPostgres();
    const mes = normalizarTexto(req.body?.mes).slice(0, 80);
    const accion = normalizarTexto(req.body?.accion || "Guardó cambios").slice(
      0,
      120,
    );
    await registrarAuditoriaFilas([[fechaHoraArgentinaIso(), req.usuario.usuario, req.usuario.nombre, req.usuario.rol, sectorEncontrado.nombre, mes, accion]]);
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({
      ok: false,
      mensaje: error.message || "No se pudo registrar la auditoría",
    });
  }
});
async function actualizarFilaUsuario(usuario, cambios = {}) {
  const rol = cambios.rol ?? usuario.rol;
  await guardarUsuarioDb({
    ...usuario,
    nombre: cambios.nombre ?? usuario.nombre,
    passwordHash: cambios.passwordHash ?? usuario.passwordHash,
    rol,
    activo: cambios.activo ?? usuario.activo,
    permisos: cambios.permisos ?? usuario.permisos,
    sector: cambios.sector ?? (usuario.sector || ""),
    sectores: cambios.sectores ?? (usuario.sectores || []),
    googleEmail: normalizarEmail(cambios.googleEmail ?? usuario.googleEmail),
  });
  invalidarCache("usuarios");
}

async function actualizarFilaSector(sector, cambios = {}) {
  await guardarSectorDb({
    ...sector,
    nombre: cambios.nombre ?? sector.nombre,
    color: cambios.color ?? sector.color,
    supervisor: cambios.supervisor ?? sector.supervisor ?? "",
    activo: cambios.activo ?? sector.activo,
  });
  invalidarCache("sectores");
}

async function reconciliarSupervisorAnterior(
  usuarioClave,
  sectorPreferido = "",
) {
  const clave = normalizarUsuario(usuarioClave);
  if (!clave) return;
  invalidarCache("usuarios", "sectores");
  const [usuarios, sectores] = await Promise.all([
    obtenerUsuarios(),
    obtenerSectores(),
  ]);
  const usuario = usuarios.find((u) => u.usuario === clave);
  if (!usuario || usuario.rol === "administrador") return;
  const asignados = sectores
    .filter((s) => s.supervisor === clave && s.activo)
    .map((s) => s.id);
  if (!asignados.length && usuario.rol === "supervisor")
    await actualizarFilaUsuario(usuario, {
      rol: "personal",
      sector: sectorPreferido || usuario.sector || "",
      sectores: [],
    });
  else if (usuario.rol === "supervisor")
    await actualizarFilaUsuario(usuario, {
      sector: asignados[0] || "",
      sectores: asignados,
    });
  invalidarCache("usuarios");
}

async function asignarSupervisorASector(usuarioClave, sectorId) {
  const clave = normalizarUsuario(usuarioClave);
  if (!clave) return;
  const [usuarios, sectores] = await Promise.all([
    obtenerUsuarios(),
    obtenerSectores(),
  ]);
  const usuario = usuarios.find((u) => u.usuario === clave),
    sector = sectores.find((s) => s.id === sectorId);
  if (!usuario) throw new Error("El supervisor seleccionado no existe");
  if (!usuario.activo || usuario.rol !== "supervisor")
    throw new Error("Solo podés asignar usuarios activos con rol Supervisor");
  if (!sector || !sector.activo)
    throw new Error("El sector seleccionado no existe o está inactivo");
  const actuales = sectores.filter(
    (s) => s.supervisor === clave && s.id !== sectorId,
  );
  const anterior = normalizarUsuario(sector.supervisor);
  if (anterior && anterior !== clave)
    await reconciliarSupervisorAnterior(anterior, sector.id);
  const ids = [
    ...new Set(
      [
        usuario.sector,
        ...(usuario.sectores || []),
        ...actuales.map((s) => s.id),
        sectorId,
      ].filter(Boolean),
    ),
  ];
  await actualizarFilaUsuario(usuario, {
    rol: "supervisor",
    sector: ids[0] || sectorId,
    sectores: ids,
  });
  invalidarCache("usuarios");
}

async function sincronizarUsuarioSupervisor(
  usuarioClave,
  rol,
  sectorId,
  activo = true,
  sectoresSolicitados = [],
) {
  const clave = normalizarUsuario(usuarioClave);
  const sectores = await obtenerSectores();
  const actuales = sectores.filter((s) => s.supervisor === clave);
  if (rol !== "supervisor") {
    for (const s of actuales) await actualizarFilaSector(s, { supervisor: "" });
    return;
  }
  if (!activo) throw new Error("Un usuario inactivo no puede ser supervisor");
  const ids = [
    ...new Set(
      [sectorId, ...sectoresSolicitados].map(normalizarTexto).filter(Boolean),
    ),
  ];
  if (!ids.length) throw new Error("Asigná al menos un sector al supervisor");
  for (const id of ids) {
    const destino = sectores.find((s) => s.id === id && s.activo);
    if (!destino)
      throw new Error(
        "Uno de los sectores seleccionados no existe o está inactivo",
      );
  }
  for (const s of actuales.filter((s) => !ids.includes(s.id)))
    await actualizarFilaSector(s, { supervisor: "" });
  for (const id of ids) {
    const destino = sectores.find((s) => s.id === id);
    const previo = normalizarUsuario(destino.supervisor);
    await actualizarFilaSector(destino, { supervisor: clave });
    if (previo && previo !== clave)
      await reconciliarSupervisorAnterior(previo, destino.id);
  }
}

async function sincronizarSectorSupervisor(sector, nuevoSupervisor) {
  const anterior = normalizarUsuario(sector.supervisor),
    nuevo = normalizarUsuario(nuevoSupervisor);
  if (nuevo) await asignarSupervisorASector(nuevo, sector.id);
  await actualizarFilaSector(sector, { supervisor: nuevo });
  if (anterior && anterior !== nuevo)
    await reconciliarSupervisorAnterior(anterior, sector.id);
  invalidarCache("usuarios", "sectores");
}

app.get("/admin/sectores", requerirAdministrador, async (req, res) => {
  try {
    res.json({ ok: true, sectores: await obtenerSectores() });
  } catch (e) {
    res.status(500).json({
      ok: false,
      mensaje: e.message || "No se pudieron cargar los sectores",
    });
  }
});

app.post("/admin/sectores", requerirAdministrador, async (req, res) => {
  try {
    const nombre = normalizarTexto(req.body?.nombre),
      id = idSector(nombre);
    if (!nombre || !id)
      return res
        .status(400)
        .json({ ok: false, mensaje: "Ingresá un nombre válido" });
    const ss = await obtenerSectores();
    if (
      ss.some(
        (s) => s.id === id || s.nombre.toLowerCase() === nombre.toLowerCase(),
      )
    )
      return res
        .status(409)
        .json({ ok: false, mensaje: "Ese sector ya existe" });
    const color = /^#[0-9a-f]{6}$/i.test(req.body?.color || "")
      ? req.body.color
      : "#b72e35";
    const supervisor = normalizarUsuario(req.body?.supervisor);
    await guardarSectorDb({ id, nombre, color, supervisor: "", activo: true });
    invalidarCache("sectores");
    const creado = (await obtenerSectores()).find((s) => s.id === id);
    if (supervisor && creado)
      await sincronizarSectorSupervisor(creado, supervisor);
    invalidarCache("usuarios", "sectores");
    await registrarHistorialAdministracion(req, "Creó sector", "Sector", nombre, `Supervisor: ${supervisor || "Sin asignar"}`);
    res.json({
      ok: true,
      sector: { id, nombre, color, supervisor, activo: true },
    });
  } catch (e) {
    res
      .status(500)
      .json({ ok: false, mensaje: e.message || "No se pudo crear el sector" });
  }
});

app.put("/admin/sectores/:id", requerirAdministrador, async (req, res) => {
  try {
    const ss = await obtenerSectores(),
      s = ss.find((x) => x.id === normalizarTexto(req.params.id));
    if (!s)
      return res
        .status(404)
        .json({ ok: false, mensaje: "Sector no encontrado" });
    const nombre = normalizarTexto(req.body?.nombre) || s.nombre;
    const color = /^#[0-9a-f]{6}$/i.test(req.body?.color || "")
      ? req.body.color
      : s.color;
    const supervisor = normalizarUsuario(req.body?.supervisor);
    const activo =
      req.body?.activo === undefined ? s.activo : Boolean(req.body.activo);
    if (!activo && supervisor)
      return res.status(400).json({
        ok: false,
        mensaje: "Un sector inactivo no puede conservar supervisor",
      });
    await actualizarFilaSector(s, {
      nombre,
      color,
      activo,
      supervisor: s.supervisor,
    });
    await sincronizarSectorSupervisor(
      { ...s, nombre, color, activo },
      supervisor,
    );
    invalidarCache("sectores", "usuarios");
    await registrarHistorialAdministracion(req, "Editó sector", "Sector", nombre, `Supervisor: ${supervisor || "Sin asignar"} · Estado: ${activo ? "Activo" : "Inactivo"}`);
    res.json({
      ok: true,
      sector: { id: s.id, nombre, color, supervisor, activo },
    });
  } catch (e) {
    res.status(500).json({
      ok: false,
      mensaje: e.message || "No se pudo actualizar el sector",
    });
  }
});

function normalizarTareaServidor(t) {
  const asignaciones =
    t?.asignaciones && typeof t.asignaciones === "object" ? t.asignaciones : {};
  return {
    id: normalizarTexto(t?.id) || crypto.randomUUID(),
    sector: normalizarTexto(t?.sector) || "General",
    nombre: normalizarTexto(t?.nombre) || "Tarea",
    duracionMin: Math.max(
      1,
      Math.min(480, Number(t?.duracionMin || t?.duracion || 10)),
    ),
    diasSemana: (() => {
      const dias = Array.isArray(t?.diasSemana)
        ? t.diasSemana
            .map(Number)
            .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
        : [];
      return dias.length ? [...new Set(dias)] : [0, 1, 2, 3, 4, 5, 6];
    })(),
    activo: t?.activo !== false,
    orden: Math.max(0, Number(t?.orden) || 0),
    asignaciones,
  };
}
function fusionarAsignacionesServidor(base = {}, entrada = {}) {
  const salida = JSON.parse(JSON.stringify(base || {}));
  for (const [fecha, turnos] of Object.entries(entrada || {})) {
    salida[fecha] = salida[fecha] || {};
    for (const [turno, asignacion] of Object.entries(turnos || {})) {
      if (asignacion == null) delete salida[fecha][turno];
      else
        salida[fecha][turno] = {
          ...(salida[fecha][turno] || {}),
          ...asignacion,
        };
    }
    if (!Object.keys(salida[fecha]).length) delete salida[fecha];
  }
  return salida;
}
function fusionarTareaServidor(actual, entrante) {
  const a = normalizarTareaServidor(actual || {}),
    e = normalizarTareaServidor(entrante || {});
  return {
    ...a,
    ...e,
    asignaciones: fusionarAsignacionesServidor(a.asignaciones, e.asignaciones),
  };
}
const MIGRACION_TAREAS_BANO = "2026-08-28-tareas-bano-v1";
async function asegurarTareasBanoPostgres() {
  await asegurarEsquemaUsuariosSectores();
  await asegurarEsquemaTareasBano();
  await exigirMigracionPostgres(MIGRACION_TAREAS_BANO, "Tareas y Baño");
}

async function obtenerTareasServidor(cliente = null) {
  await asegurarTareasBanoPostgres();
  return listarTareasDb(cliente);
}

function metadatosActualizacionTareas(usuario) {
  return {
    actualizadoTexto: fechaHoraArgentinaIso(),
    actualizadoPor: usuario?.usuario || "",
  };
}

async function leerBanoServidor(cliente = null) {
  await asegurarTareasBanoPostgres();
  return leerBanoDb(cliente);
}

function fechaIsoUtcMasDias(fechaIso, dias) {
  const m = normalizarTexto(fechaIso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "";
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  d.setUTCDate(d.getUTCDate() + Number(dias || 0));
  return d.toISOString().slice(0, 10);
}

function diasEntreIso(fechaA, fechaB) {
  const a = Date.parse(`${normalizarTexto(fechaA)}T00:00:00Z`);
  const b = Date.parse(`${normalizarTexto(fechaB)}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.floor((b - a) / 86400000);
}

function completarHistorialBano(config, hastaFecha = fechaArgentina()) {
  const participantes = Array.isArray(config?.participantes)
    ? config.participantes.map(normalizarTexto).filter(Boolean)
    : [];
  const fechaAncla = normalizarTexto(config?.fechaAncla);
  const historialExistente = Array.isArray(config?.historial) ? config.historial : [];
  const mapa = new Map(historialExistente.map((x) => [normalizarTexto(x?.fecha), { ...x }]));
  const distancia = diasEntreIso(fechaAncla, hastaFecha);
  if (!participantes.length || distancia === null || distancia < 0)
    return historialExistente.slice().sort((a, b) => normalizarTexto(b?.fecha).localeCompare(normalizarTexto(a?.fecha)));

  for (let offset = 0; offset <= distancia; offset += 2) {
    const fecha = fechaIsoUtcMasDias(fechaAncla, offset);
    if (!fecha) continue;
    const turno = Math.floor(offset / 2);
    const responsable = participantes[turno % participantes.length] || "";
    const existente = mapa.get(fecha) || { fecha };
    if (!normalizarTexto(existente.responsable)) existente.responsable = responsable;
    mapa.set(fecha, existente);
  }
  return [...mapa.values()]
    .filter((x) => normalizarTexto(x?.fecha))
    .sort((a, b) => normalizarTexto(b?.fecha).localeCompare(normalizarTexto(a?.fecha)));
}

function participantesOrdenFijo(actuales, solicitados) {
  const actualesLimpios = [...new Set((actuales || []).map(normalizarTexto).filter(Boolean))];
  const solicitadosLimpios = [...new Set((solicitados || []).map(normalizarTexto).filter(Boolean))];
  const deseados = new Set(solicitadosLimpios);
  const resultado = actualesLimpios.filter((x) => deseados.has(x));
  const ya = new Set(resultado);
  for (const participante of solicitadosLimpios) {
    if (!ya.has(participante)) {
      resultado.push(participante);
      ya.add(participante);
    }
  }
  return resultado;
}

function fechaAnclaParaConservarTurno(actual, participantesNuevos, hoy = fechaArgentina()) {
  const anteriores = Array.isArray(actual?.participantes)
    ? actual.participantes.map(normalizarTexto).filter(Boolean)
    : [];
  const nuevos = Array.isArray(participantesNuevos)
    ? participantesNuevos.map(normalizarTexto).filter(Boolean)
    : [];
  const anclaActual = normalizarTexto(actual?.fechaAncla);
  if (!anteriores.length || !nuevos.length || !anclaActual) return anclaActual || hoy;
  if (anteriores.length === nuevos.length && anteriores.every((x, i) => x === nuevos[i]))
    return anclaActual;

  const dias = diasEntreIso(anclaActual, hoy);
  if (dias === null) return anclaActual;
  let fechaTurno = hoy;
  let offsetTurno;
  if (dias < 0) {
    fechaTurno = anclaActual;
    offsetTurno = 0;
  } else {
    const resto = ((dias % 2) + 2) % 2;
    fechaTurno = resto === 0 ? hoy : fechaIsoUtcMasDias(hoy, 1);
    offsetTurno = Math.floor((dias + (resto === 0 ? 0 : 1)) / 2);
  }
  const indiceViejo = ((offsetTurno % anteriores.length) + anteriores.length) % anteriores.length;
  const permitidos = new Set(nuevos);
  let objetivo = "";
  for (let salto = 0; salto < anteriores.length; salto++) {
    const candidato = anteriores[(indiceViejo + salto) % anteriores.length];
    if (permitidos.has(candidato)) {
      objetivo = candidato;
      break;
    }
  }
  if (!objetivo) objetivo = nuevos[0];
  const indiceNuevo = Math.max(0, nuevos.indexOf(objetivo));
  return fechaIsoUtcMasDias(fechaTurno, -(indiceNuevo * 2)) || anclaActual;
}

async function guardarConfiguracionBanoServidor(config, usuario, cliente = null) {
  await asegurarTareasBanoPostgres();
  const limpio = {
    participantes: [...new Set((config?.participantes || []).map(normalizarTexto).filter(Boolean))],
    fechaAncla: normalizarTexto(config?.fechaAncla) || new Date().toISOString().slice(0, 10),
  };
  return guardarConfiguracionBanoDb(
    limpio,
    fechaHoraArgentinaIso(),
    usuario?.usuario || "",
    cliente,
  );
}

async function guardarRegistroBanoServidor(registro, usuario, cliente = null) {
  await asegurarTareasBanoPostgres();
  return guardarRegistroBanoDb(registro, usuario?.usuario || "", cliente);
}

function normalizarIdentidadBano(valor) {
  return normalizarTexto(valor)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, "");
}

async function usuarioCoincideResponsableBano(registro, usuario) {
  const responsable = normalizarIdentidadBano(registro?.responsable);
  if (!responsable || !usuario) return false;
  const identidades = [usuario.usuario, usuario.nombre].map(normalizarIdentidadBano).filter(Boolean);
  if (identidades.includes(responsable)) return true;
  // La rotación puede almacenar el nombre visible o el identificador de acceso.
  // Resolver ambos contra el registro de usuarios evita rechazar al responsable real.
  const usuarios = await obtenerUsuarios();
  const asignado = usuarios.find((u) =>
    [u.usuario, u.nombre].some((valor) => normalizarIdentidadBano(valor) === responsable));
  return Boolean(asignado && [asignado.usuario, asignado.nombre]
    .some((valor) => identidades.includes(normalizarIdentidadBano(valor))));
}

function usuarioCoincideConfirmacionBano(registro, usuario) {
  const confirmador = normalizarIdentidadBano(registro?.usuario);
  if (!confirmador) return false;
  return [usuario?.usuario, usuario?.nombre]
    .map(normalizarIdentidadBano)
    .filter(Boolean)
    .includes(confirmador);
}

async function sectoresTareasPermitidos(usuario) {
  const sectores = (await obtenerSectores()).filter((s) => s.activo);
  if (rolGestionGlobal(usuario)) return sectores;
  if (usuario.rol === "supervisor") {
    const ids = new Set(
      [usuario.sector, ...(usuario.sectores || [])].filter(Boolean),
    );
    sectores
      .filter(
        (s) =>
          normalizarUsuario(s.supervisor) ===
          normalizarUsuario(usuario.usuario),
      )
      .forEach((s) => ids.add(s.id));
    return sectores.filter((s) => ids.has(s.id));
  }
  return sectores.filter((s) => s.id === usuario.sector);
}
app.get("/tareas/contexto", requerirAlgunModulo("tareas"), async (req, res) => {
  try {
    const sectores = await sectoresTareasPermitidos(req.usuario);
    let sectoresVisibles = sectores.map((s) => ({
      id: s.id,
      nombre: s.nombre,
      color: s.color,
    }));

    // Los administradores deben poder seguir entrando a sectores que ya tienen
    // tareas, incluso si el sector fue renombrado o quedó fuera de la lista activa.
    // Esto evita que desaparezcan tareas históricas del selector.
    if (rolGestionGlobal(req.usuario)) {
      const tareas = await obtenerTareasServidor();
      const conocidos = new Set(
        sectoresVisibles.flatMap((s) => [normalizarTexto(s.id), normalizarTexto(s.nombre)]),
      );
      for (const tarea of tareas) {
        const nombre = String(tarea?.sector || "").trim();
        const clave = normalizarTexto(nombre);
        if (!nombre || conocidos.has(clave)) continue;
        sectoresVisibles.push({ id: nombre, nombre, color: "#718096" });
        conocidos.add(clave);
      }
    }

    res.json({
      ok: true,
      rol: req.usuario.rol,
      sectores: sectoresVisibles,
      puedeAsignar: rolGestionSector(req.usuario),
      puedeConfigurar: rolGestionSector(req.usuario),
    });
  } catch (e) {
    res.status(500).json({
      ok: false,
      mensaje: e.message || "No se pudo cargar el contexto de tareas",
    });
  }
});

app.get("/tareas", requerirAlgunModulo("tareas"), async (req, res) => {
  try {
    const [tareas, sectores] = await Promise.all([
      obtenerTareasServidor(),
      sectoresTareasPermitidos(req.usuario),
    ]);
    const permitidos = new Set(
      sectores.flatMap((s) => [
        normalizarTexto(s.id),
        normalizarTexto(s.nombre),
      ]),
    );
    // Las tareas pertenecen al sector: todo usuario activo del sector puede verlas,
    // aunque la asignación indique otro responsable. Los permisos de edición se
    // siguen resolviendo por rol en /tareas/contexto y en los endpoints de escritura.
    // Gestión global necesita ver todas las tareas existentes. Filtrarlas sólo por
    // sectores activos hacía desaparecer tareas de sectores renombrados/inactivos.
    const visibles = rolGestionGlobal(req.usuario)
      ? tareas
      : tareas.filter((t) => permitidos.has(normalizarTexto(t.sector)));
    res.json({ ok: true, tareas: visibles });
  } catch (e) {
    res.status(500).json({
      ok: false,
      mensaje: e.message || "No se pudieron cargar las tareas",
    });
  }
});

app.put("/tareas", requerirAlgunModulo("tareas"), async (req, res) => {
  try {
    if (!rolGestionSector(req.usuario))
      return res
        .status(403)
        .json({ ok: false, mensaje: "No tenés permiso para modificar tareas" });

    const entrantes = Array.isArray(req.body?.tareas)
      ? req.body.tareas.map(normalizarTareaServidor)
      : [];
    const eliminadas = [...new Set(
      (Array.isArray(req.body?.deletedIds) ? req.body.deletedIds : [])
        .map(normalizarTexto)
        .filter(Boolean),
    )];
    const sectores = await sectoresTareasPermitidos(req.usuario);
    const permitidos = new Set(
      sectores.flatMap((x) => [normalizarTexto(x.id), normalizarTexto(x.nombre)]).filter(Boolean),
    );
    const puedeSector = (sector) =>
      rolGestionGlobal(req.usuario) || permitidos.has(normalizarTexto(sector));

    const visibles = await conTransaccionTareasBano(async (cliente) => {
      await asegurarTareasBanoPostgres();
      const actuales = await listarTareasDb(cliente);
      const mapaActual = new Map(actuales.map((t) => [normalizarTexto(t.id), t]));

      for (const id of eliminadas) {
        const actual = mapaActual.get(id);
        if (actual && !puedeSector(actual.sector)) {
          const error = new Error("No tenés permiso para eliminar una tarea de este sector");
          error.statusCode = 403;
          throw error;
        }
      }

      for (const tarea of entrantes) {
        const actual = mapaActual.get(normalizarTexto(tarea.id));
        if (actual && !puedeSector(actual.sector)) {
          const error = new Error("No tenés permiso para modificar una tarea de este sector");
          error.statusCode = 403;
          throw error;
        }
        if (!puedeSector(tarea.sector)) {
          const error = new Error("No tenés permiso para mover una tarea a este sector");
          error.statusCode = 403;
          throw error;
        }
      }

      if (eliminadas.length) await eliminarTareasDb(eliminadas, cliente);
      const { actualizadoTexto, actualizadoPor } = metadatosActualizacionTareas(req.usuario);
      for (const tarea of entrantes) {
        const actual = mapaActual.get(normalizarTexto(tarea.id));
        const fusionada = actual
          ? { ...fusionarTareaServidor(actual, tarea), orden: Number(actual.orden) || 0 }
          : tarea;
        // El UPSERT de configuración preserva sort_order cuando la tarea ya existe.
        // El orden solo se modifica mediante PUT /tareas/orden.
        await guardarTareaDb(fusionada, actualizadoTexto, actualizadoPor, cliente);
      }

      const resultado = await listarTareasDb(cliente);
      return rolGestionGlobal(req.usuario)
        ? resultado
        : resultado.filter((t) => permitidos.has(normalizarTexto(t.sector)));
    });
    invalidarCache("tareas");
    res.json({ ok: true, tareas: visibles });
  } catch (e) {
    res.status(e.statusCode || 500).json({
      ok: false,
      mensaje: e.message || "No se pudieron guardar las tareas",
    });
  }
});

app.put("/tareas/orden", requerirAlgunModulo("tareas"), async (req, res) => {
  try {
    if (!rolGestionSector(req.usuario))
      return res.status(403).json({ ok: false, mensaje: "No tenés permiso para ordenar tareas" });
    const sector = normalizarTexto(req.body?.sector) || "General";
    const ids = [...new Set(
      (Array.isArray(req.body?.ids) ? req.body.ids : [])
        .map(normalizarTexto)
        .filter(Boolean),
    )];
    if (!ids.length)
      return res.status(400).json({ ok: false, mensaje: "No se recibió un orden de tareas válido" });

    const sectores = await sectoresTareasPermitidos(req.usuario);
    const permitidos = new Set(
      sectores.flatMap((x) => [normalizarTexto(x.id), normalizarTexto(x.nombre)]).filter(Boolean),
    );
    const actuales = await obtenerTareasServidor();
    const mapaActual = new Map(actuales.map((t) => [normalizarTexto(t.id), t]));
    const tareasOrdenadas = ids.map((id) => mapaActual.get(id));
    if (tareasOrdenadas.some((t) => !t))
      return res.status(409).json({ ok: false, mensaje: "Una o más tareas cambiaron. Actualizá la pantalla e intentá nuevamente" });
    const sectoresReales = [...new Set(tareasOrdenadas.map((t) => normalizarTexto(t.sector) || "General"))];
    if (sectoresReales.length !== 1)
      return res.status(400).json({ ok: false, mensaje: "Las tareas del orden pertenecen a sectores diferentes" });
    if (!rolGestionGlobal(req.usuario) && !sectoresReales.every((s) => permitidos.has(s)))
      return res.status(403).json({ ok: false, mensaje: "No tenés permiso para este sector" });

    await conTransaccionTareasBano(async (cliente) => actualizarOrdenTareasDb(sector, ids, cliente));
    invalidarCache("tareas");
    const tareas = await obtenerTareasServidor();
    res.json({
      ok: true,
      tareas: rolGestionGlobal(req.usuario)
        ? tareas
        : tareas.filter((t) => permitidos.has(normalizarTexto(t.sector))),
    });
  } catch (e) {
    res.status(500).json({ ok: false, mensaje: e.message || "No se pudo guardar el orden de tareas" });
  }
});

app.post("/tareas/asignacion", requerirAlgunModulo("tareas"), async (req, res) => {
  try {
    if (!rolGestionSector(req.usuario))
      return res
        .status(403)
        .json({ ok: false, mensaje: "No tenés permiso para asignar tareas" });
    const id = normalizarTexto(req.body?.id),
      fecha = normalizarTexto(req.body?.fecha),
      turno = normalizarTexto(req.body?.turno);
    if (!fecha || !["manana", "tarde"].includes(turno))
      return res
        .status(400)
        .json({ ok: false, mensaje: "Asignación inválida" });
    const sectores = await sectoresTareasPermitidos(req.usuario),
      permitidos = new Set(
        sectores.flatMap((s) => [
          normalizarTexto(s.id),
          normalizarTexto(s.nombre),
        ]),
      );
    const asignacion = await conTransaccionTareasBano(async (cliente) => {
      const tareas = await obtenerTareasServidor(cliente),
        tarea = tareas.find((t) => t.id === id);
      if (!tarea) {
        const error = new Error("Asignación inválida");
        error.statusCode = 400;
        throw error;
      }
      if (
        !rolGestionGlobal(req.usuario) &&
        !permitidos.has(normalizarTexto(tarea.sector))
      ) {
        const error = new Error("No tenés permiso para este sector");
        error.statusCode = 403;
        throw error;
      }
      tarea.asignaciones = tarea.asignaciones || {};
      tarea.asignaciones[fecha] = tarea.asignaciones[fecha] || {};
      const asignacionAnterior = tarea.asignaciones[fecha][turno] || {};
      const responsables = [
        ...new Set(
          (req.body?.responsables || []).map(normalizarTexto).filter(Boolean),
        ),
      ];
      tarea.asignaciones[fecha][turno] = {
        ...asignacionAnterior,
        responsables,
        estado: normalizarTexto(req.body?.estado) || "pendiente",
        completadaPor: "",
        completadaHora: "",
      };
      await guardarAsignacionTareaDb(
        id,
        fecha,
        turno,
        tarea.asignaciones[fecha][turno],
        cliente,
      );
      if (["fija", "quitar"].includes(normalizarTexto(req.body?.modoFijo))) {
        const dia = new Date(`${fecha}T12:00:00Z`).getUTCDay();
        const anteriores = (tarea.fijas || []).filter(f => Number(f.dia) === dia && f.turno === turno);
        for (const anterior of anteriores) {
          await cliente.query(`DELETE FROM task_weekly_fixed WHERE task_id=$1 AND weekday=$2 AND shift_type=$3 AND LOWER(responsible)=LOWER($4)`, [id, dia, turno, anterior.responsable]);
        }
        if (req.body.modoFijo === "fija") {
          for (const nombre of responsables) {
            await cliente.query(`INSERT INTO task_weekly_fixed(task_id,weekday,shift_type,responsible,starts_on) VALUES($1,$2,$3,$4,$5) ON CONFLICT(task_id,weekday,shift_type,responsible) DO UPDATE SET starts_on=EXCLUDED.starts_on`, [id, dia, turno, nombre, fecha]);
          }
        }
      }

      return tarea.asignaciones[fecha][turno];
    });
    res.json({ ok: true, asignacion });
  } catch (e) {
    res.status(e.statusCode || 500).json({
      ok: false,
      mensaje: e.message || "No se pudo guardar la asignación",
    });
  }
});

app.post("/tareas/asignaciones-lote", requerirAlgunModulo("tareas"), async (req, res) => {
  try {
    if (!rolGestionSector(req.usuario))
      return res
        .status(403)
        .json({ ok: false, mensaje: "No tenés permiso para asignar tareas" });
    const ids = [
        ...new Set(
          (Array.isArray(req.body?.ids) ? req.body.ids : [])
            .map(normalizarTexto)
            .filter(Boolean),
        ),
      ],
      fecha = normalizarTexto(req.body?.fecha),
      turno = normalizarTexto(req.body?.turno),
      responsable = normalizarTexto(req.body?.responsable),
      reemplazar = Boolean(req.body?.reemplazar),
      responsableAnterior = normalizarTexto(req.body?.responsableAnterior),
      eliminarResponsable = Boolean(req.body?.eliminarResponsable);
    if (
      (!ids.length && !reemplazar) ||
      !fecha ||
      !["manana", "tarde"].includes(turno) ||
      !responsable
    )
      return res
        .status(400)
        .json({ ok: false, mensaje: "Asignación incompleta" });
    const sectores = await sectoresTareasPermitidos(req.usuario),
      permitidos = new Set(
        sectores.flatMap((s) => [
          normalizarTexto(s.id),
          normalizarTexto(s.nombre),
        ]),
      );
    const resultado = await conTransaccionTareasBano(async (cliente) => {
      const tareas = await obtenerTareasServidor(cliente);
      const asignacionesPrevias = new Map(
        tareas.map((t) => [t.id, Boolean(t.asignaciones?.[fecha]?.[turno])]),
      );
      const seleccionadas = tareas.filter((t) => ids.includes(t.id));
      if (seleccionadas.length !== ids.length) {
        const error = new Error("Una o más tareas no existen");
        error.statusCode = 404;
        throw error;
      }
      if (
        seleccionadas.some(
          (t) =>
            !rolGestionGlobal(req.usuario) &&
            !permitidos.has(normalizarTexto(t.sector)),
        )
      ) {
        const error = new Error("No tenés permiso para una de las tareas");
        error.statusCode = 403;
        throw error;
      }
      if (reemplazar) {
        for (const tarea of tareas) {
          const asig = tarea.asignaciones?.[fecha]?.[turno];
          if (!asig) continue;
          const restantes = (asig.responsables || [])
            .map(normalizarTexto)
            .filter(
              (r) => r && normalizarUsuario(r) !== normalizarUsuario(responsableAnterior || responsable) &&
                (!responsableAnterior || normalizarUsuario(r) !== normalizarUsuario(responsable)),
            );
          if (restantes.length) asig.responsables = [...new Set(restantes)];
          else {
            delete tarea.asignaciones[fecha][turno];
            if (!Object.keys(tarea.asignaciones[fecha]).length)
              delete tarea.asignaciones[fecha];
          }
        }
      }
      for (const tarea of (eliminarResponsable ? [] : seleccionadas)) {
        tarea.asignaciones = tarea.asignaciones || {};
        tarea.asignaciones[fecha] = tarea.asignaciones[fecha] || {};
        const anterior = tarea.asignaciones[fecha][turno] || {};
        const responsables = [
          ...new Set([
            ...(anterior.responsables || []).map(normalizarTexto).filter(Boolean),
            responsable,
          ]),
        ];
        tarea.asignaciones[fecha][turno] = {
          ...anterior,
          responsables,
          estado: anterior.estado || "pendiente",
          completadaPor: anterior.completadaPor || "",
          completadaHora: anterior.completadaHora || "",
        };
      }
      // Mantener sincronizadas las reglas semanales al editar o quitar tareas.
      if (reemplazar && ["fija", "quitar"].includes(normalizarTexto(req.body?.modoFijo))) {
        const nombreAnterior = responsableAnterior || responsable;
        await guardarFijasTareasDb(cliente, [], fecha, turno, nombreAnterior, "quitar");
        if (!eliminarResponsable && normalizarTexto(req.body?.modoFijo) === "fija") {
          await guardarFijasTareasDb(cliente, ids, fecha, turno, responsable, "fija");
        }
      }
      for (const tarea of tareas) {
        const actual = tarea.asignaciones?.[fecha]?.[turno];
        if (actual) {
          await guardarAsignacionTareaDb(tarea.id, fecha, turno, actual, cliente);
        } else if (asignacionesPrevias.get(tarea.id)) {
          await eliminarAsignacionTareaDb(tarea.id, fecha, turno, cliente);
        }
      }
      const visibles = rolGestionGlobal(req.usuario)
        ? tareas
        : tareas.filter((t) => permitidos.has(normalizarTexto(t.sector)));
      return { asignadas: seleccionadas.length, tareas: visibles };
    });
    res.json({
      ok: true,
      asignadas: resultado.asignadas,
      responsable,
      tareas: resultado.tareas,
    });
  } catch (e) {
    res.status(e.statusCode || 500).json({
      ok: false,
      mensaje: e.message || "No se pudieron asignar las tareas",
    });
  }
});
app.delete("/tareas/asignacion", requerirAlgunModulo("tareas"), async (req, res) => {
  try {
    if (!rolGestionSector(req.usuario))
      return res.status(403).json({
        ok: false,
        mensaje: "No tenés permiso para eliminar asignaciones",
      });
    const id = normalizarTexto(req.body?.id),
      fecha = normalizarTexto(req.body?.fecha),
      turno = normalizarTexto(req.body?.turno);
    const sectores = await sectoresTareasPermitidos(req.usuario),
      permitidos = new Set(
        sectores.flatMap((s) => [
          normalizarTexto(s.id),
          normalizarTexto(s.nombre),
        ]),
      );
    await conTransaccionTareasBano(async (cliente) => {
      const tareas = await obtenerTareasServidor(cliente),
        tarea = tareas.find((t) => t.id === id);
      if (!tarea) {
        const error = new Error("Tarea no encontrada");
        error.statusCode = 404;
        throw error;
      }
      if (
        !rolGestionGlobal(req.usuario) &&
        !permitidos.has(normalizarTexto(tarea.sector))
      ) {
        const error = new Error("No tenés permiso para este sector");
        error.statusCode = 403;
        throw error;
      }
      if (tarea.asignaciones?.[fecha]?.[turno]) {
        delete tarea.asignaciones[fecha][turno];
        if (!Object.keys(tarea.asignaciones[fecha]).length)
          delete tarea.asignaciones[fecha];
      }
      await eliminarAsignacionTareaDb(id, fecha, turno, cliente);
      // Quitar también la regla semanal; de lo contrario reaparece.
      const dia = new Date(`${fecha}T12:00:00Z`).getUTCDay();
      await cliente.query(`DELETE FROM task_weekly_fixed WHERE task_id=$1 AND weekday=$2 AND shift_type=$3`, [id, dia, turno]);
    });
    res.json({ ok: true });
  } catch (e) {
    res.status(e.statusCode || 500).json({
      ok: false,
      mensaje: e.message || "No se pudo eliminar la asignación",
    });
  }
});
// La rotación del baño es global: todos los roles/sectores con acceso a Tareas
// reciben el mismo directorio de usuarios activos para resolver y configurar
// participantes. No reutilizar /tareas/usuarios porque ese endpoint es sectorial.
app.get("/tareas/bano/usuarios", async (req, res) => {
  try {
    const usuarios = await obtenerUsuarios();
    res.json({
      ok: true,
      usuarios: usuarios
        .filter((u) => u.activo)
        .map((u) => ({
          usuario: u.usuario,
          nombre: u.nombre,
          sector: u.sector,
          sectores: u.sectores || [],
        })),
    });
  } catch (error) {
    res.status(500).json({
      ok: false,
      mensaje: error.message || "No se pudieron cargar los participantes del baño",
    });
  }
});

// La rotación compartida nunca debe reactivar cuentas eliminadas.
// La lectura nunca debe eliminar participantes: un directorio incompleto o
// temporalmente vacío no representa una orden de modificar PostgreSQL.
async function depurarParticipantesBano(cliente) {
  return leerBanoServidor(cliente);
}

app.get("/tareas/bano", async (req, res) => {
  try {
    const config = await conTransaccionTareasBano((cliente) => depurarParticipantesBano(cliente, req.usuario));
    config.historial = completarHistorialBano(config);
    res.json({ ok: true, config });
  } catch (e) {
    res.status(500).json({
      ok: false,
      mensaje: e.message || "No se pudo cargar la rotación",
    });
  }
});
app.put("/tareas/bano", async (req, res) => {
  try {
    if (!rolGestionSector(req.usuario))
      return res.status(403).json({
        ok: false,
        mensaje: "No tenés permiso para configurar la rotación",
      });
    const config = await conTransaccionTareasBano(async (cliente) => {
      const actual = await depurarParticipantesBano(cliente, req.usuario);
      actual.historial = completarHistorialBano(actual);
      if (!Array.isArray(req.body?.participantes)) {
         const error = new Error("Falta la lista de participantes; no se modificó la rotación");
         error.statusCode = 400;
         throw error;
       }
       const solicitados = req.body.participantes;
       if (actual.participantes?.length && solicitados.length === 0) {
         const error = new Error("No se permite vaciar toda la rotación desde una sincronización. Conservamos los participantes existentes.");
         error.statusCode = 409;
         throw error;
       }
      const actuales = Array.isArray(actual.participantes) ? actual.participantes : [];
      // La lista enviada por Configuración es autoritativa, incluso si está vacía.
      // Nunca repoblar participantes automáticamente desde usuarios, sectores o caché.
      const activos = (await obtenerUsuarios()).filter((u) => u.activo);
      const identidadesActivas = new Set(activos.flatMap((u) => [u.usuario, u.nombre].map(normalizarIdentidadBano).filter(Boolean)));
      if (solicitados.some((p) => !identidadesActivas.has(normalizarIdentidadBano(p)))) {
        const error = new Error("La lista contiene usuarios eliminados o inactivos");
        error.statusCode = 400;
        throw error;
      }
      const participantes = participantesOrdenFijo(actuales, solicitados);
      const fechaAncla = fechaAnclaParaConservarTurno(actual, participantes);
      await guardarConfiguracionBanoServidor(
        { participantes, fechaAncla },
        req.usuario,
        cliente,
      );
      return {
        ...actual,
        participantes,
        fechaAncla,
        historial: completarHistorialBano({ ...actual, participantes, fechaAncla }),
      };
    });
    res.json({ ok: true, config });
  } catch (e) {
    res.status(e.statusCode || 500).json({
      ok: false,
      mensaje: e.message || "No se pudo guardar la rotación",
    });
  }
});
app.post("/tareas/bano/reasignar", async (req, res) => {
  try {
    if (!rolGestionSector(req.usuario))
      return res.status(403).json({
        ok: false,
        mensaje: "Solo supervisores o administración pueden cambiar la rotación",
      });

    const fecha = normalizarTexto(req.body?.fecha);
    const reemplazoSolicitado = normalizarTexto(req.body?.reemplazo);
    const hoy = fechaArgentina();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha < hoy)
      return res.status(400).json({ ok: false, mensaje: "Solo se pueden cambiar turnos de hoy o futuros" });
    if (!reemplazoSolicitado)
      return res.status(400).json({ ok: false, mensaje: "Seleccioná un reemplazo válido" });

    const config = await conTransaccionTareasBano(async (cliente) => {
      const actual = await depurarParticipantesBano(cliente, req.usuario);
      const participantes = Array.isArray(actual.participantes)
        ? actual.participantes.map(normalizarTexto).filter(Boolean)
        : [];
      if (participantes.length < 2) {
        const error = new Error("Se necesitan al menos dos participantes para cambiar el responsable");
        error.statusCode = 409;
        throw error;
      }

      const distancia = diasEntreIso(actual.fechaAncla, fecha);
      if (distancia === null || distancia < 0 || distancia % 2 !== 0) {
        const error = new Error("La fecha seleccionada no corresponde a un día de limpieza");
        error.statusCode = 400;
        throw error;
      }
      const indiceActual = Math.floor(distancia / 2) % participantes.length;
      const responsableActual = participantes[indiceActual] || "";
      const identidadReemplazo = normalizarIdentidadBano(reemplazoSolicitado);
      const indiceReemplazo = participantes.findIndex(
        (participante) => normalizarIdentidadBano(participante) === identidadReemplazo,
      );
      if (indiceReemplazo < 0) {
        const error = new Error("El usuario seleccionado no participa de la rotación");
        error.statusCode = 400;
        throw error;
      }
      if (indiceReemplazo === indiceActual) {
        const error = new Error("Ese usuario ya es el responsable de ese turno");
        error.statusCode = 409;
        throw error;
      }

      const historialActual = Array.isArray(actual.historial) ? actual.historial : [];
      const registroExistente = historialActual.find((x) => normalizarTexto(x?.fecha) === fecha);
      if (normalizarTexto(registroExistente?.usuario)) {
        const error = new Error("La limpieza de ese día ya fue confirmada y no puede reasignarse");
        error.statusCode = 409;
        throw error;
      }

      const nuevoOrden = participantes.slice();
      [nuevoOrden[indiceActual], nuevoOrden[indiceReemplazo]] = [
        nuevoOrden[indiceReemplazo],
        nuevoOrden[indiceActual],
      ];
      await guardarConfiguracionBanoServidor(
        { participantes: nuevoOrden, fechaAncla: actual.fechaAncla },
        req.usuario,
        cliente,
      );

      // Si existe un registro pendiente persistido para hoy, actualizamos su responsable
      // para que la confirmación posterior valide contra la nueva rotación.
      if (registroExistente && !normalizarTexto(registroExistente.usuario)) {
        registroExistente.responsable = nuevoOrden[indiceActual];
        await guardarRegistroBanoServidor(registroExistente, req.usuario, cliente);
      }

      const actualizado = await leerBanoServidor(cliente);
      actualizado.historial = completarHistorialBano(actualizado);
      return actualizado;
    });
    res.json({ ok: true, config });
  } catch (e) {
    res.status(e.statusCode || 500).json({
      ok: false,
      mensaje: e.message || "No se pudo cambiar el responsable",
    });
  }
});

// Rectificación auditada del registro erróneo del 03/11/2026.
// No se ejecuta automáticamente: requiere una solicitud autenticada de administración.
app.post("/tareas/bano/rectificar-2026-11-03", requerirAdministrador, async (req, res) => {
  try {
    const resultado = await conTransaccionTareasBano(async (cliente) => {
      const actual = await leerBanoServidor(cliente);
      const registro = (actual.historial || []).find((x) => x.fecha === "2026-11-03");
      if (!registro) { const e = new Error("No existe el registro del 03/11"); e.statusCode = 404; throw e; }
      if (!normalizarIdentidadBano(registro.responsable).includes("yuli") &&
          !normalizarIdentidadBano(registro.usuario).includes("yuli")) {
        const e = new Error("El registro ya no corresponde a Yuli; no se modificó"); e.statusCode = 409; throw e;
      }
      const usuarios = (await obtenerUsuarios()).filter((u) => u.activo);
      const bruno = usuarios.find((u) => [u.usuario, u.nombre].some((v) => normalizarIdentidadBano(v) === "bruno"));
      if (!bruno) { const e = new Error("No se encontró una cuenta activa de Bruno"); e.statusCode = 409; throw e; }
      const corregido = { ...registro, responsable: bruno.usuario, usuario: bruno.nombre || bruno.usuario };
      // Se conserva la hora original; no se inventa una nueva verificación.
      await guardarRegistroBanoServidor(corregido, req.usuario, cliente);
      return corregido;
    });
    res.json({ ok: true, registro: resultado });
  } catch (e) { res.status(e.statusCode || 500).json({ ok: false, mensaje: e.message }); }
});

app.post("/tareas/bano/confirmar", async (req, res) => {
  try {
    const fecha = normalizarTexto(req.body?.fecha) || fechaArgentina();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha > fechaArgentina())
      return res.status(400).json({ ok: false, mensaje: "Fecha inválida" });
    const config = await conTransaccionTareasBano(async (cliente) => {
      const actual = await leerBanoServidor(cliente);
      actual.historial = completarHistorialBano(actual, fecha);
      const registro = actual.historial.find((x) => x.fecha === fecha);
      if (!registro) {
        const error = new Error("Registro de limpieza no encontrado");
        error.statusCode = 404;
        throw error;
      }
      if (!(await usuarioCoincideResponsableBano(registro, req.usuario)) && !rolGestionSector(req.usuario)) {
        const error = new Error("Solo el responsable, un supervisor o un usuario de administración puede confirmar esta limpieza");
        error.statusCode = 403;
        throw error;
      }
      if (!normalizarTexto(registro.usuario)) {
        registro.usuario = req.usuario.nombre || req.usuario.usuario;
        registro.hora = new Date().toLocaleTimeString("es-AR", {
          timeZone: TIME_ZONE,
          hour: "2-digit",
          minute: "2-digit",
        });
      }
      await guardarRegistroBanoServidor(registro, req.usuario, cliente);
      actual.historial = completarHistorialBano(actual);
      return actual;
    });
    res.json({ ok: true, config });
  } catch (e) {
    res.status(e.statusCode || 500).json({
      ok: false,
      mensaje: e.message || "No se pudo confirmar la limpieza",
    });
  }
});

app.post("/tareas/bano/verificar", async (req, res) => {
  try {
    if (!rolGestionSector(req.usuario) && req.usuario?.permisos?.confirmarLimpiezaBano !== true)
      return res.status(403).json({
        ok: false,
        mensaje: "No tenés permiso para confirmar la limpieza de otros usuarios",
      });
    const fecha = normalizarTexto(req.body?.fecha);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha))
      return res.status(400).json({ ok: false, mensaje: "Fecha inválida" });
    const config = await conTransaccionTareasBano(async (cliente) => {
      const actual = await leerBanoServidor(cliente);
      actual.historial = completarHistorialBano(actual, fechaArgentina());
      const registro = actual.historial.find((x) => x.fecha === fecha);
      if (!registro) {
        const error = new Error("Registro de limpieza no encontrado");
        error.statusCode = 404;
        throw error;
      }
      if (!normalizarTexto(registro.usuario)) {
        const error = new Error("El responsable todavía no confirmó la limpieza");
        error.statusCode = 409;
        throw error;
      }
      // La verificación requiere rol de gestión, pero no exige que sea otra persona.
      // Un supervisor o administrador puede confirmar la tarea y verificarla.
      if (!normalizarTexto(registro.supervisadoPor)) {
        registro.supervisadoPor = req.usuario.nombre || req.usuario.usuario;
        registro.horaVerificacion = new Date().toLocaleTimeString("es-AR", {
          timeZone: TIME_ZONE,
          hour: "2-digit",
          minute: "2-digit",
        });
      }
      await guardarRegistroBanoServidor(registro, req.usuario, cliente);
      actual.historial = completarHistorialBano(actual);
      return actual;
    });
    res.json({ ok: true, config });
  } catch (e) {
    res.status(e.statusCode || 500).json({
      ok: false,
      mensaje: e.message || "No se pudo confirmar la limpieza",
    });
  }
});

app.post("/tareas/completar", requerirAlgunModulo("tareas"), async (req, res) => {
  try {
    const id = normalizarTexto(req.body?.id),
      fecha = normalizarTexto(req.body?.fecha),
      turno = normalizarTexto(req.body?.turno);
    const sectores = !rolGestionGlobal(req.usuario)
      ? await sectoresTareasPermitidos(req.usuario)
      : [];
    const permitidos = new Set(
      sectores.flatMap((s) => [normalizarTexto(s.id), normalizarTexto(s.nombre)]),
    );
    const resultado = await conTransaccionTareasBano(async (cliente) => {
      const tareas = await obtenerTareasServidor(cliente),
        t = tareas.find((x) => x.id === id);
      if (!t || !t.asignaciones?.[fecha]?.[turno]) {
        const error = new Error("Asignación no encontrada");
        error.statusCode = 404;
        throw error;
      }
      if (
        !rolGestionGlobal(req.usuario) &&
        !permitidos.has(normalizarTexto(t.sector))
      ) {
        const error = new Error("No tenés permiso para completar tareas de este sector");
        error.statusCode = 403;
        throw error;
      }
      const asig = t.asignaciones[fecha][turno];
      const yaEstabaCompletada =
        normalizarTexto(asig.estado).toLowerCase() === "completada";
      asig.estado = "completada";
      asig.completadaPor = req.usuario.nombre || req.usuario.usuario;
      asig.completadaHora = new Date().toLocaleTimeString("es-AR", {
        timeZone: TIME_ZONE,
        hour: "2-digit",
        minute: "2-digit",
      });
      await guardarAsignacionTareaDb(id, fecha, turno, asig, cliente);
      return { tarea: t, asignacion: { ...asig }, yaEstabaCompletada };
    });
    if (!resultado.yaEstabaCompletada) {
      setImmediate(() =>
        notificarSupervisorTareaCompletada({
          tarea: resultado.tarea,
          fecha,
          turno,
          asignacion: resultado.asignacion,
          completadaPor: req.usuario,
        }).catch((error) =>
          console.error(
            "Error notificando tarea completada al supervisor:",
            error,
          ),
        ),
      );
    }
    res.json({ ok: true, asignacion: resultado.asignacion });
  } catch (e) {
    res.status(e.statusCode || 500).json({
      ok: false,
      mensaje: e.message || "No se pudo completar la tarea",
    });
  }
});

app.get("/tareas/usuarios", requerirAlgunModulo("tareas"), async (req, res) => {
  try {
    const [usuarios, sectores] = await Promise.all([
      obtenerUsuarios(),
      sectoresTareasPermitidos(req.usuario),
    ]);
    const permitidos = new Set(sectores.map((s) => s.id));
    const visibles = rolGestionGlobal(req.usuario)
      ? usuarios.filter((u) => u.activo)
      : usuarios.filter(
          (u) =>
            u.activo &&
            (permitidos.has(u.sector) ||
              (u.sectores || []).some((s) => permitidos.has(s))),
        );
    res.json({
      ok: true,
      usuarios: visibles.map((u) => ({
        usuario: u.usuario,
        nombre: u.nombre,
        sector: u.sector,
        sectores: u.sectores || [],
      })),
    });
  } catch (error) {
    res.status(500).json({
      ok: false,
      mensaje: error.message || "No se pudieron cargar los usuarios",
    });
  }
});

app.get("/admin/usuarios", requerirAdministrador, async (req, res) => {
  try {
    const usuarios = await obtenerUsuarios();
    res.json({
      ok: true,
      usuarios: usuarios.map(
        ({ passwordHash, filaGoogle, ...usuario }) => usuario,
      ),
    });
  } catch (error) {
    res.status(500).json({
      ok: false,
      mensaje: error.message || "No se pudieron cargar los usuarios",
    });
  }
});

app.post("/admin/usuarios", requerirAdministrador, async (req, res) => {
  try {
    const usuario = normalizarUsuario(req.body?.usuario);
    const nombre = normalizarTexto(req.body?.nombre) || usuario;
    const password = String(req.body?.password || "");
    const rolEntrada = normalizarTexto(req.body?.rol).toLowerCase();
    const rol = normalizarRol(rolEntrada);
    const sector = normalizarTexto(req.body?.sector);
    const idReloj = normalizarTexto(req.body?.idReloj);
    const sectoresCargo = [
      ...new Set(
        (Array.isArray(req.body?.sectores) ? req.body.sectores : [])
          .map(normalizarTexto)
          .filter(Boolean),
      ),
    ];
    const permisos =
      req.body?.permisos === undefined && rol !== "administrador"
        ? permisosDenegados()
        : normalizarPermisos(req.body?.permisos, rol);
    if (sector) {
      const sectores = await obtenerSectores();
      if (!sectores.some((s) => s.id === sector && s.activo))
        return res.status(400).json({
          ok: false,
          mensaje: "El sector seleccionado no existe o está inactivo",
        });
    }
    if (
      rol === "supervisor" &&
      ![sector, ...sectoresCargo].filter(Boolean).length
    )
      return res.status(400).json({
        ok: false,
        mensaje: "Asigná al menos un sector al supervisor",
      });
    if (sectoresCargo.length) {
      const sectores = await obtenerSectores();
      if (
        sectoresCargo.some(
          (id) => !sectores.some((s) => s.id === id && s.activo),
        )
      )
        return res.status(400).json({
          ok: false,
          mensaje: "Uno de los sectores a cargo no existe o está inactivo",
        });
    }
    if (!/^[a-z0-9._-]{3,30}$/.test(usuario))
      return res.status(400).json({
        ok: false,
        mensaje:
          "El usuario debe tener entre 3 y 30 caracteres: letras, números, punto, guion o guion bajo",
      });
    if (password.length < 6)
      return res.status(400).json({
        ok: false,
        mensaje: "La contraseña debe tener al menos 6 caracteres",
      });
    const usuarios = await obtenerUsuarios();
    if (idReloj && usuarios.some((item) => item.idReloj === idReloj)) return res.status(409).json({ ok:false, mensaje:"Ese ID de reloj ya está asignado a otro usuario" });
    if (usuarios.some((item) => item.usuario === usuario))
      return res
        .status(409)
        .json({ ok: false, mensaje: "Ese usuario ya existe" });
    await guardarUsuarioDb({
      usuario, nombre, passwordHash: hashPassword(password), rol, activo: true,
      creado: fechaHoraArgentinaIso(), permisos, sector, sectores: sectoresCargo,
      sessionVersion: 1, googleEmail: "", idReloj,
    });
    invalidarCache("usuarios");
    await sincronizarUsuarioSupervisor(
      usuario,
      rol,
      sector,
      true,
      sectoresCargo,
    );
    await registrarHistorialAdministracion(req, "Creó usuario", "Usuario", nombre || usuario, `Rol: ${rol} · Sector: ${sector || "Sin sector"}`);
    res.json({
      ok: true,
      mensaje: "Usuario creado",
      usuario: {
        usuario,
        nombre,
        rol,
        activo: true,
        permisos,
        sector,
        sectores: sectoresCargo,
        idReloj,
      },
    });
  } catch (error) {
    res.status(500).json({
      ok: false,
      mensaje: error.message || "No se pudo crear el usuario",
    });
  }
});

app.put("/admin/usuarios/:usuario", requerirAdministrador, async (req, res) => {
  try {
    const clave = normalizarUsuario(req.params.usuario);
    const usuarios = await obtenerUsuarios();
    const actual = usuarios.find((item) => item.usuario === clave);
    if (!actual)
      return res
        .status(404)
        .json({ ok: false, mensaje: "Usuario no encontrado" });
    const nombre = normalizarTexto(req.body?.nombre) || actual.nombre;
    const rolEntrada =
      req.body?.rol === undefined
        ? actual.rol
        : normalizarTexto(req.body.rol).toLowerCase();
    const rol = normalizarRol(rolEntrada);
    const sector =
      req.body?.sector === undefined
        ? actual.sector || ""
        : normalizarTexto(req.body.sector);
    const idReloj = req.body?.idReloj === undefined ? (actual.idReloj || "") : normalizarTexto(req.body.idReloj);
    if (idReloj && usuarios.some((item) => item.usuario !== clave && item.idReloj === idReloj)) return res.status(409).json({ ok:false, mensaje:"Ese ID de reloj ya está asignado a otro usuario" });
    const sectoresCargo =
      req.body?.sectores === undefined
        ? actual.sectores || []
        : [
            ...new Set(
              (Array.isArray(req.body.sectores) ? req.body.sectores : [])
                .map(normalizarTexto)
                .filter(Boolean),
            ),
          ];
    const activo =
      req.body?.activo === undefined ? actual.activo : Boolean(req.body.activo);
    const permisos =
      req.body?.permisos === undefined
        ? normalizarPermisos(actual.permisos, rol)
        : normalizarPermisos(req.body.permisos, rol);
    const password = String(req.body?.password || "");
    if (sector) {
      const sectores = await obtenerSectores();
      if (!sectores.some((s) => s.id === sector && s.activo))
        return res.status(400).json({
          ok: false,
          mensaje: "El sector seleccionado no existe o está inactivo",
        });
    }
    if (
      rol === "supervisor" &&
      ![sector, ...sectoresCargo].filter(Boolean).length
    )
      return res.status(400).json({
        ok: false,
        mensaje: "Asigná al menos un sector al supervisor",
      });
    if (sectoresCargo.length) {
      const sectores = await obtenerSectores();
      if (
        sectoresCargo.some(
          (id) => !sectores.some((s) => s.id === id && s.activo),
        )
      )
        return res.status(400).json({
          ok: false,
          mensaje: "Uno de los sectores a cargo no existe o está inactivo",
        });
    }
    if (clave === req.usuario.usuario && (!activo || rol !== "administrador")) {
      return res.status(400).json({
        ok: false,
        mensaje:
          "No podés desactivar tu propia cuenta ni quitarte el rol de administrador",
      });
    }
    if (password && password.length < 6)
      return res.status(400).json({
        ok: false,
        mensaje: "La contraseña debe tener al menos 6 caracteres",
      });
    const hash = password ? hashPassword(password) : actual.passwordHash;
    const sessionVersion = password
      ? Math.max(1, Number(actual.sessionVersion) || 1) + 1
      : Math.max(1, Number(actual.sessionVersion) || 1);
    await guardarUsuarioDb({
      ...actual, usuario: clave, nombre, passwordHash: hash, rol, activo,
      permisos, sector, sectores: sectoresCargo, sessionVersion,
      googleEmail: actual.googleEmail || "", idReloj,
    });
    invalidarCache("usuarios");
    await sincronizarUsuarioSupervisor(
      clave,
      rol,
      sector,
      activo,
      sectoresCargo,
    );
    const cambiosUsuario = [];
    if (nombre !== actual.nombre) cambiosUsuario.push(`Nombre: ${actual.nombre} → ${nombre}`);
    if (rol !== actual.rol) cambiosUsuario.push(`Rol: ${actual.rol} → ${rol}`);
    if ((actual.sector || "") !== sector) cambiosUsuario.push(`Sector: ${actual.sector || "Sin sector"} → ${sector || "Sin sector"}`);
    if (activo !== actual.activo) cambiosUsuario.push(`Estado: ${actual.activo ? "Activo" : "Inactivo"} → ${activo ? "Activo" : "Inactivo"}`);
    if (password) cambiosUsuario.push("Contraseña actualizada");
    await registrarHistorialAdministracion(req, "Editó usuario", "Usuario", nombre || clave, cambiosUsuario.join(" · ") || "Permisos o configuración actualizados");
    res.json({
      ok: true,
      mensaje: "Usuario actualizado",
      usuario: {
        usuario: clave,
        nombre,
        rol,
        activo,
        permisos,
        sector,
        sectores: sectoresCargo,
      },
    });
  } catch (error) {
    res.status(500).json({
      ok: false,
      mensaje: error.message || "No se pudo actualizar el usuario",
    });
  }
});

app.delete(
  "/admin/usuarios/:usuario",
  requerirAdministrador,
  async (req, res) => {
    try {
      const clave = normalizarUsuario(req.params.usuario),
        usuarios = await obtenerUsuarios();
      const actual = usuarios.find((u) => u.usuario === clave);
      if (!actual)
        return res
          .status(404)
          .json({ ok: false, mensaje: "Usuario no encontrado" });
      if (clave === req.usuario.usuario)
        return res
          .status(400)
          .json({ ok: false, mensaje: "No podés eliminar tu propia cuenta" });
      if (
        actual.rol === "administrador" &&
        usuarios.filter((u) => u.activo && u.rol === "administrador").length <=
          1
      )
        return res.status(400).json({
          ok: false,
          mensaje: "No se puede eliminar el último administrador",
        });
      await eliminarUsuarioConSupervisionDb(clave);
      // Una eliminación real de la app sí retira a esa persona de los turnos futuros
      // del baño. Cambios de rol, sector, permisos o visibilidad de módulos no pasan
      // por esta ruta y por lo tanto jamás alteran la rotación.
      await conTransaccionTareasBano(async (cliente) => {
        const configBano = await leerBanoServidor(cliente);
        const clavesEliminadas = new Set(
          [clave, actual.usuario, actual.nombre].map(normalizarIdentidadBano).filter(Boolean),
        );
        const anteriores = Array.isArray(configBano.participantes) ? configBano.participantes : [];
        const participantes = anteriores.filter(
          (p) => !clavesEliminadas.has(normalizarIdentidadBano(p)),
        );
        if (participantes.length !== anteriores.length) {
          const fechaAncla = fechaAnclaParaConservarTurno(configBano, participantes);
          await guardarConfiguracionBanoServidor(
            { participantes, fechaAncla },
            req.usuario,
            cliente,
          );
        }
      });
      invalidarCache("usuarios", "sectores");
      await registrarHistorialAdministracion(req, "Eliminó usuario", "Usuario", actual.nombre || clave, `Cuenta @${clave} eliminada`);
      res.json({ ok: true, mensaje: "Usuario eliminado" });
    } catch (e) {
      res.status(500).json({
        ok: false,
        mensaje: e.message || "No se pudo eliminar el usuario",
      });
    }
  },
);
app.delete("/admin/sectores/:id", requerirAdministrador, async (req, res) => {
  try {
    const id = normalizarTexto(req.params.id),
      [sectores, usuarios] = await Promise.all([
        obtenerSectores(),
        obtenerUsuarios(),
      ]);
    const sector = sectores.find((s) => s.id === id);
    if (!sector)
      return res
        .status(404)
        .json({ ok: false, mensaje: "Sector no encontrado" });
    const asignados = usuarios.filter(
      (u) => u.sector === id || (u.sectores || []).includes(id),
    );
    if (asignados.length)
      return res.status(409).json({
        ok: false,
        mensaje: `No se puede eliminar: hay ${asignados.length} usuario(s) asignado(s) o con el sector a cargo. Reasignalos primero.`,
      });
    await asegurarHorariosPostgres();
    await eliminarSectorConHorariosDb(id);
    invalidarCache("usuarios", "sectores");
    await registrarHistorialAdministracion(req, "Eliminó sector", "Sector", sector.nombre || id, `Sector ${sector.nombre || id} eliminado`);
    res.json({ ok: true, mensaje: "Sector eliminado" });
  } catch (e) {
    const status = e?.code === "SECTOR_EN_USO" ? 409 : 500;
    res.status(status).json({
      ok: false,
      mensaje: e.message || "No se pudo eliminar el sector",
    });
  }
});

app.get("/", (req, res) => {
  res.send(
    `Servidor Herramientas Autoservicio Victor V${APP_VERSION} funcionando`,
  );
});

const IMPORTACION_MAX_FILAS = 30000;
let importacionProductosEnCurso = Promise.resolve();

function numeroStockImportado(valor) {
  if (valor === null || valor === undefined || valor === "") return 0;
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : 0;
  let texto = String(valor).trim().replace(/\s/g, "");
  if (!texto) return 0;
  if (texto.includes(",") && texto.includes("."))
    texto =
      texto.lastIndexOf(",") > texto.lastIndexOf(".")
        ? texto.replace(/\./g, "").replace(",", ".")
        : texto.replace(/,/g, "");
  else if (texto.includes(","))
    texto = texto.replace(/\./g, "").replace(",", ".");
  const n = Number(texto);
  return Number.isFinite(n) ? n : 0;
}

function normalizarProductoImportado(item) {
  const codigo = normalizarCodigo(item?.codigo);
  const articulo = normalizarTexto(item?.articulo);
  const precio = numeroPrecio(item?.precio);
  const stock = numeroStockImportado(item?.stock);
  const rubro = normalizarTexto(item?.rubro).slice(0, 80);
  if (!codigo || !articulo) return null;
  return { codigo, articulo, precio, stock, rubro };
}

async function sincronizarProductosMaestrosEnTodaLaApp(catalogo, cliente) {
  const filas = (catalogo || [])
    .map((producto) => ({
      code: normalizarCodigo(producto?.codigo),
      article: normalizarTexto(producto?.articulo),
    }))
    .filter((producto) => producto.code && producto.article);

  if (!filas.length) {
    return { inventario: 0, vencimientos: 0, reposicion: 0 };
  }

  const json = JSON.stringify(filas);

  // Inventario conserva cantidades y ubicaciones, pero el nombre siempre debe
  // reflejar Productos. Además dejamos el registro pendiente para que la hoja
  // Stock de Google Sheets reciba también el nombre actualizado.
  const inventario = await cliente.query(`
    WITH maestros AS (
      SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(code TEXT, article TEXT)
    ), actualizados AS (
      UPDATE inventory_stock i
      SET article=m.article, updated_at=NOW()
      FROM maestros m
      WHERE i.code=m.code AND i.article IS DISTINCT FROM m.article
      RETURNING i.inventory_id
    )
    INSERT INTO inventory_sheet_sync(inventory_id,pending,attempts,last_error,updated_at)
    SELECT inventory_id,TRUE,0,'',NOW() FROM actualizados
    ON CONFLICT(inventory_id) DO UPDATE
      SET pending=TRUE, attempts=0, last_error='', updated_at=NOW()
    RETURNING inventory_id
  `, [json]);

  // Vencimientos conserva fecha, cantidad, oferta y rubro operativo. El nombre
  // del producto se sincroniza por código. El precio no se duplica acá: la UI
  // lo obtiene del catálogo maestro, por lo que cambia automáticamente.
  const vencimientos = await cliente.query(`
    WITH maestros AS (
      SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(code TEXT, article TEXT)
    )
    UPDATE expiration_records e
    SET article=m.article, updated_at=NOW()
    FROM maestros m
    WHERE e.code=m.code AND e.article IS DISTINCT FROM m.article
    RETURNING e.expiration_pk
  `, [json]);

  // Control de Lotes también conserva sus datos operativos, pero adopta el nombre maestro.
  const lotes = await cliente.query(`
    WITH maestros AS (
      SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(code TEXT, article TEXT)
    )
    UPDATE lot_records l
    SET article=m.article, updated_at=NOW()
    FROM maestros m
    WHERE l.code=m.code AND l.article IS DISTINCT FROM m.article
    RETURNING l.lot_pk
  `, [json]);

  // Las listas de reposición son registros activos de la app, por eso también
  // deben mostrar el nombre maestro vigente sin alterar cantidades ni estado.
  const reposicion = await cliente.query(`
    WITH maestros AS (
      SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(code TEXT, article TEXT)
    )
    UPDATE replenishment_list_entries r
    SET article=m.article, updated_at=NOW()
    FROM maestros m
    WHERE r.code=m.code AND r.article IS DISTINCT FROM m.article
    RETURNING r.entry_pk
  `, [json]);

  return {
    inventario: inventario.rowCount || 0,
    vencimientos: vencimientos.rowCount || 0,
    reposicion: reposicion.rowCount || 0,
    lotes: lotes.rowCount || 0,
  };
}

async function ejecutarImportacionProductos(items, aplicarCambios = true) {
  // El archivo importado pasa a ser la fuente completa del catálogo.
  // El reemplazo registra altas y cambios de precio pendientes de etiquetar.
  const catalogo = [];
  const codigosVistos = new Set();
  let duplicadosArchivo = 0;

  for (const item of items) {
    const producto = normalizarProductoImportado(item);
    if (!producto) continue;

    // Se conserva exactamente el código normalizado del archivo. Solo se
    // eliminan duplicados exactos dentro del mismo archivo, conservando la
    // última aparición.
    const clave = producto.codigo;
    if (codigosVistos.has(clave)) {
      duplicadosArchivo++;
      const indice = catalogo.findIndex((actual) => actual.codigo === clave);
      if (indice >= 0) catalogo[indice] = producto;
      continue;
    }
    codigosVistos.add(clave);
    catalogo.push(producto);
  }

  if (!catalogo.length)
    throw new Error(
      "No se encontraron productos válidos para reemplazar el catálogo",
    );

  let resumenSincronizacion = null;

  if (aplicarCambios) {
    // Los esquemas se crean fuera de la transacción de datos. El reemplazo
    // del catálogo y la sincronización de rubros se confirman juntos: si una
    // parte falla, PostgreSQL revierte ambas.
    await asegurarInventarioProductosPostgres();
    await asegurarEsquemaCatalogoPublico();
    await asegurarEsquemaVencimientos();
    await asegurarEsquemaListasReposicion();
    await asegurarEsquemaLotes();
    await asegurarEsquemaProductosProvisionales();
    const sincronizacion = await conTransaccionInventarioProductos(async (cliente) => {
      await reemplazarCatalogoDb(catalogo, cliente);
      const rubros = await sincronizarRubrosImportadosCatalogoDb(catalogo, cliente);
      const stockCatalogo = await sincronizarVisibilidadStockCatalogoDb(catalogo, cliente);
      await cliente.query("UPDATE catalog_import_settings SET updated_at=NOW() WHERE id=1");
      const dependencias = await sincronizarProductosMaestrosEnTodaLaApp(catalogo, cliente);
      const provisionalesConciliados = await conciliarProductosProvisionalesDb(catalogo, cliente);
      return { rubros, stockCatalogo, dependencias, provisionalesConciliados };
    });
    // Productos afecta tanto el catálogo maestro como los nombres visibles del
    // Inventario. Invalidamos ambos cachés en el mismo instante de la importación.
    invalidarCache("productosMaestros", "productos");
    resumenSincronizacion = sincronizacion;
  }

  const rubros = new Set(catalogo.map((p) => p.rubro).filter(Boolean));
  const productosSinRubro = catalogo.filter((p) => !p.rubro).length;
  return {
    procesados: catalogo.length,
    totalCatalogo: catalogo.length,
    duplicadosArchivo,
    rubrosDetectados: rubros.size,
    productosSinRubro,
    reemplazoCompleto: true,
    sincronizacion: aplicarCambios
      ? {
          inventario: Number(resumenSincronizacion?.dependencias?.inventario) || 0,
          vencimientos: Number(resumenSincronizacion?.dependencias?.vencimientos) || 0,
          reposicion: Number(resumenSincronizacion?.dependencias?.reposicion) || 0,
          lotes: Number(resumenSincronizacion?.dependencias?.lotes) || 0,
          provisionalesConciliados: Number(resumenSincronizacion?.provisionalesConciliados) || 0,
          productosAsignadosRubro: Number(resumenSincronizacion?.rubros?.productosAsignados) || 0,
          productosSinRubro: Number(resumenSincronizacion?.rubros?.productosSinRubro) || 0,
          productosActivos: Number(resumenSincronizacion?.stockCatalogo?.activos) || 0,
          productosDesactivados: Number(resumenSincronizacion?.stockCatalogo?.desactivados) || 0,
        }
      : null,
  };
}

app.post(
  "/admin/importar-productos",
  requerirAdministrador,
  async (req, res) => {
    try {
      const entrada = Array.isArray(req.body?.productos)
        ? req.body.productos
        : [];
      if (!entrada.length)
        return res.status(400).json({
          ok: false,
          mensaje: "El archivo no contiene productos válidos",
        });
      if (entrada.length > IMPORTACION_MAX_FILAS)
        return res.status(400).json({
          ok: false,
          mensaje: `El archivo supera el máximo de ${IMPORTACION_MAX_FILAS} productos`,
        });
      const items = entrada.map(normalizarProductoImportado).filter(Boolean);
      if (!items.length)
        return res.status(400).json({
          ok: false,
          mensaje: "No se encontraron códigos y artículos válidos",
        });
      const confirmar = req.body?.confirmar === true;
      if (!confirmar) {
        const resumen = await ejecutarImportacionProductos(items, false);
        return res.json({
          ok: true,
          mensaje: "Vista previa del reemplazo calculada",
          vistaPrevia: true,
          resumen,
        });
      }
      const tarea = importacionProductosEnCurso
        .catch(() => {})
        .then(() => ejecutarImportacionProductos(items, true));
      importacionProductosEnCurso = tarea.catch(() => {});
      const resumen = await tarea;
      await registrarHistorialAdministracion(req, "Importó catálogo", "Catálogo", "Productos", `${resumen.procesados || 0} productos procesados`);
      res.json({
        ok: true,
        mensaje: "Catálogo reemplazado correctamente",
        resumen,
      });
    } catch (error) {
      console.error("Error importando productos:", error);
      res.status(500).json({
        ok: false,
        mensaje: error.message || "No se pudo importar el archivo",
      });
    }
  },
);

app.get("/productos", requerirAlgunModulo("inventario"), async (req, res) => {
  try {
    const productos = await obtenerProductos();
    res.json({ ok: true, total: productos.length, productos });
  } catch (error) {
    console.error("Error en /productos:", error);
    res.status(500).json({
      ok: false,
      mensaje: error.message || "Error al obtener productos",
    });
  }
});

app.get("/producto/:codigo", requerirAlgunModulo("inventario"), async (req, res) => {
  try {
    const producto = await buscarProductoPorCodigo(req.params.codigo);

    if (!producto) {
      return res
        .status(404)
        .json({ ok: false, mensaje: "Producto no encontrado" });
    }

    res.json({ ok: true, producto });
  } catch (error) {
    console.error("Error en /producto/:codigo:", error);
    res.status(500).json({
      ok: false,
      mensaje: error.message || "Error al obtener producto",
    });
  }
});

app.get("/productos-maestro", requerirAlgunModulo("inventario", "vencimientos", "lotes", "precios", "anotar", "etiquetas"), async (req, res) => {
  try {
    const productos = await obtenerProductosMaestros();
    const etag = `"${crypto.createHash("sha1").update(JSON.stringify(productos)).digest("hex")}"`;
    res.set("ETag", etag);
    res.set("Cache-Control", "private, max-age=0, must-revalidate");
    if (req.headers["if-none-match"] === etag) return res.status(304).end();
    res.json({ ok: true, total: productos.length, productos });
  } catch (error) {
    console.error("Error en /productos-maestro:", error);
    res.status(500).json({
      ok: false,
      mensaje: error.message || "Error al obtener productos maestros",
    });
  }
});

app.get("/producto-maestro/:codigo", requerirAlgunModulo("inventario", "vencimientos", "lotes", "precios", "anotar", "etiquetas"), async (req, res) => {
  try {
    const producto = await buscarProductoMaestroPorCodigo(req.params.codigo);
    if (!producto) {
      return res
        .status(404)
        .json({ ok: false, mensaje: "Producto no encontrado en Productos" });
    }
    res.json({ ok: true, producto });
  } catch (error) {
    console.error("Error en /producto-maestro/:codigo:", error);
    res.status(500).json({
      ok: false,
      mensaje: error.message || "Error al obtener producto maestro",
    });
  }
});


app.post("/guardar", requerirAlgunModulo("inventario"), async (req, res) => {
  try {
    const { codigo, articulo, ubicacion, cantidad } = req.body;
    const codigoBuscado = normalizarCodigo(codigo);
    const cantidadNumerica = enteroPositivo(cantidad);

    if (!codigoBuscado) {
      return res.status(400).json({ ok: false, mensaje: "Falta el código" });
    }

    if (!["salon", "deposito"].includes(ubicacion)) {
      return res.status(400).json({ ok: false, mensaje: "Ubicación inválida" });
    }

    if (cantidadNumerica === null) {
      return res.status(400).json({
        ok: false,
        mensaje: "La cantidad debe ser un número entero mayor a 0",
      });
    }

    let articuloNuevo = normalizarTexto(articulo);
    if (!articuloNuevo) {
      const maestro = await buscarProductoMaestroPorCodigo(codigoBuscado);
      articuloNuevo = normalizarTexto(maestro?.articulo);
    }

    const productoActualizado = await ejecutarEnCola(
      codigoBuscado,
      () => sumarInventarioDb(
        codigoBuscado,
        ubicacion,
        cantidadNumerica,
        articuloNuevo,
      ),
    );

    if (!productoActualizado) {
      return res.status(404).json({
        ok: false,
        mensaje: "Producto no encontrado en el catálogo",
      });
    }

    invalidarCache("productos");
    dispararSincronizacionInventarioSheets(100);
    res.json({
      ok: true,
      mensaje: "Producto guardado",
      producto: productoActualizado,
      inventarioSheets: {
        configurado: INVENTORY_SHEETS_CONFIGURED,
        sincronizacion: INVENTORY_SHEETS_CONFIGURED ? "en_segundo_plano" : "no_configurada",
      },
    });
  } catch (error) {
    console.error("Error en /guardar:", error);
    res.status(error.statusCode || 500).json({
      ok: false,
      mensaje: error.message || "Error al guardar producto",
    });
  }
});

app.post("/corregir", requerirAlgunModulo("inventario"), async (req, res) => {
  try {
    const { codigo, salon, deposito } = req.body;
    const codigoBuscado = normalizarCodigo(codigo);

    if (!codigoBuscado) {
      return res.status(400).json({ ok: false, mensaje: "Falta el código" });
    }

    const salonValidado = enteroNoNegativo(salon);
    const depositoValidado = enteroNoNegativo(deposito);
    if (salonValidado === null || depositoValidado === null) {
      return res.status(400).json({
        ok: false,
        mensaje:
          "Salón y depósito deben ser números enteros iguales o mayores a 0",
      });
    }

    const productoActualizado = await ejecutarEnCola(
      codigoBuscado,
      () => corregirInventarioDb(codigoBuscado, salonValidado, depositoValidado),
    );

    if (!productoActualizado) {
      return res.status(404).json({ ok: false, mensaje: "Producto no encontrado" });
    }

    invalidarCache("productos");
    dispararSincronizacionInventarioSheets(100);
    res.json({
      ok: true,
      mensaje: "Producto corregido",
      producto: productoActualizado,
      inventarioSheets: {
        configurado: INVENTORY_SHEETS_CONFIGURED,
        sincronizacion: INVENTORY_SHEETS_CONFIGURED ? "en_segundo_plano" : "no_configurada",
      },
    });
  } catch (error) {
    console.error("Error en /corregir:", error);
    res.status(error.statusCode || 500).json({
      ok: false,
      mensaje: error.message || "Error al corregir producto",
    });
  }
});


function fechaIsoHoy() {
  return fechaArgentina();
}

function generarIdVencimiento() {
  const marca = fechaHoraArgentinaIso()
    .replace(/[-:T+]/g, "")
    .slice(0, 14);
  return `V${marca}${Math.floor(Math.random() * 1000)
    .toString()
    .padStart(3, "0")}`;
}

function calcularEstadoVencimiento(fechaVencimiento) {
  if (!fechaVencimiento) return "Sin fecha";
  const hoy = new Date(fechaIsoHoy() + "T00:00:00");
  const vence = new Date(String(fechaVencimiento) + "T00:00:00");
  if (Number.isNaN(vence.getTime())) return "Sin fecha";
  const dias = Math.ceil((vence - hoy) / 86400000);
  if (dias <= 0) return "Vencido";
  if (dias <= 7) return "En 7 días";
  if (dias <= 15) return "En 15 días";
  if (dias <= 30) return "En 30 días";
  return "Vigente";
}

function normalizarOfertaVencimiento(valor) {
  const texto = normalizarTexto(valor).toLowerCase();
  return ["si", "sí", "true", "1", "oferta", "activo", "activa"].includes(texto)
    ? "Sí"
    : "No";
}

function normalizarRubroVencimiento(valor) {
  const texto = normalizarTexto(valor)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (texto === "almacen") return "Almacén";
  if (texto === "bebida" || texto === "bebidas") return "Bebida";
  if (texto === "fiambreria") return "Fiambrería";
  if (texto === "lacteo" || texto === "lacteos") return "Lácteos";
  return "Sin clasificar";
}

function stockVencimientoDesdeBody(body = {}, actual = null) {
  const salonDirecto = enteroNoNegativo(body.salon);
  const depositoDirecto = enteroNoNegativo(body.deposito);

  if (salonDirecto !== null || depositoDirecto !== null) {
    const salon = salonDirecto === null ? Math.max(0, Number(actual?.salon) || 0) : salonDirecto;
    const deposito = depositoDirecto === null ? Math.max(0, Number(actual?.deposito) || 0) : depositoDirecto;
    return { salon, deposito, cantidad: salon + deposito };
  }

  // Compatibilidad con clientes anteriores que enviaban solamente `cantidad`.
  // Se conserva ese total como stock de salón para no perder información.
  const cantidadDirecta = enteroNoNegativo(body.cantidad);
  if (cantidadDirecta !== null) {
    return { salon: cantidadDirecta, deposito: 0, cantidad: cantidadDirecta };
  }

  if (actual) {
    const salon = Math.max(0, Number(actual.salon) || 0);
    const deposito = Math.max(0, Number(actual.deposito) || 0);
    return { salon, deposito, cantidad: salon + deposito };
  }
  return null;
}


const MIGRACION_VENCIMIENTOS = "2026-08-28-vencimientos-v1";
async function asegurarVencimientosPostgres() {
  await asegurarEsquemaUsuariosSectores();
  await asegurarEsquemaVencimientos();
  await exigirMigracionPostgres(MIGRACION_VENCIMIENTOS, "Vencimientos");
}

async function obtenerVencimientos() {
  await asegurarVencimientosPostgres();
  return leerConCache("vencimientos", CACHE_TTL.vencimientos, async () => {
    const filas = await listarVencimientosDb();
    return filas.map((item) => ({
      ...item,
      estado: calcularEstadoVencimiento(item.vencimiento),
    }));
  });
}

let procesandoNotificaciones = false;
const clavesNotificacionEnProceso = new Set();

async function obtenerSuscripcionesPush() {
  await asegurarAuxiliaresPostgres();
  return leerConCache("suscripcionesPush", CACHE_TTL.suscripcionesPush, async () => listarSuscripcionesPushDb());
}

async function guardarSuscripcionPush(req) {
  await asegurarAuxiliaresPostgres();
  const endpoint = normalizarTexto(req.body?.subscription?.endpoint);
  const p256dh = normalizarTexto(req.body?.subscription?.keys?.p256dh);
  const authKey = normalizarTexto(req.body?.subscription?.keys?.auth);
  if (!endpoint || !p256dh || !authKey) throw new Error("Suscripción push incompleta");
  await guardarSuscripcionPushDb({
    endpoint, p256dh, auth: authKey, usuario: req.usuario.usuario,
    nombre: req.usuario.nombre, actualizado: fechaHoraArgentinaIso(),
  });
  invalidarCache("suscripcionesPush");
}

// v12.3.1.5// v12.3.1.5 — Cola global para escrituras de notificaciones en Google Sheets.
const idsCentroNotificacionPendientes = new Set();

function esErrorCuotaSheets(error) {
  return (
    Number(error?.code || error?.status || error?.response?.status) === 429 ||
    String(error?.message || "")
      .toLowerCase()
      .includes("quota exceeded") ||
    String(error?.message || "")
      .toLowerCase()
      .includes("rate limit")
  );
}

async function clavesNotificacionesEnviadas() {
  await asegurarAuxiliaresPostgres();
  const claves = await leerConCache(
    "clavesNotificaciones",
    CACHE_TTL.clavesNotificaciones,
    async () => clavesNotificacionesDb(),
  );
  return new Set(claves);
}

async function registrarNotificacionEnviada(clave, tipo, registro, detalle) {
  await asegurarAuxiliaresPostgres();
  await registrarNotificacionEnviadaDb({
    clave, fecha: fechaHoraArgentinaIso(), tipo,
    id: registro.id, codigo: registro.codigo, vencimiento: registro.vencimiento, detalle,
  });
  const guardado = cacheLecturas.get("clavesNotificaciones");
  if (guardado?.valor instanceof Set) {
    const actualizado = new Set(guardado.valor); actualizado.add(clave);
    cacheLecturas.set("clavesNotificaciones", { fecha: Date.now(), valor: actualizado });
  } else invalidarCache("clavesNotificaciones");
}

async function registrarCentroNotificacion({
  usuario, tipo, titulo, mensaje, url = "./", clave = "",
}) {
  await asegurarAuxiliaresPostgres();
  const usuarioNorm = normalizarUsuario(usuario);
  if (!usuarioNorm) return;
  const claveNorm = normalizarTexto(clave || `${tipo}|${titulo}|${mensaje}`);
  const id = crypto.createHash("sha1").update(`${usuarioNorm}|${claveNorm}`).digest("hex").slice(0, 20);
  if (idsCentroNotificacionPendientes.has(id) || await existeCentroNotificacionDb(id)) return;
  idsCentroNotificacionPendientes.add(id);
  try {
    await registrarCentroNotificacionDb({
      id, usuario: usuarioNorm, tipo: normalizarTexto(tipo), titulo: normalizarTexto(titulo),
      mensaje: normalizarTexto(mensaje), url: normalizarTexto(url || "./"),
      fecha: fechaHoraArgentinaIso(), clave: claveNorm,
    });
  } finally { idsCentroNotificacionPendientes.delete(id); }
  invalidarCache("centroNotificaciones");
}

async function obtenerCentroNotificaciones(usuario) {
  await asegurarAuxiliaresPostgres();
  return listarCentroNotificacionesDb(normalizarUsuario(usuario), 10);
}

async function marcarCentroNotificacion(usuario, id = "", todas = false) {
  await asegurarAuxiliaresPostgres();
  const cantidad = await marcarCentroNotificacionDb(normalizarUsuario(usuario), id, todas);
  invalidarCache("centroNotificaciones");
  return cantidad;
}

async function desactivarSuscripcionPush(endpoint) {
  await asegurarAuxiliaresPostgres();
  if (!endpoint) return;
  await desactivarSuscripcionPushDb(endpoint).catch(() => {});
  invalidarCache("suscripcionesPush");
}

const PREFERENCIAS_NOTIFICACIONES_DEFECTO = Object.freeze({
  vencimientos: true,
  vencimientosAlmacen: true,
  vencimientosBebidas: true,
  vencimientosFiambreria: true,
  vencimientosLacteos: true,
  tareas: true,
  bano: true,
});

function normalizarPreferenciasNotificaciones(valor = {}) {
  return {
    vencimientos: valor?.vencimientos !== false,
    vencimientosAlmacen: valor?.vencimientosAlmacen !== false,
    vencimientosBebidas: valor?.vencimientosBebidas !== false,
    vencimientosFiambreria: valor?.vencimientosFiambreria !== false,
    vencimientosLacteos: valor?.vencimientosLacteos !== false,
    tareas: valor?.tareas !== false,
    bano: valor?.bano !== false,
  };
}

async function preferenciasNotificacionesUsuario(usuarioClave) {
  await asegurarAuxiliaresPostgres();
  const guardadas = await obtenerPreferenciasNotificacionesDb(usuarioClave);
  return normalizarPreferenciasNotificaciones(
    guardadas || PREFERENCIAS_NOTIFICACIONES_DEFECTO,
  );
}

async function contextoDestinatariosNotificaciones() {
  await asegurarAuxiliaresPostgres();
  const [suscripciones, usuarios, preferencias] = await Promise.all([
    obtenerSuscripcionesPush(),
    obtenerUsuarios(),
    listarPreferenciasNotificacionesDb(),
  ]);
  const preferenciasPorUsuario = new Map(
    preferencias.map((p) => [normalizarUsuario(p.usuario), normalizarPreferenciasNotificaciones(p)]),
  );
  return { suscripciones, usuarios, preferenciasPorUsuario };
}

function categoriaNotificacionesActiva(contexto, usuarioClave, categoria) {
  const clave = normalizarUsuario(usuarioClave);
  const prefs = contexto.preferenciasPorUsuario.get(clave) || PREFERENCIAS_NOTIFICACIONES_DEFECTO;
  return prefs?.[categoria] !== false;
}


function clavePreferenciaRubroVencimiento(rubro) {
  const normalizado = normalizarRubroVencimiento(rubro);
  if (normalizado === "Almacén") return "vencimientosAlmacen";
  if (normalizado === "Bebida") return "vencimientosBebidas";
  if (normalizado === "Fiambrería") return "vencimientosFiambreria";
  if (normalizado === "Lácteos") return "vencimientosLacteos";
  return "";
}

function rubroVencimientosActivo(contexto, usuarioClave, rubro) {
  if (!categoriaNotificacionesActiva(contexto, usuarioClave, "vencimientos")) return false;
  const claveRubro = clavePreferenciaRubroVencimiento(rubro);
  if (!claveRubro) return false;
  const clave = normalizarUsuario(usuarioClave);
  const prefs = contexto.preferenciasPorUsuario.get(clave) || PREFERENCIAS_NOTIFICACIONES_DEFECTO;
  return prefs?.[claveRubro] !== false;
}

function usuariosCategoriaNotificaciones(contexto, categoria, modulo = "") {
  return contexto.usuarios.filter((usuario) => {
    if (!usuario?.activo) return false;
    if (modulo && usuario.permisos?.[modulo] !== true) return false;
    return categoriaNotificacionesActiva(contexto, usuario.usuario, categoria);
  });
}

function suscripcionesCategoriaNotificaciones(
  contexto,
  categoria,
  modulo = "",
  usuariosPermitidos = null,
) {
  const permitidos = usuariosPermitidos
    ? new Set(usuariosPermitidos.map((u) => normalizarUsuario(u.usuario)))
    : new Set(
        usuariosCategoriaNotificaciones(contexto, categoria, modulo).map((u) =>
          normalizarUsuario(u.usuario),
        ),
      );
  return contexto.suscripciones.filter(
    (s) => s.activo && permitidos.has(normalizarUsuario(s.usuario)),
  );
}

const PUSH_ESTADOS_REINTENTABLES = new Set([429, 500, 502, 503, 504]);
const PUSH_ESTADOS_INVALIDOS = new Set([400, 401, 403, 404, 410]);

function esperar(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function hostEndpointPush(endpoint) {
  try { return new URL(endpoint).host; } catch { return "endpoint-invalido"; }
}

const PUSH_RECEIPT_SECRET = crypto
  .createHash("sha256")
  .update(`${VAPID_PRIVATE_KEY || "sin-vapid"}|autoservicio-push-receipt-v1`)
  .digest();
const PUSH_DIAGNOSTIC_BASE_URL = String(
  process.env.RENDER_EXTERNAL_URL || "https://inventario-victor-api.onrender.com",
).replace(/\/$/, "");

function crearTokenConfirmacionPush(contexto = "push") {
  const contenido = Buffer.from(
    JSON.stringify({
      v: 1,
      ts: Date.now(),
      nonce: crypto.randomBytes(10).toString("hex"),
      contexto: normalizarTexto(contexto).slice(0, 80) || "push",
    }),
  ).toString("base64url");
  const firma = crypto
    .createHmac("sha256", PUSH_RECEIPT_SECRET)
    .update(contenido)
    .digest("base64url");
  return `${contenido}.${firma}`;
}

function verificarTokenConfirmacionPush(token) {
  try {
    const [contenido, firma] = String(token || "").split(".");
    if (!contenido || !firma) return null;
    const esperada = crypto
      .createHmac("sha256", PUSH_RECEIPT_SECRET)
      .update(contenido)
      .digest("base64url");
    const a = Buffer.from(firma);
    const b = Buffer.from(esperada);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const data = JSON.parse(Buffer.from(contenido, "base64url").toString("utf8"));
    if (data?.v !== 1 || !Number.isFinite(Number(data?.ts))) return null;
    if (Math.abs(Date.now() - Number(data.ts)) > 2 * 24 * 60 * 60 * 1000) return null;
    return data;
  } catch {
    return null;
  }
}

function payloadConConfirmacionPush(payload) {
  const contexto = normalizarTexto(payload?.contexto || payload?.tag || payload?.title || "push");
  return {
    ...payload,
    pushReceipt: {
      token: crearTokenConfirmacionPush(contexto),
      url: `${PUSH_DIAGNOSTIC_BASE_URL}/notificaciones/confirmacion-sw`,
    },
  };
}

async function enviarPushConReintentos(s, payload) {
  const subscription = {
    endpoint: s.endpoint,
    keys: { p256dh: s.p256dh, auth: s.auth },
  };
  const payloadEntrega = payloadConConfirmacionPush(payload);
  const esperas = [0, 400, 1200];
  let ultimoError = null;

  for (let intento = 0; intento < esperas.length; intento += 1) {
    if (esperas[intento]) await esperar(esperas[intento]);
    try {
      await webpush.sendNotification(subscription, JSON.stringify(payloadEntrega), { TTL: 86400 });
      return { ok: true, intentos: intento + 1 };
    } catch (error) {
      ultimoError = error;
      const status = Number(error?.statusCode || 0);
      if (!PUSH_ESTADOS_REINTENTABLES.has(status) || intento === esperas.length - 1) break;
    }
  }

  const status = Number(ultimoError?.statusCode || 0);
  if (PUSH_ESTADOS_INVALIDOS.has(status)) await desactivarSuscripcionPush(s.endpoint);
  console.error("Error enviando notificación push:", {
    status: status || "sin-status",
    proveedor: hostEndpointPush(s.endpoint),
    cuerpo: String(ultimoError?.body || ultimoError?.message || "").slice(0, 300),
  });
  return { ok: false, status, permanente: PUSH_ESTADOS_INVALIDOS.has(status) };
}

async function enviarPushASuscripciones(suscripciones, payload) {
  if (!PUSH_CONFIGURED)
    return { enviados: 0, fallidos: 0, configurado: false, destinatarios: 0 };

  const lista = suscripciones || [];
  const resultados = await Promise.all(lista.map((s) => enviarPushConReintentos(s, payload)));
  const enviados = resultados.filter((r) => r.ok).length;
  return {
    enviados,
    fallidos: resultados.length - enviados,
    configurado: true,
    destinatarios: lista.length,
  };
}

function suscripcionesUsuario(contexto, usuarioClave) {
  const clave = normalizarUsuario(usuarioClave);
  return contexto.suscripciones.filter(
    (s) => s.activo && normalizarUsuario(s.usuario) === clave,
  );
}

function estadoEntregaPush(resultado) {
  if (!resultado?.configurado) return "no_configurado";
  if (Number(resultado?.enviados || 0) > 0) return "entregado";
  if (Number(resultado?.destinatarios || 0) < 1) return "sin_suscripcion";
  return "fallido";
}

function entregaPushRequiereReintento(resultado) {
  return estadoEntregaPush(resultado) === "fallido";
}

function entregaPushPuedeMarcarEnviada(resultado) {
  return estadoEntregaPush(resultado) === "entregado";
}

function registrarDiagnosticoEntregaPush(contexto, resultado) {
  const estado = estadoEntregaPush(resultado);
  // Un usuario sin dispositivo suscripto es un estado normal, no un error.
  // Se contabiliza en los resúmenes de cada proceso para no inundar Render.
  if (["entregado", "sin_suscripcion"].includes(estado)) return;
  console.warn("[PUSH] Entrega no confirmada", {
    contexto: normalizarTexto(contexto) || "sin-contexto",
    estado,
    destinatarios: Number(resultado?.destinatarios || 0),
    enviados: Number(resultado?.enviados || 0),
    fallidos: Number(resultado?.fallidos || 0),
    configurado: Boolean(resultado?.configurado),
  });
}

async function enviarPushAUsuario(contexto, usuarioClave, payload) {
  return enviarPushASuscripciones(suscripcionesUsuario(contexto, usuarioClave), payload);
}

function resolverUsuarioPorResponsable(usuarios, responsable) {
  const clave = normalizarUsuario(responsable);
  if (!clave) return null;
  return (
    usuarios.find((u) => normalizarUsuario(u.usuario) === clave) ||
    usuarios.find((u) => normalizarUsuario(u.nombre) === clave) ||
    null
  );
}

function etiquetaTurnoTarea(turno) {
  return turno === "tarde" ? "turno tarde" : "turno mañana";
}

async function procesarNotificacionesTareasPendientes(turno) {
  if (!PUSH_CONFIGURED || !["manana", "tarde"].includes(turno))
    return { enviados: 0 };

  const fecha = fechaArgentina();
  const [tareas, contexto, enviadas] = await Promise.all([
    obtenerTareasServidor(),
    contextoDestinatariosNotificaciones(),
    clavesNotificacionesEnviadas(),
  ]);
  const grupos = new Map();

  for (const tarea of tareas) {
    const asignacion = tarea?.asignaciones?.[fecha]?.[turno];
    if (!asignacion) continue;
    if (normalizarTexto(asignacion.estado).toLowerCase() === "completada") continue;

    for (const responsable of asignacion.responsables || []) {
      const usuario = resolverUsuarioPorResponsable(contexto.usuarios, responsable);
      if (!usuario || !usuario.activo || usuario.permisos?.tareas !== true) continue;
      if (!categoriaNotificacionesActiva(contexto, usuario.usuario, "tareas")) continue;

      const claveUsuario = normalizarUsuario(usuario.usuario);
      const grupo = grupos.get(claveUsuario) || { usuario, tareas: [] };
      grupo.tareas.push({ id: tarea.id, nombre: tarea.nombre, sector: tarea.sector });
      grupos.set(claveUsuario, grupo);
    }
  }

  let enviados = 0;
  let retryNeeded = false;
  for (const grupo of grupos.values()) {
    const clave = `tareas-pendientes|${fecha}|${turno}|${normalizarUsuario(grupo.usuario.usuario)}`;
    if (enviadas.has(clave)) continue;
    const cantidad = grupo.tareas.length;
    const payload = {
      title: "Tareas pendientes",
      body:
        cantidad === 1
          ? `Tenés 1 tarea pendiente para el ${etiquetaTurnoTarea(turno)}.`
          : `Tenés ${cantidad} tareas pendientes para el ${etiquetaTurnoTarea(turno)}.`,
      tag: clave,
      data: { url: `./?modulo=tareas&fecha=${encodeURIComponent(fecha)}` },
    };

    await registrarCentroNotificacion({
      usuario: grupo.usuario.usuario,
      tipo: "tarea",
      titulo: payload.title,
      mensaje: payload.body,
      url: payload.data.url,
      clave,
    });
    const suscripciones = contexto.suscripciones.filter(
      (s) => s.activo && normalizarUsuario(s.usuario) === normalizarUsuario(grupo.usuario.usuario),
    );
    const resultado = await enviarPushASuscripciones(suscripciones, payload);
    enviados += resultado.enviados || 0;
    if (entregaPushRequiereReintento(resultado)) {
      registrarDiagnosticoEntregaPush(`tareas-pendientes-${turno}`, resultado);
      retryNeeded = true;
      continue;
    }
    if (!entregaPushPuedeMarcarEnviada(resultado)) {
      registrarDiagnosticoEntregaPush(`tareas-pendientes-${turno}`, resultado);
      continue;
    }
    await registrarNotificacionEnviada(
      clave,
      `tareas-pendientes-${turno}`,
      { id: grupo.usuario.usuario, codigo: turno, vencimiento: fecha },
      payload.body,
    );
    enviadas.add(clave);
  }
  return { enviados, usuarios: grupos.size, retryNeeded };
}

async function notificarSupervisorTareaCompletada({
  tarea,
  fecha,
  turno,
  asignacion,
  completadaPor,
}) {
  const [sectores, contexto, enviadas] = await Promise.all([
    obtenerSectores(),
    contextoDestinatariosNotificaciones(),
    clavesNotificacionesEnviadas(),
  ]);
  const sector = sectores.find((s) =>
    [normalizarTexto(s.id), normalizarTexto(s.nombre)].includes(
      normalizarTexto(tarea.sector),
    ),
  );
  if (!sector?.supervisor) return;
  const supervisor = contexto.usuarios.find(
    (u) => normalizarUsuario(u.usuario) === normalizarUsuario(sector.supervisor),
  );
  if (!supervisor || !supervisor.activo || supervisor.permisos?.tareas !== true) return;
  if (!categoriaNotificacionesActiva(contexto, supervisor.usuario, "tareas")) return;

  const clave = `tarea-completada|${tarea.id}|${fecha}|${turno}`;
  if (enviadas.has(clave)) return;
  const quien = normalizarTexto(
    asignacion?.completadaPor ||
      completadaPor?.nombre ||
      completadaPor?.usuario ||
      "Un usuario",
  );
  const payload = {
    title: "Tarea completada",
    body: `${quien} completó “${tarea.nombre}” en ${sector.nombre}`,
    tag: clave,
    data: {
      url: `./?modulo=tareas&fecha=${encodeURIComponent(fecha)}&sector=${encodeURIComponent(sector.id)}`,
    },
  };
  await registrarCentroNotificacion({
    usuario: supervisor.usuario,
    tipo: "tarea",
    titulo: payload.title,
    mensaje: payload.body,
    url: payload.data.url,
    clave,
  });
  const suscripciones = contexto.suscripciones.filter(
    (s) => s.activo && normalizarUsuario(s.usuario) === normalizarUsuario(supervisor.usuario),
  );
  const resultado = await enviarPushASuscripciones(suscripciones, payload);
  if (entregaPushRequiereReintento(resultado)) {
    registrarDiagnosticoEntregaPush("tarea-completada", resultado);
    return { ...resultado, retryNeeded: true };
  }
  if (!entregaPushPuedeMarcarEnviada(resultado)) {
    registrarDiagnosticoEntregaPush("tarea-completada", resultado);
    return { ...resultado, retryNeeded: false };
  }
  await registrarNotificacionEnviada(
    clave,
    "tarea-completada",
    { id: tarea.id, codigo: supervisor.usuario, vencimiento: fecha },
    payload.body,
  );
}

function diasEntreFechasIso(fechaA, fechaB) {
  const parsear = (valor) => {
    const m = normalizarTexto(valor).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  };
  const a = parsear(fechaA),
    b = parsear(fechaB);
  return Number.isFinite(a) && Number.isFinite(b)
    ? Math.floor((b - a) / 86400000)
    : null;
}

function responsableBanoParaFecha(config, fechaIso) {
  const participantes = Array.isArray(config?.participantes)
    ? config.participantes.map(normalizarTexto).filter(Boolean)
    : [];
  const fechaAncla = normalizarTexto(config?.fechaAncla);
  if (!participantes.length || !fechaAncla) return "";
  const dias = diasEntreFechasIso(fechaAncla, fechaIso);
  if (dias === null || ((dias % 2) + 2) % 2 !== 0) return "";
  const turno = Math.floor(dias / 2);
  const indice = ((turno % participantes.length) + participantes.length) % participantes.length;
  return participantes[indice] || "";
}

async function resolverUsuarioResponsableBano(valor) {
  const clave = normalizarUsuario(valor);
  if (!clave) return null;
  const usuarios = await obtenerUsuarios();
  return (
    usuarios.find((u) => u.usuario === clave) ||
    usuarios.find((u) => normalizarUsuario(u.nombre) === clave) ||
    null
  );
}

function limpiezaBanoConfirmada(config, fechaIso) {
  return (Array.isArray(config?.historial) ? config.historial : []).some(
    (item) =>
      normalizarTexto(item?.fecha) === fechaIso &&
      Boolean(normalizarTexto(item?.usuario)),
  );
}

function claveNotificacionBano(fechaIso, tipo) {
  return ["bano", fechaIso, tipo].join("|");
}

async function procesarNotificacionBano(tipo) {
  if (!PUSH_CONFIGURED || !["08", "18"].includes(tipo)) return { enviados: 0, retryNeeded: false };
  const fecha = fechaArgentina();
  const [config, contexto, enviadas] = await Promise.all([
    leerBanoServidor(),
    contextoDestinatariosNotificaciones(),
    clavesNotificacionesEnviadas(),
  ]);
  const participante = responsableBanoParaFecha(config, fecha);
  if (!participante) return { enviados: 0, descanso: true, retryNeeded: false };
  if (tipo === "18" && limpiezaBanoConfirmada(config, fecha))
    return { enviados: 0, confirmada: true, retryNeeded: false };

  const responsable = await resolverUsuarioResponsableBano(participante);
  const nombreResponsable = normalizarTexto(responsable?.nombre || participante);
  const claveBase = claveNotificacionBano(fecha, tipo);
  const payload = tipo === "08"
    ? {
        title: "Limpieza de baño",
        body: `Hoy le toca limpiar el baño a ${nombreResponsable}.`,
        tag: `bano-${fecha}-08`,
        data: { url: `./?modulo=tareas&vista=bano&fecha=${encodeURIComponent(fecha)}` },
      }
    : {
        title: "Limpieza de baño pendiente",
        body: `La limpieza todavía no fue marcada como completada. Hoy le toca a ${nombreResponsable}.`,
        tag: `bano-${fecha}-18`,
        data: { url: `./?modulo=tareas&vista=bano&fecha=${encodeURIComponent(fecha)}` },
      };

  const usuarios = usuariosCategoriaNotificaciones(contexto, "bano");
  let enviados = 0;
  let retryNeeded = false;
  for (const usuario of usuarios) {
    const claveUsuario = `${claveBase}|${normalizarUsuario(usuario.usuario)}`;
    if (enviadas.has(claveUsuario)) continue;
    await registrarCentroNotificacion({
      usuario: usuario.usuario,
      tipo: "bano",
      titulo: payload.title,
      mensaje: payload.body,
      url: payload.data.url,
      clave: claveUsuario,
    });
    const resultado = await enviarPushAUsuario(contexto, usuario.usuario, payload);
    enviados += resultado.enviados || 0;
    if (entregaPushRequiereReintento(resultado)) {
      registrarDiagnosticoEntregaPush(`bano-${tipo}`, resultado);
      retryNeeded = true;
      continue;
    }
    if (!entregaPushPuedeMarcarEnviada(resultado)) {
      registrarDiagnosticoEntregaPush(`bano-${tipo}`, resultado);
      continue;
    }
    await registrarNotificacionEnviada(
      claveUsuario,
      `bano-${tipo}`,
      { id: `bano-${fecha}`, codigo: normalizarUsuario(responsable?.usuario || participante), vencimiento: fecha },
      payload.body,
    );
    enviadas.add(claveUsuario);
  }
  return { enviados, usuarios: usuarios.length, retryNeeded };
}

async function destinatariosVencimientos(rubro = "") {
  const contexto = await contextoDestinatariosNotificaciones();
  const usuarios = usuariosCategoriaNotificaciones(contexto, "vencimientos").filter((usuario) =>
    rubro ? rubroVencimientosActivo(contexto, usuario.usuario, rubro) : true,
  );
  const suscripciones = suscripcionesCategoriaNotificaciones(
    contexto,
    "vencimientos",
    "",
    usuarios,
  );
  return { contexto, usuarios, suscripciones };
}

async function enviarPushVencimientos(payload, suscripciones = null) {
  if (!suscripciones) {
    const destinatarios = await destinatariosVencimientos();
    suscripciones = destinatarios.suscripciones;
  }
  return enviarPushASuscripciones(suscripciones, payload);
}

function claveNuevoVencimiento(registro) {
  return ["vencimiento-nuevo", normalizarTexto(registro.id)].join("|");
}

function claveProductoVencido(registro) {
  return [
    "vencimiento-vencido",
    normalizarTexto(registro.id),
    normalizarTexto(registro.vencimiento),
  ].join("|");
}

function fechaVencimientoVisible(fechaIso) {
  const m = normalizarTexto(fechaIso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : normalizarTexto(fechaIso);
}

function payloadNuevoVencimiento(registro) {
  const cantidad = numero(registro.cantidad);
  const unidades = `${cantidad} ${cantidad === 1 ? "unidad" : "unidades"}`;
  return {
    title: "Nuevo producto en vencimientos",
    body: `${registro.articulo} · Vence ${fechaVencimientoVisible(registro.vencimiento)} · ${unidades}`,
    tag: `venc-${registro.id}-nuevo`,
    data: { url: "./?modulo=vencimientos&vista=proximos" },
  };
}

function payloadProductoVencido(registro) {
  return {
    title: "Producto vencido",
    body: `${registro.articulo} · Venció ${fechaVencimientoVisible(registro.vencimiento)}`,
    tag: `venc-${registro.id}-vencido`,
    data: { url: "./?modulo=vencimientos&vista=vencidos" },
  };
}

async function notificarVencimientoAUsuarios(registro, payload, clave, tipo) {
  if (clavesNotificacionEnProceso.has(clave))
    return { enviados: 0, duplicada: true, retryNeeded: false };
  clavesNotificacionEnProceso.add(clave);
  try {
    const enviadas = await clavesNotificacionesEnviadas();
    const { contexto, usuarios } = await destinatariosVencimientos(registro.rubro);
    let enviados = 0;
    let retryNeeded = false;
    let usuariosProcesados = 0;
    let usuariosConSuscripcion = 0;
    let usuariosSinSuscripcion = 0;
    let suscripcionesActivas = 0;
    let fallidos = 0;
    let omitidosPorDedupe = 0;

    for (const usuario of usuarios) {
      const claveUsuario = `${clave}|${normalizarUsuario(usuario.usuario)}`;
      if (enviadas.has(claveUsuario)) {
        omitidosPorDedupe += 1;
        continue;
      }
      usuariosProcesados += 1;
      await registrarCentroNotificacion({
        usuario: usuario.usuario,
        tipo: "vencimientos",
        titulo: payload.title,
        mensaje: payload.body,
        url: payload.data.url,
        clave: claveUsuario,
      });
      const resultado = await enviarPushAUsuario(contexto, usuario.usuario, payload);
      const destinatarios = Number(resultado.destinatarios || 0);
      enviados += Number(resultado.enviados || 0);
      fallidos += Number(resultado.fallidos || 0);
      suscripcionesActivas += destinatarios;
      if (destinatarios > 0) usuariosConSuscripcion += 1;
      else usuariosSinSuscripcion += 1;
      if (entregaPushRequiereReintento(resultado)) {
        registrarDiagnosticoEntregaPush(tipo, resultado);
        retryNeeded = true;
        continue;
      }
      if (!entregaPushPuedeMarcarEnviada(resultado)) {
        registrarDiagnosticoEntregaPush(tipo, resultado);
        continue;
      }
      await registrarNotificacionEnviada(claveUsuario, tipo, registro, payload.body);
      enviadas.add(claveUsuario);
    }
    console.info("[PUSH][VENCIMIENTOS] Resumen", {
      contexto: tipo,
      usuariosCategoria: usuarios.length,
      usuariosProcesados,
      usuariosConSuscripcion,
      usuariosSinSuscripcion,
      suscripcionesActivas,
      enviados,
      fallidos,
      omitidosPorDedupe,
    });
    return { enviados, usuarios: usuarios.length, retryNeeded };
  } finally {
    clavesNotificacionEnProceso.delete(clave);
  }
}

async function enviarAlertaNuevoVencimiento(registro) {
  return notificarVencimientoAUsuarios(
    registro,
    payloadNuevoVencimiento(registro),
    claveNuevoVencimiento(registro),
    "vencimiento-nuevo",
  );
}

async function procesarProductosVencidos() {
  if (procesandoNotificaciones || !PUSH_CONFIGURED) return { enviados: 0 };
  procesandoNotificaciones = true;
  try {
    const [vencimientos, enviadas] = await Promise.all([
      obtenerVencimientos(),
      clavesNotificacionesEnviadas(),
    ]);
    let productos = 0;
    let enviados = 0;
    let retryNeeded = false;
    for (const registro of vencimientos) {
      const dias = diasDesdeHoyArgentina(registro.vencimiento);
      // Solo avisar el día del vencimiento (hora de Argentina).
      if (dias !== 0) continue;
      const clave = claveProductoVencido(registro);
      if (enviadas.has(clave)) continue;
      const resultado = await notificarVencimientoAUsuarios(
        registro,
        payloadProductoVencido(registro),
        clave,
        "vencimiento-vencido",
      );
      productos += 1;
      enviados += resultado.enviados || 0;
      if (resultado.retryNeeded) retryNeeded = true;
      enviadas.add(clave);
    }
    return { enviados, productos, retryNeeded };
  } catch (error) {
    console.error("Error procesando productos vencidos:", error);
    return { enviados: 0, error: true, retryNeeded: true };
  } finally {
    procesandoNotificaciones = false;
  }
}

// Confirmaciones compartidas del aviso de apertura, independientes del centro push.
let esquemaAvisoVencidos;
function asegurarAvisoVencidos() {
  if (!esquemaAvisoVencidos) esquemaAvisoVencidos = query(`CREATE TABLE IF NOT EXISTS aviso_vencidos_confirmaciones (
    usuario TEXT NOT NULL, clave TEXT NOT NULL, confirmado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (usuario, clave)
  )`).catch(error => { esquemaAvisoVencidos = null; throw error; });
  return esquemaAvisoVencidos;
}
app.get("/notificaciones/aviso-vencidos", requerirSesion, async (req, res) => {
  try {
    await asegurarAvisoVencidos();
    const resultado = await query("SELECT clave FROM aviso_vencidos_confirmaciones WHERE usuario = $1 AND confirmado_en >= NOW() - INTERVAL '3 days'", [normalizarUsuario(req.usuario.usuario)]);
    res.set("Cache-Control", "no-store");
    res.json({ ok: true, claves: resultado.rows.map(row => row.clave) });
  } catch (error) { res.status(500).json({ ok: false, mensaje: "No se pudo consultar el aviso" }); }
});
app.post("/notificaciones/aviso-vencidos", requerirSesion, async (req, res) => {
  try {
    const claves = req.body?.claves;
    if (!Array.isArray(claves) || !claves.length || claves.length > 5000 || claves.some(k => typeof k !== "string" || !k.length || k.length > 1000)) return res.status(400).json({ ok: false, mensaje: "Confirmación inválida" });
    await asegurarAvisoVencidos();
    await query(`INSERT INTO aviso_vencidos_confirmaciones (usuario, clave)
      SELECT $1, unnest($2::text[]) ON CONFLICT (usuario, clave) DO NOTHING`, [normalizarUsuario(req.usuario.usuario), claves]);
    res.json({ ok: true });
  } catch (error) { res.status(500).json({ ok: false, mensaje: "No se pudo guardar el aviso" }); }
});

app.get("/notificaciones/centro", requerirSesion, async (req, res) => {
  try {
    const notificaciones = await obtenerCentroNotificaciones(
      req.usuario.usuario,
    );
    res.set("Cache-Control", "private, max-age=15, stale-while-revalidate=30");
    res.json({
      ok: true,
      notificaciones,
      noLeidas: notificaciones.filter((n) => !n.leida).length,
    });
  } catch (error) {
    res.status(500).json({
      ok: false,
      mensaje: error.message || "No se pudieron cargar las notificaciones",
    });
  }
});

app.patch(
  "/notificaciones/centro/:id/leida",
  requerirSesion,
  async (req, res) => {
    try {
      await marcarCentroNotificacion(req.usuario.usuario, req.params.id, false);
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({
        ok: false,
        mensaje: error.message || "No se pudo actualizar la notificación",
      });
    }
  },
);

app.patch("/notificaciones/centro-leidas", requerirSesion, async (req, res) => {
  try {
    const actualizadas = await marcarCentroNotificacion(
      req.usuario.usuario,
      "",
      true,
    );
    res.json({ ok: true, actualizadas });
  } catch (error) {
    res.status(500).json({
      ok: false,
      mensaje: error.message || "No se pudieron actualizar las notificaciones",
    });
  }
});

// Solo administración puede consultar listas ajenas; nunca se permite editarlas por esta ruta.
app.get("/etiquetas/usuarios", requerirAdministrador, async (req, res) => {
  try {
    const usuarios = (await obtenerUsuarios()).filter(u => u.activo && u.usuario !== req.usuario.usuario)
      .map(u => ({ usuario: u.usuario, nombre: u.nombre || u.usuario }));
    res.json({ ok: true, usuarios });
  } catch (error) {
    res.status(500).json({ ok: false, mensaje: "No se pudieron consultar los usuarios" });
  }
});

app.get("/etiquetas/lista/usuario/:usuario", requerirAdministrador, async (req, res) => {
  try {
    const usuario = normalizarUsuario(req.params.usuario);
    const usuarios = await obtenerUsuarios();
    if (!usuario || !usuarios.some(u => u.usuario === usuario && u.activo))
      return res.status(404).json({ ok: false, mensaje: "Usuario no encontrado" });
    await asegurarAuxiliaresPostgres();
    const guardada = await obtenerListaEtiquetasDb(usuario);
    res.json({ ok: true, existe: Boolean(guardada), items: guardada?.items || [], actualizado: guardada?.actualizado || null });
  } catch (error) {
    console.error("Error al consultar etiquetas de usuario:", error);
    res.status(500).json({ ok: false, mensaje: "No se pudo consultar la lista" });
  }
});

app.get("/etiquetas/cambios", requerirAlgunModulo("etiquetas"), async (req,res) => {
  try {
    await asegurarInventarioProductosPostgres();
    const r = await query(`SELECT p.code AS codigo, c.article AS articulo, c.price AS precio, p.revision
      FROM label_pending_changes p JOIN product_catalog c ON c.code=p.code
      WHERE c.price > 0 ORDER BY c.article, p.code`);
    res.set("Cache-Control", "no-store").json({ok:true, items:r.rows});
  } catch(error) { res.status(500).json({ok:false,mensaje:"No se pudieron consultar los cambios"}); }
});
app.post("/etiquetas/cambios/confirmar", requerirAlgunModulo("etiquetas"), async (req,res) => {
  try {
    await asegurarInventarioProductosPostgres();
    const items = req.body?.items;
    if (!Array.isArray(items) || items.length > 500 || items.some(x => typeof x?.codigo !== "string" || typeof x?.revision !== "string")) return res.status(400).json({ok:false});
    const r = await query(`DELETE FROM label_pending_changes p USING jsonb_to_recordset($1::jsonb) AS x(codigo TEXT,revision TEXT)
      WHERE p.code=x.codigo AND p.revision=x.revision`, [JSON.stringify(items)]);
    res.json({ok:true, confirmados:r.rowCount});
  } catch(error) { res.status(500).json({ok:false,mensaje:"No se pudo confirmar la impresión"}); }
});

app.get("/etiquetas/lista", requerirAlgunModulo("etiquetas"), async (req, res) => {
  try {
    await asegurarAuxiliaresPostgres();
    const guardada = await obtenerListaEtiquetasDb(req.usuario.usuario);
    res.json({ ok: true, existe: Boolean(guardada), items: guardada?.items || [], actualizado: guardada?.actualizado || null });
  } catch (error) {
    console.error("Error en GET /etiquetas/lista:", error);
    res.status(500).json({ ok: false, mensaje: error.message || "No se pudo cargar la lista de etiquetas" });
  }
});

app.put("/etiquetas/lista", requerirAlgunModulo("etiquetas"), express.json({ limit: "96kb" }), async (req, res) => {
  try {
    await asegurarAuxiliaresPostgres();
    const entrada = Array.isArray(req.body?.items) ? req.body.items : [];
    if (entrada.length > 500) return res.status(400).json({ ok: false, mensaje: "La lista supera el máximo permitido" });
    const items = entrada.map((item) => ({
      codigo: normalizarCodigo(item?.codigo || item?.ean || "").slice(0, 80),
      articulo: normalizarTexto(item?.articulo || item?.descripcion || "Producto").slice(0, 240),
      precio: Math.max(0, Number(item?.precio || 0) || 0),
      cantidad: Math.max(1, Math.min(999, Math.trunc(Number(item?.cantidad || 1)) || 1)),
    })).filter((item) => item.codigo || item.articulo);
    const guardada = await guardarListaEtiquetasDb(req.usuario.usuario, items);
    res.json({ ok: true, items: guardada.items, actualizado: guardada.actualizado });
  } catch (error) {
    console.error("Error en PUT /etiquetas/lista:", error);
    res.status(500).json({ ok: false, mensaje: error.message || "No se pudo guardar la lista de etiquetas" });
  }
});

app.get("/notificaciones/preferencias", requerirSesion, async (req, res) => {
  try {
    const preferencias = await preferenciasNotificacionesUsuario(req.usuario.usuario);
    res.json({ ok: true, preferencias });
  } catch (error) {
    res.status(500).json({
      ok: false,
      mensaje: error.message || "No se pudieron cargar las preferencias de notificaciones",
    });
  }
});

app.put("/notificaciones/preferencias", requerirSesion, async (req, res) => {
  try {
    await asegurarAuxiliaresPostgres();
    const preferencias = normalizarPreferenciasNotificaciones(req.body || {});
    const guardadas = await guardarPreferenciasNotificacionesDb(
      req.usuario.usuario,
      preferencias,
    );
    res.json({ ok: true, preferencias: guardadas });
  } catch (error) {
    res.status(500).json({
      ok: false,
      mensaje: error.message || "No se pudieron guardar las preferencias de notificaciones",
    });
  }
});

app.get("/notificaciones/public-key", (req, res) => {
  console.info("[PUSH] Clave pública solicitada", { configurado: PUSH_CONFIGURED });
  res.json({
    ok: true,
    configurado: PUSH_CONFIGURED,
    publicKey: VAPID_PUBLIC_KEY || "",
  });
});

app.post("/notificaciones/suscribir", requerirSesion, async (req, res) => {
  console.info("[PUSH] Solicitud de suscripción recibida");
  try {
    if (!PUSH_CONFIGURED) {
      console.warn("[PUSH] Suscripción rechazada: VAPID no configurado");
      return res.status(503).json({
        ok: false,
        mensaje: "Las notificaciones todavía no están configuradas en Render",
      });
    }
    await guardarSuscripcionPush(req);
    console.info("[PUSH] Suscripción guardada correctamente");
    res.json({
      ok: true,
      mensaje:
        "Notificaciones activadas y suscripción guardada correctamente.",
    });
  } catch (error) {
    console.error("[PUSH] Error al guardar suscripción:", error?.message || error);
    res.status(400).json({
      ok: false,
      mensaje: error.message || "No se pudo guardar la suscripción",
    });
  }
});

app.post("/notificaciones/diagnostico-cliente", requerirSesion, express.json({ limit: "8kb" }), (req, res) => {
  const fasesPermitidas = new Set([
    "vapid-obtenida",
    "vapid-mismatch",
    "service-worker-ready",
    "get-subscription",
    "get-subscription-error",
    "subscribe-inicio",
    "subscribe-creada",
    "subscribe-error",
    "unsubscribe-inicio",
    "unsubscribe-error",
    "unsubscribe-conservada",
    "unsubscribe-ok",
    "prueba-error",
    "registro-error",
  ]);
  const fase = String(req.body?.fase || "").trim().slice(0, 80);
  if (!fasesPermitidas.has(fase)) return res.status(400).json({ ok: false });

  const errorNombre = String(req.body?.errorNombre || "").slice(0, 80);
  const errorMensaje = String(req.body?.errorMensaje || "").slice(0, 240);
  console.info("[PUSH][CLIENTE]", {
    fase,
    ...(errorNombre ? { errorNombre } : {}),
    ...(errorMensaje ? { errorMensaje } : {}),
    ...(fase === "get-subscription" ? { existente: Boolean(req.body?.existente) } : {}),
    ...(fase === "service-worker-ready" ? { activo: Boolean(req.body?.activo) } : {}),
  });
  return res.json({ ok: true });
});

app.post("/notificaciones/confirmacion-sw", express.json({ limit: "8kb" }), (req, res) => {
  const data = verificarTokenConfirmacionPush(req.body?.token);
  if (!data) return res.status(401).json({ ok: false });

  const fasePermitida = new Set([
    "push-recibido",
    "notificacion-mostrada",
    "notificacion-mostrada-fallback",
    "showNotification-error",
    "showNotification-fallback-error",
  ]);
  const fase = String(req.body?.fase || "").trim();
  if (!fasePermitida.has(fase)) return res.status(400).json({ ok: false });

  const errorNombre = String(req.body?.errorNombre || "").slice(0, 80);
  const errorMensaje = String(req.body?.errorMensaje || "").slice(0, 180);
  console.info("[PUSH][SW]", {
    contexto: String(data.contexto || "push").slice(0, 80),
    fase,
    ...(errorNombre ? { errorNombre } : {}),
    ...(errorMensaje ? { errorMensaje } : {}),
  });
  return res.json({ ok: true });
});

app.post("/notificaciones/prueba", requerirSesion, async (req, res) => {
  console.info("[PUSH] Prueba solicitada");
  try {
    if (!PUSH_CONFIGURED) {
      console.warn("[PUSH] Prueba rechazada: VAPID no configurado");
      return res.status(503).json({ ok: false, mensaje: "Las claves VAPID no están configuradas" });
    }
    const suscripciones = (await obtenerSuscripcionesPush()).filter(
      (s) => normalizarUsuario(s.usuario) === normalizarUsuario(req.usuario.usuario) && s.activo,
    );
    console.info("[PUSH] Suscripciones activas para prueba:", suscripciones.length);
    if (!suscripciones.length) {
      console.warn("[PUSH] Prueba sin suscripción activa");
      return res.status(409).json({ ok: false, mensaje: "Este usuario no tiene una suscripción push activa" });
    }

    const resultado = await enviarPushASuscripciones(suscripciones, {
      title: "Notificaciones activadas",
      body: "La conexión push de este dispositivo funciona correctamente.",
      tag: `prueba-push-${normalizarUsuario(req.usuario.usuario)}`,
      data: { url: "./" },
    });
    console.info("[PUSH] Resultado de prueba", {
      destinatarios: Number(resultado.destinatarios || 0),
      enviados: Number(resultado.enviados || 0),
      fallidos: Number(resultado.fallidos || 0),
    });
    if (resultado.enviados < 1)
      return res.status(502).json({
        ok: false,
        mensaje: "El dispositivo quedó registrado, pero el proveedor push rechazó el envío. Volvé a activar las notificaciones.",
        ...resultado,
      });
    return res.json({ ok: true, mensaje: "Notificación de prueba enviada", ...resultado });
  } catch (error) {
    console.error("[PUSH] Error en prueba:", error?.message || error);
    return res.status(500).json({ ok: false, mensaje: "No se pudo completar la prueba de notificaciones" });
  }
});

app.get("/lotes/alertas/:codigo", requerirAlgunModulo("lotes"), async (req,res)=>{
  try { res.json({ok:true,alertas:await listarAlertasProductoDb(req.params.codigo,req.usuario.usuario)}); }
  catch(error){console.error("Error GET alertas lote:",error);res.status(500).json({ok:false,mensaje:error.message||"No se pudieron cargar las alertas"});}
});
app.post("/lotes/:id/alerta", requerirAlgunModulo("lotes"), async (req,res)=>{
  try {
    const lote=(await listarLotesDb()).find(x=>String(x.id)===String(req.params.id));
    if(!lote) return res.status(404).json({ok:false,mensaje:"El lote ya no existe"});
    let fechaAviso=normalizarTexto(req.body?.fechaAviso);
    const dias=Number(req.body?.dias);
    if(!fechaAviso && Number.isInteger(dias) && dias>=0 && dias<=365){
      const hoy=fechaArgentina().split('-').map(Number); const d=new Date(Date.UTC(hoy[0],hoy[1]-1,hoy[2]+dias));
      fechaAviso=d.toISOString().slice(0,10);
    }
    if(!/^\d{4}-\d{2}-\d{2}$/.test(fechaAviso)||diasDesdeHoyArgentina(fechaAviso)<0) return res.status(400).json({ok:false,mensaje:"Elegí una fecha de aviso válida"});
    const alerta=await guardarAlertaLoteDb({id:`AL-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`,loteId:lote.id,usuario:req.usuario.usuario,fechaAviso});
    res.json({ok:true,alerta});
  } catch(error){console.error("Error POST alerta lote:",error);res.status(500).json({ok:false,mensaje:error.message||"No se pudo programar la alerta"});}
});
app.delete("/lotes/:id/alerta", requerirAlgunModulo("lotes"), async (req,res)=>{
  try { await cancelarAlertaLoteDb(req.params.id,req.usuario.usuario); res.json({ok:true}); }
  catch(error){res.status(500).json({ok:false,mensaje:error.message||"No se pudo cancelar la alerta"});}
});

app.get("/lotes", requerirAlgunModulo("lotes"), async (req, res) => {
  try {
    const [lotes, provisionales] = await Promise.all([listarLotesDb(), listarProductosProvisionalesPendientesDb()]);
    res.json({ ok:true, total:lotes.length, lotes, provisionales:provisionales.map(p=>p.codigo) });
  } catch(error){ console.error("Error en GET /lotes:",error); res.status(500).json({ok:false,mensaje:error.message||"Error al obtener lotes"}); }
});
app.get("/lotes/producto-resuelto/:codigo", requerirAlgunModulo("lotes"), async (req,res)=>{
  try {
    const codigo=normalizarCodigo(req.params.codigo);
    const maestro=await buscarProductoMaestroPorCodigo(codigo);
    if(maestro) return res.json({ok:true,producto:{...maestro,provisional:false}});
    const provisional=await buscarProductoProvisionalDb(codigo);
    if(provisional) return res.json({ok:true,producto:{codigo:provisional.codigo,articulo:provisional.articulo,rubro:provisional.rubro,provisional:true}});
    return res.status(404).json({ok:false,mensaje:"Producto no encontrado"});
  } catch(error){res.status(500).json({ok:false,mensaje:error.message||"No se pudo buscar el producto"});}
});
app.get("/lotes/productos-busqueda", requerirAlgunModulo("lotes"), async (req,res)=>{
  try {
    const [maestros,provisionales]=await Promise.all([obtenerProductosMaestros(),listarProductosProvisionalesPendientesDb()]);
    const codigos=new Set(maestros.map(p=>String(p.codigo)));
    const extras=provisionales.filter(p=>!codigos.has(String(p.codigo))).map(p=>({codigo:p.codigo,articulo:p.articulo,rubro:p.rubro,provisional:true}));
    res.json({ok:true,productos:[...maestros,...extras]});
  } catch(error){res.status(500).json({ok:false,mensaje:error.message||"No se pudieron cargar los productos"});}
});
app.post("/lotes/productos-provisionales", requerirAlgunModulo("lotes"), async (req,res)=>{
  try {
    const codigo=normalizarCodigo(req.body?.codigo), articulo=normalizarTexto(req.body?.articulo), rubro=normalizarTexto(req.body?.rubro);
    if(!codigo||!articulo) return res.status(400).json({ok:false,mensaje:"Completá código de barras y descripción"});
    if(!["Fiambrería","Lácteos"].includes(rubro)) return res.status(400).json({ok:false,mensaje:"Seleccioná un rubro"});
    const maestro=await buscarProductoMaestroPorCodigo(codigo);
    if(maestro) return res.json({ok:true,producto:{...maestro,provisional:false},yaExiste:true});
    const producto=await crearProductoProvisionalDb({codigo,articulo,rubro,usuario:req.usuario?.usuario||""});
    res.status(201).json({ok:true,producto:{codigo:producto.codigo,articulo:producto.articulo,rubro:producto.rubro,provisional:true}});
  } catch(error){console.error("Error creando producto provisional:",error);res.status(500).json({ok:false,mensaje:error.message||"No se pudo agregar el producto"});}
});
app.get("/lotes/producto/:codigo", requerirAlgunModulo("lotes"), async (req,res)=>{
  try { const lotes=await listarLotesProductoDb(req.params.codigo); res.json({ok:true,lotes}); }
  catch(error){res.status(500).json({ok:false,mensaje:error.message||"Error al obtener lotes del producto"});}
});
app.delete("/lotes/:id", requerirAlgunModulo("lotes"), async (req,res)=>{
  try {
    const lote=await eliminarLoteDb(req.params.id);
    if(!lote) return res.status(404).json({ok:false,mensaje:"Lote no encontrado"});
    if(lote.cortaFecha){
      const vinculadoPorId=await buscarVencimientoPorLoteIdDb(lote.id);
      const vencimientos=vinculadoPorId ? [] : await listarVencimientosDb();
      const vinculado=vinculadoPorId || vencimientos.find(v=>!v.loteId&&String(v.codigo)===String(lote.codigo)&&String(v.vencimiento)===String(lote.vencimiento));
      if(vinculado){const eliminado=await eliminarVencimientoDb(vinculado.id);if(eliminado) await registrarHistorialVencimiento(req,"Eliminó",eliminado,"Eliminado desde Control de Lotes");}
      invalidarCache("vencimientos");
    }
    res.json({ok:true,lote});
  } catch(error){res.status(500).json({ok:false,mensaje:error.message||"No se pudo eliminar el lote"});}
});
app.delete("/lotes/producto/:codigo", requerirAlgunModulo("lotes"), async (req,res)=>{
  try {
    const codigo=String(req.params.codigo||"").trim();
    if(!codigo) return res.status(400).json({ok:false,mensaje:"Falta el código"});
    const eliminados=await eliminarLotesProductoDb(codigo);
    for(const lote of eliminados){
      if(!lote.cortaFecha) continue;
      try {
        const vinculadoPorId=await buscarVencimientoPorLoteIdDb(lote.id);
        const vencimientos=vinculadoPorId ? [] : await listarVencimientosDb();
        const vinculado=vinculadoPorId || vencimientos.find((v)=>!v.loteId&&String(v.codigo)===String(lote.codigo)&&String(v.vencimiento)===String(lote.vencimiento));
        if(vinculado){
          const eliminado=await eliminarVencimientoDb(vinculado.id);
          if(eliminado){
            await registrarHistorialVencimiento(req,"Eliminó",eliminado,"Eliminado desde Control de Lotes");
          }
        }
      } catch(error){ console.error("No se pudo sincronizar eliminación con Vencimientos:",error); }
    }
    invalidarCache("vencimientos");
    res.json({ok:true,total:eliminados.length,lotes:eliminados});
  } catch(error){
    console.error("Error en DELETE /lotes/producto/:codigo:",error);
    res.status(500).json({ok:false,mensaje:error.message||"No se pudo eliminar el producto de Control de Lotes"});
  }
});
app.post("/lotes", requerirAlgunModulo("lotes"), async (req,res)=>{
  try {
    const codigo=String(req.body?.codigo||"").trim(), articulo=String(req.body?.articulo||"").trim(), rubro=String(req.body?.rubro||"").trim(), vencimiento=String(req.body?.vencimiento||"").trim(), cantidad=Number(req.body?.cantidad), cortaFecha=Boolean(req.body?.cortaFecha);
    if(!codigo||!articulo||!["Fiambrería","Lácteos"].includes(rubro)||!/^\d{4}-\d{2}-\d{2}$/.test(vencimiento)||!Number.isInteger(cantidad)||cantidad<=0) return res.status(400).json({ok:false,mensaje:"Datos del lote incompletos o inválidos"});
    const lote=await crearLoteDb({id:`LOT-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`,codigo,articulo,rubro,vencimiento,cantidad,cortaFecha});
    if(cortaFecha){ try { await crearVencimientoDb({id:`LOT-VENC-${lote.id}`,fecha_carga:new Date().toISOString().slice(0,10),codigo,articulo,vencimiento,salon:cantidad,deposito:0,oferta:false,rubro}); invalidarCache("vencimientos"); } catch(error){ if(error?.code!=="VENCIMIENTO_DUPLICADO") throw error; } }
    res.status(201).json({ok:true,lote});
  } catch(error){ console.error("Error en POST /lotes:",error); res.status(500).json({ok:false,mensaje:error.message||"Error al guardar lote"}); }
});
app.put("/lotes/:id", requerirAlgunModulo("lotes"), async (req,res)=>{
  try {
    const vencimiento=String(req.body?.vencimiento||"").trim(),cantidad=Number(req.body?.cantidad),cortaFecha=Boolean(req.body?.cortaFecha);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(vencimiento)||!Number.isInteger(cantidad)||cantidad<=0) return res.status(400).json({ok:false,mensaje:"Fecha o cantidad inválida"});
    const lote=await reemplazarLoteDb(req.params.id,{...req.body,vencimiento,cantidad,cortaFecha}); if(!lote)return res.status(404).json({ok:false,mensaje:"Lote no encontrado"});
    if(cortaFecha){ try { await crearVencimientoDb({id:`LOT-VENC-${lote.id}-${Date.now()}`,fecha_carga:new Date().toISOString().slice(0,10),codigo:lote.codigo,articulo:lote.articulo,vencimiento:lote.vencimiento,salon:lote.cantidad,deposito:0,oferta:false,rubro:lote.rubro}); invalidarCache("vencimientos"); } catch(error){ if(error?.code!=="VENCIMIENTO_DUPLICADO") throw error; } }
    res.json({ok:true,lote});
  } catch(error){console.error("Error en PUT /lotes/:id:",error);res.status(500).json({ok:false,mensaje:error.message||"Error al reemplazar lote"});}
});

const { listarCartelesImpresosDb, marcarCartelesImpresosDb } = require("./db-vencimientos");

app.get("/vencimientos/carteles-impresos", requerirAlgunModulo("vencimientos"), async (req, res) => {
  try {
    res.json({ ok: true, impresos: await listarCartelesImpresosDb() });
  } catch (error) {
    console.error("Error consultando carteles impresos:", error);
    res.status(500).json({ ok: false, mensaje: "No se pudieron consultar los carteles impresos." });
  }
});

app.post("/vencimientos/carteles-impresos", requerirAlgunModulo("vencimientos"), async (req, res) => {
  try {
    const ids = req.body?.ids;
    if (!Array.isArray(ids) || ids.length < 1 || ids.length > 4 ||
        ids.some((id) => typeof id !== "string" && typeof id !== "number")) {
      return res.status(400).json({ ok: false, mensaje: "Seleccioná entre 1 y 4 carteles." });
    }
    const cantidad = await marcarCartelesImpresosDb(ids);
    res.json({ ok: true, cantidad });
  } catch (error) {
    console.error("Error registrando carteles impresos:", error);
    res.status(500).json({ ok: false, mensaje: "No se pudo registrar la impresión." });
  }
});

app.get("/vencimientos", requerirAlgunModulo("vencimientos"), async (req, res) => {
  try {
    const vencimientos = (await obtenerVencimientos()).reverse();
    res.json({ ok: true, total: vencimientos.length, vencimientos });
  } catch (error) {
    console.error("Error en /vencimientos:", error);
    res.status(500).json({
      ok: false,
      mensaje: error.message || "Error al obtener vencimientos",
    });
  }
});

app.patch("/vencimientos/:id/prioridad", requerirAlgunModulo("vencimientos"), async (req, res) => {
  try {
    if (typeof req.body?.activa !== "boolean")
      return res.status(400).json({ ok: false, mensaje: "Prioridad inválida" });
    const resultado = await establecerPrioridadManualVencimientoDb(req.params.id, req.body.activa);
    if (!resultado) return res.status(404).json({ ok: false, mensaje: "Vencimiento no encontrado" });
    invalidarCache("vencimientos");
    res.json({ ok: true, prioridadManual: resultado.manual_priority });
  } catch (error) {
    console.error("Error en prioridad de vencimientos:", error);
    res.status(500).json({ ok: false, mensaje: "No se pudo guardar la prioridad en PostgreSQL" });
  }
});

app.post("/vencimientos", requerirAlgunModulo("vencimientos"), async (req, res) => {
  try {
    const codigo = normalizarCodigo(req.body.codigo);
    const vencimiento = normalizarTexto(req.body.vencimiento);
    const stock = stockVencimientoDesdeBody(req.body);
    const cantidad = stock?.cantidad ?? null;
    const rubro = normalizarRubroVencimiento(req.body.rubro);

    if (!codigo)
      return res.status(400).json({ ok: false, mensaje: "Falta el código" });
    if (!vencimiento)
      return res
        .status(400)
        .json({ ok: false, mensaje: "Falta la fecha de vencimiento" });
    if (rubro === "Sin clasificar")
      return res.status(400).json({
        ok: false,
        mensaje: "Seleccioná un rubro: Almacén, Bebidas, Fiambrería o Lácteos",
      });
    if (!fechaNoAnteriorAHoy(vencimiento))
      return res.status(400).json({
        ok: false,
        mensaje: "La fecha de vencimiento no puede ser anterior a hoy",
      });
    if (cantidad === null || cantidad <= 0)
      return res.status(400).json({
        ok: false,
        mensaje: "La cantidad debe ser un número entero mayor a 0",
      });

    const producto = await buscarProductoMaestroPorCodigo(codigo);
    const articulo = normalizarTexto(req.body.articulo) || producto?.articulo;
    if (!articulo)
      return res.status(404).json({
        ok: false,
        mensaje: "Producto no encontrado en la hoja Productos",
      });

    await asegurarVencimientosPostgres();
    const registroBase = {
      id: generarIdVencimiento(),
      fecha_carga: fechaIsoHoy(),
      codigo,
      articulo,
      vencimiento,
      salon: stock.salon,
      deposito: stock.deposito,
      cantidad,
      oferta: normalizarOfertaVencimiento(req.body.oferta),
      rubro,
      loteId: normalizarTexto(req.body.loteId),
    };
    const guardado = await crearVencimientoDb(registroBase);
    const registro = {
      ...guardado,
      estado: calcularEstadoVencimiento(guardado.vencimiento),
    };
    invalidarCache("vencimientos");
    await registrarHistorialVencimiento(
      req,
      "Creó",
      registro,
      `Salón: ${registro.salon} · Depósito: ${registro.deposito} · Total: ${registro.cantidad}`,
    );
    if (PUSH_CONFIGURED) {
      setImmediate(async () => {
        try {
          await enviarAlertaNuevoVencimiento(registro);
        } catch (error) {
          console.error(
            "No se pudo enviar la notificación de nuevo vencimiento:",
            error,
          );
        }
      });
    }
    res.json({
      ok: true,
      mensaje: "Vencimiento guardado",
      vencimiento: registro,
    });
  } catch (error) {
    if (error?.code === "VENCIMIENTO_DUPLICADO") {
      return res.status(409).json({
        ok: false,
        codigo: error.codigo,
        vencimiento: error.vencimiento,
        mensaje: `Este producto ya fue cargado con vencimiento ${error.vencimiento}. Elegí una fecha diferente.`,
      });
    }
    console.error("Error en POST /vencimientos:", error);
    res.status(500).json({
      ok: false,
      mensaje: error.message || "Error al guardar vencimiento",
    });
  }
});

app.put("/vencimientos/:id", requerirAlgunModulo("vencimientos"), async (req, res) => {
  try {
    const id = normalizarTexto(req.params.id);
    const vencimientos = await obtenerVencimientos();
    const registro = vencimientos.find((item) => item.id === id);
    if (!registro)
      return res
        .status(404)
        .json({ ok: false, mensaje: "Registro no encontrado" });

    const stock = stockVencimientoDesdeBody(req.body, registro);
    const cantidad = stock?.cantidad ?? null;
    const vencimiento = normalizarTexto(req.body.vencimiento);
    const rubro =
      req.body.rubro === undefined
        ? registro.rubro
        : normalizarRubroVencimiento(req.body.rubro);
    if (!vencimiento)
      return res
        .status(400)
        .json({ ok: false, mensaje: "Falta la fecha de vencimiento" });
    if (rubro === "Sin clasificar")
      return res.status(400).json({
        ok: false,
        mensaje: "Seleccioná un rubro: Almacén, Bebidas, Fiambrería o Lácteos",
      });
    if (
      vencimiento !== registro.vencimiento &&
      !fechaNoAnteriorAHoy(vencimiento)
    )
      return res.status(400).json({
        ok: false,
        mensaje: "La nueva fecha de vencimiento no puede ser anterior a hoy",
      });
    const cantidadOriginal = Math.max(0, Number(registro.cantidad) || 0);
    // Los registros migrados sin cantidad positiva pueden conservar 0.
    // Un registro que ya tenía cantidad positiva no puede bajarse a 0.
    if (
      cantidad === null ||
      cantidad < 0 ||
      (cantidad === 0 && cantidadOriginal > 0)
    )
      return res.status(400).json({
        ok: false,
        mensaje:
          cantidadOriginal === 0
            ? "La cantidad debe ser un número entero válido"
            : "La cantidad debe ser un número entero mayor a 0",
      });

    const actualizadoDb = await actualizarVencimientoDb(id, {
      vencimiento,
      salon: stock.salon,
      deposito: stock.deposito,
      cantidad,
      rubro,
      loteId: req.body.loteId === undefined ? registro.loteId : normalizarTexto(req.body.loteId),
      oferta:
        req.body.oferta === undefined
          ? registro.oferta
          : normalizarOfertaVencimiento(req.body.oferta),
    });
    if (!actualizadoDb)
      return res
        .status(404)
        .json({ ok: false, mensaje: "Registro no encontrado" });
    const actualizado = {
      ...actualizadoDb,
      estado: calcularEstadoVencimiento(actualizadoDb.vencimiento),
    };
    invalidarCache("vencimientos");
    await registrarHistorialVencimiento(
      req,
      "Editó",
      actualizado,
      `Antes: ${registro.vencimiento} · Salón ${registro.salon} · Depósito ${registro.deposito} · Total ${registro.cantidad} / ` +
        `Después: ${actualizado.vencimiento} · Salón ${actualizado.salon} · Depósito ${actualizado.deposito} · Total ${actualizado.cantidad}`,
    );
    res.json({
      ok: true,
      mensaje: "Vencimiento actualizado",
      vencimiento: actualizado,
    });
  } catch (error) {
    if (error?.code === "VENCIMIENTO_DUPLICADO") {
      return res.status(409).json({
        ok: false,
        codigo: error.codigo,
        vencimiento: error.vencimiento,
        mensaje: `Este producto ya fue cargado con vencimiento ${error.vencimiento}. Elegí una fecha diferente.`,
      });
    }
    console.error("Error en PUT /vencimientos/:id:", error);
    res.status(500).json({
      ok: false,
      mensaje: error.message || "Error al actualizar vencimiento",
    });
  }
});

app.patch("/vencimientos/:id/oferta", requerirAlgunModulo("vencimientos"), async (req, res) => {
  try {
    const id = normalizarTexto(req.params.id);
    const vencimientos = await obtenerVencimientos();
    const registro = vencimientos.find((item) => item.id === id);
    if (!registro)
      return res
        .status(404)
        .json({ ok: false, mensaje: "Registro no encontrado" });

    const oferta = normalizarOfertaVencimiento(req.body.oferta);
    const detalleOferta = req.body.detalleOferta === undefined ? undefined : req.body.detalleOferta;
    if (oferta === "Sí") {
      if (!detalleOferta || typeof detalleOferta !== "object" || Array.isArray(detalleOferta)) {
        return res.status(400).json({ ok: false, mensaje: "Para activar una oferta debés indicar descuento y precio final." });
      }
      const descuento = Number(detalleOferta.descuento);
      const precioActual = Number(detalleOferta.precioActual);
      const precioFinal = Number(detalleOferta.precioOferta ?? detalleOferta.precioDescuento);
      if (!Number.isFinite(descuento) || descuento <= 0 || descuento >= 100 ||
          !Number.isFinite(precioActual) || precioActual <= 0 ||
          !Number.isFinite(precioFinal) || precioFinal <= 0) {
        return res.status(400).json({ ok: false, mensaje: "Porcentaje o precios de oferta inválidos." });
      }
    }
    const actualizadoDb = await actualizarVencimientoDb(id, { oferta, detalleOferta: oferta === "Sí" ? detalleOferta : null });
    // Una oferta modificada necesita un cartel nuevo, aunque ya se haya impreso.
    const firmaOferta = (detalle) => JSON.stringify([
      Number(detalle?.precioActual || 0), Number(detalle?.precioOferta ?? detalle?.precioDescuento ?? 0),
      Number(detalle?.descuento || 0), String(detalle?.vencimiento || "")
    ]);
    if (!actualizadoDb)
      return res
        .status(404)
        .json({ ok: false, mensaje: "Registro no encontrado" });
    if (oferta !== "Sí" || firmaOferta(registro.detalleOferta) !== firmaOferta(detalleOferta)) {
      await query("DELETE FROM expiration_poster_prints WHERE record_id=$1", [id]);
    }
    const actualizado = {
      ...actualizadoDb,
      estado: calcularEstadoVencimiento(actualizadoDb.vencimiento),
    };
    invalidarCache("vencimientos");
    const detalleOfertaTexto = (datos) => {
      if (!datos || typeof datos !== "object") return "";
      const campos = [
        ["Descuento", datos.descuento, "%"],
        ["Precio original", datos.precioActual, ""],
        ["Precio oferta", datos.precioOferta ?? datos.precioDescuento, ""],
        ["Hasta", datos.vencimiento, ""],
      ];
      return campos.filter(([, valor]) => valor !== undefined && valor !== null && valor !== "")
        .map(([nombre, valor, sufijo]) => `${nombre}: ${valor}${sufijo}`).join(" · ");
    };
    const antesOferta = registro.oferta === "Sí";
    const despuesOferta = oferta === "Sí";
    const detalleAnterior = detalleOfertaTexto(registro.detalleOferta);
    const detalleNuevo = detalleOfertaTexto(actualizado.detalleOferta ?? detalleOferta);
    if (antesOferta !== despuesOferta || (despuesOferta && detalleAnterior !== detalleNuevo)) {
      await registrarHistorialVencimiento(
        req,
        despuesOferta ? (antesOferta ? "Editó oferta" : "Activó oferta") : "Quitó oferta",
        actualizado,
        despuesOferta ? `Oferta: ${detalleNuevo || "Activa"}${antesOferta ? ` · Antes: ${detalleAnterior || "Activa"}` : ""}` : `Oferta desactivada${detalleAnterior ? ` · Antes: ${detalleAnterior}` : ""}`,
      );
    }
    res.json({
      ok: true,
      mensaje: oferta === "Sí" ? "Oferta marcada" : "Oferta quitada",
      vencimiento: actualizado,
    });
  } catch (error) {
    console.error("Error en PATCH /vencimientos/:id/oferta:", error);
    res.status(500).json({
      ok: false,
      mensaje: error.message || "Error al actualizar oferta",
    });
  }
});

app.delete("/vencimientos/:id", requerirAlgunModulo("vencimientos"), async (req, res) => {
  try {
    const id = normalizarTexto(req.params.id);
    const vencimientos = await obtenerVencimientos();
    const registro = vencimientos.find((item) => item.id === id);
    if (!registro)
      return res
        .status(404)
        .json({ ok: false, mensaje: "Registro no encontrado" });
    const eliminado = await eliminarVencimientoDb(id);
    if (!eliminado)
      return res
        .status(404)
        .json({ ok: false, mensaje: "Registro no encontrado" });
    invalidarCache("vencimientos");
    await registrarHistorialVencimiento(
      req,
      "Eliminó",
      registro,
      `Cantidad: ${registro.cantidad}`,
    );
    res.json({ ok: true, mensaje: "Vencimiento eliminado" });
  } catch (error) {
    console.error("Error en DELETE /vencimientos/:id:", error);
    res.status(500).json({
      ok: false,
      mensaje: error.message || "Error al eliminar vencimiento",
    });
  }
});

async function registrarHistorialVencimiento(
  req,
  accion,
  registro,
  detalle = "",
) {
  await asegurarAuxiliaresPostgres();
  const ahora = new Date();
  const partes = new Intl.DateTimeFormat("es-AR", {
    timeZone: TIME_ZONE, day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  }).formatToParts(ahora);
  const get = (t) => partes.find((x) => x.type === t)?.value || "";
  await registrarHistorialVencimientoDb({
    fecha: `${get("day")}/${get("month")}/${get("year")}`,
    hora: `${get("hour")}:${get("minute")}:${get("second")}`,
    usuario: req.usuario?.usuario || "desconocido",
    nombre: req.usuario?.nombre || "",
    accion,
    id: registro?.id || "",
    codigo: registro?.codigo || "",
    articulo: registro?.articulo || "",
    vencimiento: registro?.vencimiento || "",
    detalle,
    cantidad: registro?.cantidad ?? "",
  });
}

app.get(
  "/admin/historial-vencimientos",
  requerirAdministrador,
  async (req, res) => {
    try {
      await asegurarAuxiliaresPostgres();
      res.json({ ok: true, historial: await listarHistorialVencimientosDb() });
    } catch (error) {
      res.status(500).json({
        ok: false,
        mensaje: error.message || "No se pudo obtener el historial",
      });
    }
  },
);

function normalizarNumeroLista(valor) {
  return String(valor) === "2" ? "2" : "1";
}
function crearIdReposicion() {
  return `REP-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
}

const MIGRACION_LISTAS_REPOSICION = "2026-08-28-listas-reposicion-v1";
async function asegurarListasReposicionPostgres() {
  await asegurarEsquemaUsuariosSectores();
  await asegurarEsquemaListasReposicion();
  await exigirMigracionPostgres(MIGRACION_LISTAS_REPOSICION, "Listas / Mi Lista");
}


const MIGRACION_AUXILIARES = "2026-08-28-auxiliares-v1";

async function asegurarAuxiliaresPostgres() {
  await asegurarEsquemaUsuariosSectores();
  await asegurarEsquemaAuxiliares();
  await exigirMigracionPostgres(MIGRACION_AUXILIARES, "Datos auxiliares");
}

async function leerTodasLasListas(cliente = null) {
  await asegurarListasReposicionPostgres();
  const registros = await listarListasReposicionDb(cliente);
  return registros.map((r) => ({ ...r }));
}
async function escribirTodasLasListas(registros, cliente = null) {
  await asegurarListasReposicionPostgres();
  await reemplazarListasReposicionDb(registros, cliente);
}
async function obtenerListaReposicionPersistente(usuario, numeroLista) {
  const claveUsuario = normalizarUsuario(usuario);
  const lista = normalizarNumeroLista(numeroLista);
  const todos = await leerTodasLasListas();
  return todos
    .filter((r) => r.usuario === claveUsuario && r.lista === lista)
    .sort((a, b) =>
      a.estado === b.estado
        ? a.orden - b.orden
        : a.estado === "pendiente"
          ? -1
          : 1,
    );
}
function limpiarRegistroReposicion(registro, numeroLista = "1") {
  return {
    id: registro.id,
    fecha: registro.actualizado,
    codigo: registro.codigo,
    articulo: registro.articulo,
    cantidad: enteroPositivo(registro.cantidad) || 1,
    estado: registro.estado === "completado" ? "completado" : "pendiente",
    actualizado: registro.actualizado,
    usuario: registro.usuario,
    lista: normalizarNumeroLista(numeroLista),
    orden: Number(registro.orden) || 0,
  };
}

// Faltantes compartidos: independientes de las listas personales 1 y 2.
const proveedoresCompartidos = require('./db-proveedores-compartidos');
// Datos comunes de Proveedores. El token se valida antes de cada operación.
app.get('/proveedores/compartidos/:coleccion', requerirSesion, requerirAlgunModulo('proveedores'), async (req,res) => {
  try { res.json({ok:true,...await proveedoresCompartidos.obtener(req.params.coleccion)}); }
  catch(e) { console.error('Proveedores compartidos GET:',e);res.status(500).json({ok:false,mensaje:'No se pudo leer la información compartida'}); }
});
app.put('/proveedores/compartidos/:coleccion', requerirSesion, requerirAlgunModulo('proveedores'), async (req,res) => {
  try {
    const result = await proveedoresCompartidos.reemplazar(req.params.coleccion, Number(req.body?.revision), req.body?.registros, req.usuario.usuario);
    if (result.conflicto) return res.status(409).json({ok:false,mensaje:'Otro dispositivo modificó estos datos. Recargá antes de guardar.'});
    res.json(result);
  } catch(e) { console.error('Proveedores compartidos PUT:',e);res.status(400).json({ok:false,mensaje:e.message||'No se pudo guardar'}); }
});
// Etapa 7: altas, ediciones y bajas individuales con control de revisión.
// Los clientes antiguos siguen usando PUT; estas rutas no migran datos por sí solas.
app.put('/proveedores/compartidos/:coleccion/registros/:id', requerirSesion, requerirAlgunModulo('proveedores'), async (req,res) => {
  try {
    const resultado = await proveedoresCompartidos.modificarRegistro(req.params.coleccion, req.params.id,
      req.body?.registro, Number(req.body?.revision), req.usuario.usuario);
    if (resultado.conflicto) return res.status(409).json({ok:false,mensaje:'Los datos cambiaron en otro dispositivo. Actualizá antes de guardar.',revision:resultado.revision});
    res.json(resultado);
  } catch(e) { console.error('Proveedores registro PUT:',e);res.status(400).json({ok:false,mensaje:e.message||'No se pudo guardar'}); }
});
app.delete('/proveedores/compartidos/:coleccion/registros/:id', requerirSesion, requerirAlgunModulo('proveedores'), async (req,res) => {
  try {
    const resultado = await proveedoresCompartidos.modificarRegistro(req.params.coleccion, req.params.id,
      null, Number(req.body?.revision), req.usuario.usuario, true);
    if (resultado.conflicto) return res.status(409).json({ok:false,mensaje:'Los datos cambiaron en otro dispositivo. Actualizá antes de eliminar.',revision:resultado.revision});
    if (resultado.noEncontrado) return res.status(404).json({ok:false,mensaje:'El registro no existe en PostgreSQL'});
    res.json(resultado);
  } catch(e) { console.error('Proveedores registro DELETE:',e);res.status(400).json({ok:false,mensaje:e.message||'No se pudo eliminar'}); }
});
// Permisos de reposición por usuario, persistidos en PostgreSQL.
const esAdminRepo = u => ["administrador", "administracion"].includes(u?.rol);
let esquemaPermisosRepo;
function asegurarPermisosRepo() {
  return esquemaPermisosRepo ||= query(`CREATE TABLE IF NOT EXISTS replenishment_permissions (
    usuario TEXT PRIMARY KEY, eliminar BOOLEAN NOT NULL DEFAULT FALSE,
    reiniciar BOOLEAN NOT NULL DEFAULT FALSE
  )`).catch(e => { esquemaPermisosRepo = null; throw e; });
}
async function permisosRepo(u) {
  if (esAdminRepo(u)) return { eliminar: true, reiniciar: true };
  await asegurarPermisosRepo();
  const r = await query('SELECT eliminar, reiniciar FROM replenishment_permissions WHERE usuario=$1', [u.usuario]);
  return r.rows[0] || { eliminar: false, reiniciar: false };
}
function exigirPermisoRepo(accion) {
  return async (req,res,next) => {
    try {
      if (!(await permisosRepo(req.usuario))[accion]) return res.status(403).json({ok:false,mensaje:'No tenés permiso para realizar esta acción en reposición'});
      next();
    } catch(e) { res.status(503).json({ok:false,mensaje:'No se pudieron verificar los permisos de lista'}); }
  };
}
app.get('/reposicion/permisos', requerirAlgunModulo('anotar'), async (req,res) => {
  try { res.json({ok:true, permisos:await permisosRepo(req.usuario)}); }
  catch(e) { res.status(503).json({ok:false,mensaje:'No se pudieron consultar los permisos'}); }
});
app.get('/reposicion/permisos/usuarios', requerirAdministrador, async (req,res) => {
  try {
    const usuarios = (await obtenerUsuarios()).filter(u => u.activo && (esAdminRepo(u) || u.permisos?.anotar));
    res.json({ok:true,usuarios:await Promise.all(usuarios.map(async u => ({usuario:u.usuario,nombre:u.nombre,admin:esAdminRepo(u),...await permisosRepo(u)})))});
  } catch(e) { res.status(503).json({ok:false,mensaje:'No se pudieron consultar los usuarios'}); }
});
app.put('/reposicion/permisos/usuarios', requerirAdministrador, async (req,res) => {
  try {
    const filas=req.body?.usuarios;
    const validos=new Set((await obtenerUsuarios()).filter(u=>u.activo && !esAdminRepo(u) && u.permisos?.anotar).map(u=>u.usuario));
    if (!Array.isArray(filas) || filas.some(u=>!u || !validos.has(u.usuario) || typeof u.eliminar!=='boolean' || typeof u.reiniciar!=='boolean') || new Set(filas.map(u=>u.usuario)).size!==filas.length) return res.status(400).json({ok:false,mensaje:'Permisos inválidos'});
    await asegurarPermisosRepo();
    await query(`INSERT INTO replenishment_permissions(usuario,eliminar,reiniciar)
      SELECT usuario,eliminar,reiniciar FROM jsonb_to_recordset($1::jsonb) AS x(usuario text, eliminar boolean, reiniciar boolean)
      ON CONFLICT(usuario) DO UPDATE SET eliminar=EXCLUDED.eliminar,reiniciar=EXCLUDED.reiniciar`,[JSON.stringify(filas)]);
    res.json({ok:true});
  } catch(e) { res.status(503).json({ok:false,mensaje:'No se pudieron guardar los permisos'}); }
});
const listasCompartidas = require('./db-faltantes');
for (const [ruta, faltantesCompartidos] of [['faltantes', listasCompartidas], ['green', listasCompartidas.green]]) {
app.get(`/reposicion/${ruta}`, requerirAlgunModulo('anotar'), async (req,res) => {
  try {res.json({ok:true,registros:await faltantesCompartidos.listar()});}
  catch(e){console.error('Faltantes GET:',e);res.status(500).json({ok:false,mensaje:'No se pudo consultar la lista compartida'});}
});
app.post(`/reposicion/${ruta}`, requerirAlgunModulo('anotar'), async (req,res) => {
  const nombre=String(req.body?.nombre||'').trim().replace(/\s+/g,' ');
  const cantidad=Number(req.body?.cantidad);
  if(!nombre || nombre.length>180 || !Number.isInteger(cantidad) || cantidad<1 || cantidad>99999) return res.status(400).json({ok:false,mensaje:'Ingresá producto y cantidad válidos'});
  try {res.json({ok:true,registro:await faltantesCompartidos.agregar(nombre,cantidad,String(req.usuario?.usuario||''))});}
  catch(e){console.error('Faltantes POST:',e);res.status(500).json({ok:false,mensaje:'No se pudo agregar el faltante'});}
});
app.patch(`/reposicion/${ruta}/:id`, requerirAlgunModulo('anotar'), async (req,res) => {
  const id=Number(req.params.id);
  const tieneEstado=typeof req.body?.conseguido==='boolean';
  const cantidad=Number(req.body?.cantidad);
  const tieneCantidad=req.body?.cantidad!==undefined && Number.isSafeInteger(cantidad) && cantidad>=1 && cantidad<=99999;
  if(!Number.isSafeInteger(id)||id<1||(!tieneEstado&&!tieneCantidad)|| (req.body?.cantidad!==undefined&&!tieneCantidad)) return res.status(400).json({ok:false,mensaje:'Datos inválidos'});
  try {const registro=tieneCantidad ? await faltantesCompartidos.cantidad(id,cantidad) : await faltantesCompartidos.estado(id,req.body.conseguido);if(!registro)return res.status(404).json({ok:false,mensaje:'No encontrado'});res.json({ok:true,registro});}
  catch(e){console.error('Faltantes PATCH:',e);res.status(500).json({ok:false,mensaje:'No se pudo actualizar el faltante'});}
});
// Reiniciar únicamente los productos que el usuario vio al confirmar; no borrar
// productos nuevos agregados simultáneamente desde otro dispositivo.
app.delete(`/reposicion/${ruta}`, requerirAlgunModulo('anotar'), exigirPermisoRepo("reiniciar"), async (req,res) => {
  const ids = req.body?.ids;
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 5000 ||
      ids.some(id => !Number.isSafeInteger(id) || id < 1) ||
      new Set(ids).size !== ids.length) {
    return res.status(400).json({ok:false,mensaje:'Lista de productos inválida'});
  }
  try {res.json({ok:true,eliminados:await faltantesCompartidos.empezarNuevaLista(ids)});}
  catch(e){console.error('Faltantes reinicio DELETE:',e);res.status(500).json({ok:false,mensaje:'No se pudo empezar una nueva lista compartida'});}
});
app.delete(`/reposicion/${ruta}/:id`, requerirAlgunModulo('anotar'), exigirPermisoRepo("eliminar"), async (req,res) => {
  const id=Number(req.params.id);
  if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({ok:false,mensaje:'Identificador inválido'});
  try {const registro=await faltantesCompartidos.eliminar(id);if(!registro)return res.status(404).json({ok:false,mensaje:'No encontrado'});res.json({ok:true});}
  catch(e){console.error('Faltantes DELETE:',e);res.status(500).json({ok:false,mensaje:'No se pudo eliminar el faltante'});}
});
}

app.get("/reposicion", requerirAlgunModulo("anotar"), async (req, res) => {
  try {
    const numeroLista = normalizarNumeroLista(req.query.lista);
    const registros = (
      await obtenerListaReposicionPersistente(req.usuario.usuario, numeroLista)
    ).map((r) => limpiarRegistroReposicion(r, numeroLista));
    res.json({
      ok: true,
      total: registros.length,
      lista: numeroLista,
      usuario: req.usuario,
      registros,
    });
  } catch (error) {
    console.error("Error en GET /reposicion:", error);
    res.status(500).json({
      ok: false,
      mensaje: error.message || "Error al obtener reposición",
    });
  }
});

app.post("/reposicion/lote", requerirAlgunModulo("anotar"), async (req, res) => {
  try {
    const usuario = normalizarUsuario(req.usuario.usuario);
    const numeroLista = normalizarNumeroLista(req.body.lista);
    const entradas = Array.isArray(req.body.items) ? req.body.items : [];
    const items = entradas
      .map((item, indice) => ({
        codigo: normalizarCodigo(
          item?.codigo || `ESCRITO-${Date.now()}-${indice + 1}`,
        ),
        articulo: normalizarTexto(item?.articulo),
        cantidad: enteroPositivo(item?.cantidad),
      }))
      .filter((item) => item.codigo && item.articulo && item.cantidad !== null);
    if (!items.length)
      return res
        .status(400)
        .json({ ok: false, mensaje: "Escribí al menos un producto válido" });

    const resultados = await ejecutarEnCola(
      "listas-global",
      async () => conTransaccionListasReposicion(async (cliente) => {
        const todos = await leerTodasLasListas(cliente);
        const ahora = fechaHoraArgentinaIso();
        let orden = Math.max(
          0,
          ...todos
            .filter((x) => x.usuario === usuario && x.lista === numeroLista)
            .map((x) => Number(x.orden) || 0),
        );
        const guardados = [];
        for (const item of items) {
          let r = todos.find(
            (x) =>
              x.usuario === usuario &&
              x.lista === numeroLista &&
              x.codigo === item.codigo,
          );
          if (r) {
            r.cantidad += item.cantidad;
            r.estado = "pendiente";
            r.actualizado = ahora;
            // En listas escritas se conserva el texto más reciente exactamente como fue ingresado.
            r.articulo = item.articulo;
          } else {
            orden += 1;
            r = {
              id: crearIdReposicion(),
              usuario,
              lista: numeroLista,
              codigo: item.codigo,
              articulo: item.articulo,
              cantidad: item.cantidad,
              estado: "pendiente",
              orden,
              actualizado: ahora,
            };
            todos.push(r);
          }
          guardados.push(r);
        }
        await escribirTodasLasListas(todos, cliente);
        return guardados;
      }),
    );

    res.json({
      ok: true,
      lista: numeroLista,
      total: resultados.length,
      mensaje: `${resultados.length} producto${resultados.length === 1 ? "" : "s"} agregado${resultados.length === 1 ? "" : "s"}`,
      registros: resultados.map((r) =>
        limpiarRegistroReposicion(r, numeroLista),
      ),
    });
  } catch (error) {
    console.error("Error en POST /reposicion/lote:", error);
    res.status(500).json({
      ok: false,
      mensaje: error.message || "No se pudo guardar la lista escrita",
    });
  }
});

app.post("/reposicion", requerirAlgunModulo("anotar"), async (req, res) => {
  try {
    const usuario = normalizarUsuario(req.usuario.usuario),
      numeroLista = normalizarNumeroLista(req.body.lista);
    const codigo = normalizarCodigo(req.body.codigo),
      articulo = normalizarTexto(req.body.articulo),
      cantidad = enteroPositivo(req.body.cantidad);
    if (!codigo || !articulo)
      return res.status(400).json({ ok: false, mensaje: "Falta el producto" });
    if (cantidad === null)
      return res
        .status(400)
        .json({ ok: false, mensaje: "Ingresá una cantidad entera mayor a 0" });
    const resultado = await ejecutarEnCola(
      "listas-global",
      async () => conTransaccionListasReposicion(async (cliente) => {
        const todos = await leerTodasLasListas(cliente);
        let r = todos.find(
          (x) =>
            x.usuario === usuario &&
            x.lista === numeroLista &&
            x.codigo === codigo,
        );
        const ahora = fechaHoraArgentinaIso();
        if (r) {
          r.cantidad += cantidad;
          r.estado = "pendiente";
          r.actualizado = ahora;
        } else {
          const orden =
            Math.max(
              0,
              ...todos
                .filter((x) => x.usuario === usuario && x.lista === numeroLista)
                .map((x) => Number(x.orden) || 0),
            ) + 1;
          r = {
            id: crearIdReposicion(),
            usuario,
            lista: numeroLista,
            codigo,
            articulo,
            cantidad,
            estado: "pendiente",
            orden,
            actualizado: ahora,
          };
          todos.push(r);
        }
        await escribirTodasLasListas(todos, cliente);
        return r;
      }),
    );
    res.json({
      ok: true,
      lista: numeroLista,
      mensaje: `Producto agregado a Lista ${numeroLista}`,
      registro: limpiarRegistroReposicion(resultado, numeroLista),
    });
  } catch (error) {
    console.error("Error en POST /reposicion:", error);
    res.status(500).json({
      ok: false,
      mensaje: error.message || "Error al guardar reposición",
    });
  }
});

app.put("/reposicion/:id", requerirAlgunModulo("anotar"), async (req, res) => {
  try {
    const usuario = normalizarUsuario(req.usuario.usuario),
      numeroLista = normalizarNumeroLista(req.body.lista || req.query.lista),
      id = normalizarTexto(req.params.id);
    const cantidad = enteroPositivo(req.body.cantidad),
      estado = normalizarTexto(req.body.estado).toLowerCase();
    if (cantidad === null || !["pendiente", "completado"].includes(estado))
      return res
        .status(400)
        .json({ ok: false, mensaje: "Datos de reposición inválidos" });
    const r = await ejecutarEnCola(
      "listas-global",
      async () => conTransaccionListasReposicion(async (cliente) => {
        const todos = await leerTodasLasListas(cliente);
        const i = todos.findIndex(
          (x) =>
            x.usuario === usuario &&
            x.lista === numeroLista &&
            (x.id === id || x.codigo === normalizarCodigo(req.body.codigo)),
        );
        if (i < 0) {
          const e = new Error(`Registro no encontrado en Lista ${numeroLista}`);
          e.statusCode = 404;
          throw e;
        }
        todos[i].cantidad = cantidad;
        todos[i].estado = estado;
        todos[i].actualizado = fechaHoraArgentinaIso();
        await escribirTodasLasListas(todos, cliente);
        return todos[i];
      }),
    );
    res.json({
      ok: true,
      lista: numeroLista,
      mensaje: "Producto actualizado",
      registro: limpiarRegistroReposicion(r, numeroLista),
    });
  } catch (error) {
    console.error("Error en PUT /reposicion/:id:", error);
    res.status(error.statusCode || 500).json({
      ok: false,
      mensaje: error.message || "Error al actualizar reposición",
    });
  }
});

app.patch("/reposicion", requerirAlgunModulo("anotar"), async (req, res) => {
  try {
    const usuario = normalizarUsuario(req.usuario.usuario),
      numeroLista = normalizarNumeroLista(req.body.lista || req.query.lista),
      cambios = Array.isArray(req.body.cambios) ? req.body.cambios : [];
    if (!cambios.length)
      return res
        .status(400)
        .json({ ok: false, mensaje: "No hay cambios para guardar" });
    const resultado = await ejecutarEnCola(
      "listas-global",
      async () => conTransaccionListasReposicion(async (cliente) => {
        let todos = await leerTodasLasListas(cliente);
        for (const c of cambios) {
          const i = todos.findIndex(
            (x) =>
              x.usuario === usuario &&
              x.lista === numeroLista &&
              (x.id === normalizarTexto(c.id) ||
                x.codigo === normalizarCodigo(c.codigo)),
          );
          if (i < 0) {
            const e = new Error(
              `Registro no encontrado en Lista ${numeroLista}`,
            );
            e.statusCode = 404;
            throw e;
          }
          if (c.eliminar === true) {
            todos.splice(i, 1);
            continue;
          }
          const q = enteroPositivo(c.cantidad);
          if (q === null) {
            const e = new Error("Cantidad inválida");
            e.statusCode = 400;
            throw e;
          }
          todos[i].cantidad = q;
          todos[i].actualizado = fechaHoraArgentinaIso();
        }
        await escribirTodasLasListas(todos, cliente);
        return todos
          .filter((x) => x.usuario === usuario && x.lista === numeroLista)
          .map((x) => limpiarRegistroReposicion(x, numeroLista));
      }),
    );
    res.json({
      ok: true,
      lista: numeroLista,
      registros: resultado,
      mensaje: "Cambios guardados",
    });
  } catch (error) {
    console.error("Error en PATCH /reposicion:", error);
    res.status(error.statusCode || 500).json({
      ok: false,
      mensaje: error.message || "No se pudieron guardar los cambios",
    });
  }
});

app.delete("/reposicion/:id", requerirAlgunModulo("anotar"), async (req, res) => {
  try {
    const usuario = normalizarUsuario(req.usuario.usuario),
      numeroLista = normalizarNumeroLista(req.query.lista),
      id = normalizarTexto(req.params.id);
    await ejecutarEnCola("listas-global", async () => conTransaccionListasReposicion(async (cliente) => {
      const todos = await leerTodasLasListas(cliente);
      const i = todos.findIndex(
        (x) =>
          x.usuario === usuario &&
          x.lista === numeroLista &&
          (x.id === id || x.codigo === normalizarCodigo(req.query.codigo)),
      );
      if (i < 0) {
        const e = new Error(`Registro no encontrado en Lista ${numeroLista}`);
        e.statusCode = 404;
        throw e;
      }
      todos.splice(i, 1);
      await escribirTodasLasListas(todos, cliente);
    }));
    res.json({
      ok: true,
      lista: numeroLista,
      mensaje: `Producto eliminado de Lista ${numeroLista}`,
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      ok: false,
      mensaje: error.message || "Error al eliminar reposición",
    });
  }
});

app.delete("/reposicion", requerirAlgunModulo("anotar"), async (req, res) => {
  try {
    const usuario = normalizarUsuario(req.usuario.usuario),
      numeroLista = normalizarNumeroLista(req.query.lista || req.body?.lista);
    await ejecutarEnCola("listas-global", async () => conTransaccionListasReposicion(async (cliente) => {
      const todos = (await leerTodasLasListas(cliente)).filter(
        (x) => !(x.usuario === usuario && x.lista === numeroLista),
      );
      await escribirTodasLasListas(todos, cliente);
    }));
    res.json({
      ok: true,
      lista: numeroLista,
      mensaje: `Lista ${numeroLista} lista para comenzar`,
    });
  } catch (error) {
    res.status(500).json({
      ok: false,
      mensaje: error.message || "No se pudo vaciar la lista",
    });
  }
});

let procesandoAlertasLotes=false;
async function procesarAlertasLotesProgramadas(){
  if(procesandoAlertasLotes) return {omitida:true};
  procesandoAlertasLotes=true;
  try{
    const alertas=await listarAlertasVencidasDb(fechaArgentina());
    if(!alertas.length) return {procesadas:0};
    const contexto=await contextoDestinatariosNotificaciones();
    let procesadas=0;
    for(const alerta of alertas){
      const dias=diasDesdeHoyArgentina(alerta.vencimiento);
      const unidades=Number(alerta.cantidad||0);
      const estado=dias===null?'sin fecha':dias<0?`venció hace ${Math.abs(dias)} ${Math.abs(dias)===1?'día':'días'}`:dias===0?'venció hoy':`vence en ${dias} ${dias===1?'día':'días'}`;
      const body=`${alerta.articulo} · ${estado} · ${unidades} ${unidades===1?'unidad':'unidades'}`;
      const clave=`lote-alerta|${alerta.id}`;
      if (!rubroVencimientosActivo(contexto, alerta.usuario, alerta.rubro)) {
        await marcarAlertaEnviadaDb(alerta.id);
        procesadas += 1;
        continue;
      }
      await registrarCentroNotificacion({usuario:alerta.usuario,tipo:'vencimientos-lote',titulo:'Recordatorio de vencimiento',mensaje:body,url:'./?modulo=lotes',clave});
      if(PUSH_CONFIGURED){
        const resultado=await enviarPushAUsuario(contexto,alerta.usuario,{title:'Recordatorio de vencimiento',body,tag:`lote-alerta-${alerta.id}`,data:{url:'./?modulo=lotes'}});
        if(entregaPushRequiereReintento(resultado)) continue;
      }
      await marcarAlertaEnviadaDb(alerta.id);
      procesadas+=1;
    }
    return {procesadas};
  }finally{procesandoAlertasLotes=false;}
}

const ejecucionesDiariasNotificaciones = new Set();
function minutosArgentina() {
  const { hora, minuto } = horaMinutoArgentina();
  return hora * 60 + minuto;
}

async function ejecutarHorarioNotificacionPersistente(fecha, clave, tarea) {
  const id = `${fecha}|${clave}`;
  if (ejecucionesDiariasNotificaciones.has(id)) return { omitida: true };
  if (await notificacionHorarioEjecutadaDb(fecha, clave)) {
    ejecucionesDiariasNotificaciones.add(id);
    return { omitida: true };
  }
  ejecucionesDiariasNotificaciones.add(id);
  try {
    const resultado = await tarea();
    if (resultado?.retryNeeded) {
      ejecucionesDiariasNotificaciones.delete(id);
      return resultado;
    }
    await registrarNotificacionHorarioEjecutadaDb(fecha, clave);
    return resultado || { ok: true };
  } catch (error) {
    ejecucionesDiariasNotificaciones.delete(id);
    throw error;
  }
}

async function ejecutarNotificacionesDiariasSiCorresponde() {
  await procesarAlertasLotesProgramadas();
  const hoy = fechaArgentina();
  const ahora = minutosArgentina();
  const dentro = (desde, hasta = 24 * 60) => ahora >= desde && ahora < hasta;

  // Ventanas de recuperación: si Render reinicia justo a la hora programada,
  // la ejecución pendiente se recupera al volver a estar disponible.
  if (dentro(8 * 60)) {
    await ejecutarHorarioNotificacionPersistente(hoy, "vencimientos-vencidos-08", procesarProductosVencidos);
  }
  if (dentro(8 * 60, 15 * 60)) {
    await ejecutarHorarioNotificacionPersistente(hoy, "tareas-manana-08", () => procesarNotificacionesTareasPendientes("manana"));
  }
  if (dentro(8 * 60, 18 * 60)) {
    await ejecutarHorarioNotificacionPersistente(hoy, "bano-08", () => procesarNotificacionBano("08"));
  }
  if (dentro(15 * 60)) {
    await ejecutarHorarioNotificacionPersistente(hoy, "tareas-tarde-15", () => procesarNotificacionesTareasPendientes("tarde"));
  }
  if (dentro(18 * 60)) {
    await ejecutarHorarioNotificacionPersistente(hoy, "bano-18", () => procesarNotificacionBano("18"));
  }

  for (const clave of [...ejecucionesDiariasNotificaciones]) {
    if (!clave.startsWith(`${hoy}|`)) ejecucionesDiariasNotificaciones.delete(clave);
  }
}
// Etapa 9: el programador se inicia recién después de validar PostgreSQL.
let programadorNotificaciones = null;
let inicioNotificaciones = null;
function iniciarProgramadorNotificaciones() {
  if (programadorNotificaciones) return;
  programadorNotificaciones = setInterval(
    () =>
      ejecutarNotificacionesDiariasSiCorresponde().catch((error) =>
        console.error("Error en horario diario de notificaciones:", error),
      ),
    60 * 1000,
  );
  inicioNotificaciones = setTimeout(
    () =>
      ejecutarNotificacionesDiariasSiCorresponde().catch((error) =>
        console.error("Error inicializando horario diario de notificaciones:", error),
      ),
    5000,
  );
}

let programadorAutoarchivoPedidos = null;
let inicioAutoarchivoPedidos = null;
function iniciarProgramadorAutoarchivoPedidos() {
  if (programadorAutoarchivoPedidos) return;
  const ejecutar = () =>
    archivarPedidosDiasAnterioresDb().catch((error) =>
      console.error("Error en autoarchivo diario de pedidos:", error),
    );

  programadorAutoarchivoPedidos = setInterval(ejecutar, 15 * 60 * 1000);
  inicioAutoarchivoPedidos = setTimeout(ejecutar, 5000);
}

let programadorInventarioSheets = null;
let inicioInventarioSheets = null;
function iniciarProgramadorInventarioSheets() {
  if (!INVENTORY_SHEETS_CONFIGURED || programadorInventarioSheets) return;
  programadorInventarioSheets = setInterval(
    () => sincronizarInventarioPendienteSheets({ limite: 100 }).catch((error) =>
      console.error("Error reintentando sincronización de Inventario con Sheets:", error),
    ),
    60 * 1000,
  );
  inicioInventarioSheets = setTimeout(
    () => sincronizarInventarioPendienteSheets({ limite: 100 }).catch((error) =>
      console.error("Error inicializando sincronización de Inventario con Sheets:", error),
    ),
    3000,
  );
}

async function prepararPostgresEtapa9() {
  const conexion = await verificarConexionPostgres();
  if (!conexion.configurada) {
    throw new Error(
      "Etapa 9 requiere DATABASE_URL: PostgreSQL es la única fuente de datos de la aplicación",
    );
  }

  await asegurarUsuariosSectoresPostgres();
  await asegurarHorariosPostgres();
  await asegurarTareasBanoPostgres();
  await asegurarInventarioProductosPostgres();
  await asegurarEsquemaCatalogoPublico();
  await clasificarSubrubrosAutomaticamenteCatalogoDb();
  await asegurarEsquemaCatalogoPedidos();
  await asegurarVencimientosPostgres();
  await asegurarEsquemaLotes();
  await asegurarEsquemaProductosProvisionales();
  await asegurarListasReposicionPostgres();
  await asegurarAuxiliaresPostgres();
  await reanudarProcesoPendienteAlIniciar();

  console.log(
    "PostgreSQL Etapa 9: fuente principal validada; migraciones 2-8 completas.",
  );
  if (INVENTORY_SHEETS_CONFIGURED) {
    console.log(
      `Google Sheets: integración de Inventario activa en la hoja ${SHEET_NAME}; catálogo/precios permanecen en PostgreSQL.`,
    );
  } else if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Inventario requiere la integración Google Sheets para Toro: faltan SPREADSHEET_ID, GOOGLE_CLIENT_EMAIL o GOOGLE_PRIVATE_KEY",
    );
  }
}

let servidorHttp = null;
async function iniciarServidor() {
  try {
    if (ES_PRODUCCION && ALLOWED_ORIGINS.length === 0) {
      throw new Error(
        "Producción requiere ALLOWED_ORIGINS configurado con el origen oficial del frontend",
      );
    }
    await prepararPostgresEtapa9();
    servidorHttp = app.listen(PORT, () => {
      console.log(
        `Servidor Herramientas Autoservicio Victor V${APP_VERSION} funcionando en puerto ${PORT}`,
      );
      iniciarProgramadorNotificaciones();
      iniciarProgramadorInventarioSheets();
      iniciarProgramadorAutoarchivoPedidos();
    });
  } catch (error) {
    console.error("No se pudo iniciar la aplicación en modo PostgreSQL único:", error.message);
    try { await cerrarPostgres(); } catch (_) {}
    process.exitCode = 1;
  }
}

iniciarServidor();

async function cerrarServidor(signal) {
  try {
    if (programadorNotificaciones) clearInterval(programadorNotificaciones);
    if (inicioNotificaciones) clearTimeout(inicioNotificaciones);
    if (programadorInventarioSheets) clearInterval(programadorInventarioSheets);
    if (inicioInventarioSheets) clearTimeout(inicioInventarioSheets);
    if (programadorAutoarchivoPedidos) clearInterval(programadorAutoarchivoPedidos);
    if (inicioAutoarchivoPedidos) clearTimeout(inicioAutoarchivoPedidos);
    if (servidorHttp) {
      await new Promise((resolve) => servidorHttp.close(resolve));
      servidorHttp = null;
    }
    await cerrarPostgres();
  } catch (error) {
    console.error(`Error cerrando PostgreSQL durante ${signal}:`, error.message);
  } finally {
    process.exit(0);
  }
}

process.once("SIGTERM", () => cerrarServidor("SIGTERM"));
process.once("SIGINT", () => cerrarServidor("SIGINT"));
