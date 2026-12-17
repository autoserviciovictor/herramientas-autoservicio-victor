// Bloqueo global de zoom táctil solicitado para la app (especialmente iPhone/iPad).
// Se mantiene en un único punto para evitar listeners duplicados por módulo.
if (!globalThis.__autoservicioZoomBloqueado) {
  globalThis.__autoservicioZoomBloqueado = true;
  ["gesturestart", "gesturechange", "gestureend"].forEach((evento) => {
    document.addEventListener(evento, (ev) => ev.preventDefault(), { passive: false });
  });
  document.addEventListener("touchmove", (ev) => {
    if (ev.touches?.length > 1) ev.preventDefault();
  }, { passive: false });
}

import { API_BASE_URL, APP_VERSION_LABEL } from "./config.js?v=1960-d21-cierre-etapa6-010926";
import {
  cargarProductosDesdeServidor,
  sincronizarProductosDesdeServidor,
  obtenerProductoActualizadoPorCodigo,
  buscarProductoPorCodigo,
  buscarProductosPorTexto,
  obtenerProductosCargados,
  guardarCantidadEnProducto,
  modificarStockProducto,
  obtenerCantidadProductos,
  obtenerConteosUbicacion,
  listarVencimientos,
  guardarVencimiento,
  cargarCatalogoMaestroDesdeServidor,
  buscarProductoMaestroLocalPorCodigo,
  buscarProductosMaestrosPorTexto,
  buscarProductoMaestroPorCodigo,
  asegurarProductoInventarioLocalDesdeMaestro,
  actualizarVencimiento,
  eliminarVencimiento,
  actualizarOfertaVencimiento,
} from "./excel.js?v=1960-d21-cierre-etapa6-010926";

import { iniciarScanner, detenerScanner } from "./scanner.js?v=1990-ios-scan-zoom-280926";
import {
  PRODUCT_LOADER_CAMERA_ERROR,
  establecerModoCargaProducto,
  limpiarErrorCargaProducto,
  mostrarErrorCargaProducto,
} from "./product-loader.js?v=1960-d21-cierre-etapa6-010926";

import {
  ocultarSplash,
  cambiarPantalla,
  mostrarMensaje,
  actualizarEstadoCamara,
  actualizarUbicacion,
  mostrarProducto,
  mostrarProductoNoEncontrado,
  limpiarProducto,
  activarBotonGuardar,
  configurarFeedback,
  reproducirConfirmacion,
  renderResultadosBusqueda,
  mostrarEditorStock,
  ocultarEditorStock,
  actualizarTotalEditor,
  obtenerValoresEditor,
  activarModoCantidad,
  desactivarModoCantidad,
  actualizarConteosUbicacion,
} from "./ui.js?v=1960-d21-cierre-etapa6-010926";

import {
  inicializarReposicion,
  refrescarReposicion,
  prepararReposicion,
  resolverSalidaReposicion,
  reiniciarReposicion,
} from "./reposicion.js?v=repo-permisos-compartidas-20261211";
import { coincideBusqueda } from "./search.js?v=1960-d21-cierre-etapa6-010926";
import { escapeHTML } from "./shared/dom-utils.js?v=1960-d21-cierre-etapa6-010926";

let ubicacionActual = "salon";
let productoActual = null;
let productoEditando = null;
let scannerActivo = false;
let tabProductosActual = "cargados";
let guardando = false;
let corrigiendo = false;
let sincronizando = false;
let sincronizacionAutomatica = null;
let productoVencimientoActual = null;
let fechasVencimientoProductoActual = [];
let guardandoVencimiento = false;
let vencimientosCache = [];
let filtroVencimientos = "todos";
let filtroRubroVencimientos = "todos";
let busquedaVencimientos = "";
let ordenVencimientos = "proximo";
const vencimientosSeleccionados = new Set();
let modoSeleccionVencimientosMovil = false;
let pulsacionLargaVencimientos = null;
let ignorarSiguienteClickVencimiento = false;
let vistaVencimientos = "grid";
const gruposVencimientosAbiertos = new Set(["7"]);
let vencidosHoyDesplegadosAutomaticamente = false;
// La prioridad manual es compartida: PostgreSQL es la única fuente de verdad.
const prioridadesVencimientosManuales = new Set();
function actualizarPrioridadesDesdeServidor(registros) {
  prioridadesVencimientosManuales.clear();
  for (const item of registros || []) {
    if (item?.prioridadManual === true) prioridadesVencimientosManuales.add(String(item.id));
  }
}
function esPrioridadVencimiento(item) {
  const diasRestantes = diasHastaVencimiento(item?.vencimiento);
  if (!Number.isFinite(diasRestantes) || diasRestantes <= 0 || diasRestantes >= 99999) return false;
  return Number(item?.cantidad || 0) > 20 || prioridadesVencimientosManuales.has(String(item?.id || ""));
}
function prioridadManualVencimiento(item) {
  return prioridadesVencimientosManuales.has(String(item?.id || ""));
}
async function cambiarPrioridadManualVencimiento(item, activa) {
  const id = String(item?.id || "");
  if (!id) return;
  const respuesta = await fetch(`${API_BASE_URL}/vencimientos/${encodeURIComponent(id)}/prioridad`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ activa: Boolean(activa) }),
  });
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok || datos.ok !== true || datos.prioridadManual !== Boolean(activa)) {
    throw new Error(datos.mensaje || "No se pudo confirmar la prioridad en PostgreSQL");
  }
  if (activa) prioridadesVencimientosManuales.add(id);
  else prioridadesVencimientosManuales.delete(id);
  renderListadoVencimientos();
}

let vencimientoSeleccionado = null;
let vencTabActual = "cargar";
let vencTabRetornoCarga = "cargar";
const INTERVALO_SINCRONIZACION = 7000;
let pantallaActualApp = "inicio";
let inventarioRetornoCarga = "cargados";
let snapshotProductoEditando = null;
let snapshotVencimientoEditando = null;
let cartelOfertaItemActual = null;
const CARTEL_OFERTA_MAX = 4;
const CARTEL_OFERTA_STORAGE_BASE = "autoservicio_carteles_oferta_v1";
let resolucionCambiosPendientes = null;
let resumenInicioUltimaCarga = 0;
let resumenInicioPromesa = null;
let resumenInicioDatosActuales = null;
const RESUMEN_INICIO_TTL = 30000;

const $ = (id) => document.getElementById(id);

const elementos = {
  inventarioFab: $("inventarioFab"),
  btnInventarioCargarDesktop: $("btnInventarioCargarDesktop"),
  inventarioCargaModal: $("inventarioCargaModal"),
  btnManualDesdeScanner: $("btnManualDesdeScanner"),
  btnAbrirScanner: $("btnAbrirScanner"),
  btnCerrarScanner: $("btnCerrarScanner"),
  btnCodigoManualToggle: $("btnCodigoManualToggle"),
  manualPanel: $("manualPanel"),
  codigoManualInput: $("codigoManualInput"),
  btnBuscarManual: $("btnBuscarManual"),
  manualSugerencias: $("manualSugerencias"),
  scanPanel: $("scanPanel"),
  cameraCard: $("cameraCard"),
  btnSalon: $("btnSalon"),
  btnDeposito: $("btnDeposito"),
  btnGuardarCantidad: $("btnGuardarCantidad"),
  btnMenosCantidad: $("btnMenosCantidad"),
  btnMasCantidad: $("btnMasCantidad"),
  cantidadInput: $("cantidadInput"),
  checkSonidos: $("checkSonidos"),
  checkVibracion: $("checkVibracion"),
  buscadorProducto: $("buscadorProducto"),
  btnVolverProductos: $("btnVolverProductos"),
  editarSalon: $("editarSalon"),
  editarDeposito: $("editarDeposito"),
  btnMenosSalon: $("btnMenosSalon"),
  btnMasSalon: $("btnMasSalon"),
  btnMenosDeposito: $("btnMenosDeposito"),
  btnMasDeposito: $("btnMasDeposito"),
  btnGuardarCorreccion: $("btnGuardarCorreccion"),
  btnEliminarStockInventario: $("btnEliminarStockInventario"),
  inventarioCameraError: $("inventarioCameraError"),
  vencimientosFab: $("vencimientosFab"),
  vencCargaModal: $("vencCargaModal"),
  vencScanStart: $("vencScanStart"),
  btnVencCerrarModal: $("btnVencCerrarModal"),
  btnVencManualDesdeScanner: $("btnVencManualDesdeScanner"),
  btnVencAbrirScanner: $("btnVencAbrirScanner"),
  btnVencManualToggle: $("btnVencManualToggle"),
  vencManualPanel: $("vencManualPanel"),
  vencCodigoManualInput: $("vencCodigoManualInput"),
  btnVencBuscarManual: $("btnVencBuscarManual"),
  vencManualSugerencias: $("vencManualSugerencias"),
  vencCameraCard: $("vencCameraCard"),
  vencCameraError: $("vencCameraError"),
  vencProductoCard: $("vencProductoCard"),
  vencEstadoProducto: $("vencEstadoProducto"),
  vencNombreProducto: $("vencNombreProducto"),
  vencCodigoProducto: $("vencCodigoProducto"),
  vencProductoDuplicadoAviso: $("vencProductoDuplicadoAviso"),
  vencFormCard: $("vencFormCard"),
  vencFechaInput: $("vencFechaInput"),
  vencSalonInput: $("vencSalonInput"),
  vencDepositoInput: $("vencDepositoInput"),
  vencTotalTexto: $("vencTotalTexto"),
  btnVencGuardar: $("btnVencGuardar"),
  vencListado: $("vencListado"),
  vencBuscador: $("vencBuscador"),
  vencResumen: $("vencResumen"),
  vencListadoTitulo: $("vencListadoTitulo"),
  vencTabBtns: document.querySelectorAll("[data-venc-tab]"),
  vencModal: $("vencModal"),
  vencModalEditar: $("vencModalEditar"),
  vencModalEliminar: $("vencModalEliminar"),
  btnVencModalCerrar: $("btnVencModalCerrar"),
  btnVencEliminarAbrir: $("btnVencEliminarAbrir"),
  btnVencGuardarEdicion: $("btnVencGuardarEdicion"),
  btnVencHistorialProducto: $("btnVencHistorialProducto"),
  btnVencConfirmarEliminar: $("btnVencConfirmarEliminar"),
  btnVencCancelarEliminar: $("btnVencCancelarEliminar"),
  vencEditFechaInput: $("vencEditFechaInput"),
  vencEditSalonInput: $("vencEditSalonInput"),
  vencEditDepositoInput: $("vencEditDepositoInput"),
  vencEditTotalTexto: $("vencEditTotalTexto"),
};

function asegurarUIRubrosVencimientos() {
  const edit = $("vencModalEditar");
  if (edit && !$("vencEditError")) {
    const error = document.createElement("div");
    error.id = "vencEditError";
    error.className = "venc-edit-error oculto";
    error.setAttribute("role", "alert");
    edit.appendChild(error);
  }

  const bar = $("vencRubrosFiltros");
  if (bar && bar.dataset.ready !== "1") {
    bar.dataset.ready = "1";
    bar.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-venc-rubro]");
      if (!btn) return;
      const valor = btn.dataset.vencRubro || "todos";
      filtroRubroVencimientos = valor || "todos";
      filtroVencimientos = "todos";
      bar.querySelectorAll("[data-venc-rubro]").forEach((b) => {
        b.classList.toggle(
          "activo",
          (b.dataset.vencRubro || "todos") === filtroRubroVencimientos,
        );
      });
      actualizarEtiquetaFiltros();
      renderListadoVencimientos();
    });
  }

  document.querySelectorAll("[data-venc-edit-oferta]").forEach((btn) => {
    if (btn.dataset.ready === "1") return;
    btn.dataset.ready = "1";
    btn.addEventListener("click", () => {
      establecerOfertaEdicionVencimiento(btn.dataset.vencEditOferta || "sin");
    });
  });
}

function obtenerMenuSelectApp(wrapper) {
  return wrapper?._appSelectMenu || wrapper?.querySelector(".app-select-custom__menu") || null;
}

function restaurarMenuSelectApp(wrapper) {
  if (!wrapper) return;
  const menu = obtenerMenuSelectApp(wrapper);
  if (!menu) return;
  menu.classList.remove("is-portal", "is-open", "opens-up");
  menu.style.removeProperty("left");
  menu.style.removeProperty("right");
  menu.style.removeProperty("top");
  menu.style.removeProperty("bottom");
  menu.style.removeProperty("width");
  menu.style.removeProperty("max-height");
  menu.style.removeProperty("position");
  if (menu.parentNode !== wrapper) wrapper.appendChild(menu);
}

function cerrarSelectsApp(excepto = null) {
  document.querySelectorAll(".app-select-custom.is-open").forEach((custom) => {
    if (custom === excepto) return;
    custom.classList.remove("is-open", "opens-up");
    custom
      .querySelector(".app-select-custom__trigger")
      ?.setAttribute("aria-expanded", "false");
    restaurarMenuSelectApp(custom);
  });
}

function sincronizarSelectApp(select) {
  const custom = select?.closest(".app-select-custom");
  if (!select || !custom) return;
  const trigger = custom.querySelector(".app-select-custom__trigger");
  const text = trigger?.querySelector(".app-select-custom__value");
  const opcion = select.options[select.selectedIndex];
  if (text) text.textContent = opcion?.textContent?.trim() || "Seleccionar";
  if (trigger) {
    trigger.disabled = Boolean(select.disabled);
    trigger.setAttribute("aria-disabled", select.disabled ? "true" : "false");
    trigger.classList.toggle("is-placeholder", !select.value);
  }
  custom.classList.toggle("is-disabled", Boolean(select.disabled));
  obtenerMenuSelectApp(custom)?.querySelectorAll(".app-select-custom__option").forEach((btn) => {
    const selected = btn.dataset.value === select.value;
    btn.classList.toggle("is-selected", selected);
    btn.setAttribute("aria-selected", selected ? "true" : "false");
  });
}

function reconstruirOpcionesSelectApp(select) {
  const custom = select?.closest(".app-select-custom");
  const menu = obtenerMenuSelectApp(custom);
  if (!select || !custom || !menu) return;
  menu.replaceChildren();
  Array.from(select.options).forEach((opcion) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "app-select-custom__option";
    btn.dataset.value = opcion.value;
    btn.setAttribute("role", "option");
    btn.textContent = opcion.textContent.trim();
    btn.disabled = Boolean(opcion.disabled);
    btn.addEventListener("click", () => {
      if (btn.disabled) return;
      select.value = btn.dataset.value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
      sincronizarSelectApp(select);
      cerrarSelectsApp();
    });
    menu.appendChild(btn);
  });
  sincronizarSelectApp(select);
}

function sincronizarSelectAppPorId(id) {
  sincronizarSelectApp($(id));
}

function posicionarMenuSelectApp(wrapper) {
  if (!wrapper?.classList.contains("is-open")) return;
  const trigger = wrapper.querySelector(".app-select-custom__trigger");
  const menu = obtenerMenuSelectApp(wrapper);
  if (!trigger || !menu) return;

  if (menu.parentNode !== document.body) document.body.appendChild(menu);
  menu.classList.add("is-portal");

  wrapper.classList.remove("opens-up");
  menu.classList.remove("opens-up");
  const triggerRect = trigger.getBoundingClientRect();
  const margenViewport = 8;
  const separacion = 6;
  const anchoDisponible = Math.max(120, window.innerWidth - margenViewport * 2);
  const anchoMenu = Math.min(Math.max(triggerRect.width, 120), anchoDisponible);
  const izquierda = Math.min(
    Math.max(margenViewport, triggerRect.left),
    Math.max(margenViewport, window.innerWidth - margenViewport - anchoMenu),
  );
  const altoDeseado = Math.min(menu.scrollHeight || 0, 260);
  const espacioAbajo = Math.max(0, window.innerHeight - triggerRect.bottom - separacion - margenViewport);
  const espacioArriba = Math.max(0, triggerRect.top - separacion - margenViewport);
  const abreArriba = altoDeseado > espacioAbajo && espacioArriba > espacioAbajo;
  const espacioElegido = abreArriba ? espacioArriba : espacioAbajo;
  const altoMaximo = Math.max(72, Math.min(260, espacioElegido));

  if (abreArriba) {
    wrapper.classList.add("opens-up");
    menu.classList.add("opens-up");
  } else {
    wrapper.classList.remove("opens-up");
    menu.classList.remove("opens-up");
  }
  menu.style.position = "fixed";
  menu.style.left = `${Math.round(izquierda)}px`;
  menu.style.right = "auto";
  menu.style.width = `${Math.round(anchoMenu)}px`;
  menu.style.maxHeight = `${Math.round(altoMaximo)}px`;
  if (abreArriba) {
    menu.style.top = "auto";
    menu.style.bottom = `${Math.round(window.innerHeight - triggerRect.top + separacion)}px`;
  } else {
    menu.style.bottom = "auto";
    menu.style.top = `${Math.round(triggerRect.bottom + separacion)}px`;
  }
  menu.classList.add("is-open");
}

function configurarSelectApp(id) {
  const select = $(id);
  if (!select || select.dataset.customReady === "1") return;
  select.dataset.customReady = "1";

  const wrapper = document.createElement("div");
  wrapper.className = "app-select-custom";
  wrapper.dataset.selectId = id;
  select.parentNode.insertBefore(wrapper, select);
  wrapper.appendChild(select);
  select.classList.add("app-select-custom__native");

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "app-select-custom__trigger";
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute(
    "aria-label",
    select.getAttribute("aria-label") || "Seleccionar opción",
  );
  trigger.innerHTML = `<span class="app-select-custom__value"></span><span class="app-select-custom__chevron" aria-hidden="true"><svg class="app-icon"><use href="#icon-chevron-down"></use></svg></span>`;

  const menu = document.createElement("div");
  menu.className = "app-select-custom__menu";
  menu.setAttribute("role", "listbox");
  wrapper._appSelectMenu = menu;

  trigger.addEventListener("click", () => {
    const abrir = !wrapper.classList.contains("is-open");
    cerrarSelectsApp(wrapper);
    wrapper.classList.toggle("is-open", abrir);
    if (!abrir) {
      wrapper.classList.remove("opens-up");
      restaurarMenuSelectApp(wrapper);
    }
    trigger.setAttribute("aria-expanded", abrir ? "true" : "false");
    if (abrir) requestAnimationFrame(() => posicionarMenuSelectApp(wrapper));
  });

  trigger.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      wrapper.classList.remove("is-open", "opens-up");
      trigger.setAttribute("aria-expanded", "false");
      restaurarMenuSelectApp(wrapper);
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End", "Enter", " "].includes(event.key)) return;
    if ((event.key === "Enter" || event.key === " ") && !wrapper.classList.contains("is-open")) return;
    event.preventDefault();
    if (!wrapper.classList.contains("is-open")) {
      cerrarSelectsApp(wrapper);
      wrapper.classList.add("is-open");
      trigger.setAttribute("aria-expanded", "true");
      requestAnimationFrame(() => posicionarMenuSelectApp(wrapper));
    }
    const disponibles = [...menu.querySelectorAll(".app-select-custom__option:not(:disabled)")];
    if (!disponibles.length) return;
    const actual = document.activeElement?.classList?.contains("app-select-custom__option")
      ? document.activeElement
      : menu.querySelector(".app-select-custom__option.is-selected:not(:disabled)");
    let indice = Math.max(0, disponibles.indexOf(actual));
    if (event.key === "ArrowDown") indice = Math.min(disponibles.length - 1, indice + (actual ? 1 : 0));
    if (event.key === "ArrowUp") indice = Math.max(0, indice - 1);
    if (event.key === "Home") indice = 0;
    if (event.key === "End") indice = disponibles.length - 1;
    if ((event.key === "Enter" || event.key === " ") && actual) {
      actual.click();
      trigger.focus();
      return;
    }
    requestAnimationFrame(() => disponibles[indice]?.focus());
  });

  menu.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      cerrarSelectsApp();
      trigger.focus();
      return;
    }
    const disponibles = [...menu.querySelectorAll(".app-select-custom__option:not(:disabled)")];
    const indiceActual = disponibles.indexOf(document.activeElement);
    if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Home" || event.key === "End") {
      event.preventDefault();
      let indice = Math.max(0, indiceActual);
      if (event.key === "ArrowDown") indice = Math.min(disponibles.length - 1, indice + 1);
      if (event.key === "ArrowUp") indice = Math.max(0, indice - 1);
      if (event.key === "Home") indice = 0;
      if (event.key === "End") indice = disponibles.length - 1;
      disponibles[indice]?.focus();
    }
  });

  select.addEventListener("change", () => sincronizarSelectApp(select));
  wrapper.append(trigger, menu);
  reconstruirOpcionesSelectApp(select);
  new MutationObserver(() => reconstruirOpcionesSelectApp(select)).observe(select, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["disabled", "label", "selected"],
  });
}

function configurarSelectsVencimientos() {
  [
    "vencOrdenSelect",
    "vencRubroInput",
    "vencEditRubroInput",
  ].forEach(configurarSelectApp);
}

function configurarSelectsAdministracion() {
  [
    "adminUsuariosFiltroEstado",
    "adminUsuariosFiltroSector",
    "adminUsuariosFiltroRol",
    "adminUsuariosAccionMasiva",
    "adminUsuariosOrden",
    "adminSectoresFiltroEstado",
    "adminHistorialUsuario",
    "adminHistorialAccion",
    "adminHistorialPorPagina",
  ].forEach(configurarSelectApp);
}

window.AppSelect = Object.assign(window.AppSelect || {}, {
  enhance: configurarSelectApp,
  refresh: (idOrSelect) => {
    const select = typeof idOrSelect === "string" ? $(idOrSelect) : idOrSelect;
    reconstruirOpcionesSelectApp(select);
  },
  closeAll: cerrarSelectsApp,
});

document.addEventListener("click", (event) => {
  if (!event.target.closest(".app-select-custom, .app-select-custom__menu.is-portal")) cerrarSelectsApp();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") cerrarSelectsApp();
});

const reposicionarSelectsAppAbiertos = () => {
  document.querySelectorAll(".app-select-custom.is-open").forEach(posicionarMenuSelectApp);
};
window.addEventListener("resize", reposicionarSelectsAppAbiertos, { passive: true });
document.addEventListener("scroll", reposicionarSelectsAppAbiertos, true);

function normalizarRubroFiltro(valor) {
  return String(valor || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, "-");
}

asegurarUIRubrosVencimientos();
configurarSelectsVencimientos();
configurarSelectsAdministracion();
inicializar();

window.addEventListener("autoservicio:sesion", () => {
  resumenInicioUltimaCarga = 0;
  void mostrarAvisoProductosVencidosAlAbrir();
  if (document.body.dataset.screen === "inicio")
    actualizarResumenInicio({ forzar: true });

  // Si la app arrancó sin sesión, la copia local de Inventario está vacía.
  // Una vez autenticado, cargar siempre los datos reales del servidor.
  if (window.AutoservicioAuth?.puedeVerModulo?.("inventario")) {
    cargarProductos().catch((error) =>
      console.warn("No se pudo recargar Inventario después del login:", error),
    );
  }
});
window.addEventListener("autoservicio:sincronizado", () => {
  resumenInicioUltimaCarga = 0;
  if (document.body.dataset.screen === "inicio")
    actualizarResumenInicio({ forzar: true });
});
window.addEventListener("focus", () => {
  if (document.body.dataset.screen === "inicio") actualizarResumenInicio();
});

let navegacionInternaActiva = false;

function moduloDePantalla(nombre = pantallaActualApp) {
  if (
    ["inventario", "productos", "cargados", "editarProducto"].includes(nombre)
  )
    return "inventario";
  if (nombre === "bano") return "bano";
  if (nombre === "cartelOferta" || nombre === "lotes") return "vencimientos";
  return nombre;
}

function actualizarFabInventario() {
  const visible = pantallaActualApp === "cargados";
  elementos.inventarioFab?.classList.toggle("oculto", !visible);
}

function establecerModoCargaInventario(modo = "scanner") {
  return establecerModoCargaProducto({
    inicio: elementos.scanPanel,
    panelManual: elementos.manualPanel,
    botonManual: elementos.btnCodigoManualToggle,
    error: elementos.inventarioCameraError,
    modo,
    limpiarInput: () => {
      if (elementos.codigoManualInput) elementos.codigoManualInput.value = "";
    },
    limpiarSugerencias: () => limpiarSugerenciasManual("inventario"),
    enfocarInput: () => elementos.codigoManualInput?.focus(),
  });
}

function resetearCargaInventario() {
  cerrarScanner(false);
  productoActual = null;
  elementos.inventarioCargaModal?.classList.remove("inventory-has-product");
  if (elementos.cantidadInput) elementos.cantidadInput.value = 1;
  activarBotonGuardar(false);
  desactivarModoCantidad();
  limpiarProducto("Esperando escaneo...");
  establecerModoCargaInventario("scanner");
  mostrarScannerCerrado();
}

async function abrirCargaInventario() {
  if (pantallaActualApp !== "cargados") return;
  inventarioRetornoCarga = pantallaActualApp;
  resetearCargaInventario();
  try {
    await cargarCatalogoMaestroDesdeServidor({ forzar: true });
  } catch (error) {
    console.warn("No se pudo precargar el catálogo maestro para Inventario", error);
  }
  elementos.inventarioCargaModal?.classList.remove("oculto");
  elementos.inventarioCargaModal?.setAttribute("aria-hidden", "false");
  elementos.inventarioFab?.setAttribute("aria-expanded", "true");
  document.body.classList.add("inventory-scan-open");

  // Esperamos a que el modal quede visible antes de pedir la cámara.
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      abrirScannerManual();
    });
  });
}

function abrirIngresoManualDesdeScanner() {
  cerrarScanner(true);
  establecerModoCargaInventario("manual");
}

function cerrarCargaInventario(mensaje = "") {
  resetearCargaInventario();
  elementos.inventarioCargaModal?.classList.add("oculto");
  elementos.inventarioCargaModal?.setAttribute("aria-hidden", "true");
  elementos.inventarioFab?.setAttribute("aria-expanded", "false");
  document.body.classList.remove("inventory-scan-open");
  if (mensaje) mostrarMensaje(mensaje, "ok");
}

