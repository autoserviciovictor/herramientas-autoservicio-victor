import { API_BASE_URL } from "./config.js?v=1960-d21-cierre-etapa6-010926";
import { iniciarScanner, detenerScanner } from "./scanner.js?v=1990-ios-scan-zoom-280926";
import { obtenerJsonCacheado } from "./api-cache.js?v=1960-d21-cierre-etapa6-010926";
import { ordenarPorBusqueda } from "./search.js?v=1960-d21-cierre-etapa6-010926";
import { escapeHTML as esc } from "./shared/dom-utils.js?v=1960-d21-cierre-etapa6-010926";

const $ = (id) => document.getElementById(id);
let catalogo = [];
let catalogoCargado = false;
let cargandoCatalogo = null;
let items = [];
let listaConsultada = null;
let usuarioConsultado = "";
let consultaSecuencia = 0;
let scannerAbierto = false;
let bloqueoLecturaHasta = 0;
let temporizadorFeedbackScanner = null;
let claveUsuarioActiva = "";
let temporizadorGuardadoServidor = null;
let cargaUsuarioSecuencia = 0;
let colaGuardadoServidor = Promise.resolve();
let ultimoSnapshotServidor = "";
let sincronizacionRemotaEnCurso = null;

const STORAGE_ETIQUETAS_PREFIX = "autoservicio:etiquetas:v1:";
const etiquetasSinEspacioLocal = new Set();

function identidadUsuario(usuario = window.AutoservicioAuth?.getUsuario?.()) {
  const valor = usuario?.usuario ?? usuario?.id ?? usuario?.email ?? "";
  return String(valor || "").trim().toLowerCase();
}

function claveStorageUsuario(usuario = window.AutoservicioAuth?.getUsuario?.()) {
  const identidad = identidadUsuario(usuario);
  return identidad ? `${STORAGE_ETIQUETAS_PREFIX}${encodeURIComponent(identidad)}` : "";
}

function normalizarItemsGuardados(valor) {
  if (!Array.isArray(valor)) return [];
  return valor.map((item) => ({
    ...normalizarProducto(item),
    cantidad: Math.max(1, Math.trunc(Number(item?.cantidad || 1)) || 1),
  })).filter((item) => item.codigo || item.articulo);
}

function guardarListaLocal() {
  if (!claveUsuarioActiva || etiquetasSinEspacioLocal.has(claveUsuarioActiva)) return;
  try {
    const nuevoValor = JSON.stringify(items);
    if (localStorage.getItem(claveUsuarioActiva) !== nuevoValor) {
      localStorage.setItem(claveUsuarioActiva, nuevoValor);
    }
  } catch (error) {
    if (error?.name === "QuotaExceededError") {
      etiquetasSinEspacioLocal.add(claveUsuarioActiva);
      console.warn("Copia local de etiquetas sin espacio. Se conserva la lista en memoria y se sigue intentando guardar en el servidor.");
    } else {
      console.warn("No se pudo guardar la lista local de etiquetas del usuario.", error);
    }
  }
}

async function guardarListaServidor({ inmediato = true } = {}) {
  const usuario = identidadUsuario();
  if (!usuario) return false;
  clearTimeout(temporizadorGuardadoServidor);
  temporizadorGuardadoServidor = null;

  const snapshot = normalizarItemsGuardados(items);
  const cuerpo = JSON.stringify({ items: snapshot });
  if (cuerpo === ultimoSnapshotServidor) return true;

  // Las escrituras se encadenan para que dos escaneos rápidos nunca puedan
  // llegar al servidor fuera de orden y dejar guardado un snapshot anterior.
  const trabajo = async () => {
    try {
      const respuesta = await fetch(`${API_BASE_URL}/etiquetas/lista`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: cuerpo,
        cache: "no-store",
        keepalive: true,
      });
      if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
      ultimoSnapshotServidor = cuerpo;
      return true;
    } catch (error) {
      console.warn("No se pudo sincronizar la lista de etiquetas con el servidor. Se conserva la copia local.", error);
      return false;
    }
  };

  colaGuardadoServidor = colaGuardadoServidor.then(trabajo, trabajo);
  return colaGuardadoServidor;
}

function guardarListaUsuario() {
  if (usuarioConsultado) return;
  guardarListaLocal();
  void guardarListaServidor({ inmediato: true });
}

async function cargarListaUsuario(usuario = window.AutoservicioAuth?.getUsuario?.()) {
  const secuencia = ++cargaUsuarioSecuencia;
  const nuevaClave = claveStorageUsuario(usuario);
  claveUsuarioActiva = nuevaClave;
  if (!nuevaClave) {
    items = [];
    render();
    return;
  }

  let listaLocal = [];
  try {
    listaLocal = normalizarItemsGuardados(JSON.parse(localStorage.getItem(nuevaClave) || "[]"));
  } catch (error) {
    console.warn("No se pudo recuperar la copia local de etiquetas del usuario.", error);
  }
  items = listaLocal;
  render();

  try {
    const respuesta = await fetch(`${API_BASE_URL}/etiquetas/lista`, { cache: "no-store" });
    if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
    const data = await respuesta.json();
    if (secuencia !== cargaUsuarioSecuencia || nuevaClave !== claveUsuarioActiva) return;

    if (data?.existe) {
      items = normalizarItemsGuardados(data.items);
      ultimoSnapshotServidor = JSON.stringify({ items });
      guardarListaLocal();
      render();
      return;
    }

    // Primera sincronización tras instalar esta versión: si el teléfono ya tenía
    // productos guardados localmente, se suben para que aparezcan en los demás dispositivos.
    if (listaLocal.length) {
      items = listaLocal;
      guardarListaLocal();
      await guardarListaServidor({ inmediato: true });
    }
  } catch (error) {
    console.warn("No se pudo cargar la lista de etiquetas del servidor. Se usa la copia local.", error);
  }
}

async function sincronizarListaDesdeServidor() {
  const usuario = window.AutoservicioAuth?.getUsuario?.();
  if (!identidadUsuario(usuario)) return;
  if (sincronizacionRemotaEnCurso) return sincronizacionRemotaEnCurso;
  sincronizacionRemotaEnCurso = cargarListaUsuario(usuario).finally(() => {
    sincronizacionRemotaEnCurso = null;
  });
  return sincronizacionRemotaEnCurso;
}

let confirmacionVaciarPendiente = false;

async function vaciarListaUsuario() {
  if (usuarioConsultado || !items.length || confirmacionVaciarPendiente) return;
  const clave = claveUsuarioActiva;
  const snapshot = JSON.stringify(items);
  confirmacionVaciarPendiente = true;
  try {
    const mensaje = "Se quitarán todos los productos de tu lista de etiquetas. ¿Querés continuar?";
    const confirmado = await window.AppDialog.confirm({
          titulo: "Vaciar lista de etiquetas",
          mensaje,
          confirmarTexto: "Vaciar lista",
          cancelarTexto: "Cancelar",
          peligro: true,
        });
    if (!confirmado || usuarioConsultado || clave !== claveUsuarioActiva ||
        clave !== claveStorageUsuario() || snapshot !== JSON.stringify(items)) return;
  } finally {
    confirmacionVaciarPendiente = false;
  }
  items = [];
  if (claveUsuarioActiva) {
    try { localStorage.removeItem(claveUsuarioActiva); } catch {}
  }
  render();
  void guardarListaServidor({ inmediato: true });
}

function normalizarProducto(p) {
  return {
    codigo: String(p?.codigo || p?.ean || "").trim(),
    articulo: String(p?.articulo || p?.descripcion || "Producto").trim(),
    precio: Number(p?.precio || 0) || 0,
  };
}

function formatearPrecio(valor) {
  const numero = Number(valor || 0);
  if (!Number.isFinite(numero) || numero <= 0) return "Sin precio";
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(numero);
}

async function cargarCatalogo({ forzar = false } = {}) {
  if (catalogoCargado && !forzar) return catalogo;
  if (cargandoCatalogo) return cargandoCatalogo;
  cargandoCatalogo = obtenerJsonCacheado("/productos-maestro", {
    ttl: 5 * 60 * 1000,
    forzar,
  })
    .then((data) => (data.productos || []).map(normalizarProducto).filter((p) => p.codigo || p.articulo))
    .then((lista) => {
      catalogo = lista;
      catalogoCargado = true;
      return lista;
    })
    .finally(() => { cargandoCatalogo = null; });
  return cargandoCatalogo;
}

function fechaImpresion() {
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date());
}

function buscarExacto(codigo) {
  const limpio = String(codigo || "").trim();
  return catalogo.find((p) => p.codigo === limpio) || null;
}