function reiniciarEstadoModulo(modulo) {
  if (!modulo || modulo === "inicio") return;
  if (modulo === "inventario") {
    cerrarCargaInventario();
    cerrarScanner(true);
    productoEditando = null;
    snapshotProductoEditando = null;
    tabProductosActual = "cargados";
    if (elementos.buscadorProducto) elementos.buscadorProducto.value = "";
    if (elementos.codigoManualInput) elementos.codigoManualInput.value = "";
    limpiarProducto();
    desactivarModoCantidad();
  }
  if (modulo === "vencimientos") {
    cerrarCargaVencimientosModal();
    cerrarModalVencimiento();
    cerrarScannerVencimientos(false);
    if (elementos.vencBuscador) elementos.vencBuscador.value = "";
    if (elementos.vencCodigoManualInput)
      elementos.vencCodigoManualInput.value = "";
    busquedaVencimientos = "";
    filtroVencimientos = "todos";
    filtroRubroVencimientos = "todos";
    ordenVencimientos = "proximo";
    vistaVencimientos = "grid";
    gruposVencimientosAbiertos.clear();
    gruposVencimientosAbiertos.add("7");
    cambiarTabVencimientos("cargar");
  }
  if (modulo === "anotar") reiniciarReposicion?.();
  if (modulo === "precios") window.PreciosModule?.reiniciar?.();
  if (modulo === "horarios") window.HorariosModule?.reiniciar?.();
  if (modulo === "tareas") window.TareasModule?.reiniciar?.();
  if (modulo === "bano") window.BanoModule?.reiniciar?.();
  if (modulo === "admin") window.AdminModule?.reiniciar?.();
  window.scrollTo({ top: 0, behavior: "auto" });
}

function reiniciarEstadoTemporalAplicacion() {
  // Todo lo que pertenece a la navegación o a formularios/búsquedas se descarta
  // al cerrar sesión. Los datos reales continúan en PostgreSQL/Sheets o en los
  // caches persistentes de cada módulo.
  ["inventario", "vencimientos", "anotar", "precios", "horarios", "admin"]
    .forEach((modulo) => {
      try { reiniciarEstadoModulo(modulo); } catch (error) {
        console.warn(`No se pudo reiniciar el estado temporal de ${modulo}:`, error);
      }
    });
  try { window.TareasModule?.reiniciar?.(); } catch (_) {}
  try { window.BanoModule?.reiniciar?.(); } catch (_) {}

  sessionStorage.removeItem("autoservicio_admin_vista");
  pantallaActualApp = "inicio";
  cambiarPantalla("inicio");
  const state = { autoservicio: true, pantalla: "inicio", modulo: "inicio" };
  history.replaceState(state, "", location.pathname);
  window.scrollTo({ top: 0, left: 0, behavior: "auto" });
}

function intentarBloquearOrientacion() {
  try {
    if (
      screen.orientation?.lock &&
      (window.matchMedia("(display-mode: standalone)").matches ||
        navigator.standalone)
    ) {
      screen.orientation.lock("portrait").catch(() => {});
    }
  } catch (_) {}
}

function registrarEstadoNavegacion(nombre, reemplazar = false) {
  const state = {
    autoservicio: true,
    pantalla: nombre,
    modulo: moduloDePantalla(nombre),
  };
  const fn = reemplazar ? "replaceState" : "pushState";
  history[fn](state, "", location.pathname + location.search);
}

function fechaHoyLocalIso() {
  try {
    const partes = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Argentina/Buenos_Aires",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const mapa = Object.fromEntries(partes.map((p) => [p.type, p.value]));
    return `${mapa.year}-${mapa.month}-${mapa.day}`;
  } catch (_) {
    return new Date().toISOString().slice(0, 10);
  }
}



let avisoVencidosEnCurso = false;

async function consultarConfirmacionesVencidos(method = "GET", claves = []) {
  const token = window.AutoservicioAuth?.getToken?.();
  if (!token) throw new Error("Sesión no disponible");
  const respuesta = await fetch(`${API_BASE_URL}/notificaciones/aviso-vencidos`, {
    method, cache: "no-store",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    ...(method === "POST" ? { body: JSON.stringify({ claves }) } : {}),
  });
  const data = await respuesta.json();
  if (!respuesta.ok || !data.ok) throw new Error(data.mensaje || "No se pudo sincronizar el aviso");
  return data.claves || [];
}

function identidadAvisoVencido(item) {
  return JSON.stringify([item.codigo || item.articulo.toLocaleLowerCase("es"), item.vencimiento]);
}

function normalizarProductoVencidoParaAviso(item, origen) {
  const codigo = String(item?.codigo || "").trim();
  const articulo = String(item?.articulo || "Producto sin descripción").trim();
  const vencimiento = String(item?.vencimiento || "").trim();
  const cantidad = Math.max(0, Number(item?.cantidad) || 0);
  return { codigo, articulo, vencimiento, cantidad, origen };
}

function combinarProductosVencidosParaAviso(items = []) {
  const mapa = new Map();
  items.forEach((item) => {
    // Mismo producto + misma fecha en ambos módulos = una sola advertencia.
    const identidad = item.codigo
      ? `${item.codigo}|${item.vencimiento}`
      : `${item.articulo.toLocaleLowerCase("es")}|${item.vencimiento}`;
    const previo = mapa.get(identidad);
    if (!previo) {
      mapa.set(identidad, { ...item, origenes: new Set([item.origen]) });
      return;
    }
    previo.origenes.add(item.origen);
    // No sumamos cantidades entre módulos: podrían representar físicamente el mismo producto.
    previo.cantidad = Math.max(previo.cantidad, item.cantidad);
  });
  return [...mapa.values()];
}

function cerrarAvisoProductosVencidos(modal) {
  modal?.remove();
  document.body.classList.remove("expiry-opening-alert-open");
}

function abrirAvisoProductosVencidos(items) {
  document.getElementById("expiryOpeningAlert")?.remove();
  const modal = document.createElement("div");
  modal.id = "expiryOpeningAlert";
  modal.className = "expiry-opening-alert";
  modal.innerHTML = `
    <style>
      .expiry-opening-alert{position:fixed;inset:0;z-index:10050;display:grid;place-items:center;padding:20px;background:rgba(15,23,42,.58);backdrop-filter:blur(3px)}
      .expiry-opening-alert__dialog{width:min(560px,100%);max-height:min(82vh,720px);display:flex;flex-direction:column;overflow:hidden;background:#fff;border-radius:22px;box-shadow:0 24px 70px rgba(15,23,42,.3);padding:0}
      .expiry-opening-alert__head{position:relative;z-index:2;flex:0 0 auto;display:flex;gap:14px;align-items:flex-start;margin:0;padding:24px 24px 18px;background:#fff}.expiry-opening-alert__icon{display:grid;place-items:center;flex:0 0 46px;height:46px;border-radius:14px;background:#fff1f2;color:#e11d48;font-size:24px;font-weight:900}
      .expiry-opening-alert__head h2{margin:0 0 5px;font-size:22px;color:#111827}.expiry-opening-alert__head p{margin:0;color:#64748b;line-height:1.4}
      .expiry-opening-alert__list{min-height:0;overflow-y:auto;overscroll-behavior:contain;display:grid;gap:9px;margin:0;padding:0 24px 20px;background:#fff}.expiry-opening-alert__item{padding:12px 14px;border:1px solid #e5e7eb;border-radius:14px;background:#f8fafc}.expiry-opening-alert__item strong{display:block;color:#111827}.expiry-opening-alert__meta{display:flex;gap:8px;flex-wrap:wrap;margin-top:5px;font-size:12px;color:#64748b}
      .expiry-opening-alert__footer{position:relative;z-index:2;flex:0 0 auto;padding:0 24px 24px;background:#fff}.expiry-opening-alert__action{width:100%;border:0;border-radius:12px;padding:13px 18px;background:#ef233c;color:#fff;font:inherit;font-weight:800;cursor:pointer}
      #expiryOpeningAlert .expiry-opening-alert__action:focus,#expiryOpeningAlert .expiry-opening-alert__action:focus-visible,#expiryOpeningAlert .expiry-opening-alert__action:active{outline:none!important;box-shadow:none!important;border:0!important}
      #expiryOpeningAlert .expiry-opening-alert__action:focus-visible{box-shadow:inset 0 0 0 2px #475569!important}
      @media(max-width:600px){.expiry-opening-alert{place-items:center;padding:16px}.expiry-opening-alert__dialog{width:100%;max-height:86vh;border-radius:22px}.expiry-opening-alert__head{padding:20px 20px 16px}.expiry-opening-alert__list{padding:0 20px 16px}.expiry-opening-alert__footer{padding:0 20px 20px}}
    </style>
    <section class="expiry-opening-alert__dialog" role="alertdialog" aria-modal="true" aria-labelledby="expiryOpeningAlertTitle">
      <div class="expiry-opening-alert__head">
        <span class="expiry-opening-alert__icon" aria-hidden="true">!</span>
        <div><h2 id="expiryOpeningAlertTitle">Productos vencidos — retirar del sector</h2><p>${items.length === 1 ? "1 producto pasó a vencido hoy." : `${items.length} productos pasaron a vencidos hoy.`}</p></div>
      </div>
      <div class="expiry-opening-alert__list">${items.map((item) => {
        const origen = [...item.origenes].map((x) => x === "lotes" ? "Control de lotes" : "Vencimientos").join(" · ");
        return `<div class="expiry-opening-alert__item"><strong>${escapeHTML(item.articulo)}</strong><div class="expiry-opening-alert__meta">${item.codigo ? `<span>Código: ${escapeHTML(item.codigo)}</span>` : ""}<span>Vence: ${escapeHTML(item.vencimiento.split("-").reverse().join("/"))}</span>${item.cantidad ? `<span>Cantidad: ${item.cantidad}</span>` : ""}<span>${escapeHTML(origen)}</span></div></div>`;
      }).join("")}</div>
      <div class="expiry-opening-alert__footer"><button type="button" class="expiry-opening-alert__action">Entendido</button></div>
    </section>`;
  document.body.appendChild(modal);
  document.body.classList.add("expiry-opening-alert-open");
  const cerrar = async () => {
    const boton = modal.querySelector(".expiry-opening-alert__action");
    boton.disabled = true;
    try {
      await consultarConfirmacionesVencidos("POST", items.map(identidadAvisoVencido));
      cerrarAvisoProductosVencidos(modal);
    } catch (error) {
      boton.textContent = "No se guardó. Reintentar";
      boton.disabled = false;
    }
  };
  modal.querySelector(".expiry-opening-alert__action")?.addEventListener("click", cerrar);
  modal.querySelector(".expiry-opening-alert__action")?.focus();
}


async function mostrarAvisoProductosVencidosAlAbrir() {
  if (avisoVencidosEnCurso || !window.AutoservicioAuth?.getUsuario?.()) return;
  const puedeVencimientos = window.AutoservicioAuth?.puedeVerModulo?.("vencimientos") === true;
  const puedeLotes = window.AutoservicioAuth?.puedeVerModulo?.("lotes") === true;
  if (!puedeVencimientos && !puedeLotes) return;

  if (document.getElementById("expiryOpeningAlert")) return;
  const usuarioInicial = window.AutoservicioAuth.getUsuario().usuario;
  avisoVencidosEnCurso = true;
  try {
    const hoy = fechaHoyLocalIso();
    const consultas = [];
    if (puedeVencimientos) consultas.push(obtenerJsonResumen("/vencimientos").then((d) =>
      (Array.isArray(d?.vencimientos) ? d.vencimientos : [])
        .filter((x) => String(x?.vencimiento || "") === hoy)
        .map((x) => normalizarProductoVencidoParaAviso(x, "vencimientos"))
    ));
    if (puedeLotes) consultas.push(obtenerJsonResumen("/lotes").then((d) =>
      (Array.isArray(d?.lotes) ? d.lotes : [])
        .filter((x) => String(x?.vencimiento || "") === hoy)
        .map((x) => normalizarProductoVencidoParaAviso(x, "lotes"))
    ));
    const resultados = await Promise.allSettled(consultas);
    const items = combinarProductosVencidosParaAviso(resultados.flatMap((r) => r.status === "fulfilled" ? r.value : []));
    // Si una fuente habilitada falla, no marcamos el aviso como procesado: se reintentará
    // en la próxima apertura para no ocultar vencimientos por un error de red.
    if (resultados.every((r) => r.status === "fulfilled")) {
      if (!items.length) return;
      const confirmadas = new Set(await consultarConfirmacionesVencidos());
      if (window.AutoservicioAuth?.getUsuario?.()?.usuario !== usuarioInicial) return;
      const pendientes = items.filter(item => !confirmadas.has(identidadAvisoVencido(item)));
      if (pendientes.length) abrirAvisoProductosVencidos(pendientes);
    }
  } catch (error) {
    console.warn("No se pudo preparar el recordatorio de productos vencidos:", error);
  } finally {
    avisoVencidosEnCurso = false;
  }
}

function numeroVisibleResumen(valor) {
  const numero = Number(valor);
  return Number.isFinite(numero) && numero >= 0
    ? Math.round(numero).toLocaleString("es-AR")
    : "—";
}

async function obtenerJsonResumen(ruta) {
  const respuesta = await fetch(`${API_BASE_URL}${ruta}`, {
    headers: { Accept: "application/json" },
  });
  const data = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok || data?.ok === false)
    throw Object.assign(new Error(data?.mensaje || `No se pudo cargar ${ruta}`), {
      status: respuesta.status,
    });
  return data;
}

function minutosHoraResumen(valor) {
  const match = String(valor || "")
    .trim()
    .toUpperCase()
    .match(/^(\d{1,2})(?::(\d{2}))?(?:\s*([AP]M))?$/);
  if (!match) return null;
  let hora = Number(match[1]);
  const minuto = Number(match[2] || 0);
  if (match[3] === "PM" && hora < 12) hora += 12;
  if (match[3] === "AM" && hora === 12) hora = 0;
  if (hora < 0 || hora > 23 || minuto < 0 || minuto > 59) return null;
  return hora * 60 + minuto;
}

function minutoDentroRangoResumen(actual, inicio, fin) {
  const desde = minutosHoraResumen(inicio);
  const hasta = minutosHoraResumen(fin);
  if (desde === null || hasta === null || desde === hasta) return false;
  return hasta > desde
    ? actual >= desde && actual < hasta
    : actual >= desde || actual < hasta;
}

function turnoActivoResumen(valorTurno, turnos = [], minutoActual) {
  const valor = String(valorTurno || "").trim();
  const clave = valor.toLowerCase();
  if (!clave || ["franco", "vacaciones", "ausente", "licencia"].includes(clave))
    return false;
  const configurado = turnos.find(
    (turno) => String(turno?.id || "").trim().toLowerCase() === clave,
  );
  if (configurado) {
    if (minutoDentroRangoResumen(minutoActual, configurado.inicio, configurado.fin))
      return true;
    return configurado.tipo === "cortado" &&
      minutoDentroRangoResumen(minutoActual, configurado.inicio2, configurado.fin2);
  }
  const directo = valor.match(
    /^\s*(\d{1,2}(?::\d{2})?)\s*-\s*(\d{1,2}(?::\d{2})?)\s*$/,
  );
  return directo
    ? minutoDentroRangoResumen(minutoActual, directo[1], directo[2])
    : false;
}

function minutoActualArgentinaResumen() {
  const partes = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Argentina/Buenos_Aires",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const valor = (tipo) =>
    Number(partes.find((parte) => parte.type === tipo)?.value || 0);
  return valor("hour") * 60 + valor("minute");
}

function normalizarEmpleadoResumen(valor) {
  return String(valor || "").trim().toLowerCase().replace(/\s+/g, "");
}

function sumarDiasIsoResumen(fechaIso, dias) {
  const [y, m, d] = String(fechaIso).split("-").map(Number);
  const fecha = new Date(Date.UTC(y, m - 1, d));
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return fecha.toISOString().slice(0, 10);
}

function fechasSemanaActualResumen() {
  const hoy = fechaHoyLocalIso();
  const [y, m, d] = hoy.split("-").map(Number);
  const fecha = new Date(Date.UTC(y, m - 1, d));
  const diaSemana = fecha.getUTCDay();
  const lunes = sumarDiasIsoResumen(hoy, diaSemana === 0 ? -6 : 1 - diaSemana);
  return new Set(Array.from({ length: 7 }, (_, indice) => sumarDiasIsoResumen(lunes, indice)));
}

function normalizarFechaResumen(valor) {
  const texto = String(valor || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) return texto;
  const match = texto.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
  if (!match) return texto;
  return `${match[3]}-${String(match[2]).padStart(2, "0")}-${String(match[1]).padStart(2, "0")}`;
}

function detalleTareasInicioDesdeApi(tareas = [], sectores = []) {
  const hoy = fechaHoyLocalIso();
  const listaSectores = Array.isArray(sectores) ? sectores : [];
  const detalles = [];
  for (const tarea of Array.isArray(tareas) ? tareas : []) {
    const asignaciones = tarea?.asignaciones || {};
    const asignacionesDia = asignaciones[hoy] || Object.entries(asignaciones).find(
      ([fecha]) => normalizarFechaResumen(fecha) === hoy,
    )?.[1];
    if (!asignacionesDia || typeof asignacionesDia !== "object") continue;
    for (const [turno, asignacion] of Object.entries(asignacionesDia)) {
      if (!asignacion || typeof asignacion !== "object") continue;
      detalles.push({
        id: tarea?.id,
        nombre: tarea?.nombre || "Tarea",
        sector: tarea?.sector || "General",
        turno,
        estado: String(asignacion?.estado || "").trim().toLowerCase() === "completada"
          ? "completada"
          : "pendiente",
        responsables: Array.isArray(asignacion?.responsables)
          ? asignacion.responsables.map((nombre) => String(nombre || "").trim()).filter(Boolean)
          : [],
      });
    }
  }
  return {
    sectoresTareasInicio: listaSectores.map((sector) => ({
      id: sector?.id || sector?.nombre || "",
      nombre: sector?.nombre || sector?.id || "Sector",
      color: sector?.color || "#718096",
    })),
    tareasHoyDetalle: detalles,
  };
}

async function completarDetalleInicio(resumenBase = {}) {
  const resumen = { ...(resumenBase || {}) };
  const puede = (modulo) =>
    window.AutoservicioAuth?.puedeVerModulo?.(modulo) !== false;
  const usuarioActual = window.AutoservicioAuth?.getUsuario?.() || {};
  const rol = String(usuarioActual?.rol || "").trim().toLowerCase();
  const puedeElegirSector = ["administrador", "administracion", "supervisor"].includes(rol);
  const trabajos = [];

  // Horario PROGRAMADO del usuario: no se consultan ni muestran fichajes.
  if (puede("horarios")) {
    trabajos.push((async () => {
      try {
        const contexto = await obtenerJsonResumen("/horarios/contexto");
        const sectores = Array.isArray(contexto?.sectores) ? contexto.sectores : [];
        const hoy = fechaHoyLocalIso();
        const dia = Number(hoy.slice(8, 10));
        const usuario = window.AutoservicioAuth?.getUsuario?.() || {};
        const nombres = [usuario.nombreCompleto, usuario.nombre, usuario.usuario,
          [usuario.nombre, usuario.apellido].filter(Boolean).join(" ")]
          .map(normalizarEmpleadoResumen).filter(Boolean);
        if (!nombres.length) return;
        const calendarios = await Promise.allSettled(sectores.map(async (sector) => ({
          sector: sector?.nombre || sector?.id || "",
          data: await obtenerJsonResumen(`/horarios/calendario?sector=${encodeURIComponent(sector.id)}&mes=${encodeURIComponent(hoy.slice(0, 7))}`),
        })));
        for (const resultado of calendarios) {
          if (resultado.status !== "fulfilled") continue;
          const { sector, data } = resultado.value;
          const celda = (data?.celdas || []).find((item) =>
            Number(item?.dia) === dia && nombres.includes(normalizarEmpleadoResumen(item?.empleado)));
          if (!celda) continue;
          const clave = String(celda.turno || "").trim();
          const turno = (data?.turnos || []).find((item) =>
            String(item?.id || "").trim().toLowerCase() === clave.toLowerCase());
          const directo = clave.match(/^(\d{1,2}(?::\d{2})?)\s*-\s*(\d{1,2}(?::\d{2})?)$/);
          const rango = turno?.inicio && turno?.fin
            ? `${turno.inicio} - ${turno.fin}`
            : directo ? `${directo[1]} - ${directo[2]}` : "";
          if (rango) {
            resumen.horarioProgramadoHoy = rango;
            resumen.sectorHorarioHoy = sector;
          }
          break;
        }
      } catch (_) {
        // Sin calendario disponible se ofrece el acceso al módulo, sin inventar horarios.
      }
    })());
  }

  if (puede("vencimientos") && !Array.isArray(resumen.vencimientosHoyDetalle)) {
    trabajos.push(
      listarVencimientos()
        .then((vencimientos) => {
          const hoy = fechaHoyLocalIso();
          const items = (Array.isArray(vencimientos) ? vencimientos : [])
            .filter((item) => normalizarFechaResumen(item?.vencimiento) === hoy)
            .map((item) => ({
              id: item?.id,
              articulo: item?.articulo || item?.descripcion || "Sin descripción",
              codigo: item?.codigo || "",
              // listarVencimientos centraliza la compatibilidad de cantidad con
              // registros actuales y con el esquema anterior (total/salón/depósito).
              cantidad: Math.max(0, Number(item?.cantidad) || 0),
              rubro: item?.rubro || "Sin clasificar",
            }));
          resumen.vencimientosHoyDetalle = items;
          resumen.vencimientosHoy = items.length;
        })
        .catch(() => {
          resumen.vencimientosHoyDetalle = [];
        }),
    );
  }

  const faltaDetalleTareas =
    !Array.isArray(resumen.tareasHoyDetalle) ||
    !Array.isArray(resumen.sectoresTareasInicio);
  if (puede("tareas") && faltaDetalleTareas) {
    trabajos.push(
      Promise.all([obtenerJsonResumen("/tareas"), obtenerJsonResumen("/tareas/contexto")])
        .then(([dataTareas, contexto]) => {
          const derivado = detalleTareasInicioDesdeApi(
            dataTareas?.tareas || [],
            contexto?.sectores || [],
          );
          resumen.tareasHoyDetalle = derivado.tareasHoyDetalle;
          resumen.sectoresTareasInicio = derivado.sectoresTareasInicio;
          resumen.puedeElegirSectorTareasInicio = puedeElegirSector;
        })
        .catch(() => {
          resumen.tareasHoyDetalle = Array.isArray(resumen.tareasHoyDetalle)
            ? resumen.tareasHoyDetalle
            : [];
          resumen.sectoresTareasInicio = Array.isArray(resumen.sectoresTareasInicio)
            ? resumen.sectoresTareasInicio
            : [];
          resumen.puedeElegirSectorTareasInicio = puedeElegirSector;
        }),
    );
  }

  await Promise.all(trabajos);
  return resumen;
}

async function resumenInicioFallback() {
  const puede = (modulo) =>
    window.AutoservicioAuth?.puedeVerModulo?.(modulo) !== false;
  const resumen = {
    stockContado: null,
    vencimientosCriticos: null,
    personalEnTurno: null,
    tareasCompletadasHoy: null,
    tareasAsignadasHoy: null,
    tareasPorcentajeHoy: null,
    tareasCompletadasSemana: null,
    tareasAsignadasSemana: null,
    tareasPorcentajeSemana: null,
  };

  const trabajos = [];
  if (puede("inventario")) {
    trabajos.push(
      obtenerJsonResumen("/productos")
        .then((data) => {
          resumen.stockContado = (data.productos || []).filter(
            (producto) => Number(producto?.stock) > 0,
          ).length;
        })
        .catch(() => {}),
    );
  }
  if (puede("vencimientos")) {
    trabajos.push(
      obtenerJsonResumen("/vencimientos")
        .then((data) => {
          resumen.vencimientosCriticos = (data.vencimientos || []).filter((item) => {
            const dias = diasHastaVencimiento(item?.vencimiento);
            return Number.isFinite(dias) && dias >= 0 && dias <= 7;
          }).length;
        })
        .catch(() => {}),
    );
  }
  if (puede("horarios")) {
    trabajos.push(
      (async () => {
        try {
          const contexto = await obtenerJsonResumen("/horarios/contexto");
          const sectores = Array.isArray(contexto.sectores) ? contexto.sectores : [];
          const hoy = fechaHoyLocalIso();
          const mes = hoy.slice(0, 7);
          const dia = Number(hoy.slice(8, 10));
          const minutoActual = minutoActualArgentinaResumen();
          const respuestas = await Promise.allSettled(
            sectores.map((sector) =>
              obtenerJsonResumen(
                `/horarios/calendario?sector=${encodeURIComponent(sector.id)}&mes=${encodeURIComponent(mes)}`,
              ),
            ),
          );
          const presentes = new Set();
          respuestas.forEach((resultado) => {
            if (resultado.status !== "fulfilled") return;
            const data = resultado.value || {};
            const turnos = Array.isArray(data.turnos) ? data.turnos : [];
            (data.celdas || [])
              .filter((celda) => Number(celda?.dia) === dia)
              .forEach((celda) => {
                if (!turnoActivoResumen(celda.turno, turnos, minutoActual)) return;
                const empleado = normalizarEmpleadoResumen(celda.empleado);
                if (empleado) presentes.add(empleado);
              });
          });
          resumen.personalEnTurno = presentes.size;
        } catch {}
      })(),
    );
  }
  if (puede("tareas")) {
    trabajos.push(
      obtenerJsonResumen("/tareas")
        .then((data) => {
          const fechas = fechasSemanaActualResumen();
          let total = 0;
          let completadas = 0;
          (data.tareas || []).forEach((tarea) => {
            Object.entries(tarea?.asignaciones || {}).forEach(([fecha, asignacionesDia]) => {
              if (!fechas.has(fecha) || !asignacionesDia || typeof asignacionesDia !== "object")
                return;
              Object.values(asignacionesDia).forEach((asignacion) => {
                const responsables = Array.isArray(asignacion?.responsables)
                  ? asignacion.responsables.filter((nombre) => String(nombre || "").trim())
                  : [];
                total += responsables.length;
                if (String(asignacion?.estado || "").trim().toLowerCase() === "completada")
                  completadas += responsables.length;
              });
            });
          });
          resumen.tareasAsignadasSemana = total;
          resumen.tareasCompletadasSemana = completadas;
          resumen.tareasPorcentajeSemana = total
            ? Math.round((completadas / total) * 100)
            : 0;

          const hoy = fechaHoyLocalIso();
          let totalHoy = 0;
          let completadasHoy = 0;
          (data.tareas || []).forEach((tarea) => {
            const asignacionesDia = tarea?.asignaciones?.[hoy] || Object.entries(tarea?.asignaciones || {}).find(([fecha]) => normalizarFechaResumen(fecha) === hoy)?.[1];
            if (!asignacionesDia || typeof asignacionesDia !== "object") return;
            Object.values(asignacionesDia).forEach((asignacion) => {
              if (!asignacion || typeof asignacion !== "object") return;
              totalHoy += 1;
              if (String(asignacion?.estado || "").trim().toLowerCase() === "completada") completadasHoy += 1;
            });
          });
          resumen.tareasAsignadasHoy = totalHoy;
          resumen.tareasCompletadasHoy = completadasHoy;
          resumen.tareasPorcentajeHoy = totalHoy ? Math.round((completadasHoy / totalHoy) * 100) : 0;
        })
        .catch(() => {}),
    );
  }

  await Promise.all(trabajos);
  return resumen;
}