function buscar(texto, limite = 8) {
  const q = String(texto || "").trim();
  if (q.length < 2) return [];
  return ordenarPorBusqueda(catalogo, q, { limite, campos: ["articulo", "codigo"] });
}

function agregarProducto(producto) {
  if (usuarioConsultado) return;
  if (!producto) return;
  const p = normalizarProducto(producto);
  const existente = items.find((item) => item.codigo && item.codigo === p.codigo);
  if (existente) existente.cantidad += 1;
  else items.push({ ...p, cantidad: 1 });
  guardarListaUsuario();
  render();
}

function cambiarCantidad(index, delta) {
  if (usuarioConsultado) return;
  const item = items[index];
  if (!item) return;
  item.cantidad = Math.max(1, Number(item.cantidad || 1) + delta);
  guardarListaUsuario();
  render();
}

function quitar(index) {
  if (usuarioConsultado) return;
  items.splice(index, 1);
  guardarListaUsuario();
  render();
}

function itemsVisibles() { return usuarioConsultado ? (listaConsultada || []) : items; }

function totalEtiquetas() {
  return itemsVisibles().reduce((acc, item) => acc + Math.max(1, Number(item.cantidad || 1)), 0);
}

function render() {
  const visibles = itemsVisibles();
  const externa = Boolean(usuarioConsultado);
  const lista = $("etiquetasLista");
  const productosCount = $("etiquetasProductosCount");
  const totalCount = $("etiquetasTotalCount");
  const imprimir = $("btnEtiquetasImprimir");
  const vaciar = $("btnEtiquetasVaciar");
  if (productosCount) productosCount.textContent = String(visibles.length);
  if (totalCount) totalCount.textContent = String(totalEtiquetas());
  if (imprimir) {
    imprimir.disabled = visibles.length === 0;
    const total = totalEtiquetas();
    imprimir.textContent = total ? `Imprimir hoja A4 (${total} etiqueta${total === 1 ? "" : "s"})` : "Imprimir hoja A4";
  }
  if (vaciar) vaciar.disabled = externa || visibles.length === 0;
  ["btnEtiquetasEscanear", "etiquetasFab", "btnEtiquetasBuscar", "etiquetasBuscarInput"].forEach(id => { const el = $(id); if (el) el.disabled = externa; });
  if ($("btnEtiquetasCambios")) $("btnEtiquetasCambios").disabled = externa || cargandoCambios;
  if (!lista) return;

  if (!visibles.length) {
    lista.innerHTML = `<div class="etiquetas-empty"><span><svg class="app-icon"><use href="#icon-tag"></use></svg></span><strong>La hoja está vacía</strong><small>Escaneá o buscá productos para empezar.</small></div>`;
    return;
  }

  lista.innerHTML = `
    <div class="etiquetas-table-head" aria-hidden="true">
      <span>#</span><span>Descripción</span><span>Código de barras</span><span>Precio</span><span>Etiquetas</span><span>Acciones</span>
    </div>` + visibles.map((item, index) => `
    <article class="etiquetas-item">
      <span class="etiquetas-item-index">${index + 1}</span>
      <div class="etiquetas-item-copy"><strong>${esc(item.articulo)}</strong><small>Código: ${esc(item.codigo || "Sin código")}</small></div>
      <span class="etiquetas-item-code">${esc(item.codigo || "Sin código")}</span>
      <strong class="etiquetas-item-price">${esc(formatearPrecioImpresion(item.precio))}</strong>
      <div class="etiquetas-qty" aria-label="Cantidad de etiquetas">
        <button type="button" data-etiqueta-restar="${index}" aria-label="Quitar una etiqueta">−</button>
        <b>${Math.max(1, Number(item.cantidad || 1))}</b>
        <button type="button" data-etiqueta-sumar="${index}" aria-label="Agregar una etiqueta">＋</button>
      </div>
      <button class="etiquetas-remove" type="button" data-etiqueta-quitar="${index}" aria-label="Eliminar ${esc(item.articulo)}">×</button>
    </article>`).join("");

  if (externa) lista.querySelectorAll(".etiquetas-qty button, .etiquetas-remove").forEach((b) => { b.disabled = true; b.title = "Lista de otro usuario: solo lectura"; });
  lista.querySelectorAll("[data-etiqueta-restar]").forEach((b) => b.addEventListener("click", () => cambiarCantidad(Number(b.dataset.etiquetaRestar), -1)));
  lista.querySelectorAll("[data-etiqueta-sumar]").forEach((b) => b.addEventListener("click", () => cambiarCantidad(Number(b.dataset.etiquetaSumar), 1)));
  lista.querySelectorAll("[data-etiqueta-quitar]").forEach((b) => b.addEventListener("click", () => quitar(Number(b.dataset.etiquetaQuitar))));
}

function ocultarSugerencias() {
  const box = $("etiquetasSugerencias");
  if (!box) return;
  box.classList.add("oculto");
  box.innerHTML = "";
}

function renderSugerencias(lista) {
  const box = $("etiquetasSugerencias");
  if (!box) return;
  if (!lista.length) return ocultarSugerencias();
  box.innerHTML = lista.map((p, i) => `<button type="button" data-etiqueta-sugerencia="${i}"><strong>${esc(p.articulo)}</strong><small>${esc(p.codigo || "Sin código")}</small><span>＋</span></button>`).join("");
  box.classList.remove("oculto");
  box.querySelectorAll("[data-etiqueta-sugerencia]").forEach((btn) => btn.addEventListener("click", () => {
    const p = lista[Number(btn.dataset.etiquetaSugerencia)];
    if (!p) return;
    agregarProducto(p);
    $("etiquetasBuscarInput").value = "";
    ocultarSugerencias();
  }));
}

async function agregarDesdeEntrada(valor) {
  if (usuarioConsultado) return false;
  await cargarCatalogo();
  const q = String(valor || "").trim();
  if (!q) return null;
  const exacto = buscarExacto(q);
  if (exacto) {
    agregarProducto(exacto);
    return exacto;
  }
  const encontrados = buscar(q, 1);
  if (encontrados.length === 1) {
    agregarProducto(encontrados[0]);
    return encontrados[0];
  }
  return null;
}

function mostrarFeedbackScanner(producto) {
  const stage = $("etiquetasCameraCard")?.querySelector(".venc-scanner-stage");
  if (!stage) return;
  let feedback = $("etiquetasScanFeedback");
  if (!feedback) {
    feedback = document.createElement("div");
    feedback.id = "etiquetasScanFeedback";
    feedback.className = "etiquetas-scan-feedback";
    feedback.setAttribute("role", "status");
    feedback.setAttribute("aria-live", "polite");
    const titulo = document.createElement("strong");
    const detalle = document.createElement("span");
    feedback.append(titulo, detalle);
    stage.appendChild(feedback);
  }

  const titulo = feedback.querySelector("strong");
  const detalle = feedback.querySelector("span");
  const encontrado = Boolean(producto);
  if (titulo) titulo.textContent = encontrado ? "✓ Producto agregado" : "Producto no encontrado";
  if (detalle) detalle.textContent = encontrado
    ? String(producto.articulo || producto.codigo || "Producto")
    : "El código fue leído, pero no está en el catálogo.";

  feedback.classList.toggle("error", !encontrado);
  feedback.classList.remove("mostrar");
  void feedback.offsetWidth;
  feedback.classList.add("mostrar");

  if (navigator.vibrate) {
    try { navigator.vibrate(encontrado ? [55, 35, 55] : 90); } catch {}
  }

  clearTimeout(temporizadorFeedbackScanner);
  temporizadorFeedbackScanner = setTimeout(() => feedback?.classList.remove("mostrar"), 1200);
}

function resetearCargaScanner() {
  const start = $("etiquetasScanStart");
  const camera = $("etiquetasCameraCard");
  const manual = $("etiquetasManualPanel");
  const error = $("etiquetasCameraError");
  start?.classList.remove("oculto", "manual-active");
  camera?.classList.add("oculto");
  manual?.classList.add("oculto");
  if (error) {
    error.textContent = "";
    error.classList.add("oculto");
  }
  ocultarSugerenciasScanner();
  clearTimeout(temporizadorFeedbackScanner);
  temporizadorFeedbackScanner = null;
  $("etiquetasScanFeedback")?.classList.remove("mostrar");
}

function ocultarSugerenciasScanner() {
  const box = $("etiquetasScannerSugerencias");
  if (!box) return;
  box.innerHTML = "";
  box.classList.add("oculto");
}