const TEXTO_BANO_INICIO_DEFAULT =
  "Controlá la rotación, responsables y confirmaciones de limpieza.";

function diasEntreIsoResumen(desde, hasta) {
  const parse = (valor) => {
    const m = String(valor || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  };
  const a = parse(desde), b = parse(hasta);
  return a == null || b == null ? null : Math.floor((b - a) / 86400000);
}

async function actualizarResponsableBanoInicio() {
  const estado = $("proBathroomStatus");
  if (!estado || window.AutoservicioAuth?.puedeVerModulo?.("bano") === false) return;
  estado.textContent = TEXTO_BANO_INICIO_DEFAULT;
  try {
    const [bano, usuarios] = await Promise.all([
      obtenerJsonResumen("/tareas/bano"),
      obtenerJsonResumen("/tareas/bano/usuarios"),
    ]);
    const cfg = bano?.config || {};
    const participantes = Array.isArray(cfg.participantes)
      ? cfg.participantes.map((x) => String(x || "").trim()).filter(Boolean)
      : [];
    if (!participantes.length) return;

    const hoy = fechaHoyLocalIso();
    const ancla = String(cfg.fechaAncla || cfg.fechaInicio || hoy);
    const dias = diasEntreIsoResumen(ancla, hoy);
    if (!Number.isFinite(dias)) return;
    if (((dias % 2) + 2) % 2 !== 0) {
      estado.textContent = "Día de descanso: hoy no corresponde limpieza.";
      return;
    }

    const turno = Math.floor(dias / 2);
    const indice = ((turno % participantes.length) + participantes.length) % participantes.length;
    // Una reasignación confirmada en PostgreSQL tiene prioridad sobre el cálculo
    // de la rotación. Evita que Inicio contradiga al módulo de Limpieza.
    const registroHoy = Array.isArray(cfg.historial)
      ? cfg.historial.find((x) => String(x?.fecha || "") === hoy)
      : null;
    const clave = String(registroHoy?.responsable || participantes[indice]).trim();
    const listaUsuarios = Array.isArray(usuarios?.usuarios) ? usuarios.usuarios : [];
    const usuarioAsignado = listaUsuarios.find((u) =>
      [u?.usuario, u?.nombre].some((v) => String(v || "").trim().toLowerCase() === clave.toLowerCase()),
    );
    if (!usuarioAsignado) {
      estado.textContent = "Responsable pendiente de verificar en Limpieza del baño.";
      return;
    }
    const nombre = String(usuarioAsignado.nombre || usuarioAsignado.usuario).trim();
    if (nombre) estado.textContent = `Hoy le toca limpiar a ${nombre}.`;
  } catch (_) {
    // El banner conserva el texto neutro si el resumen de baño no está disponible.
  }
}

function claveSectorResumen(valor) {
  return String(valor || "")
    .trim()
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function renderVencimientosHoyInicio(resumen = {}) {
  const box = $("proHomeVencimientosHoy");
  if (!box) return;
  const items = Array.isArray(resumen.vencimientosHoyDetalle)
    ? resumen.vencimientosHoyDetalle
    : [];
  if (!items.length) {
    box.innerHTML = `<div class="pro-home-live-empty"><span class="pro-module-icon pro-orange"><svg class="app-icon"><use href="#icon-calendar"></use></svg></span><div><strong>Sin productos vencidos hoy</strong><small>No hay productos registrados con fecha de vencimiento de hoy.</small></div></div>`;
    return;
  }
  box.innerHTML = items
    .map((item) => {
      const rubro = escapeHTML(nombreRubroVencimiento(item?.rubro));
      const articulo = escapeHTML(item?.articulo || "Sin descripción");
      const cantidad = Math.max(0, Number(item?.cantidad) || 0);
      return `<div class="pro-home-live-row pro-home-expiry-row"><span class="pro-home-live-icon pro-home-live-icon-expiry"><svg class="app-icon"><use href="#icon-calendar"></use></svg></span><strong>${articulo}</strong><span class="pro-home-live-meta">${rubro}</span><span class="pro-home-live-badge is-danger">${cantidad} ${cantidad === 1 ? "unidad" : "unidades"}</span></div>`;
    })
    .join("");
}

function renderTareasHoyInicio(resumen = {}) {
  const box = $("proHomeTareasHoy");
  const select = $("proHomeTaskSector");
  const wrap = $("proHomeTaskSectorWrap");
  const label = $("proHomeTaskSectorLabel");
  if (!box || !select || !wrap || !label) return;

  const sectores = Array.isArray(resumen.sectoresTareasInicio)
    ? resumen.sectoresTareasInicio
    : [];
  const tareas = Array.isArray(resumen.tareasHoyDetalle)
    ? resumen.tareasHoyDetalle
    : [];
  const puedeElegir = resumen.puedeElegirSectorTareasInicio === true;
  const valorAnterior = select.value;
  select.innerHTML = sectores
    .map((sector) => `<option value="${escapeHTML(sector.id || sector.nombre || "")}">${escapeHTML(sector.nombre || sector.id || "Sector")}</option>`)
    .join("");
  configurarSelectApp("proHomeTaskSector");
  reconstruirOpcionesSelectApp(select);

  const usuarioActual = window.AutoservicioAuth?.getUsuario?.() || {};
  const sectorUsuario = String(usuarioActual.sector || "").trim();
  const valoresDisponibles = [...select.options].map((opcion) => opcion.value);
  const preferido = valoresDisponibles.includes(valorAnterior)
    ? valorAnterior
    : valoresDisponibles.includes(sectorUsuario)
      ? sectorUsuario
      : valoresDisponibles[0] || "";
  select.value = preferido;
  sincronizarSelectApp(select);

  wrap.classList.toggle("oculto", !puedeElegir);
  const sectorActivo = sectores.find((sector) =>
    [sector?.id, sector?.nombre].some(
      (valor) => claveSectorResumen(valor) === claveSectorResumen(select.value || preferido),
    ),
  );
  label.textContent = puedeElegir ? "" : sectorActivo?.nombre || sectorUsuario || "Mi sector";
  label.classList.toggle("oculto", puedeElegir);

  if (select.dataset.homeBound !== "1") {
    select.dataset.homeBound = "1";
    select.addEventListener("change", () => renderTareasHoyInicio(resumenInicioDatosActuales || {}));
  }

  const clavesSector = new Set(
    [sectorActivo?.id, sectorActivo?.nombre, select.value]
      .map(claveSectorResumen)
      .filter(Boolean),
  );
  const visibles = tareas.filter((tarea) => clavesSector.has(claveSectorResumen(tarea?.sector)));
  const total = $("proHomeTaskTotal");
  if (total) total.textContent = `${visibles.length} ${visibles.length === 1 ? "tarea" : "tareas"}`;
  if (!visibles.length) {
    box.innerHTML = `<div class="pro-home-live-empty"><span class="pro-module-icon pro-purple"><svg class="app-icon"><use href="#icon-tasks"></use></svg></span><div><strong>Sin tareas para hoy</strong><small>No hay tareas asignadas para ${escapeHTML(sectorActivo?.nombre || select.value || "este sector")}.</small></div></div>`;
    return;
  }

  box.innerHTML = visibles
    .map((tarea) => {
      const completada = tarea?.estado === "completada";
      const responsables = Array.isArray(tarea?.responsables) ? tarea.responsables.filter(Boolean) : [];
      const detalle = [tarea?.turno === "tarde" ? "Tarde" : "Mañana", responsables.join(", ")].filter(Boolean).join(" · ");
      return `<div class="pro-home-live-row pro-home-task-row"><span class="pro-home-task-dot ${completada ? "is-complete" : ""}"></span><strong>${escapeHTML(tarea?.nombre || "Tarea")}</strong><span class="pro-home-live-meta">${escapeHTML(detalle)}</span><span class="pro-home-live-badge ${completada ? "is-success" : "is-pending"}">${completada ? "Completada" : "Pendiente"}</span></div>`;
    })
    .join("");
}

function aplicarResumenInicio(resumen = {}) {
  resumenInicioDatosActuales = resumen;
  const horario = $("victorHomeShiftTime");
  const sectorHorario = $("victorHomeShiftSector");
  const etiquetaHorario = $("victorHomeShiftLabel");
  if (horario) horario.textContent = resumen.horarioProgramadoHoy || "Consultá tu calendario";
  if (sectorHorario) sectorHorario.textContent = resumen.horarioProgramadoHoy
    ? (resumen.sectorHorarioHoy || "Turno programado")
    : "Tus turnos y horarios asignados";
  if (etiquetaHorario) etiquetaHorario.textContent = resumen.horarioProgramadoHoy
    ? "Horario asignado" : "Tu calendario de turnos";
  const stock = $("proMetricStock");
  const vencimientos = $("proMetricVenc");
  const personal = $("proMetricPersonal");
  if (stock) stock.textContent = numeroVisibleResumen(resumen.stockContado);
  if (vencimientos)
    vencimientos.textContent = numeroVisibleResumen(resumen.vencimientosCriticos);
  if (personal)
    personal.textContent = numeroVisibleResumen(resumen.personalEnTurno);
  const detalleHoy = Array.isArray(resumen.tareasHoyDetalle) ? resumen.tareasHoyDetalle : [];
  const completadasHoy = Number.isFinite(Number(resumen.tareasCompletadasHoy))
    ? Number(resumen.tareasCompletadasHoy)
    : detalleHoy.filter((item) => item?.estado === "completada").length;
  const asignadasHoy = Number.isFinite(Number(resumen.tareasAsignadasHoy))
    ? Number(resumen.tareasAsignadasHoy)
    : detalleHoy.length;

  const progreso = $("proMetricTareasProgress");
  const porcentaje = Math.max(0, Math.min(100, Number.isFinite(Number(resumen.tareasPorcentajeHoy))
    ? Number(resumen.tareasPorcentajeHoy)
    : (asignadasHoy ? Math.round((completadasHoy / asignadasHoy) * 100) : 0)));
  if (progreso) {
    progreso.style.width = `${porcentaje}%`;
    progreso.setAttribute("aria-valuenow", String(porcentaje));
    progreso.title = `${numeroVisibleResumen(completadasHoy)} de ${numeroVisibleResumen(asignadasHoy)} tareas completadas hoy`;
  }
  document.querySelectorAll("#pantallaInicio [data-victor-module]").forEach((card) => {
    const modulo = card.dataset.victorModule;
    const permitido = window.AutoservicioAuth?.puedeAccederModulo?.(modulo) === true;
    card.classList.toggle("oculto", !permitido);
  });
  renderVencimientosHoyInicio(resumen);
  renderTareasHoyInicio(resumen);
}

async function actualizarResumenInicio({ forzar = false } = {}) {
  if (!window.AutoservicioAuth?.getUsuario?.()) return;
  if (!forzar && Date.now() - resumenInicioUltimaCarga < RESUMEN_INICIO_TTL) return;
  if (resumenInicioPromesa) return resumenInicioPromesa;

  resumenInicioPromesa = (async () => {
    let resumen = null;
    try {
      resumen = await obtenerJsonResumen("/dashboard/resumen");
    } catch (error) {
      // Compatibilidad con servidores que todavía no tienen el endpoint agregado.
      resumen = await resumenInicioFallback();
    }
    // El servidor publicado puede tener todavía la versión anterior de /dashboard/resumen.
    // Completamos los bloques de Inicio con los endpoints existentes, sin depender del deploy nuevo.
    resumen = await completarDetalleInicio(resumen || {});
    aplicarResumenInicio(resumen || {});
    await actualizarResponsableBanoInicio();
    resumenInicioUltimaCarga = Date.now();
  })().finally(() => {
    resumenInicioPromesa = null;
  });
  return resumenInicioPromesa;
}

window.addEventListener("autoservicio:bano-actualizado", () => {
  if (document.body.dataset.screen === "inicio") void actualizarResponsableBanoInicio();
});

function prepararAccesosMetricasInicio() {
  document.querySelectorAll("#pantallaInicio [data-dashboard-target]").forEach((tarjeta) => {
    if (tarjeta.hasAttribute("data-modulo")) return; // Ya navega mediante configurarEventos.
    if (tarjeta.dataset.dashboardBound === "1") return;
    tarjeta.dataset.dashboardBound = "1";
    const abrir = () => window.AutoservicioNavigate?.(tarjeta.dataset.dashboardTarget);
    tarjeta.addEventListener("click", abrir);
    tarjeta.addEventListener("keydown", (event) => {
      if (!["Enter", " "].includes(event.key)) return;
      event.preventDefault();
      abrir();
    });
  });
}

function configurarFechasMinimasVencimientos() {
  const hoy = fechaHoyLocalIso();
  if (elementos.vencFechaInput) elementos.vencFechaInput.min = hoy;
  if (elementos.vencEditFechaInput) elementos.vencEditFechaInput.min = hoy;
}

async function inicializar() {
  ocultarSplash();
  const pantallaInicial = history.state?.pantalla || "inicio";
  pantallaActualApp = pantallaInicial;
  registrarEstadoNavegacion(pantallaInicial, true);
  intentarBloquearOrientacion();
  actualizarUbicacion(ubicacionActual);
  actualizarConteosUbicacion({ salon: 0, deposito: 0 });
  activarBotonGuardar(false);
  actualizarEstadoCamara(false);
  mostrarScannerCerrado();
  limpiarProducto();
  desactivarModoCantidad();
  configurarFeedback({ sonidos: true, vibracion: true });
  configurarEventos();
  prepararAccesosMetricasInicio();
  configurarFechasMinimasVencimientos();
  inicializarReposicion();

  // Restaurar la pantalla real mediante el flujo normal del módulo. Así, al
  // recargar no solo conservamos la vista: también volvemos a ejecutar la carga
  // de datos que corresponde a Inventario, Vencimientos, Administración, etc.
  await entrarPantalla(pantallaInicial, { forzar: true, desdeHistorial: true });
  if (pantallaInicial === "admin" && window.AutoservicioAuth?.puedeAdministrar?.()) {
    const vistaAdmin = sessionStorage.getItem("autoservicio_admin_vista") || "inicio";
    await window.AdminModule?.abrirTab?.(vistaAdmin);
  }

  // Evitar una lectura protegida antes de validar la sesión. Inventario se
  // recarga al recibir `autoservicio:sesion` y también al entrar al módulo.
  if (window.AutoservicioAuth?.getToken?.()) await cargarProductos();
}

async function entrarPantalla(nombre, opciones = {}) {
  if (nombre === "inventario" || nombre === "productos") nombre = "cargados";
  const pantallaAnterior = pantallaActualApp;
  const moduloAnterior = moduloDePantalla(pantallaAnterior);
  let moduloNuevo = moduloDePantalla(nombre);
  if (!window.AutoservicioAuth?.puedeAccederModulo?.(moduloNuevo)) {
    window.AutoservicioDialog?.alert?.({
      title: "Sin permiso",
      message: "No tenés acceso a este módulo.",
    });
    nombre = "inicio";
    moduloNuevo = "inicio";
  }
  if (!opciones.forzar) {
    if (pantallaActualApp === "anotar" && nombre !== "anotar") {
      resolverSalidaReposicion(() => entrarPantalla(nombre, { forzar: true }));
      return;
    }
    if (productoEditando && nombre !== "editarProducto") {
      resolverSalidaProducto(() => entrarPantalla(nombre, { forzar: true }));
      return;
    }
    if (estaEditandoVencimiento() && nombre !== "vencimientos") {
      resolverSalidaVencimiento(() => entrarPantalla(nombre, { forzar: true }));
      return;
    }
  }
  if (moduloAnterior !== moduloNuevo && moduloAnterior !== "inicio")
    reiniciarEstadoModulo(moduloAnterior);

  if (nombre !== "inventario") cerrarScanner(true);
  if (nombre !== "vencimientos") {
    cerrarScannerVencimientos(false);
    elementos.vencCargaModal?.classList.add("oculto");
    elementos.vencCargaModal?.setAttribute("aria-hidden", "true");
    document.body.classList.remove("venc-scan-open");
  }
  if (nombre !== "precios") window.PreciosModule?.desactivar?.();
  if (nombre !== "etiquetas") window.EtiquetasModule?.desactivar?.();
  if (nombre !== "horarios") window.HorariosModule?.desactivar?.();
  if (nombre !== "tareas") window.TareasModule?.desactivar?.();
  if (nombre !== "bano") window.BanoModule?.desactivar?.();
  if (nombre !== "catalogo") window.CatalogoAdminModule?.desactivar?.();
  if (nombre !== "lotes") window.LotesModule?.desactivar?.();

  if (elementos.buscadorProducto) elementos.buscadorProducto.value = "";
  if (elementos.vencBuscador) elementos.vencBuscador.value = "";
  busquedaVencimientos = "";

  if (nombre === "cargados") {
    tabProductosActual = "cargados";
  }

  cambiarPantalla(nombre);
  pantallaActualApp = nombre;
  actualizarFabInventario();
  actualizarFabVencimientos();
  if (!opciones.desdeHistorial && pantallaAnterior !== nombre) {
    const navegacionInternaInventario =
      moduloAnterior === "inventario" && moduloNuevo === "inventario";
    registrarEstadoNavegacion(nombre, navegacionInternaInventario);
  }

  if (nombre === "productos" || nombre === "cargados")
    mostrarCargandoEn($("resultadoBusqueda"), "Cargando productos...");
  if (["inventario", "productos", "cargados", "ajustes"].includes(nombre)) {
    await sincronizarEnSegundoPlano();
    if (nombre === "productos" || nombre === "cargados") refrescarProductos();
  }
  if (nombre === "vencimientos") cambiarTabVencimientos("cargar");
  if (nombre === "lotes") await window.LotesModule?.activar?.();
  if (nombre === "cartelOferta") {
    renderBandejaCartelesOferta();
    renderListadoCartelesOfertas();
    cargarOfertasCompartidasCarteles();
  }
  if (["cargados", "vencimientos"].includes(nombre)) {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.scrollTo({ top: 0, left: 0, behavior: "auto" });
      });
    });
  }
  if (nombre === "inicio") actualizarResumenInicio();
  if (nombre === "anotar") {
    prepararReposicion();
    await refrescarReposicion();
  }
  if (nombre === "precios") await window.PreciosModule?.activar?.();
  if (nombre === "etiquetas") await window.EtiquetasModule?.activar?.();
  if (nombre === "horarios") window.HorariosModule?.activar?.();
  if (nombre === "tareas") window.TareasModule?.activar?.();
  if (nombre === "bano") await window.BanoModule?.activar?.();
  if (nombre === "catalogo") {
    const botonVolver = $("adminHeaderBackBtn");
    if (botonVolver) {
      botonVolver.setAttribute("aria-label", "Volver a Administración");
      botonVolver.setAttribute("title", "Volver a Administración");
    }
    await window.CatalogoAdminModule?.activar?.();
  }
  if (nombre === "admin" && !window.AutoservicioAuth?.puedeAdministrar?.()) {
    cambiarPantalla("inicio");
  }
}

window.AutoservicioNavigate = entrarPantalla;

async function abrirDestinoInicial() {
  const params = new URLSearchParams(window.location.search);
  const modulo = params.get("modulo");
  let manejado = false;

  if (modulo === "inventario") {
    await entrarPantalla("cargados");
    manejado = true;
  } else if (modulo === "anotar") {
    await entrarPantalla("anotar");
    manejado = true;
  } else if (modulo === "precios") {
    await entrarPantalla("precios");
    manejado = true;
  } else if (modulo === "etiquetas") {
    await entrarPantalla("etiquetas");
    manejado = true;
  } else if (modulo === "horarios") {
    await entrarPantalla("horarios");
    manejado = true;
  } else if (modulo === "tareas") {
    const vista = params.get("vista");
    if (vista === "bano") {
      await entrarPantalla("bano");
    } else {
      await entrarPantalla("tareas");
      const fecha = params.get("fecha");
      if (fecha) window.TareasModule?.seleccionarFecha?.(fecha);
    }
    manejado = true;
  } else if (modulo === "bano") {
    await entrarPantalla("bano");
    manejado = true;
  } else if (modulo === "lotes") {
    await entrarPantalla("lotes");
    manejado = true;
  } else if (modulo === "vencimientos") {
    await entrarPantalla("vencimientos");
    cambiarTabVencimientos("proximos");
    manejado = true;
  } else if (modulo === "catalogo") {
    await entrarPantalla("catalogo");
    manejado = true;
  } else if (modulo === "admin") {
    await entrarPantalla("admin");
    manejado = true;
  }

  if (manejado)
    window.history.replaceState({}, document.title, window.location.pathname);
}


window.addEventListener("popstate", (event) => {
  if (navegacionInternaActiva) return;
  navegacionInternaActiva = true;
  const destino = event.state?.pantalla || "inicio";
  entrarPantalla(destino, { forzar: true, desdeHistorial: true }).finally(
    () => {
      navegacionInternaActiva = false;
    },
  );
});
window.addEventListener("orientationchange", intentarBloquearOrientacion);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) intentarBloquearOrientacion();
});