function renderSugerenciasScanner(resultados) {
  const box = $("etiquetasScannerSugerencias");
  if (!box) return;
  if (!resultados.length) {
    ocultarSugerenciasScanner();
    return;
  }
  box.innerHTML = resultados.slice(0, 8).map((producto, index) => `
    <button type="button" class="manual-suggestion-item" data-etiqueta-scanner-sug="${index}">
      <strong>${esc(producto.articulo)}</strong>
      <span>${esc(producto.codigo || "Sin código")}</span>
    </button>`).join("");
  box.classList.remove("oculto");
  box.querySelectorAll("[data-etiqueta-scanner-sug]").forEach((button) => {
    button.addEventListener("click", () => {
      const producto = resultados[Number(button.dataset.etiquetaScannerSug)];
      if (!producto) return;
      agregarProducto(producto);
      const input = $("etiquetasCodigoManual");
      if (input) input.value = "";
      ocultarSugerenciasScanner();
    });
  });
}


async function abrirScanner() {
  if (usuarioConsultado) return;
  if (scannerAbierto) return;
  const modal = $("etiquetasScannerModal");
  modal?.classList.remove("oculto");
  modal?.setAttribute("aria-hidden", "false");
  scannerAbierto = true;
  resetearCargaScanner();
  await cargarCatalogo({ forzar: true }).catch(() => {});
}

async function abrirScannerDirecto() {
  if (usuarioConsultado) return;
  if (scannerAbierto) return;
  const modal = $("etiquetasScannerModal");
  modal?.classList.remove("oculto");
  modal?.setAttribute("aria-hidden", "false");
  scannerAbierto = true;
  resetearCargaScanner();
  await cargarCatalogo({ forzar: true }).catch(() => {});
  if (scannerAbierto) await iniciarCamaraEtiquetas();
}

async function iniciarCamaraEtiquetas() {
  if (!scannerAbierto) return;
  const start = $("etiquetasScanStart");
  const camera = $("etiquetasCameraCard");
  const error = $("etiquetasCameraError");
  if (error) {
    error.textContent = "";
    error.classList.add("oculto");
  }
  start?.classList.add("oculto");
  camera?.classList.remove("oculto");
  try {
    await iniciarScanner("videoEtiquetas", async (codigo) => {
      if (!scannerAbierto || Date.now() < bloqueoLecturaHasta) return;
      bloqueoLecturaHasta = Date.now() + 900;
      const producto = await agregarDesdeEntrada(codigo);
      mostrarFeedbackScanner(producto);
    });
  } catch (err) {
    detenerScanner();
    camera?.classList.add("oculto");
    start?.classList.remove("oculto");
    if (error) {
      error.textContent = err?.message || "No se pudo iniciar la cámara. Revisá los permisos del navegador o usá el ingreso manual.";
      error.classList.remove("oculto");
    }
  }
}

function abrirManualEtiquetas() {
  detenerScanner();
  $("etiquetasCameraCard")?.classList.add("oculto");
  const start = $("etiquetasScanStart");
  const panel = $("etiquetasManualPanel");
  start?.classList.remove("oculto");
  start?.classList.add("manual-active");
  panel?.classList.remove("oculto");
  setTimeout(() => $("etiquetasCodigoManual")?.focus(), 0);
}

function cerrarScanner() {
  if (!scannerAbierto) return;
  scannerAbierto = false;
  detenerScanner();
  const modal = $("etiquetasScannerModal");
  modal?.classList.add("oculto");
  modal?.setAttribute("aria-hidden", "true");
  resetearCargaScanner();
}

function formatearPrecioImpresion(valor) {
  const numero = Number(valor || 0);
  if (!Number.isFinite(numero) || numero <= 0) return "Sin precio";
  return "$ " + new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numero);
}

function construirHojaImpresion() {
  document.getElementById("etiquetasPrintSheet")?.remove();
  const sheet = document.createElement("section");
  sheet.id = "etiquetasPrintSheet";
  sheet.className = "etiquetas-print-sheet";
  const fecha = fechaImpresion();
  const etiquetas = [];
  itemsVisibles().forEach((item) => {
    const cantidad = Math.max(1, Number(item.cantidad || 1));
    for (let i = 0; i < cantidad; i += 1) etiquetas.push(item);
  });
  sheet.innerHTML = etiquetas.map((item) => `<article class="etiqueta-print-item"><strong>${esc(item.articulo)}</strong><div class="etiqueta-print-price">${esc(formatearPrecioImpresion(item.precio))}</div><div class="etiqueta-print-meta"><b>${esc(item.codigo || "Sin código")}</b><span>${esc(fecha)}</span></div></article>`).join("");
  document.body.appendChild(sheet);
  return sheet;
}


let cambiosPendientes = [];
let cargandoCambios = false;
let impresionPendiente = null;
async function consultarCambios() {
  const r = await fetch(`${API_BASE_URL}/etiquetas/cambios`, {cache:"no-store"});
  if (!r.ok) throw new Error("No se pudieron consultar los cambios");
  const data = await r.json();
  cambiosPendientes = data.items || [];
  const contador = $("etiquetasCambiosCount");
  if (contador) contador.textContent = String(cambiosPendientes.length);
  return cambiosPendientes;
}
async function cargarCambios() {
  if (usuarioConsultado || cargandoCambios) return;
  cargandoCambios = true;
  const usuario = identidadUsuario();
  render();
  try {
    const pendientes = await consultarCambios();
    if (usuario !== identidadUsuario() || usuarioConsultado) return;
    if (!pendientes.length) return await window.AppDialog.alert({titulo:"Etiquetas",mensaje:"No hay productos nuevos ni cambios de precio pendientes."});
    const mapa = new Map(items.map(x => [x.codigo,x]));
    for (const cambio of pendientes) {
      if (!mapa.has(cambio.codigo) && mapa.size >= 500) continue;
      const previo = mapa.get(cambio.codigo);
      mapa.set(cambio.codigo,{...normalizarProducto(cambio),cantidad:previo?.cantidad || 1});
    }
    items = [...mapa.values()];
    guardarListaLocal();
    render();
    if (!await guardarListaServidor()) await window.AppDialog.alert({titulo:"Etiquetas",mensaje:"No se pudo guardar la lista en el servidor. Los cambios siguen pendientes."});
    if (pendientes.some(x => !mapa.has(x.codigo))) await window.AppDialog.alert({titulo:"Etiquetas",mensaje:"Se cargaron hasta 500 productos. Los restantes siguen pendientes."});
  } catch(error) { await window.AppDialog.alert({titulo:"Etiquetas",mensaje:error.message}); }
  finally { cargandoCambios = false; render(); }
}
async function imprimir() {
  if (!itemsVisibles().length || impresionPendiente) return;
  const usuario = identidadUsuario();
  let confirmar = [];
  if (!usuarioConsultado) {
    try {
      const pendientes = await consultarCambios();
      if (usuario !== identidadUsuario() || usuarioConsultado) return;
      const mapa = new Map(pendientes.map(x => [x.codigo,x]));
      // Actualizar los precios pendientes antes de construir la hoja.
      items = items.map(x => mapa.has(x.codigo) ? {...x,...normalizarProducto(mapa.get(x.codigo))} : x);
      confirmar = items.filter(x => mapa.has(x.codigo)).map(x => ({codigo:x.codigo,revision:mapa.get(x.codigo).revision}));
      guardarListaUsuario(); render();
    } catch(error) { await window.AppDialog.alert({titulo:"Etiquetas",mensaje:"No se pudieron verificar los precios pendientes. Intentá nuevamente."}); return; }
  }
  impresionPendiente = {usuario,items:confirmar};
  construirHojaImpresion();
  requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
}
async function confirmarImpresionCambios() {
  document.getElementById("etiquetasPrintSheet")?.remove();
  const pendiente = impresionPendiente;
  impresionPendiente = null;
  if (!pendiente?.items.length || pendiente.usuario !== identidadUsuario()) return;
  const ok = await window.AppDialog.confirm({titulo:"Confirmar impresión",mensaje:"¿Se imprimieron correctamente las etiquetas? Los cambios impresos dejarán de estar pendientes.",confirmarTexto:"Confirmar impresión",cancelarTexto:"No, mantener pendientes"});
  if (!ok || pendiente.usuario !== identidadUsuario()) return;
  try {
    const r = await fetch(`${API_BASE_URL}/etiquetas/cambios/confirmar`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({items:pendiente.items})});
    if (!r.ok) throw new Error();
    await consultarCambios();
  } catch(error) { await window.AppDialog.alert({titulo:"Etiquetas",mensaje:"No se pudo confirmar en el servidor. Los cambios pueden seguir pendientes."}); }
}

function esAdministradorEtiquetas() {
  return ["administrador", "administracion"].includes(String(window.AutoservicioAuth?.getUsuario?.()?.rol || "").toLowerCase());
}

function cerrarPickerEtiquetas() {
  const trigger = $("etiquetasUsuarioTrigger");
  const opciones = $("etiquetasUsuarioOpciones");
  if (!trigger || !opciones) return;
  opciones.hidden = true;
  trigger.setAttribute("aria-expanded", "false");
}