function configurarEventos() {
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => entrarPantalla(btn.dataset.pantalla));
  });

  document.querySelectorAll("[data-inventory-tab]").forEach((btn) => {
    btn.addEventListener("click", () =>
      entrarPantalla(btn.dataset.inventoryTab),
    );
  });

  document.querySelectorAll("[data-modulo]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const destino = btn.dataset.modulo;
      entrarPantalla(destino);
    });
  });

  elementos.inventarioFab?.addEventListener("click", abrirCargaInventario);
  elementos.btnInventarioCargarDesktop?.addEventListener(
    "click",
    abrirCargaInventario,
  );
  elementos.btnAbrirScanner.addEventListener("click", abrirScannerManual);
  elementos.btnManualDesdeScanner?.addEventListener(
    "click",
    abrirIngresoManualDesdeScanner,
  );
  elementos.btnCerrarScanner.addEventListener("click", () =>
    cerrarCargaInventario("Carga cerrada"),
  );
  elementos.btnCodigoManualToggle.addEventListener(
    "click",
    alternarCargaManual,
  );
  elementos.btnBuscarManual.addEventListener("click", procesarCodigoManual);
  elementos.codigoManualInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") procesarCodigoManual();
  });
  elementos.codigoManualInput.addEventListener("input", () =>
    renderSugerenciasManual("inventario"),
  );
  elementos.btnSalon.addEventListener("click", () => cambiarUbicacion("salon"));
  elementos.btnDeposito.addEventListener("click", () =>
    cambiarUbicacion("deposito"),
  );

  elementos.btnGuardarCantidad.addEventListener("click", guardarCantidadActual);
  elementos.cantidadInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") guardarCantidadActual();
  });
  elementos.btnMenosCantidad.addEventListener("click", () =>
    cambiarCantidad(elementos.cantidadInput, -1, 1),
  );
  elementos.btnMasCantidad.addEventListener("click", () =>
    cambiarCantidad(elementos.cantidadInput, 1, 1),
  );

  elementos.checkSonidos?.addEventListener(
    "change",
    actualizarPreferenciasFeedback,
  );
  elementos.checkVibracion?.addEventListener(
    "change",
    actualizarPreferenciasFeedback,
  );

  elementos.buscadorProducto.addEventListener("input", refrescarProductos);
  elementos.btnVolverProductos.addEventListener(
    "click",
    cancelarEdicionProducto,
  );
  $("pantallaEditarProducto")?.addEventListener("click", (event) => {
    if (event.target === $("pantallaEditarProducto")) cancelarEdicionProducto();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && productoEditando) cancelarEdicionProducto();
  });

  elementos.editarSalon.addEventListener("input", actualizarTotalEditor);
  elementos.editarDeposito.addEventListener("input", actualizarTotalEditor);
  elementos.btnMenosSalon.addEventListener("click", () =>
    cambiarCantidad(elementos.editarSalon, -1, 0, actualizarTotalEditor),
  );
  elementos.btnMasSalon.addEventListener("click", () =>
    cambiarCantidad(elementos.editarSalon, 1, 0, actualizarTotalEditor),
  );
  elementos.btnMenosDeposito.addEventListener("click", () =>
    cambiarCantidad(elementos.editarDeposito, -1, 0, actualizarTotalEditor),
  );
  elementos.btnMasDeposito.addEventListener("click", () =>
    cambiarCantidad(elementos.editarDeposito, 1, 0, actualizarTotalEditor),
  );
  elementos.btnGuardarCorreccion.addEventListener("click", guardarCorreccion);
  elementos.btnEliminarStockInventario?.addEventListener(
    "click",
    eliminarStockInventario,
  );

  elementos.vencimientosFab?.addEventListener(
    "click",
    abrirCargaVencimientosModal,
  );
  $("btnVencCargaHeader")?.addEventListener(
    "click",
    abrirCargaVencimientosModal,
  );
  elementos.btnVencCerrarModal?.addEventListener("click", () =>
    cerrarCargaVencimientosModal(),
  );
  elementos.btnVencManualDesdeScanner?.addEventListener(
    "click",
    abrirIngresoManualVencimientosDesdeScanner,
  );
  elementos.btnVencAbrirScanner?.addEventListener(
    "click",
    abrirScannerVencimientos,
  );

  elementos.btnVencManualToggle?.addEventListener(
    "click",
    alternarCargaManualVencimientos,
  );
  elementos.btnVencBuscarManual?.addEventListener(
    "click",
    procesarCodigoManualVencimientos,
  );
  elementos.vencCodigoManualInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") procesarCodigoManualVencimientos();
  });
  elementos.vencCodigoManualInput?.addEventListener("input", () =>
    renderSugerenciasManual("vencimientos"),
  );
  [elementos.vencSalonInput, elementos.vencDepositoInput].forEach((input) =>
    input?.addEventListener("input", actualizarTotalVencimiento),
  );
  document.addEventListener("click", (event) => {
    const boton = event.target.closest("[data-venc-step][data-venc-target]");
    if (!boton) return;
    ajustarStockVencimientoDesdeBoton(boton);
  });
  elementos.vencFechaInput?.addEventListener("change", () =>
    actualizarAvisoVencimientoProducto(elementos.vencFechaInput.value || ""),
  );
  elementos.btnVencGuardar?.addEventListener("click", guardarVencimientoActual);
  elementos.vencBuscador?.addEventListener("input", () => {
    busquedaVencimientos = elementos.vencBuscador.value || "";
    renderListadoVencimientos();
  });
  $("vencOrdenSelect")?.addEventListener("change", (event) => {
    ordenVencimientos = event.target.value || "proximo";
    renderListadoVencimientos();
  });
  $("vencVistaGrid")?.addEventListener("click", () =>
    cambiarVistaVencimientos("grid"),
  );
  $("vencVistaLista")?.addEventListener("click", () =>
    cambiarVistaVencimientos("lista"),
  );
  elementos.vencTabBtns?.forEach((btn) => {
    btn.addEventListener("click", () => {
      cambiarTabVencimientos(btn.dataset.vencTab || "cargar");
    });
  });
  elementos.vencListado?.addEventListener(
    "click",
    manejarClickListadoVencimientos,
  );
  elementos.vencListado?.addEventListener("pointerdown", iniciarPulsacionLargaVencimiento);
  elementos.vencListado?.addEventListener("pointermove", moverPulsacionLargaVencimiento);
  elementos.vencListado?.addEventListener("pointerup", cancelarPulsacionLargaVencimiento);
  elementos.vencListado?.addEventListener("pointercancel", cancelarPulsacionLargaVencimiento);
  elementos.vencResumen?.addEventListener(
    "click",
    manejarClickResumenVencimientos,
  );
  elementos.btnVencModalCerrar?.addEventListener("click", () =>
    resolverSalidaVencimiento(cerrarModalVencimiento),
  );
  elementos.btnVencEliminarAbrir?.addEventListener(
    "click",
    mostrarConfirmacionEliminarVencimiento,
  );
  elementos.btnVencCancelarEliminar?.addEventListener(
    "click",
    () => vencimientoSeleccionado && mostrarEdicionVencimiento(),
  );
  elementos.btnVencGuardarEdicion?.addEventListener(
    "click",
    guardarEdicionVencimiento,
  );
  elementos.btnVencHistorialProducto?.addEventListener("click", () => {
    if (!vencimientoSeleccionado) return;
    const codigo = vencimientoSeleccionado.codigo || "";
    const nombre = vencimientoSeleccionado.articulo || "";
    resolverSalidaVencimiento(() => {
      cerrarModalVencimiento();
      if (!window.AutoservicioAbrirHistorialProductoVencimiento?.(codigo, nombre)) {
        mostrarMensaje("No tenés permiso para consultar el historial de vencimientos.", "error");
      }
    });
  });
  $("cartelesSeleccionarTodos")?.addEventListener("click", seleccionarCartelesDisponibles);
  $("cartelesOfertasLista")?.addEventListener("change", cambiarSeleccionCartel);
  $("cartelesOfertaModal")?.addEventListener("click", (event) => { if (event.target.closest("[data-cerrar-cartel]")) cerrarModalOfertaCartel(); });
  $("btnCartelCancelar")?.addEventListener("click", cerrarModalOfertaCartel);
  $("adminHeaderBackBtn")?.addEventListener("click", (event) => {
    if (document.body.dataset.screen !== "cartelOferta") return;
    event.preventDefault();
    event.stopImmediatePropagation();
    volverDesdeCartelOferta();
  }, true);
  $("adminHeaderBackBtn")?.addEventListener("click", (event) => {
    if (document.body.dataset.screen !== "catalogo") return;
    event.preventDefault();
    event.stopImmediatePropagation();
    void entrarPantalla("admin");
  }, true);
  $("btnCartelGuardar")?.addEventListener("click", guardarCartelOfertaActual);
  $("btnCartelImprimirHoja")?.addEventListener("click", imprimirHojaCartelesOferta);
  document.querySelectorAll('input[name="cartelPromoTipo"]').forEach((input) =>
    input.addEventListener("change", actualizarConfiguradorCartelOferta),
  );
  ["cartelPrecioActual", "cartelDescuento", "cartelPrecioDescuento", "cartelPrecioPromo", "cartelValidoHasta"].forEach((id) =>
    $(id)?.addEventListener("input", actualizarConfiguradorCartelOferta),
  );
  $("cartelOfertaBandeja")?.addEventListener("click", manejarAccionBandejaCarteles);
  elementos.btnVencConfirmarEliminar?.addEventListener(
    "click",
    confirmarEliminarVencimiento,
  );
  [elementos.vencEditSalonInput, elementos.vencEditDepositoInput].forEach((input) =>
    input?.addEventListener("input", actualizarTotalEdicionVencimiento),
  );
  $("vencEditRubroInput")?.addEventListener(
    "change",
    limpiarErrorEdicionVencimiento,
  );
  $("btnCambiosContinuar")?.addEventListener("click", () => {
    cerrarModalCambiosPendientes();
    resolucionCambiosPendientes?.continuar?.();
    resolucionCambiosPendientes = null;
  });
  $("btnCambiosDescartar")?.addEventListener("click", () => {
    const fn = resolucionCambiosPendientes?.descartar;
    cerrarModalCambiosPendientes();
    resolucionCambiosPendientes = null;
    fn?.();
  });
  $("btnCambiosGuardar")?.addEventListener("click", async () => {
    const fn = resolucionCambiosPendientes?.guardar;
    cerrarModalCambiosPendientes();
    resolucionCambiosPendientes = null;
    await fn?.();
  });
}

function cambiarTabVencimientos() {
  vencTabActual = "proximos";
  filtroVencimientos = "todos";
  filtroRubroVencimientos = "todos";
  actualizarEtiquetaFiltros();
  actualizarVisibilidadPanelesVencimientos();
  actualizarFabVencimientos();
  renderListadoVencimientos();
  cargarListadoVencimientos();
}

function actualizarVisibilidadPanelesVencimientos() {
  $("vencResumenCard")?.classList.remove("oculto");
  elementos.vencBuscador?.classList.remove("oculto");
  $("vencRubrosFiltros")?.classList.remove("oculto");
}

function sincronizarRubrosVencimientos() {
  const bar = $("vencRubrosFiltros");
  bar?.querySelectorAll("button[data-venc-rubro]").forEach((btn) =>
    btn.classList.toggle(
      "activo",
      (btn.dataset.vencRubro || "todos") === filtroRubroVencimientos,
    ),
  );
}

function actualizarEtiquetaFiltros() {
  sincronizarRubrosVencimientos();
}

function aplicarFiltroVencimientos(filtro) {
  filtroVencimientos = filtro || "todos";
  vencTabActual = "proximos";
  actualizarEtiquetaFiltros();
  renderListadoVencimientos();
}

function manejarClickResumenVencimientos(event) {
  const card = event.target.closest("[data-venc-resumen]");
  if (!card) return;
  const bucket = card.dataset.vencResumen || "todos";
  // Los contadores funcionan como un acordeón: conservar visibles los cuatro
  // encabezados y desplegar únicamente el rango seleccionado.
  filtroVencimientos = "todos";
  gruposVencimientosAbiertos.clear();
  if (["7", "15", "30", "vencidos", "prioridad"].includes(bucket)) {
    gruposVencimientosAbiertos.add(bucket);
  }
  vencTabActual = "proximos";
  actualizarEtiquetaFiltros();
  renderListadoVencimientos();
}

async function cargarProductos() {
  try {
    activarBotonGuardar(false);
    productoActual = null;
    productoEditando = null;
    limpiarProducto("Conectando con Google Sheets...");
    desactivarModoCantidad();
    mostrarMensaje("Cargando productos...", "ok");

    const cantidad = await cargarProductosDesdeServidor();

    actualizarConteosUbicacion(obtenerConteosUbicacion());
    limpiarProducto("Esperando escaneo...");
    refrescarProductos();

    mostrarMensaje("Google Sheets conectado", "ok");
    reproducirConfirmacion("guardado");
    iniciarSincronizacionAutomatica();
    mostrarScannerCerrado();
  } catch (error) {
      limpiarProducto("Error de conexión");
    mostrarMensaje(error.message, "error");
    reproducirConfirmacion("error");
    console.error(error);
  }
}

function cambiarUbicacion(ubicacion) {
  ubicacionActual = ubicacion;
  actualizarUbicacion(ubicacion);
  mostrarMensaje(
    `Ubicación: ${ubicacion === "salon" ? "Salón" : "Depósito"}`,
    "ok",
  );
}

function mostrarScannerCerrado() {
  if (elementos.cameraCard) elementos.cameraCard.classList.add("oculto");
  if (elementos.scanPanel) elementos.scanPanel.classList.remove("oculto");
}

function mostrarScannerAbierto() {
  if (elementos.scanPanel) elementos.scanPanel.classList.add("oculto");
  if (elementos.cameraCard) elementos.cameraCard.classList.remove("oculto");
}

function ocultarControlesEscaneo() {
  if (elementos.scanPanel) elementos.scanPanel.classList.add("oculto");
  if (elementos.cameraCard) elementos.cameraCard.classList.add("oculto");
}

function limpiarSugerenciasManual(tipo) {
  const contenedor =
    tipo === "vencimientos"
      ? elementos.vencManualSugerencias
      : elementos.manualSugerencias;
  if (!contenedor) return;
  contenedor.innerHTML = "";
  contenedor.classList.add("oculto");
}

async function renderSugerenciasManual(tipo) {
  const input =
    tipo === "vencimientos"
      ? elementos.vencCodigoManualInput
      : elementos.codigoManualInput;
  const contenedor =
    tipo === "vencimientos"
      ? elementos.vencManualSugerencias
      : elementos.manualSugerencias;
  if (!input || !contenedor) return;
  const consulta = String(input.value || "").trim();
  if (consulta.length < 2) {
    limpiarSugerenciasManual(tipo);
    return;
  }
  let resultados = [];
  if (tipo === "vencimientos") {
    try {
      await cargarCatalogoMaestroDesdeServidor();
    } catch (error) {
      console.warn("No se pudo cargar Productos para Vencimientos", error);
    }
    resultados = buscarProductosMaestrosPorTexto(consulta, 5);
  } else {
    // Inventario debe poder buscar tanto en el catálogo maestro como entre
    // productos que ya existen en Inventario. Así no queda inutilizable si el
    // catálogo maestro tarda, falla o todavía no fue refrescado.
    try {
      await cargarCatalogoMaestroDesdeServidor();
    } catch (error) {
      console.warn("No se pudo cargar Productos para Inventario", error);
    }
    const maestros = buscarProductosMaestrosPorTexto(consulta, 8);
    const inventario = buscarProductosPorTexto(consulta, 8, false);
    const vistos = new Set();
    resultados = [...maestros, ...inventario].filter((producto) => {
      const clave = String(producto?.codigo || producto?.articulo || "")
        .trim()
        .toLowerCase();
      if (!clave || vistos.has(clave)) return false;
      vistos.add(clave);
      return true;
    }).slice(0, 8);
  }
  contenedor.innerHTML = "";
  if (!resultados.length) {
    contenedor.innerHTML =
      '<div class="manual-no-results">No se encontraron productos.</div>';
    contenedor.classList.remove("oculto");
    return;
  }
  resultados.forEach((producto) => {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "manual-suggestion-item";
    const nombre = document.createElement("strong");
    nombre.textContent = producto.articulo || "Sin descripción";
    const codigo = document.createElement("span");
    codigo.textContent = producto.codigo || "Sin código";

    boton.append(nombre, codigo);

    boton.addEventListener("click", async () => {
      input.value = producto.codigo;
      limpiarSugerenciasManual(tipo);
      if (tipo === "vencimientos") {
        await procesarCodigoManualVencimientos();
      } else {
        asegurarProductoInventarioLocalDesdeMaestro(producto);
        await procesarCodigoManual();
      }
    });
    contenedor.appendChild(boton);
  });
  contenedor.classList.remove("oculto");
}

function alternarCargaManual() {
  const abrir = elementos.manualPanel?.classList.contains("oculto");
  cerrarScanner(true);
  establecerModoCargaInventario(abrir ? "manual" : "scanner");
  if (!abrir) requestAnimationFrame(() => abrirScannerManual());
}

async function procesarCodigoManual() {
  const consulta = String(elementos.codigoManualInput.value || "").trim();
  if (!consulta) {
    mostrarErrorCargaProducto(
      elementos.inventarioCameraError,
      "Ingresá un código o nombre para buscar el producto.",
    );
    return;
  }
  let exacto = buscarProductoPorCodigo(consulta);
  let codigo = consulta;
  if (!exacto.encontrado) {
    try {
      await cargarCatalogoMaestroDesdeServidor();
    } catch (error) {
      console.warn("No se pudo cargar el catálogo maestro para Inventario", error);
    }
    const maestroExacto = buscarProductoMaestroLocalPorCodigo(consulta);
    if (maestroExacto.encontrado) {
      exacto = asegurarProductoInventarioLocalDesdeMaestro(maestroExacto.producto);
      codigo = maestroExacto.producto.codigo;
    } else {
      const maestros = buscarProductosMaestrosPorTexto(consulta, 8);
      const inventario = buscarProductosPorTexto(consulta, 8, false);
      const combinados = [...maestros, ...inventario].filter((producto, indice, todos) =>
        todos.findIndex((otro) => String(otro?.codigo || "") === String(producto?.codigo || "")) === indice
      );
      if (combinados.length !== 1) {
        await renderSugerenciasManual("inventario");
        mostrarErrorCargaProducto(
          elementos.inventarioCameraError,
          combinados.length
            ? "Elegí un producto de la lista."
            : "No se encontraron productos.",
        );
        return;
      }
      const elegido = combinados[0];
      const yaInventario = buscarProductoPorCodigo(elegido.codigo);
      exacto = yaInventario.encontrado
        ? yaInventario
        : asegurarProductoInventarioLocalDesdeMaestro(elegido);
      codigo = elegido.codigo;
    }
  }
  establecerModoCargaInventario("scanner");
  await manejarCodigoEscaneado(codigo);
}

async function abrirScannerManual() {
  try {
    await cargarCatalogoMaestroDesdeServidor();
  } catch (error) {
    console.warn("No se pudo precargar el catálogo maestro para el escáner", error);
  }

  if (scannerActivo) return;

  try {
    limpiarErrorCargaProducto(elementos.inventarioCameraError);
    limpiarProducto("Esperando escaneo...");
    desactivarModoCantidad();
    productoActual = null;
    mostrarScannerAbierto();
    await iniciarScanner("video", manejarCodigoEscaneado);
    scannerActivo = true;
    actualizarEstadoCamara(true);
  } catch (error) {
    scannerActivo = false;
    actualizarEstadoCamara(false);
    mostrarScannerCerrado();
    establecerModoCargaInventario("scanner");
    mostrarErrorCargaProducto(
      elementos.inventarioCameraError,
      PRODUCT_LOADER_CAMERA_ERROR,
    );
    console.error(error);
  }
}

function cerrarScanner(mostrarBoton = true) {
  detenerScanner();
  scannerActivo = false;
  actualizarEstadoCamara(false);

  if (mostrarBoton) {
    mostrarScannerCerrado();
  } else {
    ocultarControlesEscaneo();
  }
}

async function manejarCodigoEscaneado(codigo) {
  if (guardando) return;

  cerrarScanner(false);

  let resultado = buscarProductoPorCodigo(codigo);
  if (!resultado.encontrado) {
    try {
      await cargarCatalogoMaestroDesdeServidor();
      const maestro = buscarProductoMaestroLocalPorCodigo(codigo);
      if (maestro.encontrado)
        resultado = asegurarProductoInventarioLocalDesdeMaestro(maestro.producto);
    } catch (error) {
      console.warn("No se pudo resolver el código contra Productos", error);
    }
  }

  if (resultado.encontrado && resultado.producto?.filaGoogle) {
    try {
      // Si ya existe en Inventario, refrescamos el stock real. Un producto que
      // viene solamente del catálogo maestro todavía no tiene fila y debe pasar
      // directo al flujo de carga para que /guardar lo cree.
      resultado = await obtenerProductoActualizadoPorCodigo(codigo);
    } catch (error) {
      console.warn("No se pudo refrescar el producto antes de contar:", error);
    }
  }

  if (!resultado.encontrado) {
    productoActual = null;
    elementos.inventarioCargaModal?.classList.remove("inventory-has-product");
    mostrarProductoNoEncontrado(codigo);
    activarBotonGuardar(false);
    desactivarModoCantidad();
    reproducirConfirmacion("error");
    mostrarScannerCerrado();
    return;
  }

  productoActual = resultado.producto;
  ocultarControlesEscaneo();
  elementos.scanPanel?.classList.remove("manual-active");
  elementos.inventarioCargaModal?.classList.add("inventory-has-product");
  mostrarProducto(productoActual);
  activarBotonGuardar(true);
  elementos.cantidadInput.value = 1;
  activarModoCantidad();
  reproducirConfirmacion("ok");
}

async function guardarCantidadActual() {
  try {
    if (guardando) return;

    if (!productoActual) {
      mostrarMensaje("Primero escaneá un producto", "error");
      reproducirConfirmacion("error");
      return;
    }

    const cantidad = Number(elementos.cantidadInput.value);
    if (!cantidad || cantidad <= 0) {
      mostrarMensaje("Ingresá una cantidad válida", "error");
      elementos.cantidadInput.focus();
      reproducirConfirmacion("error");
      return;
    }

    guardando = true;
    activarBotonGuardar(false);
    mostrarMensaje("Guardando en Google Sheets...", "ok");

    const resultado = await guardarCantidadEnProducto(
      productoActual.indice,
      cantidad,
      ubicacionActual,
    );

    actualizarConteosUbicacion(obtenerConteosUbicacion());
    refrescarProductos();
    sincronizarEnSegundoPlano();
    mostrarMensaje(`Guardado: +${cantidad}`, "ok");
    reproducirConfirmacion("guardado");

    productoActual = null;
    elementos.cantidadInput.value = 1;

    // Cierra inmediatamente y refresca la vista desde la que se abrió.
    cerrarCargaInventario();
    refrescarProductos();
  } catch (error) {
    activarBotonGuardar(Boolean(productoActual));
    mostrarMensaje(error.message, "error");
    reproducirConfirmacion("error");
  } finally {
    guardando = false;
  }
}

function cambiarCantidad(input, diferencia, minimo = 0, callback = null) {
  const actual = Number(input.value) || 0;
  const nuevo = Math.max(minimo, actual + diferencia);
  input.value = nuevo;
  if (callback) callback();
}


function refrescarProductos() {
  const total = obtenerCantidadProductos();
  const texto = elementos.buscadorProducto.value || "";
  const consulta = texto.trim();

  if (total === 0) {
    renderResultadosBusqueda([], seleccionarProductoParaEditar, {
      tab: tabProductosActual,
      total: 0,
      consulta,
    });
    return;
  }

  const estadisticas = obtenerProductosCargados(1000000);
  const resultados = consulta
    ? buscarProductosPorTexto(consulta, 80, true)
    : estadisticas.slice(0, 80);

  renderResultadosBusqueda(resultados, seleccionarProductoParaEditar, {
    tab: tabProductosActual,
    total,
    consulta,
    estadisticas,
  });
}

function seleccionarProductoParaEditar(producto) {
  productoEditando = producto;
  snapshotProductoEditando = {
    salon: Number(producto.salon) || 0,
    deposito: Number(producto.deposito) || 0,
  };
  // Inventario conserva su pantalla visible: la edición se abre como modal flotante.
  mostrarEditorStock(producto);
}

function cancelarEdicionProducto() {
  if (productoEditando && hayCambiosProducto()) {
    resolverSalidaProducto(() => cancelarEdicionProductoForzado());
    return;
  }
  cancelarEdicionProductoForzado();
}
function cancelarEdicionProductoForzado() {
  ocultarEditorStock();
  productoEditando = null;
  snapshotProductoEditando = null;
  const destino = "cargados";
  if (pantallaActualApp !== destino) cambiarPantalla(destino);
  pantallaActualApp = destino;
  if (elementos.buscadorProducto) elementos.buscadorProducto.value = "";
  refrescarProductos();
  sincronizarEnSegundoPlano();
}

async function guardarCorreccion() {
  try {
    if (corrigiendo) return;

    if (!productoEditando) {
      mostrarMensaje("Seleccioná un producto", "error");
      return;
    }

    corrigiendo = true;
    elementos.btnGuardarCorreccion.disabled = true;
    mostrarMensaje("Guardando corrección...", "ok");

    const valores = obtenerValoresEditor();
    const producto = await modificarStockProducto(
      productoEditando.indice,
      valores.salon,
      valores.deposito,
    );

    ocultarEditorStock();
    productoEditando = null;
    snapshotProductoEditando = null;
    const destinoEdicion = "cargados";
    if (pantallaActualApp !== destinoEdicion) cambiarPantalla(destinoEdicion);
    pantallaActualApp = destinoEdicion;
    refrescarProductos();
    sincronizarEnSegundoPlano();

    if (productoActual && productoActual.codigo === producto.codigo) {
      productoActual = producto;
      mostrarProducto(producto);
    }

    mostrarMensaje("Stock corregido", "ok");
    reproducirConfirmacion("guardado");
    return true;
  } catch (error) {
    mostrarMensaje(error.message, "error");
    reproducirConfirmacion("error");
    return false;
  } finally {
    corrigiendo = false;
    elementos.btnGuardarCorreccion.disabled = false;
  }
}

async function eliminarStockInventario() {
  if (!productoEditando || corrigiendo) return;

  const confirmado = window.AppDialog?.confirm
    ? await window.AppDialog.confirm({
        titulo: "Eliminar producto del inventario",
        mensaje:
          "El stock de salón y depósito quedará en 0. El producto seguirá disponible en el catálogo.",
        confirmarTexto: "Eliminar",
        cancelarTexto: "Cancelar",
        peligro: true,
      })
    : window.confirm(
        "¿Eliminar este producto del inventario? El stock de salón y depósito quedará en 0.",
      );
  if (!confirmado) return;

  try {
    corrigiendo = true;
    elementos.btnEliminarStockInventario.disabled = true;
    elementos.btnGuardarCorreccion.disabled = true;
    const codigo = productoEditando.codigo;
    const producto = await modificarStockProducto(productoEditando.indice, 0, 0);
    ocultarEditorStock();
    productoEditando = null;
    snapshotProductoEditando = null;
    pantallaActualApp = "cargados";
    refrescarProductos();
    sincronizarEnSegundoPlano();
    if (productoActual?.codigo === codigo) {
      productoActual = producto;
      mostrarProducto(producto);
    }
    mostrarMensaje("Producto eliminado del inventario", "ok");
    reproducirConfirmacion("guardado");
  } catch (error) {
    mostrarMensaje(error?.message || "No se pudo eliminar el producto", "error");
    reproducirConfirmacion("error");
  } finally {
    corrigiendo = false;
    if (elementos.btnEliminarStockInventario)
      elementos.btnEliminarStockInventario.disabled = false;
    elementos.btnGuardarCorreccion.disabled = false;
  }
}

function actualizarPreferenciasFeedback() {
  configurarFeedback({
    sonidos: elementos.checkSonidos.checked,
    vibracion: elementos.checkVibracion.checked,
  });
}

function iniciarSincronizacionAutomatica() {
  if (sincronizacionAutomatica) return;

  sincronizacionAutomatica = setInterval(() => {
    sincronizarEnSegundoPlano();
  }, INTERVALO_SINCRONIZACION);
}

async function sincronizarEnSegundoPlano() {
  // La sincronización nunca debe depender de que ya existan productos locales.
  // Si la primera lectura falló (por ejemplo antes de validar la sesión), esta
  // función debe poder reconstruir Inventario desde el servidor partiendo de 0.
  if (sincronizando || guardando || corrigiendo) return;

  try {
    sincronizando = true;
    const cantidad = await sincronizarProductosDesdeServidor();
    actualizarConteosUbicacion(obtenerConteosUbicacion());

    if (productoActual) {
      const actualizado = buscarProductoPorCodigo(productoActual.codigo);
      if (actualizado.encontrado) {
        productoActual = actualizado.producto;
        mostrarProducto(productoActual);
      }
    }

    if (productoEditando) {
      const actualizado = buscarProductoPorCodigo(productoEditando.codigo);
      if (actualizado.encontrado) {
        productoEditando = actualizado.producto;
      }
    }

    refrescarProductos();
  } catch (error) {
    console.warn("No se pudo sincronizar en segundo plano:", error);
  } finally {
    sincronizando = false;
  }
}

function establecerModoCargaVencimientos(modo = "scanner") {
  const manual = establecerModoCargaProducto({
    inicio: elementos.vencScanStart,
    panelManual: elementos.vencManualPanel,
    botonManual: elementos.btnVencManualToggle,
    error: elementos.vencCameraError,
    modo,
    limpiarInput: () => {
      if (elementos.vencCodigoManualInput)
        elementos.vencCodigoManualInput.value = "";
    },
    limpiarSugerencias: () => limpiarSugerenciasManual("vencimientos"),
    enfocarInput: () => elementos.vencCodigoManualInput?.focus(),
  });
  elementos.vencScanStart?.classList.remove("oculto");
  elementos.vencCameraCard?.classList.add("oculto");
  return manual;
}

function alternarCargaManualVencimientos() {
  const manualActivo =
    elementos.vencScanStart?.classList.contains("manual-active");
  cerrarScannerVencimientos(false);

  if (!manualActivo) {
    establecerModoCargaVencimientos("manual");
    return;
  }

  establecerModoCargaVencimientos("scanner");
  requestAnimationFrame(() => abrirScannerVencimientos());
}