function pintarPickerEtiquetas() {
  const selector = $("etiquetasUsuarioSeleccionado");
  const opciones = $("etiquetasUsuarioOpciones");
  const texto = $("etiquetasUsuarioTexto");
  if (!selector || !opciones || !texto) return;
  texto.textContent = selector.selectedOptions[0]?.textContent || "Mi lista de etiquetas";
  opciones.replaceChildren();
  [...selector.options].forEach((opcion) => {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "etiquetas-usuario-opcion";
    item.setAttribute("role", "option");
    item.setAttribute("aria-selected", String(opcion.value === selector.value));
    item.dataset.value = opcion.value;
    item.textContent = opcion.textContent;
    item.addEventListener("click", () => {
      const cambio = selector.value !== opcion.value;
      selector.value = opcion.value;
      cerrarPickerEtiquetas();
      pintarPickerEtiquetas();
      $("etiquetasUsuarioTrigger")?.focus();
      if (cambio) selector.dispatchEvent(new Event("change", { bubbles: true }));
    });
    opciones.appendChild(item);
  });
}

function iniciarPickerEtiquetas() {
  const trigger = $("etiquetasUsuarioTrigger");
  const opciones = $("etiquetasUsuarioOpciones");
  const picker = $("etiquetasUsuarioPicker");
  if (!trigger || !opciones || !picker) return;
  trigger.addEventListener("click", () => {
    const abrir = opciones.hidden;
    cerrarPickerEtiquetas();
    if (abrir) {
      pintarPickerEtiquetas();
      opciones.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
    }
  });
  trigger.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (opciones.hidden) trigger.click();
      const items = [...opciones.querySelectorAll('[role="option"]')];
      const seleccionado = items.findIndex((item) => item.getAttribute("aria-selected") === "true");
      items[event.key === "ArrowDown" ? Math.min(items.length - 1, seleccionado + 1) : Math.max(0, seleccionado - 1)]?.focus();
    }
  });
  opciones.addEventListener("keydown", (event) => {
    const items = [...opciones.querySelectorAll('[role="option"]')];
    const actual = items.indexOf(document.activeElement);
    if (event.key === "Escape") { event.preventDefault(); cerrarPickerEtiquetas(); trigger.focus(); }
    else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      items[Math.max(0, Math.min(items.length - 1, actual + (event.key === "ArrowDown" ? 1 : -1)))]?.focus();
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      items[event.key === "Home" ? 0 : items.length - 1]?.focus();
    }
  });
  document.addEventListener("pointerdown", (event) => { if (!picker.contains(event.target)) cerrarPickerEtiquetas(); });
  document.addEventListener("keydown", (event) => { if (event.key === "Escape" && !opciones.hidden) { cerrarPickerEtiquetas(); trigger.focus(); } });
  pintarPickerEtiquetas();
}

async function cargarSelectorUsuarios() {
  const panel = $("etiquetasPanelUsuarios");
  const selector = $("etiquetasUsuarioSeleccionado");
  if (!panel || !selector) return;
  panel.hidden = !esAdministradorEtiquetas();
  if (panel.hidden) { cerrarPickerEtiquetas(); usuarioConsultado = ""; listaConsultada = null; render(); return; }
  try {
    const r = await fetch(`${API_BASE_URL}/etiquetas/usuarios`, { cache: "no-store" });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const data = await r.json();
    const seleccionado = selector.value;
    selector.replaceChildren(new Option("Mi lista de etiquetas", ""));
    (data.usuarios || []).forEach((u) => selector.add(new Option(u.nombre ? `${u.nombre} (${u.usuario})` : u.usuario, u.usuario)));
    if ([...selector.options].some(o => o.value === seleccionado)) selector.value = seleccionado;
    pintarPickerEtiquetas();
    $("etiquetasEstadoConsulta").textContent = "";
  } catch (error) {
    $("etiquetasEstadoConsulta").textContent = "No se pudo cargar la lista de usuarios. Reintentá.";
  }
}

async function seleccionarListaEtiquetas() {
  const seleccion = $("etiquetasUsuarioSeleccionado")?.value || "";
  const secuencia = ++consultaSecuencia;
  usuarioConsultado = seleccion;
  listaConsultada = [];
  const estado = $("etiquetasEstadoConsulta");
  if (!seleccion) { estado.textContent = ""; render(); return; }
  estado.textContent = "Cargando etiquetas del usuario…";
  render();
  try {
    const r = await fetch(`${API_BASE_URL}/etiquetas/lista/usuario/${encodeURIComponent(seleccion)}`, { cache: "no-store" });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const data = await r.json();
    if (secuencia !== consultaSecuencia || usuarioConsultado !== seleccion) return;
    listaConsultada = normalizarItemsGuardados(data.items);
    estado.textContent = data.existe ? "Lista compartida (solo lectura). Imprimir no borra las etiquetas del empleado." : "Este usuario todavía no tiene una lista guardada en el servidor.";
    render();
  } catch (error) {
    if (secuencia !== consultaSecuencia) return;
    listaConsultada = [];
    estado.textContent = "No se pudo consultar la lista. No se muestran datos locales de otro usuario.";
    render();
  }
}

async function activar() {
  await cargarSelectorUsuarios();
  if (usuarioConsultado) await seleccionarListaEtiquetas();
  await sincronizarListaDesdeServidor();
  await cargarCatalogo().catch(() => {});
  await consultarCambios().catch(() => { $("etiquetasCambiosCount").textContent = ""; });
  render();
}

function desactivar() {
  cerrarScanner();
  ocultarSugerencias();
}

function init() {
  iniciarPickerEtiquetas();
  $("btnEtiquetasCambios")?.addEventListener("click", cargarCambios);
  $("etiquetasUsuarioSeleccionado")?.addEventListener("change", seleccionarListaEtiquetas);
  $("btnEtiquetasActualizarUsuario")?.addEventListener("click", async () => { await cargarSelectorUsuarios(); await seleccionarListaEtiquetas(); });
  $("btnEtiquetasEscanear")?.addEventListener("click", abrirScanner);
  // El FAB existe solo en móvil: abre el visor directamente, sin el paso "Usar cámara".
  $("etiquetasFab")?.addEventListener("click", abrirScannerDirecto);
  $("btnEtiquetasScannerCerrar")?.addEventListener("click", cerrarScanner);
  $("etiquetasScannerModal")?.addEventListener("click", (e) => { if (e.target?.matches?.("[data-etiquetas-scan-close]")) cerrarScanner(); });
  $("btnEtiquetasAbrirCamara")?.addEventListener("click", iniciarCamaraEtiquetas);
  $("btnEtiquetasManualToggle")?.addEventListener("click", abrirManualEtiquetas);
  $("btnEtiquetasManualDesdeScanner")?.addEventListener("click", abrirManualEtiquetas);
  $("btnEtiquetasVaciar")?.addEventListener("click", vaciarListaUsuario);
  $("btnEtiquetasImprimir")?.addEventListener("click", imprimir);
  $("btnEtiquetasBuscar")?.addEventListener("click", async () => {
    const input = $("etiquetasBuscarInput");
    const ok = await agregarDesdeEntrada(input?.value);
    if (ok && input) input.value = "";
    ocultarSugerencias();
  });
  $("etiquetasBuscarInput")?.addEventListener("input", async (e) => {
    await cargarCatalogo().catch(() => {});
    renderSugerencias(buscar(e.target.value));
  });
  $("etiquetasBuscarInput")?.addEventListener("keydown", (e) => { if (e.key === "Enter") $("btnEtiquetasBuscar")?.click(); });
  $("btnEtiquetasCodigoManual")?.addEventListener("click", async () => {
    const input = $("etiquetasCodigoManual");
    const ok = await agregarDesdeEntrada(input?.value);
    if (ok && input) input.value = "";
  });
  $("etiquetasCodigoManual")?.addEventListener("input", async (e) => {
    await cargarCatalogo().catch(() => {});
    renderSugerenciasScanner(buscar(e.target.value));
  });
  $("etiquetasCodigoManual")?.addEventListener("keydown", (e) => { if (e.key === "Enter") $("btnEtiquetasCodigoManual")?.click(); });
  window.addEventListener("afterprint", confirmarImpresionCambios);
  window.addEventListener("autoservicio:sesion", (event) => { usuarioConsultado = ""; listaConsultada = null; ++consultaSecuencia; void cargarSelectorUsuarios(); void cargarListaUsuario(event.detail); });
  window.addEventListener("focus", () => void sincronizarListaDesdeServidor());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void sincronizarListaDesdeServidor();
  });
  void sincronizarListaDesdeServidor();
}

window.EtiquetasModule = { activar, desactivar };
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
else init();