async function procesarCodigoManualVencimientos() {
  const consulta = String(elementos.vencCodigoManualInput?.value || "").trim();
  if (!consulta) {
    mostrarErrorCargaProducto(
      elementos.vencCameraError,
      "Ingresá un código o nombre para buscar el producto.",
    );
    return;
  }
  try {
    await cargarCatalogoMaestroDesdeServidor();
  } catch (error) {
    mostrarErrorCargaProducto(
      elementos.vencCameraError,
      "No se pudieron cargar los productos. Intentá nuevamente.",
    );
    return;
  }
  const exacto = buscarProductoMaestroLocalPorCodigo(consulta);
  let codigo = consulta;
  if (!exacto.encontrado) {
    const resultados = buscarProductosMaestrosPorTexto(consulta, 5);
    if (resultados.length !== 1) {
      await renderSugerenciasManual("vencimientos");
      mostrarErrorCargaProducto(
        elementos.vencCameraError,
        resultados.length
          ? "Elegí un producto de la lista."
          : "No se encontraron productos.",
      );
      return;
    }
    codigo = resultados[0].codigo;
  }
  limpiarSugerenciasManual("vencimientos");
  await manejarCodigoVencimiento(codigo);
}

function actualizarFabVencimientos() {
  const visible = pantallaActualApp === "vencimientos";
  elementos.vencimientosFab?.classList.toggle("oculto", !visible);
}

function resetearCargaVencimientosModal() {
  cerrarScannerVencimientos(false);
  reiniciarFormularioVencimientos();
  if (elementos.vencCodigoManualInput)
    elementos.vencCodigoManualInput.value = "";
  limpiarSugerenciasManual("vencimientos");
  establecerModoCargaVencimientos("scanner");
}

function abrirCargaVencimientosModal() {
  if (pantallaActualApp !== "vencimientos") return;
  vencTabRetornoCarga = vencTabActual;
  resetearCargaVencimientosModal();
  elementos.vencCargaModal?.classList.remove("oculto");
  elementos.vencCargaModal?.setAttribute("aria-hidden", "false");
  elementos.vencimientosFab?.setAttribute("aria-expanded", "true");
  document.body.classList.add("venc-scan-open");

  requestAnimationFrame(() => {
    requestAnimationFrame(() => abrirScannerVencimientos());
  });
}

function cerrarCargaVencimientosModal(mensaje = "") {
  cerrarScannerVencimientos(false);
  reiniciarFormularioVencimientos();
  limpiarSugerenciasManual("vencimientos");
  elementos.vencCargaModal?.classList.add("oculto");
  elementos.vencCargaModal?.setAttribute("aria-hidden", "true");
  elementos.vencimientosFab?.setAttribute("aria-expanded", "false");
  document.body.classList.remove("venc-scan-open");
  if (mensaje) mostrarMensaje(mensaje, "ok");
}

function abrirIngresoManualVencimientosDesdeScanner() {
  cerrarScannerVencimientos(false);
  establecerModoCargaVencimientos("manual");
}

function mostrarScannerVencimientosAbierto() {
  elementos.vencScanStart?.classList.add("oculto");
  elementos.vencCameraCard?.classList.remove("oculto", "scanner-error");
  const mensaje = elementos.vencCameraCard?.querySelector(
    ".camera-overlay strong",
  );
  if (mensaje) mensaje.textContent = "Apuntá al código de barras";
}

function cerrarScannerVencimientos(mostrarMensajeCierre = false) {
  detenerScanner();
  scannerActivo = false;
  elementos.vencCameraCard?.classList.add("oculto");
  if (mostrarMensajeCierre) mostrarMensaje("Escáner cerrado", "ok");
}

function ocultarAccionesVencimientos() {
  elementos.vencScanStart?.classList.add("oculto");
  elementos.vencCameraCard?.classList.add("oculto");
}

function mostrarAccionesVencimientos() {
  establecerModoCargaVencimientos("scanner");
}

function actualizarAvisoVencimientoProducto(fechaSeleccionada = "") {
  const aviso = elementos.vencProductoDuplicadoAviso;
  if (!aviso) return;

  const repetida = Boolean(
    fechaSeleccionada && fechasVencimientoProductoActual.includes(fechaSeleccionada),
  );
  if (elementos.btnVencGuardar && !guardandoVencimiento) {
    elementos.btnVencGuardar.disabled = repetida;
  }

  if (!fechasVencimientoProductoActual.length) {
    aviso.textContent = "";
    aviso.classList.add("oculto");
    return;
  }

  const fechas = fechasVencimientoProductoActual.map(formatearFecha).join(", ");
  aviso.textContent = repetida
    ? `⚠ Este producto ya fue cargado con fecha de vencimiento ${formatearFecha(fechaSeleccionada)}. No se puede volver a cargar con la misma fecha.`
    : `⚠ Este producto ya fue cargado con fecha de vencimiento: ${fechas}. Solo podés cargarlo con una fecha diferente.`;
  aviso.classList.remove("oculto");
}

function reiniciarFormularioVencimientos() {
  productoVencimientoActual = null;
  fechasVencimientoProductoActual = [];
  actualizarAvisoVencimientoProducto();
  establecerModoCargaVencimientos("scanner");
  if (elementos.vencFechaInput) elementos.vencFechaInput.value = "";
  if ($("vencRubroInput")) $("vencRubroInput").value = "";
  sincronizarSelectAppPorId("vencRubroInput");
  if (elementos.vencSalonInput) elementos.vencSalonInput.value = 0;
  if (elementos.vencDepositoInput) elementos.vencDepositoInput.value = 0;
  actualizarTotalVencimiento();
  elementos.vencFormCard?.classList.add("oculto");
  elementos.vencProductoCard?.classList.add("oculto");
  elementos.vencProductoCard?.classList.remove("found", "error");
  elementos.vencProductoCard?.classList.add("empty");
  if (elementos.vencEstadoProducto)
    elementos.vencEstadoProducto.textContent = "Esperando código";
  if (elementos.vencNombreProducto)
    elementos.vencNombreProducto.textContent = "Escaneá o ingresá un código...";
  if (elementos.vencCodigoProducto)
    elementos.vencCodigoProducto.textContent = "-";
}

async function abrirScannerVencimientos() {
  if (scannerActivo) return;

  try {
    productoVencimientoActual = null;
    limpiarErrorCargaProducto(elementos.vencCameraError);
    mostrarScannerVencimientosAbierto();
    await iniciarScanner("videoVencimientos", manejarCodigoVencimiento);
    scannerActivo = true;
  } catch (error) {
    scannerActivo = false;
    cerrarScannerVencimientos(false);
    establecerModoCargaVencimientos("scanner");
    mostrarErrorCargaProducto(
      elementos.vencCameraError,
      PRODUCT_LOADER_CAMERA_ERROR,
    );
    console.error(error);
  }
}

async function manejarCodigoVencimiento(codigo) {
  cerrarScannerVencimientos(false);

  let resultado = { encontrado: false };
  try {
    resultado = await buscarProductoMaestroPorCodigo(codigo);
  } catch (error) {
    console.warn("No se encontró en Productos:", error);
  }

  if (!resultado.encontrado) {
    productoVencimientoActual = null;
    elementos.vencProductoCard?.classList.remove("oculto");
    elementos.vencProductoCard?.classList.remove("empty", "found");
    elementos.vencProductoCard?.classList.add("error");
    elementos.vencEstadoProducto.textContent = "Código no encontrado";
    elementos.vencNombreProducto.textContent =
      "No encontramos este código en la base maestra.";
    elementos.vencCodigoProducto.textContent = codigo;
    elementos.vencFormCard?.classList.add("oculto");
    mostrarAccionesVencimientos();
    reproducirConfirmacion("error");
    return;
  }

  productoVencimientoActual = resultado.producto;
  try {
    const existentes = await listarVencimientos();
    fechasVencimientoProductoActual = [...new Set(
      (Array.isArray(existentes) ? existentes : [])
        .filter((item) => String(item?.codigo || "").trim() === String(productoVencimientoActual.codigo || "").trim())
        .map((item) => String(item?.vencimiento || "").trim())
        .filter(Boolean),
    )].sort();
  } catch (error) {
    fechasVencimientoProductoActual = [];
    console.warn("No se pudieron consultar vencimientos previos del producto:", error);
  }
  actualizarAvisoVencimientoProducto(elementos.vencFechaInput?.value || "");
  elementos.vencProductoCard?.classList.remove("oculto");
  elementos.vencProductoCard?.classList.remove("empty", "error");
  elementos.vencProductoCard?.classList.add("found");
  elementos.vencEstadoProducto.textContent = "Producto encontrado";
  elementos.vencNombreProducto.textContent = productoVencimientoActual.articulo;
  elementos.vencCodigoProducto.textContent = `Código: ${productoVencimientoActual.codigo}`;
  elementos.vencFormCard?.classList.remove("oculto");
  ocultarAccionesVencimientos();
  elementos.vencFechaInput.focus();
  actualizarTotalVencimiento();
  reproducirConfirmacion("ok");
}

function stockUbicacionVencimiento(valor) {
  const numero = Number(valor);
  return Number.isInteger(numero) && numero >= 0 ? numero : 0;
}

function stockVencimientoDesdeInputs(salonInput, depositoInput) {
  const salon = stockUbicacionVencimiento(salonInput?.value);
  const deposito = stockUbicacionVencimiento(depositoInput?.value);
  return { salon, deposito, cantidad: salon + deposito };
}

function formatearStockTotalVencimiento(cantidad) {
  const total = stockUbicacionVencimiento(cantidad);
  return `${total} ${total === 1 ? "unidad" : "unidades"}`;
}

function ajustarStockVencimientoDesdeBoton(boton) {
  const input = document.getElementById(boton?.dataset?.vencTarget || "");
  if (!input) return;
  const paso = Number(boton.dataset.vencStep) || 0;
  input.value = Math.max(0, stockUbicacionVencimiento(input.value) + paso);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.focus({ preventScroll: true });
}

function actualizarTotalVencimiento() {
  const stock = stockVencimientoDesdeInputs(
    elementos.vencSalonInput,
    elementos.vencDepositoInput,
  );
  if (elementos.vencTotalTexto)
    elementos.vencTotalTexto.textContent = formatearStockTotalVencimiento(stock.cantidad);
  return stock;
}

async function guardarVencimientoActual() {
  try {
    if (guardandoVencimiento) return;
    if (!productoVencimientoActual) {
      mostrarMensaje("Primero escaneá un producto", "error");
      return;
    }
    const vencimiento = elementos.vencFechaInput.value;
    const { salon, deposito, cantidad } = actualizarTotalVencimiento();
    const rubro = $("vencRubroInput")?.value || "";
    if (!vencimiento) {
      mostrarMensaje("Cargá la fecha de vencimiento", "error");
      elementos.vencFechaInput.focus();
      return;
    }
    if (fechasVencimientoProductoActual.includes(vencimiento)) {
      actualizarAvisoVencimientoProducto(vencimiento);
      mostrarMensaje(`Este producto ya fue cargado con vencimiento ${formatearFecha(vencimiento)}. Elegí una fecha diferente.`, "error");
      elementos.vencFechaInput.focus();
      return;
    }
    if (!rubro) {
      mostrarMensaje("Seleccioná el rubro", "error");
      $("vencRubroInput")?.focus();
      return;
    }
    if (vencimiento < fechaHoyLocalIso()) {
      mostrarMensaje("La fecha no puede ser anterior a hoy", "error");
      elementos.vencFechaInput.focus();
      return;
    }
    if (cantidad <= 0) {
      mostrarMensaje("Ingresá stock en salón o depósito", "error");
      (elementos.vencSalonInput || elementos.vencDepositoInput)?.focus();
      return;
    }

    guardandoVencimiento = true;
    elementos.btnVencGuardar.disabled = true;
    mostrarMensaje("Guardando vencimiento...", "ok");

    const vencimientoCreado = await guardarVencimiento({
      codigo: productoVencimientoActual.codigo,
      articulo: productoVencimientoActual.articulo,
      vencimiento,
      rubro,
      salon,
      deposito,
      cantidad,
    });

    cerrarCargaVencimientosModal();
    if (vencTabRetornoCarga && vencTabActual !== vencTabRetornoCarga)
      cambiarTabVencimientos(vencTabRetornoCarga);
    await cargarListadoVencimientos({
      mantenerVista: false,
      vencimientoRecienCreado: vencimientoCreado,
    });
    mostrarMensaje("Vencimiento guardado", "ok");
    reproducirConfirmacion("guardado");
    return true;
  } catch (error) {
    mostrarMensaje(error.message, "error");
    reproducirConfirmacion("error");
  } finally {
    guardandoVencimiento = false;
    actualizarAvisoVencimientoProducto(elementos.vencFechaInput?.value || "");
  }
}

function capturarVistaVencimientos(id = "") {
  const tarjeta = id
    ? elementos.vencListado?.querySelector(
        `.venc-item[data-id="${CSS.escape(String(id))}"]`,
      )
    : null;
  return {
    id: id ? String(id) : "",
    top: tarjeta ? tarjeta.getBoundingClientRect().top : null,
    scrollY: window.scrollY,
  };
}

function restaurarVistaVencimientos(vista) {
  if (!vista) return;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      const tarjeta = vista.id
        ? elementos.vencListado?.querySelector(
            `.venc-item[data-id="${CSS.escape(String(vista.id))}"]`,
          )
        : null;
      if (tarjeta && Number.isFinite(vista.top)) {
        const diferencia = tarjeta.getBoundingClientRect().top - vista.top;
        if (Math.abs(diferencia) > 1)
          window.scrollBy({ top: diferencia, left: 0, behavior: "auto" });
        return;
      }
      window.scrollTo({ top: vista.scrollY || 0, left: 0, behavior: "auto" });
    });
  });
}

async function cargarListadoVencimientos(opciones = {}) {
  try {
    if (!elementos.vencListado) return;
    const mantenerVista = Boolean(opciones.mantenerVista);
    const vista = mantenerVista
      ? opciones.vista || capturarVistaVencimientos(opciones.id || "")
      : null;

    // Cuando queremos mantener la posición no reemplazamos la lista por
    // "Cargando...", porque al achicar el contenido el navegador sube la página.
    if (!mantenerVista)
      mostrarCargandoEn(elementos.vencListado, "Cargando vencimientos...");

    const [vencimientos] = await Promise.all([
      listarVencimientos(),
      cargarCatalogoMaestroDesdeServidor({ forzar: true }).catch((error) => {
        console.warn(
          "No se pudo cargar el catálogo de precios para Vencimientos",
          error,
        );
        return 0;
      }),
    ]);
    vencimientosCache = Array.isArray(vencimientos) ? vencimientos : [];
    // Los que vencen hoy ya están vencidos. Mostrar su sección al primer ingreso,
    // sin reabrirla cada vez si el usuario decide cerrarla.
    if (!vencidosHoyDesplegadosAutomaticamente && vencimientosCache.some(
      (item) => diasHastaVencimiento(item?.vencimiento) === 0
    )) {
      gruposVencimientosAbiertos.add("vencidos");
      vencidosHoyDesplegadosAutomaticamente = true;
    }
    actualizarPrioridadesDesdeServidor(vencimientosCache);
    // El servidor es la fuente compartida para los datos de ofertas.
    sincronizarCartelesConVencimientos(vencimientosCache);

    // El servidor puede conservar durante unos segundos una lectura anterior de
    // /vencimientos. Si acabamos de crear un lote, garantizamos que ese registro
    // aparezca inmediatamente como su propia tarjeta aunque la relectura todavía
    // no lo incluya. En la siguiente actualización normal llegará desde servidor.
    const recienCreado = opciones.vencimientoRecienCreado;
    if (recienCreado?.id) {
      const idNuevo = String(recienCreado.id);
      const yaIncluido = vencimientosCache.some(
        (item) => String(item?.id || "") === idNuevo,
      );
      if (!yaIncluido) vencimientosCache = [...vencimientosCache, recienCreado];
    }

    renderListadoVencimientos();

    if (mantenerVista) restaurarVistaVencimientos(vista);
  } catch (error) {
    if (elementos.vencListado)
      elementos.vencListado.textContent =
        error.message || "No se pudieron cargar los vencimientos";
    elementos.vencListado.className = "venc-list-empty";
  }
}

function diasHastaVencimiento(fecha) {
  if (!fecha) return 99999;
  const hoy = new Date(fechaHoyLocalIso() + "T00:00:00");
  const vence = new Date(String(fecha) + "T00:00:00");
  if (Number.isNaN(vence.getTime())) return 99999;
  return Math.ceil((vence - hoy) / 86400000);
}

function formatearFecha(fecha) {
  if (!fecha) return "-";
  const partes = String(fecha).split("-");
  if (partes.length === 3) return `${partes[2]}/${partes[1]}/${partes[0]}`;
  return fecha;
}

function tieneOferta(item) {
  const texto = String(item.oferta || "")
    .trim()
    .toLowerCase();
  return ["sí", "si", "true", "1", "oferta", "activo", "activa"].includes(
    texto,
  );
}

function claseEstadoVencimiento(item) {
  const estado = String(item.estado || "").toLowerCase();
  const dias = diasHastaVencimiento(item.vencimiento);
  if (estado.includes("vencido") || dias <= 0) return "venc-vencido";
  if (dias <= 7) return "venc-7";
  if (dias <= 15) return "venc-15";
  // Todo producto vigente con 16 días o más pertenece al grupo azul.
  return "venc-30";
}

function textoEstadoVencimiento(item) {
  const dias = diasHastaVencimiento(item.vencimiento);
  if (dias <= 0) {
    if (dias === 0) return "Vencido hoy";
    const vencidoHace = Math.abs(dias);
    return vencidoHace === 1
      ? "Vencido ayer"
      : `Vencido hace ${vencidoHace} días`;
  }
  if (dias === 1) return "Falta 1 día";
  return `Faltan ${dias} días`;
}

function bucketVencimiento(item) {
  const fecha = String(item?.vencimiento || "").trim();
  if (!fecha) return "fuera";

  const vence = new Date(`${fecha}T00:00:00`);
  if (Number.isNaN(vence.getTime())) return "fuera";

  const dias = diasHastaVencimiento(fecha);
  if (dias <= 0) return "vencidos";
  if (dias <= 7) return "7";
  if (dias <= 15) return "15";

  // Desde 16 días en adelante no hay límite superior.
  return "30";
}


function filtrarVencimientos() {
  const q = String(busquedaVencimientos || "")
    .trim()
    .toLowerCase();
  return vencimientosCache.filter((item) => {
    const bucket = bucketVencimiento(item);
    if (!["7", "15", "30", "vencidos"].includes(bucket)) return false;

    if (filtroVencimientos !== "todos" && bucket !== filtroVencimientos)
      return false;

    if (filtroRubroVencimientos !== "todos") {
      if (normalizarRubroFiltro(item.rubro) !== filtroRubroVencimientos)
        return false;
    }
    if (q && !coincideBusqueda(item, q, ["articulo", "codigo", "rubro"]))
      return false;
    return true;
  });
}

function iconoResumenVencimientos(bucket) {
  if (bucket === "vencidos") {
    return `<svg class="app-icon" aria-hidden="true"><use href="#icon-box"></use></svg>`;
  }
  return `<svg class="app-icon" aria-hidden="true"><use href="#icon-calendar"></use></svg>`;
}

function nombreRubroVencimiento(valor) {
  const rubro = String(valor || "").trim();
  if (!rubro) return "Sin clasificar";
  if (rubro === "Bebida") return "Bebidas";
  return rubro;
}

function renderResumenVencimientos() {
  const contarRango = (bucket) => {
    const items = vencimientosCache.filter(
      (item) => bucketVencimiento(item) === bucket,
    );
    return {
      total: items.length,
      oferta: items.filter(tieneOferta).length,
    };
  };
  const resumen = {
    siete: contarRango("7"),
    quince: contarRango("15"),
    treinta: contarRango("30"),
    vencidos: contarRango("vencidos"),
    prioridad: {
      total: vencimientosCache.filter(esPrioridadVencimiento).length,
      oferta: vencimientosCache.filter(item => esPrioridadVencimiento(item) && tieneOferta(item)).length,
    },
  };
  const el = elementos.vencResumen || $("vencResumen");
  if (!el) return;
  const fila = (clase, tono, filtro, titulo, datos) => `
    <button type="button" class="venc-resumen-card ${clase} app-kpi-card ${tono}" data-venc-resumen="${filtro}">
      <span class="venc-summary-icon">${iconoResumenVencimientos(filtro)}</span>
      <span class="venc-summary-copy">
        <span class="venc-resumen-rango">${titulo}</span>
        <span class="venc-resumen-datos"><strong>${datos.total}</strong><small>productos</small></span>
        <span class="venc-resumen-oferta"><strong>${datos.oferta}</strong> en oferta</span>
      </span>
    </button>`;
  el.innerHTML = [
    fila("venc-resumen-prioridad", "app-kpi-priority", "prioridad", "Prioridad", resumen.prioridad),
    fila("venc-resumen-7", "app-kpi-red", "7", "Próximos 7 días", resumen.siete),
    fila("venc-resumen-15", "app-kpi-amber", "15", "8 a 15 días", resumen.quince),
    fila("venc-resumen-30", "app-kpi-green", "30", "16 días en adelante", resumen.treinta),
    fila("venc-resumen-vencidos", "app-kpi-blue", "vencidos", "Vencidos", resumen.vencidos),
  ].join("");
}

function cambiarVistaVencimientos(vista) {
  vistaVencimientos = vista === "lista" ? "lista" : "grid";
  $("vencVistaGrid")?.classList.toggle("activo", vistaVencimientos === "grid");
  $("vencVistaLista")?.classList.toggle(
    "activo",
    vistaVencimientos === "lista",
  );
  renderListadoVencimientos();
}

function precioVencimiento(item) {
  const encontrado = buscarProductoMaestroLocalPorCodigo(item?.codigo || "");
  return encontrado?.encontrado ? Number(encontrado.producto?.precio) || 0 : 0;
}

function formatearPrecioVencimiento(valor) {
  const numero = Number(valor) || 0;
  if (numero <= 0) return "—";
  return `$${new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(numero)}`;
}

// Desempate determinista: fecha, nombre y código/ID.
function compararNombreVencimiento(a, b) {
  const nombre = String(a.articulo || "").localeCompare(
    String(b.articulo || ""), "es", { sensitivity: "base", numeric: true },
  );
  if (nombre !== 0) return nombre;
  return String(a.codigo ?? "").localeCompare(String(b.codigo ?? ""), "es", { numeric: true }) ||
    String(a.id ?? "").localeCompare(String(b.id ?? ""), "es", { numeric: true });
}

function compararFechaVencimiento(a, b, direccion = 1) {
  const fechaA = diasHastaVencimiento(a.vencimiento);
  const fechaB = diasHastaVencimiento(b.vencimiento);
  if (Number.isFinite(fechaA) && Number.isFinite(fechaB) && fechaA !== fechaB) {
    return (fechaA - fechaB) * direccion;
  }
  if (Number.isFinite(fechaA) !== Number.isFinite(fechaB)) {
    return Number.isFinite(fechaA) ? -1 : 1;
  }
  return compararNombreVencimiento(a, b);
}

function ordenarListaVencimientos(lista) {
  const resultado = [...lista];
  if (ordenVencimientos === "nombre") return resultado.sort(compararNombreVencimiento);
  return resultado.sort((a, b) => {
    const diasA = diasHastaVencimiento(a.vencimiento);
    const diasB = diasHastaVencimiento(b.vencimiento);
    // Dentro de Vencidos, mostrar primero los vencimientos más recientes.
    // Conservar el orden habitual para los productos que aún no vencieron.
    if (ordenVencimientos === "proximo" && diasA <= 0 && diasB <= 0) {
      return compararFechaVencimiento(a, b, -1);
    }
    return compararFechaVencimiento(a, b, ordenVencimientos === "lejano" ? -1 : 1);
  });
}

// Los precios y porcentajes de los carteles son valores asignados por el usuario.
// No calcular el porcentaje a partir de la diferencia de precios.
function ofertaGuardadaVencimiento(item) {
  if (!tieneOferta(item)) return null;
  // El detalle compartido del servidor tiene prioridad. No usar valores
  // locales antiguos para simular una oferta sincronizada con otros usuarios.
  return item.detalleOferta || null;
}

function resumenOfertaVencimiento(item) {
  const oferta = ofertaGuardadaVencimiento(item);
  if (!oferta) return null;
  const original = Number(oferta.precioActual);
  const final = Number(oferta.precioOferta ?? oferta.precioDescuento ?? oferta.precioPromo);
  if (!Number.isFinite(original) || original <= 0 || !Number.isFinite(final) || final < 0) return null;
  const porcentaje = Number(oferta.descuento);
  const textoPorcentaje = Number.isFinite(porcentaje) && porcentaje > 0
    ? `${new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(porcentaje)}% de descuento`
    : "Oferta activa";
  return {
    original: escapeHTML(formatearDineroCartel(original)),
    final: escapeHTML(formatearDineroCartel(final)),
    porcentaje: escapeHTML(textoPorcentaje),
  };
}

function datosVisualesVencimiento(item) {
  const bucket = bucketVencimiento(item);
  const clase = claseEstadoVencimiento(item);
  return {
    bucket,
    clase,
    cantidad: Math.max(0, Number(item.cantidad) || 0),
    articulo: escapeHTML(item.articulo || "Sin descripción"),
    codigo: escapeHTML(item.codigo || "-"),
    fecha: escapeHTML(formatearFecha(item.vencimiento)),
    estado: escapeHTML(textoEstadoVencimiento(item)),
    ofertaActiva: tieneOferta(item),
    ofertaDetalle: resumenOfertaVencimiento(item),
    precio: escapeHTML(formatearPrecioVencimiento(precioVencimiento(item))),
    rubro: escapeHTML(nombreRubroVencimiento(item.rubro)),
    rubroClase: escapeHTML(
      normalizarRubroFiltro(item.rubro || "sin-clasificar"),
    ),
    id: escapeHTML(String(item.id || "")),
  };
}

function crearTarjetaVencimiento(item) {
  const d = datosVisualesVencimiento(item);
  const vencido = d.bucket === "vencidos";
  return `
    <article class="venc-item venc-product-card ${d.clase} ${vencido ? "is-expired" : ""} ${d.ofertaActiva ? "is-offer-active" : ""} ${vencimientosSeleccionados.has(String(item.id)) ? "is-selected" : ""}" data-id="${d.id}" tabindex="0">
      <div class="venc-product-card__topline">
        ${vencido ? `<label class="venc-select-control" title="Seleccionar para eliminar"><input type="checkbox" data-venc-select="${d.id}" ${vencimientosSeleccionados.has(String(item.id)) ? "checked" : ""}><span aria-hidden="true"></span></label>` : ""}
        <span class="venc-product-card__category rubro-${d.rubroClase}">${d.rubro}</span>
        <span class="venc-product-card__deadline ${d.clase}">${d.estado}</span>
      </div>
      <div class="venc-product-card__identity">
        <strong>${d.articulo}</strong>
        <span>EAN ${d.codigo}</span>
      </div>
      <div class="venc-product-card__data">
        <span><svg class="app-icon" aria-hidden="true"><use href="#icon-calendar"></use></svg><span><small>Vencimiento</small><b>${d.fecha}</b></span></span>
        <span><svg class="app-icon" aria-hidden="true"><use href="#icon-box"></use></svg><span><small>Stock total</small><b>${d.cantidad} un.</b></span></span>
        <span><svg class="app-icon" aria-hidden="true"><use href="#icon-tag"></use></svg><span><small>Precio unitario</small><b>${d.precio}</b></span></span>
      </div>
      <div class="venc-product-card__offer-prices ${d.ofertaDetalle ? "" : "is-without-offer"}">
        ${d.ofertaDetalle ? `
          <span class="venc-product-card__offer-percent">${d.ofertaDetalle.porcentaje}</span>
          <strong class="venc-product-card__offer-now">Ahora ${d.ofertaDetalle.final}</strong>
        ` : `<span class="venc-product-card__offer-empty">${d.ofertaActiva ? "Oferta activa" : "Sin oferta"}</span>`}
      </div>
      <div class="venc-product-card__footer">
        <span class="venc-offer-state ${d.ofertaActiva ? "is-active" : ""}">${d.ofertaActiva ? "Oferta activa" : "Sin oferta"}</span>
        ${
          vencido
            ? `<button type="button" class="venc-product-card__action is-danger" data-venc-accion="eliminar">Dar de baja</button>`
            : d.ofertaActiva
              ? `<button type="button" class="venc-product-card__action is-active" data-venc-accion="oferta">Quitar oferta</button>`
              : `<button type="button" class="venc-product-card__action" data-venc-accion="oferta">Activar oferta</button>`
        }
      </div>
    </article>`;
}

function crearFilaVencimiento(item) {
  const d = datosVisualesVencimiento(item);
  const vencido = d.bucket === "vencidos";
  return `
    <article class="venc-item venc-list-row ${d.clase} ${vencido ? "is-expired" : ""} ${d.ofertaActiva ? "is-offer-active" : ""}" data-id="${d.id}" tabindex="0">
      <span class="venc-list-cell venc-list-cell--rubro"><span class="venc-product-card__category rubro-${d.rubroClase}">${d.rubro}</span></span>
      <span class="venc-list-cell venc-list-cell--product"><strong>${d.articulo}</strong></span>
      <span class="venc-list-cell venc-list-cell--ean">${d.codigo}</span>
      <span class="venc-list-cell venc-list-cell--date"><strong>${d.fecha}</strong><small class="${d.clase}">${d.estado}</small></span>
      <span class="venc-list-cell venc-list-cell--qty"><strong>${d.cantidad} un.</strong></span>
      <span class="venc-list-cell venc-list-cell--price"><strong>${d.precio}</strong></span>
      <span class="venc-list-cell venc-list-cell--offer"><span class="venc-offer-state ${d.ofertaActiva ? "is-active" : ""}">${d.ofertaActiva ? "Activa" : "Sin oferta"}</span>${d.ofertaDetalle ? `<span class="venc-list-offer-prices">${d.ofertaDetalle.porcentaje}<strong>Ahora ${d.ofertaDetalle.final}</strong></span>` : ""}</span>
      <span class="venc-list-row__chevron" aria-hidden="true">›</span>
    </article>`;
}

function renderCuerpoGrupoVencimientos(items) {
  if (vistaVencimientos === "lista") {
    return `
      <div class="venc-list-table">
        <div class="venc-list-table__head" aria-hidden="true">
          <span>Rubro</span><span>Producto</span><span>EAN</span><span>Vencimiento</span><span>Cantidad</span><span>Precio unitario</span><span>Estado de oferta</span><span></span>
        </div>
        <div class="venc-list-table__body">${items.map(crearFilaVencimiento).join("")}</div>
      </div>`;
  }
  return `<div class="venc-range-group__grid">${items.map(crearTarjetaVencimiento).join("")}</div>`;
}

function renderListadoVencimientos() {
  if (!elementos.vencListado) return;
  renderResumenVencimientos();
  actualizarVisibilidadPanelesVencimientos();
  actualizarEtiquetaFiltros();

  if (elementos.vencListadoTitulo)
    elementos.vencListadoTitulo.textContent = "Vencimientos registrados";

  const baseLista = filtrarVencimientos();
  const lista = ordenarListaVencimientos(baseLista);

  if (!lista.length) {
    elementos.vencListado.className = "venc-list-empty venc-pro-empty";
    elementos.vencListado.textContent = vencimientosCache.length
      ? "No hay productos con esos filtros."
      : "Todavía no hay vencimientos cargados.";
    return;
  }

  const definiciones = [
    {
      bucket: "prioridad",
      titulo: "Prioridad",
      detalle: "Más de 20 unidades o selección manual; solo productos no vencidos",
    },
    {
      bucket: "7",
      titulo: "Próximos 7 días",
      detalle: "Vencen entre mañana y 7 días",
    },
    {
      bucket: "15",
      titulo: "8 a 15 días",
      detalle: "Vencen entre 8 y 15 días",
    },
    {
      bucket: "30",
      titulo: "16 días en adelante",
      detalle: "Vencen dentro de 16 días o más",
    },
    {
      bucket: "vencidos",
      titulo: "Vencidos",
      detalle: "Productos que vencen hoy o cuya fecha ya pasó",
    },
  ];

  const grupos =
    filtroVencimientos === "todos"
      ? definiciones
      : definiciones.filter((g) => g.bucket === filtroVencimientos);

  elementos.vencListado.className = `venc-list venc-list-grouped venc-pro-groups ${vistaVencimientos === "lista" ? "is-list-view" : "is-grid-view"}`;

  elementos.vencListado.innerHTML = grupos
    .map((grupo) => {
      let items = lista.filter(
        (item) => grupo.bucket === "prioridad" ? esPrioridadVencimiento(item) : bucketVencimiento(item) === grupo.bucket,
      );
      if (!items.length && grupo.bucket !== "prioridad") return "";
      const abierto =
        filtroVencimientos !== "todos" ||
        gruposVencimientosAbiertos.has(grupo.bucket);
      const icono =
        grupo.bucket === "vencidos"
          ? `<svg class="app-icon" aria-hidden="true"><use href="#icon-box"></use></svg>`
          : `<svg class="app-icon" aria-hidden="true"><use href="#icon-calendar"></use></svg>`;
      return `
        <section class="venc-range-group venc-range-group--${grupo.bucket} ${abierto ? "is-open" : "is-collapsed"}" aria-labelledby="vencGrupo${grupo.bucket}">
          <button type="button" class="venc-range-group__header" data-venc-grupo-toggle="${grupo.bucket}" aria-expanded="${abierto ? "true" : "false"}">
            <span class="venc-range-group__icon">${icono}</span>
            <span class="venc-range-group__copy"><h3 id="vencGrupo${grupo.bucket}">${grupo.titulo}</h3><span>${grupo.detalle}</span></span>
            <strong>${items.length} ${items.length === 1 ? "producto" : "productos"}</strong>
            <span class="venc-range-group__chevron" aria-hidden="true"><svg class="app-icon"><use href="#icon-chevron-down"></use></svg></span>
          </button>
          ${abierto && grupo.bucket === "vencidos" && (!window.matchMedia("(max-width: 700px)").matches || modoSeleccionVencimientosMovil) ? `<div class="venc-bulk-toolbar"><span><strong>${vencimientosSeleccionados.size}</strong> seleccionados</span><button type="button" data-venc-bulk-delete ${vencimientosSeleccionados.size ? "" : "disabled"}>Eliminar seleccionados</button></div>` : ""}
          ${abierto ? renderCuerpoGrupoVencimientos(items) : ""}
        </section>`;
    })
    .join("");
}


function iniciarPulsacionLargaVencimiento(event) {
  if (!window.matchMedia("(max-width: 700px)").matches || modoSeleccionVencimientosMovil) return;
  const card = event.target.closest(".venc-item.is-expired");
  if (!card || event.target.closest("button, input, label")) return;
  cancelarPulsacionLargaVencimiento();
  pulsacionLargaVencimientos = { pointerId:event.pointerId, x:event.clientX, y:event.clientY, timer:setTimeout(() => {
    modoSeleccionVencimientosMovil = true;
    ignorarSiguienteClickVencimiento = true;
    vencimientosSeleccionados.add(String(card.dataset.id || ""));
    pulsacionLargaVencimientos = null;
    if (navigator.vibrate) navigator.vibrate(25);
    renderListadoVencimientos();
  }, 550) };
}
function moverPulsacionLargaVencimiento(event) {
  const p = pulsacionLargaVencimientos;
  if (p && p.pointerId === event.pointerId && Math.hypot(event.clientX-p.x,event.clientY-p.y)>10) cancelarPulsacionLargaVencimiento();
}
function cancelarPulsacionLargaVencimiento() {
  if (pulsacionLargaVencimientos?.timer) clearTimeout(pulsacionLargaVencimientos.timer);
  pulsacionLargaVencimientos = null;
}

async function manejarClickListadoVencimientos(event) {
  const grupoToggle = event.target.closest("[data-venc-grupo-toggle]");
  if (grupoToggle) {
    const bucket = grupoToggle.dataset.vencGrupoToggle;
    if (gruposVencimientosAbiertos.has(bucket))
      gruposVencimientosAbiertos.delete(bucket);
    else gruposVencimientosAbiertos.add(bucket);
    renderListadoVencimientos();
    return;
  }
  const selectorControl = event.target.closest(".venc-select-control");
  const selector = selectorControl?.querySelector("[data-venc-select]");
  if (selector) {
    event.preventDefault();
    event.stopPropagation();
    const id = String(selector.dataset.vencSelect || "");
    if (vencimientosSeleccionados.has(id)) vencimientosSeleccionados.delete(id);
    else vencimientosSeleccionados.add(id);
    renderListadoVencimientos();
    return;
  }
  if (event.target.closest("[data-venc-bulk-delete]")) {
    const ids = [...vencimientosSeleccionados];
    if (!ids.length) return;
    const ok = await window.AutoservicioDialog?.confirm?.({ title: "Eliminar vencidos", message: `¿Eliminar los ${ids.length} productos vencidos seleccionados?`, confirmText: "Eliminar", danger: true });
    if (ok === false) return;
    try {
      await Promise.all(ids.map((id) => eliminarVencimiento(id)));
      vencimientosSeleccionados.clear();
      modoSeleccionVencimientosMovil = false;
      await cargarListadoVencimientos();
      mostrarMensaje(`${ids.length} registros eliminados`, "ok");
    } catch (error) { mostrarMensaje(error.message || "No se pudieron eliminar los registros", "error"); }
    return;
  }
  const card = event.target.closest(".venc-item");
  if (!card) return;
  if (modoSeleccionVencimientosMovil && window.matchMedia("(max-width: 700px)").matches) {
    event.preventDefault();
    if (ignorarSiguienteClickVencimiento) { ignorarSiguienteClickVencimiento = false; return; }
    const id = String(card.dataset.id || "");
    if (vencimientosSeleccionados.has(id)) vencimientosSeleccionados.delete(id);
    else vencimientosSeleccionados.add(id);
    if (!vencimientosSeleccionados.size) modoSeleccionVencimientosMovil = false;
    renderListadoVencimientos();
    return;
  }
  const accion = event.target.closest("[data-venc-accion]")?.dataset.vencAccion;
  const item = vencimientosCache.find(
    (registro) => String(registro.id) === String(card.dataset.id),
  );
  if (!item) return;
  vencimientoSeleccionado = item;

  if (accion === "oferta" && bucketVencimiento(item) !== "vencidos") {
    if (!tieneOferta(item)) { cartelOfertaItemActual = { ...item }; prepararPantallaCartelOferta(); abrirModalOfertaCartel(); return; }
    eliminarOfertaCartelGuardada(item.id);
    alternarOfertaVencimiento(item);
    return;
  }

  if (accion === "eliminar") {
    abrirDetalleVencimiento(item);
    mostrarConfirmacionEliminarVencimiento();
    return;
  }

  if (!accion && vencTabActual === "cargar") {
    // Desde "Registros cargados hoy" pasamos primero a Próximos,
    // ubicamos el mismo producto en la lista y recién ahí abrimos el editor.
    cambiarTabVencimientos("proximos");
    await cargarListadoVencimientos();

    const tarjetaDestino = elementos.vencListado?.querySelector(
      `.venc-item[data-id="${CSS.escape(String(item.id))}"]`,
    );

    if (tarjetaDestino) {
      tarjetaDestino.scrollIntoView({
        behavior: "auto",
        block: "center",
        inline: "nearest",
      });
    }

    vencimientoSeleccionado =
      vencimientosCache.find(
        (registro) => String(registro.id) === String(item.id),
      ) || item;

    abrirDetalleVencimiento(vencimientoSeleccionado);
    mostrarEdicionVencimiento();
    return;
  }

  if (!accion) {
    abrirDetalleVencimiento(item);
    mostrarEdicionVencimiento();
  }
}

async function alternarOfertaVencimiento(item) {
  if (!item?.id) return;
  const vista = capturarVistaVencimientos(item.id);
  try {
    mostrarMensaje(
      tieneOferta(item) ? "Quitando oferta..." : "Marcando oferta...",
      "ok",
    );
    const nuevaOferta = !tieneOferta(item);
    if (nuevaOferta) {
      abrirDetalleVencimiento(item);
      mostrarEdicionVencimiento();
      establecerOfertaEdicionVencimiento("activa");
      return false;
    }
    await actualizarOfertaVencimiento(item.id, false);
    await cambiarPrioridadManualVencimiento(item, Boolean($("vencEditPrioridadInput")?.checked));
    await cargarListadoVencimientos({
      mantenerVista: true,
      vista,
      id: item.id,
    });
    mostrarMensaje(nuevaOferta ? "Oferta marcada" : "Oferta quitada", "ok");
    reproducirConfirmacion("guardado");
    return true;
  } catch (error) {
    restaurarVistaVencimientos(vista);
    mostrarMensaje(error.message, "error");
    reproducirConfirmacion("error");
  }
}

function claveBandejaCartelesOferta() {
  const usuario = window.AutoservicioAuth?.getUsuario?.()?.usuario || "anonimo";
  return `${CARTEL_OFERTA_STORAGE_BASE}:${encodeURIComponent(String(usuario).trim().toLowerCase())}`;
}

let bandejaCartelesMemoria = null;
function leerBandejaCartelesOferta() {
  if (bandejaCartelesMemoria !== null) return bandejaCartelesMemoria.slice(0, CARTEL_OFERTA_MAX);
  const clave = claveBandejaCartelesOferta();
  for (const almacenamiento of [localStorage, sessionStorage]) {
    try {
      const data = JSON.parse(almacenamiento.getItem(clave) || "[]");
      if (Array.isArray(data) && data.length) return data.slice(0, CARTEL_OFERTA_MAX);
    } catch (_) {}
  }
  return [];
}

function guardarBandejaCartelesOferta(items) {
  const seguros = Array.isArray(items) ? items.slice(0, CARTEL_OFERTA_MAX) : [];
  bandejaCartelesMemoria = seguros;
  const clave = claveBandejaCartelesOferta();
  const contenido = JSON.stringify(seguros);

  // La bandeja es temporal para impresión. Priorizamos persistencia entre recargas,
  // pero si localStorage está lleno (por ejemplo por facturas/cache), usamos
  // sessionStorage para no bloquear el guardado de carteles.
  let almacenamientoUsado = null;
  for (const almacenamiento of [localStorage, sessionStorage]) {
    try {
      almacenamiento.setItem(clave, contenido);
      const comprobacion = JSON.parse(almacenamiento.getItem(clave) || "null");
      if (Array.isArray(comprobacion) && comprobacion.length === seguros.length) {
        almacenamientoUsado = almacenamiento;
        break;
      }
    } catch (_) {}
  }
  // La bandeja sigue operativa en memoria aunque ambos almacenamientos estén llenos.
  if (!almacenamientoUsado) console.warn("Bandeja de carteles temporal en memoria: almacenamiento lleno.");

  // Evita que una copia vieja en la sesión prevalezca cuando localStorage volvió
  // a estar disponible.
  if (almacenamientoUsado === localStorage) {
    try { sessionStorage.removeItem(clave); } catch (_) {}
  }
  renderBandejaCartelesOferta();
  return seguros;
}

function formatearDineroCartel(valor) {
  const numero = Math.max(0, Number(valor) || 0);
  return `$${new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(numero)}`;
}

function extraerPresentacionCartel(texto = "") {
  const fuente = String(texto || "").replace(/\s+/g, " ").trim();
  const matches = [...fuente.matchAll(/(?:^|\s)(\d+(?:[.,]\d+)?)\s*(ML|CC|L|LT|LTS|LITROS?|G|GR|GRS|KG|KGS)\b/gi)];
  if (!matches.length) return "";
  const match = matches[matches.length - 1];
  const valor = String(match[1] || "").replace(",", ".");
  const unidad = String(match[2] || "").toUpperCase();
  if (["L", "LT", "LTS", "LITRO", "LITROS"].includes(unidad)) return `${valor.replace(".", ",")} LITROS`;
  if (["ML", "CC"].includes(unidad)) return `${valor.replace(".", ",")} ${unidad}`;
  if (["KG", "KGS"].includes(unidad)) return `${valor.replace(".", ",")} KG`;
  return `${valor.replace(".", ",")} GR`;
}

function consolidarPresentacionCartel(texto = "") {
  const fuente = String(texto || "").replace(/\s+/g, " ").trim();
  if (!fuente) return "";

  const patron = /(?:^|\s)(\d+(?:[.,]\d+)?)\s*(ML|CC|L|LT|LTS|LITROS?|G|GR|GRS|GRAMOS?|KG|KGS)\b/gi;
  const coincidencias = [...fuente.matchAll(patron)];
  if (coincidencias.length < 2) return fuente;

  const canonica = (valor, unidad) => {
    const numero = String(valor || "").replace(".", ",");
    const u = String(unidad || "").toUpperCase();
    if (["L", "LT", "LTS", "LITRO", "LITROS"].includes(u)) return `${numero} LITROS`;
    if (["KG", "KGS"].includes(u)) return `${numero} KG`;
    if (["G", "GR", "GRS", "GRAMO", "GRAMOS"].includes(u)) return `${numero} GR`;
    return `${numero} ${u}`;
  };

  const grupos = new Map();
  for (const match of coincidencias) {
    const clave = canonica(match[1], match[2]);
    if (!grupos.has(clave)) grupos.set(clave, []);
    grupos.get(clave).push(match);
  }

  let resultado = fuente;
  for (const [clave, matches] of grupos) {
    if (matches.length < 2) continue;
    const patronDuplicado = new RegExp(`(?:^|\\s)${clave
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      .replace(",", "[.,]")
      .replace(" LITROS", "\\s*(?:L|LT|LTS|LITROS?)")
      .replace(" GR", "\\s*(?:G|GR|GRS|GRAMOS?)")
      .replace(" KG", "\\s*(?:KG|KGS)")}`, "gi");
    resultado = resultado.replace(patronDuplicado, "");
    resultado = `${resultado.trim()} ${clave}`;
  }
  return resultado.replace(/\s+/g, " ").trim();
}

function tipoPromoCartelSeleccionado() {
  return document.querySelector('input[name="cartelPromoTipo"]:checked')?.value || "porcentaje";
}

function datosConfiguradorCartelOferta() {
  const item = cartelOfertaItemActual || {};
  const tipo = tipoPromoCartelSeleccionado();
  const precioActual = Math.max(0, Number($("cartelPrecioActual")?.value) || 0);
  const descuento = Math.max(1, Math.min(99, Math.round(Number($("cartelDescuento")?.value) || 0)));
  const precioDescuento = Math.max(0, Number($("cartelPrecioDescuento")?.value) || 0);
  const precioPromo = Math.max(0, Number($("cartelPrecioPromo")?.value) || 0);
  let precioOferta = precioActual;
  let promoGrande = "2×1";
  let promoTexto = "LLEVÁ 2 · PAGÁ 1";
  let ahora = "2×1";
  let descripcion = "2x1";
  if (tipo === "porcentaje") {
    precioOferta = precioDescuento;
    promoGrande = `${descuento}%`;
    promoTexto = "DESCUENTO";
    ahora = formatearDineroCartel(precioOferta);
    descripcion = `${descuento}% de descuento · Ahora ${ahora}`;
  } else if (tipo === "2precio") {
    precioOferta = precioPromo;
    promoGrande = "2 ×";
    promoTexto = formatearDineroCartel(precioPromo);
    ahora = `2 × ${formatearDineroCartel(precioPromo)}`;
    descripcion = `2 por ${formatearDineroCartel(precioPromo)}`;
  } else if (tipo === "especial") {
    precioOferta = precioPromo;
    promoGrande = formatearDineroCartel(precioPromo);
    promoTexto = "PRECIO ESPECIAL";
    ahora = formatearDineroCartel(precioPromo);
    descripcion = `Precio especial ${ahora}`;
  }
  return {
    id: String(item.id || ""),
    articulo: String(item.articulo || "Producto"),
    nombreCartel: String(item.articulo || "Producto").trim(),
    codigo: String(item.codigo || "-"),
    vencimiento: String($("cartelValidoHasta")?.value || item.vencimiento || ""),
    cantidad: normalizarCantidadVencimiento(item.cantidad),
    presentacion: extraerPresentacionCartel(item.articulo),
    tipo,
    precioActual,
    descuento,
    precioDescuento,
    precioPromo,
    precioOferta,
    promoGrande,
    promoTexto,
    ahora,
    descripcion,
  };
}

function mostrarErrorCartelOferta(mensaje = "") {
  const el = $("cartelOfertaError");
  if (el) {
    el.textContent = mensaje;
    el.classList.toggle("oculto", !mensaje);
  }
  const estado = $("cartelOfertaGuardarEstado");
  if (estado) {
    estado.textContent = mensaje;
    estado.classList.toggle("oculto", !mensaje);
  }
}

function actualizarConfiguradorCartelOferta() {
  const tipo = tipoPromoCartelSeleccionado();
  document.querySelectorAll(".offer-promo-option").forEach((label) => {
    label.classList.toggle("is-selected", label.querySelector("input")?.checked === true);
  });
  $("cartelCampoPorcentaje")?.classList.toggle("oculto", tipo !== "porcentaje");
  $("cartelCampoPrecioDescuento")?.classList.toggle("oculto", tipo !== "porcentaje");
  $("cartelCampoPrecioPromo")?.classList.toggle("oculto", !["2precio", "especial"].includes(tipo));
  if ($("cartelPrecioPromoLabel")) $("cartelPrecioPromoLabel").textContent = tipo === "2precio" ? "Precio por las 2 unidades" : "Precio especial";

  const datos = datosConfiguradorCartelOferta();
  const precioSugerido = datos.precioActual > 0 ? datos.precioActual * (1 - datos.descuento / 100) : 0;
  if ($("cartelPrecioDescuentoSugerido")) {
    $("cartelPrecioDescuentoSugerido").textContent = tipo === "porcentaje" && precioSugerido > 0
      ? `Referencia por ${datos.descuento}%: ${formatearDineroCartel(precioSugerido)}. El precio final lo definís vos.`
      : "";
  }
  const precioValido = datos.precioActual > 0 && (
    tipo === "porcentaje" ? datos.precioDescuento > 0 :
    ["2precio", "especial"].includes(tipo) ? datos.precioPromo > 0 : true
  );
  if ($("cartelResultadoOferta")) {
    $("cartelResultadoOferta").innerHTML = `<span>RESULTADO</span><strong>${precioValido ? escapeHTML(datos.descripcion) : "Completá los precios para continuar"}</strong>`;
  }
  const preview = $("cartelOfertaPreview");
  if (preview) preview.innerHTML = svgCartelOferta(datos, { precioValido, sufijo: "preview" });
  mostrarErrorCartelOferta("");
}

function prepararPantallaCartelOferta() {
  const item = cartelOfertaItemActual;
  const botonVolverGlobal = $("adminHeaderBackBtn");
  if (botonVolverGlobal) {
    botonVolverGlobal.setAttribute("aria-label", "Volver a Vencimientos");
    botonVolverGlobal.setAttribute("title", "Volver a Vencimientos");
  }
  if (!item) return;
  if ($("cartelOfertaProducto")) $("cartelOfertaProducto").textContent = item.articulo || "Producto";
  if ($("cartelOfertaCodigo")) $("cartelOfertaCodigo").textContent = item.codigo || "-";
  if ($("cartelOfertaVence")) $("cartelOfertaVence").textContent = formatearFecha(item.vencimiento);
  if ($("cartelOfertaCantidad")) $("cartelOfertaCantidad").textContent = `${normalizarCantidadVencimiento(item.cantidad)} un.`;
  $("cartelValidoHasta").value = item.vencimiento || fechaHoyLocalIso();
  const precio = precioVencimiento(item);
  $("cartelPrecioActual").value = precio > 0 ? String(precio) : "";
  $("cartelDescuento").value = "50";
  $("cartelPrecioDescuento").value = "";
  $("cartelPrecioPromo").value = "";
  const radio = document.querySelector('input[name="cartelPromoTipo"][value="porcentaje"]');
  if (radio) radio.checked = true;
  const existente = leerOfertasCarteles().find((x) => String(x.id) === String(item.id));
  if (existente) {
    const r = document.querySelector(`input[name="cartelPromoTipo"][value="${existente.tipo}"]`);
    if (r) r.checked = true;
    $("cartelPrecioActual").value = existente.precioActual || "";
    $("cartelDescuento").value = existente.descuento || 50;
    $("cartelPrecioDescuento").value = existente.precioDescuento || (existente.tipo === "porcentaje" ? existente.precioOferta || "" : "");
    $("cartelPrecioPromo").value = existente.precioPromo || "";
    $("cartelValidoHasta").value = existente.vencimiento || item.vencimiento || "";
    // Si ya existe una copia de este producto, reutilizamos sus valores como ayuda,
    // pero Guardar siempre agrega una nueva copia en la primera posición disponible.
    $("btnCartelGuardar").textContent = "Guardar";
  } else {
    $("btnCartelGuardar").textContent = "Guardar";
  }
  renderBandejaCartelesOferta();
  actualizarConfiguradorCartelOferta();

}

function abrirModalOfertaCartel() { const modal = $("cartelesOfertaModal"); if (!modal) return; modal.classList.remove("oculto"); modal.setAttribute("aria-hidden", "false"); $("cartelDescuento")?.focus(); }
function cerrarModalOfertaCartel() { const modal = $("cartelesOfertaModal"); modal?.classList.add("oculto"); modal?.setAttribute("aria-hidden", "true"); cartelOfertaItemActual = null; }
function claveOfertasCarteles() { return `autoservicio_ofertas_carteles_v2:${claveBandejaCartelesOferta()}`; }
let ofertasCartelesMemoria = null;
function leerOfertasCarteles() {
  if (ofertasCartelesMemoria !== null) return ofertasCartelesMemoria;
  try { const data = JSON.parse(localStorage.getItem(claveOfertasCarteles()) || "[]"); return Array.isArray(data) ? data : []; } catch { return []; }
}
function guardarOfertasCarteles(ofertas) {
  // La respuesta del servidor es la fuente de verdad, no el caché del navegador.
  ofertasCartelesMemoria = Array.isArray(ofertas) ? ofertas : [];
  const clave = claveOfertasCarteles();
  const contenido = JSON.stringify(ofertas);
  try {
    if (localStorage.getItem(clave) !== contenido) localStorage.setItem(clave, contenido);
  } catch (error) {
    // Las ofertas provienen del servidor: un caché local lleno no debe impedir
    // mostrar los vencimientos ni bloquear el resto de la aplicación.
    console.warn("No se pudo actualizar el caché local de ofertas; se mantienen los datos del servidor.", error);
  }
}
function eliminarOfertaCartelGuardada(id) { guardarOfertasCarteles(leerOfertasCarteles().filter(x => String(x.id) !== String(id))); guardarBandejaCartelesOferta(leerBandejaCartelesOferta().filter(x => String(x.id) !== String(id))); }
// Se reutiliza el registro persistente anterior para identificar carteles ya agregados.
let cartelesImpresosCompartidos = new Set();
let vistaCartelesOfertas = "pendientes";

async function solicitarCartelesImpresos(ruta, opciones = {}) {
  const token = window.AutoservicioAuth?.getToken?.();
  const respuesta = await fetch(`${API_BASE_URL}${ruta}`, {
    ...opciones,
    cache: "no-store",
    headers: {
      Accept: "application/json",
      ...(opciones.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok || datos.ok === false) throw new Error(datos.mensaje || "No se pudo sincronizar la impresión.");
  return datos;
}

async function cargarEstadoCartelesImpresos() {
  const datos = await solicitarCartelesImpresos("/vencimientos/carteles-impresos");
  cartelesImpresosCompartidos = new Set((datos.impresos || []).map((item) => String(item.id)));
  renderListadoCartelesOfertas();
}

// La marca indica que el cartel fue AGREGADO alguna vez, no que se imprimió.
async function registrarCartelAgregado(id) {
  await solicitarCartelesImpresos("/vencimientos/carteles-impresos", {
    method: "POST", body: JSON.stringify({ ids: [String(id)] }),
  });
  cartelesImpresosCompartidos.add(String(id));
}

async function cargarOfertasCompartidasCarteles() {
  try {
    const registros = await listarVencimientos();
    sincronizarCartelesConVencimientos(registros);
    await cargarEstadoCartelesImpresos();
    renderListadoCartelesOfertas();
    renderBandejaCartelesOferta();
  } catch (error) {
    console.error("No se pudieron cargar las ofertas compartidas:", error);
    mostrarMensaje("No se pudieron actualizar las ofertas de Carteles desde el servidor.", "error");
  }
}

// La fecha del lote/producto prevalece sobre la vigencia comercial de la oferta.
// Un producto que vence hoy ya no se puede ofrecer ni imprimir.
function cartelProductoNoVencido(item) {
  const fecha = String(item?.vencimientoProducto || item?.vencimiento || "").slice(0, 10);
  return Boolean(fecha) && /^\d{4}-\d{2}-\d{2}$/.test(fecha) && fecha > fechaHoyLocalIso();
}

function sincronizarCartelesConVencimientos(registros) {
  const ofertas = (registros || [])
    .filter((v) => tieneOferta(v) && v.detalleOferta && cartelProductoNoVencido(v))
    .map((v) => ({ ...v.detalleOferta, id: String(v.id), articulo: v.articulo, codigo: v.codigo, vencimientoProducto: v.vencimiento }));
  guardarOfertasCarteles(ofertas);
  const porId = new Map(ofertas.map((o) => [String(o.id), o]));
  guardarBandejaCartelesOferta(leerBandejaCartelesOferta()
    .filter((o) => porId.has(String(o.id)))
    .map((o) => porId.get(String(o.id))));
  renderListadoCartelesOfertas();
}

function renderListadoCartelesOfertas() {
  const host = $("cartelesOfertasLista"); if (!host) return;
  // El servidor ya define qué ofertas están activas. La fecha de vigencia
  // se muestra en el cartel, pero no debe ocultar una oferta activa.
  const ofertas = leerOfertasCarteles().filter(cartelProductoNoVencido);
  const bandejaLlena = leerBandejaCartelesOferta().length >= CARTEL_OFERTA_MAX;
  // Las dos vistas comparten la misma fuente del servidor y el mismo buscador.
  let controles = document.getElementById("cartelesEstadoImpresionTabs");
  if (!controles) {
    controles = document.createElement("div");
    controles.id = "cartelesEstadoImpresionTabs";
    controles.style.cssText = "display:flex;gap:10px;flex-wrap:wrap;margin:0 0 14px";
    host.parentElement.insertBefore(controles, host);
    controles.addEventListener("click", (evento) => {
      const boton = evento.target.closest("[data-vista-carteles]");
      if (!boton) return;
      vistaCartelesOfertas = boton.dataset.vistaCarteles;
      renderListadoCartelesOfertas();
    });
  }
  const pendientes = ofertas.filter(o => !cartelesImpresosCompartidos.has(String(o.id))).length;
  const impresos = ofertas.length - pendientes;
  controles.innerHTML = [
    ["pendientes", "Para imprimir", pendientes], ["impresos", "Ya impresos", impresos]
  ].map(([clave, titulo, total]) => `<button type="button" data-vista-carteles="${clave}" aria-pressed="${vistaCartelesOfertas === clave}" style="padding:10px 16px;border-radius:10px;border:1px solid ${vistaCartelesOfertas === clave ? '#ed2448' : '#dbe2ea'};background:${vistaCartelesOfertas === clave ? '#fff0f3' : '#fff'};color:${vistaCartelesOfertas === clave ? '#d91d42' : '#334155'};font-weight:700;cursor:pointer">${titulo} (${total})</button>`).join("");
  const filtro = $("cartelesBuscarOferta")?.value?.trim().toLocaleLowerCase("es-AR") || "";
  const filtradas = ofertas
    .filter(o => cartelesImpresosCompartidos.has(String(o.id)) === (vistaCartelesOfertas === "impresos"))
    .filter(o => !filtro || `${o.articulo || ""} ${o.codigo || ""}`.toLocaleLowerCase("es-AR").includes(filtro))
    .sort((a, b) => Number(cartelesImpresosCompartidos.has(String(a.id))) - Number(cartelesImpresosCompartidos.has(String(b.id))));
  host.innerHTML = filtradas.length ? filtradas.map(o => {
    const precioOriginal = Number(o.precioActual) || 0;
    const precioFinal = Number(o.precioOferta || o.precioDescuento || o.precioPromo) || 0;
    const descuento = Number(o.descuento) || 0;
    const porcentaje = Number.isInteger(descuento) ? String(descuento) : descuento.toLocaleString("es-AR", { maximumFractionDigits: 1 });
    const impreso = cartelesImpresosCompartidos.has(String(o.id));
    return `<div class="carteles-oferta-item${impreso ? " cartel-ya-impreso" : ""}" style="${impreso ? "background:#fff3f4;border:2px solid #ef2449;" : ""}"><div class="carteles-disponible-info"><b>${escapeHTML(o.articulo || "Producto")}</b><small style="display:flex;align-items:center;gap:10px;flex-wrap:nowrap;white-space:nowrap;margin-top:13px;padding-bottom:1px;"><span style="white-space:nowrap;">Código: ${escapeHTML(String(o.codigo || "—"))}</span><span style="color:#e51b43;font-weight:700;white-space:nowrap;flex-shrink:0;">Vence: ${escapeHTML(formatearFecha(o.vencimientoProducto || o.vencimiento))}</span></small>${impreso ? '<small style="color:#d51b3c;font-weight:700;">✓ Impreso · disponible para reimprimir</small>' : ""}</div><span class="carteles-disponible-descuento">${escapeHTML(porcentaje)}% de descuento</span><div class="carteles-disponible-precio"><div class="carteles-precio-antes"><span>Antes:</span><s>${escapeHTML(formatearDineroCartel(precioOriginal))}</s></div><div class="carteles-precio-ahora"><span>Ahora:</span><strong>${escapeHTML(formatearDineroCartel(precioFinal))}</strong></div></div><button type="button" class="carteles-agregar-btn" data-cartel-agregar-id="${escapeHTML(String(o.id))}" ${bandejaLlena ? "disabled" : ""}>+ Agregar</button></div>`;
  }).join("") : `<p class="carteles-empty">${filtro ? "No se encontraron productos con ese nombre o código." : vistaCartelesOfertas === "impresos" ? "Todavía no hay carteles impresos." : "No hay carteles pendientes de impresión."}</p>`;
  renderBandejaCartelesOferta();
}
document.addEventListener("click", event => { if (event.target.closest("#cartelesOfertasLista [data-cartel-agregar-id]")) agregarCartelDesdeLista(event); });
document.addEventListener("input", event => { if (event.target.id === "cartelesBuscarOferta") renderListadoCartelesOfertas(); });
async function agregarCartelDesdeLista(event) {
  const boton = event.target.closest("[data-cartel-agregar-id]");
  if (!boton || boton.disabled) return;
  const oferta = leerOfertasCarteles().filter(cartelProductoNoVencido).find(o => String(o.id) === boton.dataset.cartelAgregarId);
  if (!oferta) return;
  const items = leerBandejaCartelesOferta();
  if (items.length >= CARTEL_OFERTA_MAX) {
    mostrarMensaje("La hoja admite hasta 4 carteles en total", "error");
    return;
  }
  // Agregar inmediatamente a la bandeja, sin esperar la respuesta del servidor.
  items.push({ ...oferta });
  guardarBandejaCartelesOferta(items);
  renderListadoCartelesOfertas();
}
function renderVistaPreviaCarteles(items) {
  const preview = $("cartelOfertaPreview"); if (!preview) return;
  preview.innerHTML = items.length ? items.map((item, i) => `<div class="carteles-preview-item">${svgCartelOferta(item, { precioValido: true, sufijo: `cola-${i}` })}</div>`).join("") : '<p class="carteles-preview-vacia">Agregá una oferta para ver los carteles.</p>';
}

function cambiarSeleccionCartel(event) {
  const input = event.target.closest("[data-cartel-id]"); if (!input) return;
  const id = input.dataset.cartelId; const oferta = leerOfertasCarteles().find(x => String(x.id) === id); if (!oferta) return;
  let seleccion = leerBandejaCartelesOferta();
  if (input.checked) { if (seleccion.some(x => String(x.id) === id)) return; if (seleccion.length >= CARTEL_OFERTA_MAX) { input.checked = false; mostrarMensaje("Podés imprimir hasta 4 carteles por hoja", "error"); return; } seleccion.push(oferta); }
  else seleccion = seleccion.filter(x => String(x.id) !== id);
  guardarBandejaCartelesOferta(seleccion); renderListadoCartelesOfertas();
}
function seleccionarCartelesDisponibles() { const seleccion = leerOfertasCarteles().filter(cartelProductoNoVencido).slice(0, CARTEL_OFERTA_MAX); guardarBandejaCartelesOferta(seleccion); renderListadoCartelesOfertas(); }
function abrirConfiguradorCartelOferta() {
  if (!vencimientoSeleccionado) return;
  if (hayCambiosVencimiento()) { mostrarErrorEdicionVencimiento("Guardá los cambios antes de configurar la oferta."); return; }
  cartelOfertaItemActual = { ...vencimientoSeleccionado }; cerrarModalVencimiento(); prepararPantallaCartelOferta(); abrirModalOfertaCartel();
}

function volverDesdeCartelOferta() {
  cerrarModalOfertaCartel();
  void entrarPantalla("vencimientos", { forzar: true });
}

async function guardarCartelOfertaActual() {
  const datos = datosConfiguradorCartelOferta();
  if (!datos.id) {
    mostrarErrorCartelOferta("No se encontró el producto seleccionado. Volvé a Vencimientos y abrí nuevamente el cartel.");
    return;
  }
  if (datos.precioActual <= 0) {
    mostrarErrorCartelOferta("Ingresá el precio actual del producto.");
    $("cartelPrecioActual")?.focus();
    return;
  }
  if (datos.tipo === "porcentaje" && datos.precioDescuento <= 0) {
    mostrarErrorCartelOferta("Ingresá el precio con descuento que querés mostrar en el cartel.");
    $("cartelPrecioDescuento")?.focus();
    return;
  }
  if (["2precio", "especial"].includes(datos.tipo) && datos.precioPromo <= 0) {
    mostrarErrorCartelOferta("Ingresá el precio de la promoción.");
    $("cartelPrecioPromo")?.focus();
    return;
  }
  if (!datos.vencimiento) {
    mostrarErrorCartelOferta("Indicá hasta qué fecha es válida la oferta.");
    $("cartelValidoHasta")?.focus();
    return;
  }
  const ahora = new Date().toISOString();
  const registro = { ...datos, copiaId: String(datos.id), guardadoEn: ahora };
  try {
    const ofertas = leerOfertasCarteles().filter(x => String(x.id) !== datos.id);
    await actualizarOfertaVencimiento(datos.id, true, registro);
    guardarOfertasCarteles([...ofertas, registro]);
    const seleccion = leerBandejaCartelesOferta().map(x => String(x.id) === datos.id ? registro : x);
    guardarBandejaCartelesOferta(seleccion);
    const original = vencimientosCache.find(x => String(x.id) === datos.id) || cartelOfertaItemActual;
    cerrarModalOfertaCartel();
    renderListadoCartelesOfertas();
    await cargarListadoVencimientos({ mantenerVista: true });
    mostrarMensaje("Oferta guardada. Ya está disponible en Carteles.", "ok");
  } catch (error) { mostrarErrorCartelOferta("No se pudo guardar la oferta: " + error.message); }

}

function renderBandejaCartelesOferta() {
  const box = $("cartelOfertaBandeja");
  const items = leerBandejaCartelesOferta().filter(cartelProductoNoVencido);
  if (items.length !== leerBandejaCartelesOferta().length) guardarBandejaCartelesOferta(items);
  if ($("cartelOfertaContador")) $("cartelOfertaContador").textContent = `${items.length} de ${CARTEL_OFERTA_MAX} carteles`;
  const imprimir = $("btnCartelImprimirHoja");
  if (imprimir) imprimir.disabled = items.length < 1;
  if ($("cartelImprimirEstado")) $("cartelImprimirEstado").textContent = items.length ? `Imprimir ${items.length} carteles en 1 hoja A4` : "Seleccioná al menos un cartel";
  if ($("cartelesSeleccionadosTotal")) $("cartelesSeleccionadosTotal").textContent = `${items.length} de ${CARTEL_OFERTA_MAX} carteles`;
  renderVistaPreviaCarteles(items);
  if (!box) return;
  const slots = Array.from({ length: CARTEL_OFERTA_MAX }, (_, index) => {
    const item = items[index];
    if (!item) return `<div class="offer-queue-slot is-empty"><span>${index + 1}</span><b>Espacio disponible</b></div>`;
    const original = Number(item.precioActual) || 0;
    const final = Number(item.precioOferta || item.precioDescuento || item.precioPromo) || 0;
    const descuento = Number(item.descuento) || 0;
    const porcentaje = Number.isInteger(descuento) ? String(descuento) : descuento.toLocaleString("es-AR", {maximumFractionDigits:1});
    return `<div class="offer-queue-slot is-filled"><div class="offer-queue-slot-copy"><b>${escapeHTML(item.articulo || "Producto")}</b><small>Código: ${escapeHTML(String(item.codigo || "—"))}</small><em>${escapeHTML(porcentaje)}% de descuento</em><div class="carteles-seleccionado-precios"><span>Antes: <s>${escapeHTML(formatearDineroCartel(original))}</s></span><strong><span>Ahora:</span> ${escapeHTML(formatearDineroCartel(final))}</strong></div></div><button type="button" class="carteles-quitar-btn" data-cartel-quitar-indice="${index}" aria-label="Quitar ${escapeHTML(item.articulo || "producto")}" title="Quitar cartel"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m5 4v6m4-6v6"/></svg></button></div>`;
  });
  box.innerHTML = slots.join("");
}

function manejarAccionBandejaCarteles(event) {
  const duplicar = event.target.closest("[data-cartel-duplicar-indice]");
  const quitar = event.target.closest("[data-cartel-quitar-indice]");
  if (!duplicar && !quitar) return;
  const indice = Number((duplicar || quitar).dataset[duplicar ? "cartelDuplicarIndice" : "cartelQuitarIndice"]);
  const items = leerBandejaCartelesOferta();
  if (!Number.isInteger(indice) || indice < 0 || indice >= items.length) return;
  if (duplicar) {
    if (items.length >= CARTEL_OFERTA_MAX) {
      mostrarMensaje("La hoja admite hasta 4 carteles en total", "error");
      return;
    }
    items.splice(indice + 1, 0, { ...items[indice] });
  } else {
    // Quitar una posición no elimina las otras copias de la misma oferta.
    items.splice(indice, 1);
  }
  guardarBandejaCartelesOferta(items);
  renderListadoCartelesOfertas();
}

function escaparXmlCartel(valor = "") {
  return String(valor).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]);
}

function textoProductoCartel(item = {}) {
  const articulo = consolidarPresentacionCartel(item.articulo || item.nombreCartel || "PRODUCTO");
  const presentacion = String(item.presentacion || extraerPresentacionCartel(articulo) || "").replace(/\s+/g, " ").trim();
  if (!presentacion) return articulo || "PRODUCTO";

  const normalizar = (valor = "") =>
    String(valor)
      .toUpperCase()
      .replace(/,/g, ".")
      .replace(/(\d)\s*(ML|CC|LITROS?|LTS?|L|KGS?|KG|GRS?|GRAMOS?|GR|G)\b/g, (_, numero, unidad) => {
        const u = String(unidad).toUpperCase();
        if (["L", "LT", "LTS", "LITRO", "LITROS"].includes(u)) return `${numero}L`;
        if (["KG", "KGS"].includes(u)) return `${numero}KG`;
        if (["G", "GR", "GRS", "GRAMO", "GRAMOS"].includes(u)) return `${numero}GR`;
        return `${numero}${u}`;
      })
      .replace(/\s+/g, " ")
      .trim();

  if (normalizar(articulo).includes(normalizar(presentacion))) return articulo;

  // Compatibilidad con carteles guardados por versiones anteriores que
  // conservaban el nombre sin la presentación. La presentación vuelve a
  // integrarse al nombre y nunca se renderiza como una línea independiente.
  return `${articulo} ${presentacion}`.trim();
}

function lineasProductoCartel(texto = "") {
  const palabras = String(texto || "PRODUCTO")
    .trim()
    .toUpperCase()
    .split(/\s+/)
    .filter(Boolean);
  if (!palabras.length) return ["PRODUCTO"];

  // El nombre se corta por palabras dentro de una caja fija. Mantener un
  // máximo corto evita que ninguna línea invada el sector de precios.
  // La presentación (por ejemplo 1,5 LT) viaja dentro del mismo texto.
  const maximo = 25;
  const lineas = [];
  let actual = "";
  for (const palabra of palabras) {
    const candidata = actual ? `${actual} ${palabra}` : palabra;
    if (actual && candidata.length > maximo && lineas.length < 2) {
      lineas.push(actual);
      actual = palabra;
    } else {
      actual = candidata;
    }
  }
  if (actual) lineas.push(actual);
  if (lineas.length > 3) {
    lineas[2] = lineas.slice(2).join(" ");
    lineas.length = 3;
  }
  return lineas;
}

function urlLogoCartelOferta() {
  try {
    return new URL("./icons/brand-logo-full.png", document.baseURI).href;
  } catch (_) {
    return "./icons/brand-logo-full.png";
  }
}

function svgCartelOferta(item = {}, opciones = {}) {
  const sufijo = String(opciones.sufijo || Math.random().toString(36).slice(2));
  const seguro = sufijo.replace(/[^a-z0-9_-]/gi, "");
  const clipId = `cartelClip-${seguro}`;
  const lineas = lineasProductoCartel(textoProductoCartel(item));
  const largoMax = Math.max(...lineas.map((x) => x.length), 1);

  // Caja de producto fija. El texto se adapta dentro de ella sin desplazar
  // código, precios, divisores ni pie del cartel.
  const fontProducto =
    lineas.length >= 3 ? 34 :
    largoMax > 23 ? 39 :
    largoMax > 20 ? 42 : 45;
  const pasoProducto = lineas.length >= 3 ? 43 : 50;
  const baseProducto =
    lineas.length === 1 ? 407 :
    lineas.length === 2 ? 382 : 354;
  const producto = lineas
    .map(
      (linea, i) =>
        `<tspan x="398" y="${baseProducto + i * pasoProducto}">${escaparXmlCartel(linea)}</tspan>`,
    )
    .join("");

  const promoGrande = escaparXmlCartel(item.promoGrande || "50%");
  const promoTexto = escaparXmlCartel(item.promoTexto || "DESCUENTO");
  const ahora =
    opciones.precioValido === false
      ? "$—"
      : escaparXmlCartel(item.ahora || "$—");
  const antes =
    item.precioActual > 0
      ? escaparXmlCartel(formatearDineroCartel(item.precioActual))
      : "$—";
  const fecha = item.vencimiento
    ? escaparXmlCartel(formatearFecha(item.vencimiento))
    : "—";
  const codigo = escaparXmlCartel(item.codigo || "—");
  const logo = escaparXmlCartel(opciones.logoHref || urlLogoCartelOferta());
  const fontPromo =
    promoGrande.length > 8 ? 58 :
    promoGrande.length > 5 ? 76 : 122;
  const fontAhora =
    ahora.length > 13 ? 56 :
    ahora.length > 9 ? 68 : 82;

  return `<svg class="instant-offer-svg" viewBox="0 0 1350 780" width="135mm" height="78mm" role="img" aria-label="Cartel de consumo inmediato" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <clipPath id="${clipId}">
      <rect x="10" y="10" width="1330" height="760" rx="34" ry="34"/>
    </clipPath>
  </defs>

  <g clip-path="url(#${clipId})">
    <rect x="10" y="10" width="1330" height="760" fill="#fff"/>

    <!-- Encabezado: una sola franja, con el logo integrado en el óvalo blanco. -->
    <rect x="10" y="10" width="1330" height="168" fill="#d71920"/>
    <path d="M10 10H353C414 10 450 48 448 87C446 131 405 162 333 177C213 202 91 184 10 148Z" fill="#fff"/>
    <image href="${logo}" x="52" y="22" width="292" height="122" preserveAspectRatio="xMidYMid meet"/>
    <path d="M11 143C89 190 205 205 326 179C389 166 429 140 447 109" fill="none" stroke="#d71920" stroke-width="5" stroke-linecap="round"/>
    <text x="888" y="116" text-anchor="middle" fill="#fff"
      font-family="Arial Black,Arial,sans-serif" font-size="75" font-weight="900"
      textLength="824" lengthAdjust="spacingAndGlyphs">CONSUMO INMEDIATO</text>

    <!-- Cuerpo izquierdo. -->
    <text x="398" y="285" text-anchor="middle" fill="#d71920"
      font-family="Arial Black,Arial,sans-serif" font-size="59" font-weight="900">¡OFERTA!</text>
    <path d="M211 268l-20-6m25-18-15-15M584 268l20-6m-25-18 15-15"
      stroke="#d71920" stroke-width="6" stroke-linecap="round" fill="none"/>
    <text x="398" text-anchor="middle" fill="#050505"
      font-family="Arial Black,Arial,sans-serif" font-size="${fontProducto}"
      font-weight="900" letter-spacing=".1">${producto}</text>

    <rect x="150" y="523" width="496" height="61" rx="10" fill="#fff" stroke="#343434" stroke-width="3"/>
    <text x="398" y="564" text-anchor="middle" fill="#050505"
      font-family="Arial,Helvetica,sans-serif" font-size="29" font-weight="900">CÓDIGO: ${codigo}</text>

    <!-- Divisor vertical flotante: no toca encabezado, pie ni marco. -->
    <line x1="805" y1="211" x2="805" y2="615" stroke="#555" stroke-width="3"/>

    <!-- Promoción y precio. -->
    <rect x="858" y="205" width="432" height="194" rx="18" fill="#fff" stroke="#343434" stroke-width="3"/>
    <text x="1074" y="327" text-anchor="middle" fill="#050505"
      font-family="Arial Black,Arial,sans-serif" font-size="${fontPromo}" font-weight="900">${promoGrande}</text>
    <text x="1074" y="379" text-anchor="middle" fill="#050505"
      font-family="Arial,Helvetica,sans-serif" font-size="38" font-weight="900">${promoTexto}</text>

    <rect x="858" y="419" width="432" height="198" rx="18" fill="#fff" stroke="#343434" stroke-width="3"/>
    <path d="M858 437q0-18 18-18h396q18 0 18 18v49H858Z" fill="#d71920"/>
    <text x="1074" y="469" text-anchor="middle" fill="#fff"
      font-family="Arial,Helvetica,sans-serif" font-size="34" font-weight="900">AHORA</text>
    <text x="1074" y="556" text-anchor="middle" fill="#050505"
      font-family="Arial Black,Arial,sans-serif" font-size="${fontAhora}" font-weight="900">${ahora}</text>
    <line x1="858" y1="573" x2="1290" y2="573" stroke="#555" stroke-width="2"/>
    <text x="895" y="609" fill="#050505"
      font-family="Arial,Helvetica,sans-serif" font-size="29" font-weight="900">ANTES</text>
    <text x="1205" y="609" text-anchor="middle" fill="#050505"
      font-family="Arial,Helvetica,sans-serif" font-size="30" font-weight="900">${antes}</text>
    <line x1="1135" y1="598" x2="1274" y2="598" stroke="#e02020" stroke-width="5"/>

    <!-- Pie. -->
    <line x1="10" y1="638" x2="1340" y2="638" stroke="#343434" stroke-width="3"/>

    <g transform="translate(53 661)" stroke="#111" stroke-width="6.5" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <rect x="0" y="12" width="74" height="73" rx="7"/>
      <line x1="18" y1="0" x2="18" y2="24"/>
      <line x1="56" y1="0" x2="56" y2="24"/>
      <line x1="0" y1="36" x2="74" y2="36"/>
      <rect x="17" y="49" width="14" height="13" fill="#111" stroke="none"/>
      <rect x="44" y="49" width="14" height="13" fill="#111" stroke="none"/>
    </g>
    <text x="151" y="690" fill="#050505"
      font-family="Arial,Helvetica,sans-serif" font-size="27" font-weight="900">VÁLIDO HASTA:</text>
    <text x="151" y="739" fill="#050505"
      font-family="Arial Black,Arial,sans-serif" font-size="49" font-weight="900">${fecha}</text>

    <!-- Divisor inferior flotante. -->
    <line x1="692" y1="672" x2="692" y2="748" stroke="#555" stroke-width="3"/>

    <g transform="translate(770 665)" stroke="#111" stroke-width="6.5" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M43 0 0 78h86L43 0Z"/>
      <line x1="43" y1="25" x2="43" y2="49"/>
      <circle cx="43" cy="62" r="4" fill="#111" stroke="none"/>
    </g>
    <text x="878" y="700" fill="#050505"
      font-family="Arial,Helvetica,sans-serif" font-size="32" font-weight="900">PRODUCTO PRÓXIMO</text>
    <text x="878" y="741" fill="#050505"
      font-family="Arial,Helvetica,sans-serif" font-size="32" font-weight="900">A VENCER</text>
  </g>

  <rect x="10" y="10" width="1330" height="760" rx="34" ry="34"
    fill="none" stroke="#111" stroke-width="6"/>
</svg>`;
}

function htmlCartelOfertaImpresion(item, indice = 0, logoHref = "") {
  return `<div class="poster-svg poster-slot-${indice + 1}">${svgCartelOferta(item, { precioValido: true, sufijo: `print-${indice}`, logoHref })}</div>`;
}

async function logoCartelOfertaDataUri() {
  try {
    const respuesta = await fetch(urlLogoCartelOferta(), { cache: "force-cache" });
    if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
    const blob = await respuesta.blob();
    return await new Promise((resolve, reject) => {
      const lector = new FileReader();
      lector.onload = () => resolve(String(lector.result || ""));
      lector.onerror = () => reject(lector.error || new Error("No se pudo leer el logo"));
      lector.readAsDataURL(blob);
    });
  } catch (error) {
    console.warn("No se pudo incrustar el logo para impresión:", error);
    return urlLogoCartelOferta();
  }
}

async function imprimirHojaCartelesOferta() {
  const items = leerBandejaCartelesOferta().slice(0, CARTEL_OFERTA_MAX);
  if (items.length < 1) {
    mostrarErrorCartelOferta("Guardá al menos 1 cartel antes de imprimir.");
    return;
  }

  // La impresión se prepara dentro de un iframe invisible y aislado.
  // Así ninguna regla @media print del resto de la aplicación puede ocultar,
  // redimensionar o sobrescribir los carteles y tampoco se abre una pestaña.
  let frame = null;
  let limpiado = false;
  const limpiar = () => {
    if (limpiado) return;
    limpiado = true;
    frame?.remove();
  };

  try {
    const logoImpresion = await logoCartelOfertaDataUri();
    const posiciones = Array.from({ length: CARTEL_OFERTA_MAX }, (_, index) => {
      const item = items[index];
      return item
        ? htmlCartelOfertaImpresion(item, index, logoImpresion)
        : `<div class="poster-svg poster-slot-${index + 1} empty" aria-hidden="true"></div>`;
    }).join("");

    const documentoImpresion = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>Carteles de oferta</title>
<style>
  @page { size: A4 landscape; margin: 0; }
  * { box-sizing: border-box; }
  html, body {
    width: 100%;
    height: auto;
    margin: 0;
    padding: 0;
    overflow: hidden;
    background: #fff;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  #offerPostersPrintSheet {
    position: relative;
    width: 280mm;
    height: 175mm;
    margin: 0;
    padding: 0;
    overflow: hidden;
    background: #fff;
  }
  .poster-svg {
    position: absolute;
    width: 135mm;
    height: 78mm;
    margin: 0;
    padding: 0;
    overflow: hidden;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  /* Reservamos espacio para los márgenes mínimos y los encabezados
     del diálogo de impresión de Chromium. La hoja ocupa menos que el
     área imprimible y no genera una segunda página en blanco. */
  /* El SVG deja 1 mm transparente a cada lado del borde visible.
     Para obtener 1 mm REAL entre bordes visibles, los contenedores de 135 x 78 mm
     se solapan exactamente 1 mm: 2 mm internos - 1 mm de solape = 1 mm visible.
     Estas cuatro posiciones son la única fuente de separación en impresión. */
  .poster-slot-1 { left: 5mm; top: 10mm; }
  .poster-slot-2 { left: 139mm; top: 10mm; }
  .poster-slot-3 { left: 5mm; top: 87mm; }
  .poster-slot-4 { left: 139mm; top: 87mm; }
  .poster-svg.empty { visibility: hidden; }
  .poster-svg svg {
    display: block;
    width: 135mm;
    height: 78mm;
    max-width: none;
    max-height: none;
  }
  @media print {
    html, body {
      width: auto !important;
      height: auto !important;
      margin: 0 !important;
      padding: 0 !important;
      overflow: hidden !important;
    }
    #offerPostersPrintSheet {
      width: 280mm !important;
      height: 175mm !important;
      break-after: avoid !important;
      page-break-after: avoid !important;
    }
  }
</style>
</head>
<body>
  <main id="offerPostersPrintSheet">${posiciones}</main>
</body>
</html>`;

    frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.tabIndex = -1;
    frame.style.position = "fixed";
    frame.style.right = "0";
    frame.style.bottom = "0";
    frame.style.width = "1px";
    frame.style.height = "1px";
    frame.style.border = "0";
    frame.style.opacity = "0";
    frame.style.pointerEvents = "none";
    document.body.appendChild(frame);

    const win = frame.contentWindow;
    const doc = frame.contentDocument || win?.document;
    if (!win || !doc) throw new Error("No se pudo crear el documento de impresión");

    doc.open();
    doc.write(documentoImpresion);
    doc.close();

    try {
      if (doc.fonts?.ready) await doc.fonts.ready;
    } catch (_) {}

    await new Promise((resolve) => win.requestAnimationFrame(() => win.requestAnimationFrame(resolve)));

    win.addEventListener("afterprint", limpiar, { once: true });
    win.focus();
    win.print();
    // Se registra al presionar Imprimir, sin esperar confirmación de la impresora.
    // El servidor es la fuente de verdad para todos los dispositivos.
    try {
      await solicitarCartelesImpresos("/vencimientos/carteles-impresos", {
        method: "POST", body: JSON.stringify({ ids: [...new Set(items.map(item => String(item.id)))] }),
      });
      items.forEach(item => cartelesImpresosCompartidos.add(String(item.id)));
      guardarBandejaCartelesOferta([]);
      renderListadoCartelesOfertas();
    } catch (error) {
      console.error("No se pudo registrar la impresión:", error);
      mostrarMensaje("Se abrió la impresión, pero no se pudo guardar el estado en el servidor. Reintentá cuando haya conexión.", "error");
    }

    // Respaldo: algunos navegadores no emiten afterprint al cancelar.
    setTimeout(limpiar, 30000);
  } catch (error) {
    limpiar();
    console.error("Error al preparar los carteles para impresión:", error);
    mostrarErrorCartelOferta("No se pudieron preparar los carteles para imprimir. Intentá nuevamente.");
  }
}

function mostrarPanelModal(panel) {
  [elementos.vencModalEditar, elementos.vencModalEliminar].forEach((el) =>
    el?.classList.add("oculto"),
  );
  panel?.classList.remove("oculto");
}

function abrirDetalleVencimiento(item) {
  vencimientoSeleccionado = item;
  elementos.vencModal?.classList.remove("oculto");
  elementos.vencModal?.setAttribute("aria-hidden", "false");
  mostrarEdicionVencimiento();
}

function cerrarModalVencimiento() {
  elementos.vencModal?.classList.add("oculto");
  elementos.vencModal?.setAttribute("aria-hidden", "true");
  vencimientoSeleccionado = null;
  snapshotVencimientoEditando = null;
}

function limpiarErrorEdicionVencimiento() {
  const error = $("vencEditError");
  if (!error) return;
  error.textContent = "";
  error.classList.add("oculto");
}

function mostrarErrorEdicionVencimiento(mensaje, foco = null) {
  const error = $("vencEditError");
  if (error) {
    error.textContent = mensaje;
    error.classList.remove("oculto");
  } else {
    mostrarMensaje(mensaje, "error");
  }
  foco?.focus?.();
}

function establecerOfertaEdicionVencimiento(valor = "sin") {
  const estado = valor === "activa" ? "activa" : "sin";
  const input = $("vencEditOfertaInput");
  if (input) input.value = estado;
  document.querySelectorAll("[data-venc-edit-oferta]").forEach((btn) => {
    btn.classList.toggle(
      "activo",
      (btn.dataset.vencEditOferta || "sin") === estado,
    );
  });
  $("vencEditOfertaConfiguracion")?.classList.toggle("oculto", estado !== "activa");
  limpiarErrorEdicionVencimiento();
}

function normalizarCantidadVencimiento(valor) {
  const cantidad = Number(valor);
  return Number.isInteger(cantidad) && cantidad >= 0 ? cantidad : 0;
}

function mostrarEdicionVencimiento() {
  const item = vencimientoSeleccionado;
  if (!item) return;
  limpiarErrorEdicionVencimiento();
  const titulo = $("vencEditarTitulo");
  if (titulo) titulo.textContent = item.articulo || "Editar vencimiento";
  const codigo = $("vencEditarCodigo");
  if (codigo) codigo.textContent = item.codigo || "-";
  if (elementos.vencEditFechaInput)
    elementos.vencEditFechaInput.value = item.vencimiento || "";
  const rubroNormalizado = [
    "Almacén",
    "Bebida",
    "Fiambrería",
    "Lácteos",
  ].includes(item.rubro)
    ? item.rubro
    : "";
  if ($("vencEditRubroInput")) $("vencEditRubroInput").value = rubroNormalizado;
  sincronizarSelectAppPorId("vencEditRubroInput");
  if (elementos.vencEditSalonInput)
    elementos.vencEditSalonInput.value = normalizarCantidadVencimiento(
      item.salon ?? item.cantidad,
    );
  if (elementos.vencEditDepositoInput)
    elementos.vencEditDepositoInput.value = normalizarCantidadVencimiento(
      item.deposito,
    );
  const ofertaGuardada = item.detalleOferta || null;
  $("vencOfertaPrecioActual").value = String(ofertaGuardada?.precioActual || precioVencimiento(item) || "");
  $("vencOfertaDescuento").value = String(ofertaGuardada?.descuento || 50);
  $("vencOfertaPrecioFinal").value = String(ofertaGuardada?.precioDescuento || ofertaGuardada?.precioOferta || "");
  $("vencOfertaFecha").value = ofertaGuardada?.vencimiento || item.vencimiento || "";
  establecerOfertaEdicionVencimiento(tieneOferta(item) ? "activa" : "sin");
  const prioridadCheckbox = $("vencEditPrioridadInput");
  if (prioridadCheckbox) {
    prioridadCheckbox.checked = prioridadManualVencimiento(item);
    prioridadCheckbox.disabled = false;
    prioridadCheckbox.dataset.prioridadManual = String(prioridadCheckbox.checked);
  }
  sincronizarPrioridadEdicionVencimiento();
  actualizarTotalEdicionVencimiento();
  snapshotVencimientoEditando = capturarEstadoEdicionVencimiento();
  mostrarPanelModal(elementos.vencModalEditar);
}

function sincronizarPrioridadEdicionVencimiento() {
  const casilla = $("vencEditPrioridadInput");
  if (!casilla) return;
  const stock = stockVencimientoDesdeInputs(elementos.vencEditSalonInput, elementos.vencEditDepositoInput);
  const automatica = stock.cantidad > 20;
  if (automatica) {
    // Se muestra tildada automáticamente, sin sobrescribir la preferencia manual.
    if (!casilla.disabled) casilla.dataset.prioridadManual = String(casilla.checked);
    casilla.checked = true;
  } else if (casilla.disabled) {
    casilla.checked = casilla.dataset.prioridadManual === "true";
  }
  casilla.disabled = automatica;
  casilla.title = automatica ? "Prioridad automática por tener más de 20 unidades" : "Marcar como prioridad";
}

function actualizarTotalEdicionVencimiento() {
  const stock = stockVencimientoDesdeInputs(
    elementos.vencEditSalonInput,
    elementos.vencEditDepositoInput,
  );
  if (elementos.vencEditTotalTexto)
    elementos.vencEditTotalTexto.textContent = formatearStockTotalVencimiento(stock.cantidad);
  sincronizarPrioridadEdicionVencimiento();
  return stock;
}

async function guardarEdicionVencimiento() {
  const item = vencimientoSeleccionado;
  if (!item) return;
  const vencimiento = elementos.vencEditFechaInput?.value;
  const { salon, deposito, cantidad } = actualizarTotalEdicionVencimiento();
  const cantidadOriginal = normalizarCantidadVencimiento(item.cantidad);
  const rubro = $("vencEditRubroInput")?.value || "";
  const ofertaDeseada = $("vencEditOfertaInput")?.value === "activa";
  const precioActualOferta = Number($("vencOfertaPrecioActual")?.value);
  const descuentoOferta = Number($("vencOfertaDescuento")?.value);
  const precioFinalOferta = Number($("vencOfertaPrecioFinal")?.value);
  const fechaOferta = $("vencOfertaFecha")?.value || "";
  if (ofertaDeseada) {
    if (!(precioActualOferta > 0)) { mostrarErrorEdicionVencimiento("Ingresá el precio actual de la oferta.", $("vencOfertaPrecioActual")); return; }
    if (!Number.isInteger(descuentoOferta) || descuentoOferta < 1 || descuentoOferta > 99) { mostrarErrorEdicionVencimiento("Ingresá un descuento entre 1 y 99 %.", $("vencOfertaDescuento")); return; }
    if (!(precioFinalOferta > 0)) { mostrarErrorEdicionVencimiento("Ingresá el precio final de la oferta.", $("vencOfertaPrecioFinal")); return; }
    if (!fechaOferta) { mostrarErrorEdicionVencimiento("Ingresá la fecha de vencimiento de la oferta.", $("vencOfertaFecha")); return; }
  }
  if (!vencimiento) {
    mostrarErrorEdicionVencimiento(
      "Cargá la fecha de vencimiento",
      elementos.vencEditFechaInput,
    );
    return;
  }
  if (!rubro) {
    mostrarErrorEdicionVencimiento(
      "Seleccioná el rubro",
      $("vencEditRubroInput"),
    );
    return;
  }
  if (vencimiento !== item.vencimiento && vencimiento < fechaHoyLocalIso()) {
    mostrarErrorEdicionVencimiento(
      "La nueva fecha no puede ser anterior a hoy",
      elementos.vencEditFechaInput,
    );
    return;
  }
  if (cantidad < 0 || (cantidad === 0 && cantidadOriginal > 0)) {
    mostrarErrorEdicionVencimiento(
      cantidadOriginal === 0
        ? "Ingresá una cantidad válida"
        : "La cantidad debe ser mayor a 0",
      elementos.vencEditSalonInput || elementos.vencEditDepositoInput,
    );
    return;
  }
  const vista = capturarVistaVencimientos(item.id);
  const casillaPrioridad = $("vencEditPrioridadInput");
  const prioridadManualElegida = casillaPrioridad?.disabled
    ? casillaPrioridad.dataset.prioridadManual === "true"
    : Boolean(casillaPrioridad?.checked);
  try {
    elementos.btnVencGuardarEdicion.disabled = true;
    mostrarMensaje("Actualizando registro...", "ok");
    await actualizarVencimiento(item.id, {
      vencimiento,
      rubro,
      salon,
      deposito,
      cantidad,
    });
    if (ofertaDeseada) {
      const anterior = leerOfertasCarteles().find((o) => String(o.id) === String(item.id));
      const precioOferta = precioFinalOferta;
      const registro = {
        ...anterior, id: String(item.id), articulo: item.articulo, nombreCartel: item.articulo,
        codigo: item.codigo, cantidad, presentacion: extraerPresentacionCartel(item.articulo),
        tipo: "porcentaje", precioActual: precioActualOferta, descuento: descuentoOferta,
        precioDescuento: precioFinalOferta, precioOferta, precioPromo: 0,
        vencimiento: fechaOferta, promoGrande: `${descuentoOferta}%`, promoTexto: "DESCUENTO",
        ahora: formatearDineroCartel(precioOferta),
        descripcion: `${descuentoOferta}% de descuento · Ahora ${formatearDineroCartel(precioOferta)}`,
        guardadoEn: new Date().toISOString()
      };
      await actualizarOfertaVencimiento(item.id, true, registro);
      guardarOfertasCarteles([...leerOfertasCarteles().filter((o) => String(o.id) !== String(item.id)), registro]);
      guardarBandejaCartelesOferta(leerBandejaCartelesOferta().map((o) => String(o.id) === String(item.id) ? registro : o));
    } else {
      if (tieneOferta(item)) await actualizarOfertaVencimiento(item.id, false);
      eliminarOfertaCartelGuardada(item.id);
    }
    await cambiarPrioridadManualVencimiento(item, prioridadManualElegida);
    await cargarListadoVencimientos({
      mantenerVista: true,
      vista,
      id: item.id,
    });
    snapshotVencimientoEditando = null;
    cerrarModalVencimiento();
    restaurarVistaVencimientos(vista);
    mostrarMensaje("Registro actualizado", "ok");
    reproducirConfirmacion("guardado");
    return true;
  } catch (error) {
    mostrarErrorEdicionVencimiento(
      error.message || "No se pudo actualizar el registro",
    );
    reproducirConfirmacion("error");
    return false;
  } finally {
    if (elementos.btnVencGuardarEdicion)
      elementos.btnVencGuardarEdicion.disabled = false;
  }
}

function mostrarConfirmacionEliminarVencimiento() {
  const item = vencimientoSeleccionado;
  if (!item) return;
  const texto = $("vencEliminarTexto");
  if (texto)
    texto.textContent = `${item.articulo || "Producto"} · Vence ${formatearFecha(item.vencimiento)}`;
  mostrarPanelModal(elementos.vencModalEliminar);
}

async function confirmarEliminarVencimiento() {
  const item = vencimientoSeleccionado;
  if (!item) return;
  try {
    elementos.btnVencConfirmarEliminar.disabled = true;
    mostrarMensaje("Eliminando registro...", "ok");
    await eliminarVencimiento(item.id);
    await cargarListadoVencimientos();
    cerrarModalVencimiento();
    mostrarMensaje("Registro eliminado", "ok");
    reproducirConfirmacion("guardado");
    return true;
  } catch (error) {
    mostrarMensaje(error.message, "error");
    reproducirConfirmacion("error");
  } finally {
    if (elementos.btnVencConfirmarEliminar)
      elementos.btnVencConfirmarEliminar.disabled = false;
  }
}

function mostrarCargandoEn(contenedor, texto = "Cargando...") {
  if (!contenedor) return;
  contenedor.innerHTML = `<div class="app-loading"><span class="app-spinner" aria-hidden="true"></span><strong>${texto}</strong></div>`;
}
function hayCambiosProducto() {
  if (!productoEditando || !snapshotProductoEditando) return false;
  const valores = obtenerValoresEditor();
  return (
    Number(valores.salon) !== snapshotProductoEditando.salon ||
    Number(valores.deposito) !== snapshotProductoEditando.deposito
  );
}
function estaEditandoVencimiento() {
  return Boolean(
    snapshotVencimientoEditando &&
    elementos.vencModalEditar &&
    !elementos.vencModalEditar.classList.contains("oculto"),
  );
}
function capturarEstadoEdicionVencimiento() {
  return {
    vencimiento: String(elementos.vencEditFechaInput?.value || ""),
    rubro: String($("vencEditRubroInput")?.value || ""),
    salon: stockUbicacionVencimiento(elementos.vencEditSalonInput?.value),
    deposito: stockUbicacionVencimiento(elementos.vencEditDepositoInput?.value),
    prioridad: $("vencEditPrioridadInput")?.disabled
      ? $("vencEditPrioridadInput")?.dataset.prioridadManual === "true"
      : Boolean($("vencEditPrioridadInput")?.checked),
    oferta: $("vencEditOfertaInput")?.value === "activa",
    ofertaPrecioActual: $("vencOfertaPrecioActual")?.value || "",
    ofertaDescuento: $("vencOfertaDescuento")?.value || "",
    ofertaPrecioFinal: $("vencOfertaPrecioFinal")?.value || "",
    ofertaFecha: $("vencOfertaFecha")?.value || "",
  };
}
function hayCambiosVencimiento() {
  if (!estaEditandoVencimiento()) return false;
  const actual = capturarEstadoEdicionVencimiento();
  return (
    actual.vencimiento !== snapshotVencimientoEditando.vencimiento ||
    actual.rubro !== snapshotVencimientoEditando.rubro ||
    actual.salon !== snapshotVencimientoEditando.salon ||
    actual.deposito !== snapshotVencimientoEditando.deposito ||
    actual.prioridad !== snapshotVencimientoEditando.prioridad ||
    actual.oferta !== snapshotVencimientoEditando.oferta ||
    (actual.oferta && (actual.ofertaPrecioActual !== snapshotVencimientoEditando.ofertaPrecioActual ||
      actual.ofertaDescuento !== snapshotVencimientoEditando.ofertaDescuento ||
      actual.ofertaPrecioFinal !== snapshotVencimientoEditando.ofertaPrecioFinal ||
      actual.ofertaFecha !== snapshotVencimientoEditando.ofertaFecha))
  );
}
function abrirModalCambiosPendientes({
  titulo,
  texto,
  guardar,
  descartar,
  continuar,
}) {
  resolucionCambiosPendientes = { guardar, descartar, continuar };
  $("cambiosPendientesTitulo").textContent = titulo;
  $("cambiosPendientesTexto").textContent = texto;
  $("cambiosPendientesModal")?.classList.remove("oculto");
  document.body.classList.add("modal-abierto");
}
function cerrarModalCambiosPendientes() {
  $("cambiosPendientesModal")?.classList.add("oculto");
  document.body.classList.remove("modal-abierto");
}
function resolverSalidaProducto(continuar) {
  if (!productoEditando) {
    continuar?.();
    return;
  }
  if (!hayCambiosProducto()) {
    ocultarEditorStock();
    productoEditando = null;
    snapshotProductoEditando = null;
    continuar?.();
    return;
  }
  abrirModalCambiosPendientes({
    titulo: "Cambios sin guardar",
    texto: "¿Querés guardar los cambios del producto antes de salir?",
    guardar: async () => {
      const ok = await guardarCorreccion();
      if (ok) continuar?.();
    },
    descartar: () => {
      ocultarEditorStock();
      productoEditando = null;
      snapshotProductoEditando = null;
      continuar?.();
    },
    continuar: () => {},
  });
}
function resolverSalidaVencimiento(continuar) {
  if (!estaEditandoVencimiento()) {
    continuar?.();
    return;
  }
  if (!hayCambiosVencimiento()) {
    snapshotVencimientoEditando = null;
    continuar?.();
    return;
  }
  abrirModalCambiosPendientes({
    titulo: "Cambios sin guardar",
    texto: "¿Querés guardar los cambios del vencimiento antes de salir?",
    guardar: async () => {
      const ok = await guardarEdicionVencimiento();
      if (ok) continuar?.();
    },
    descartar: () => {
      snapshotVencimientoEditando = null;
      cerrarModalVencimiento();
      continuar?.();
    },
    continuar: () => {},
  });
}

window.addEventListener("beforeunload", (event) => {
  detenerScanner();
  if (hayCambiosProducto() || hayCambiosVencimiento()) {
    event.preventDefault();
    event.returnValue = "";
  }
});

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) sincronizarEnSegundoPlano();
});

window.addEventListener("autoservicio:sesion", async (event) => {
  try {
    if (!event.detail?.usuario) {
      reiniciarEstadoTemporalAplicacion();
      return;
    }

    const params = new URLSearchParams(window.location.search);
    if (params.get("modulo")) {
      await abrirDestinoInicial();
      return;
    }

    const destino = history.state?.pantalla || pantallaActualApp || "inicio";
    await entrarPantalla(destino, { forzar: true, desdeHistorial: true });
    if (destino === "admin" && window.AutoservicioAuth?.puedeAdministrar?.()) {
      const vistaAdmin = sessionStorage.getItem("autoservicio_admin_vista") || "inicio";
      await window.AdminModule?.abrirTab?.(vistaAdmin);
    }
  } catch (error) {
    console.warn("No se pudo restaurar la pantalla después de validar la sesión:", error);
  }
});


// Fecha y hora global de la aplicación (escritorio).
function actualizarFechaHoraCabecera(){
  const fecha=document.getElementById("appHeaderDate"), hora=document.getElementById("appHeaderTime");
  if(!fecha||!hora)return;
  const ahora=new Date();
  fecha.textContent=new Intl.DateTimeFormat("es-AR",{weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(ahora).replace(/^./,c=>c.toUpperCase());
  hora.textContent=new Intl.DateTimeFormat("es-AR",{hour:"2-digit",minute:"2-digit",hour12:false}).format(ahora);
}
actualizarFechaHoraCabecera();
setInterval(actualizarFechaHoraCabecera,30000);
