import { autorizarRepo } from "./reposicion-permisos.js?v=2";
import { API_BASE_URL } from './config.js?v=1960-d21-cierre-etapa6-010926';
const $ = id => document.getElementById(id);
let visible = false;
let lista = 'faltantes';
const nombreLista = () => lista === 'green' ? 'Green' : 'Faltantes';
const pestañas = ['repoTabFaltantes','repoTabGreen'];
let mutaciones = 0;
let items = [];
let peticion = 0;
let reinicioEnCurso = false;
let productoEnEdicion = null;
const escapar = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function api(ruta, options={}) {
  const res = await fetch(`${String(API_BASE_URL || '').replace(/\/$/,'')}/reposicion/${lista}${ruta}`, {
    ...options, cache:'no-store', headers:{'Content-Type':'application/json',...(options.headers||{})}
  });
  const tipo = res.headers.get('content-type') || '';
  if (!tipo.includes('application/json')) {
    throw new Error('La lista compartida todavía no está disponible en el servidor. Hay que publicar la actualización del backend (server.js y db-faltantes.js).');
  }
  const data = await res.json();
  if (!res.ok || !data.ok) throw new Error(data.mensaje || 'No se pudo actualizar la lista');
  return data;
}
function mostrarError(error) { window.alert(error?.message || 'Error al guardar el faltante'); }
let filtro = 'todos';
let errorConexion = '';

function dibujar() {
  const destino = $('repoFaltantesListado'); if (!destino) return;
  const pendientes = items.filter(x => !x.conseguido).length;
  $('repoFaltantesContador').textContent = `${pendientes} pendiente${pendientes === 1 ? '' : 's'}`;
  const productos = items.length;
  const nuevaLista = $('repoFaltantesNueva');
  if (nuevaLista) {
    nuevaLista.disabled = !productos || reinicioEnCurso || Boolean(errorConexion);
    nuevaLista.setAttribute('aria-disabled', String(nuevaLista.disabled));
  }
  if (visible && $('btnRepoNuevaListaDesktop')) $('btnRepoNuevaListaDesktop').disabled = nuevaLista.disabled;
  const unidades = items.reduce((total, item) => total + (Number(item.cantidad) || 0), 0);
  const fechas = items.map(item => Date.parse(item.actualizado || '')).filter(Number.isFinite);
  const ultimaFecha = fechas.length ? new Date(Math.max(...fechas)) : null;
  if ($('repoFaltantesResumenProductos')) $('repoFaltantesResumenProductos').textContent = String(productos);
  if ($('repoFaltantesResumenUnidades')) $('repoFaltantesResumenUnidades').textContent = `${unidades} un.`;
  if ($('repoFaltantesResumenActualizado')) $('repoFaltantesResumenActualizado').textContent = ultimaFecha ? ultimaFecha.toLocaleString('es-AR', {dateStyle:'short',timeStyle:'short'}) : '—';
  const recientes = $('repoFaltantesRecientesContenido');
  if (recientes) recientes.innerHTML = ultimaFecha ? `<div class="repo-recent-item"><strong>${nombreLista()} · Compartida</strong><small>${escapar(ultimaFecha.toLocaleString('es-AR',{dateStyle:'short',timeStyle:'short'}))}</small><span>${productos} prod.</span></div>` : '<p class="repo-faltantes-sin-recientes">Aún no hay listas recientes.</p>';
  const q = ($('repoFaltantesBuscar')?.value || '').toLocaleLowerCase('es').trim();
  const visibles = items.filter(x => x.nombre.toLocaleLowerCase('es').includes(q) && (filtro === 'todos' || (filtro === 'pendientes' ? !x.conseguido : x.conseguido)))
    .sort((a,b) => Number(a.conseguido)-Number(b.conseguido));
  destino.className = `repo-products-list${visibles.length ? '' : ' vacio'}`;
  destino.innerHTML = visibles.length ? visibles.map(x => `<article class="repo-product-row${x.conseguido ? ' completado' : ''}" data-id="${escapar(x.id)}">
    <button type="button" class="repo-confirm-check${x.conseguido ? ' completado' : ''}" data-accion="estado" aria-label="${x.conseguido ? 'Volver a pendiente' : 'Marcar como conseguido'}" aria-pressed="${x.conseguido}">
      <svg class="app-icon" aria-hidden="true"><use href="#icon-check"></use></svg>
    </button>
    <span class="repo-row-product-icon" aria-hidden="true"><svg class="app-icon"><use href="#icon-box"></use></svg></span>
    <div class="repo-row-copy"><strong>${escapar(x.nombre)}</strong></div>
    <span class="repo-row-qty">${Number(x.cantidad)} un.</span>
    <button type="button" class="repo-row-more" data-accion="editar" aria-label="Editar ${escapar(x.nombre)}" title="Editar producto">
      <svg class="app-icon" aria-hidden="true"><use href="#icon-more"></use></svg>
    </button></article>`).join('') : `<div class="repo-empty-state"><span class="repo-empty-icon"><svg class="app-icon" aria-hidden="true"><use href="#icon-box"></use></svg></span><strong>${items.length ? 'No encontramos productos.' : 'No hay productos anotados.'}</strong><small>${items.length ? 'Probá con otra búsqueda o filtro.' : 'Los productos que agregues aparecerán acá.'}</small><button type="button" id="repoFaltantesVacioCargar">+ Cargar productos</button></div>`;
  if (errorConexion) {
    destino.insertAdjacentHTML('afterbegin', `<div class="repo-faltantes-aviso" role="status"><span>${escapar(errorConexion)}</span><button type="button" id="repoFaltantesReintentar">Reintentar</button></div>`);
    $('repoFaltantesReintentar')?.addEventListener('click', refrescar);
  }
  $('repoFaltantesVacioCargar')?.addEventListener('click', abrirEditor);
}

function abrirModal(id) {
  const modal = $(id);
  if (modal && modal.parentElement !== document.body) document.body.appendChild(modal);
  modal?.classList.remove('oculto');
  modal?.setAttribute('aria-hidden','false');
}
function cerrarModal(id) {
  $(id)?.classList.add('oculto');
  $(id)?.setAttribute('aria-hidden','true');
}
function confirmarFaltantes(mensaje, accion) {
  return new Promise(resolve => {
    const modal = $('repoFaltantesConfirmar');
    $('repoFaltantesConfirmarTexto').textContent = mensaje;
    $('repoFaltantesConfirmarAccion').textContent = accion;
    abrirModal('repoFaltantesConfirmar');
    const finalizar = resultado => { cerrarModal('repoFaltantesConfirmar'); aceptar.removeEventListener('click', si); cancelar.removeEventListener('click', no); resolve(resultado); };
    const aceptar = $('repoFaltantesConfirmarAccion'), cancelar = $('repoFaltantesConfirmarCancelar');
    const si = () => finalizar(true), no = () => finalizar(false);
    aceptar.addEventListener('click',si); cancelar.addEventListener('click',no);
  });
}
function editarProducto(id) {
  const producto = items.find(x => String(x.id) === String(id));
  if (!producto) return;
  productoEnEdicion = String(id);
  $('repoFaltantesEditarNombre').textContent = producto.nombre;
  $('repoFaltantesEditarCantidad').value = String(producto.cantidad);
  abrirModal('repoFaltantesEditar');
}
async function guardarProducto() {
  const cantidad = Number($('repoFaltantesEditarCantidad').value);
  if (!Number.isSafeInteger(cantidad) || cantidad < 1 || cantidad > 99999) { mostrarError(new Error('Ingresá una cantidad entre 1 y 99999.')); return; }
  const boton = $('repoFaltantesEditarGuardar'); boton.disabled = true; mutaciones++;
  try { await api(`/${productoEnEdicion}`, {method:'PATCH',body:JSON.stringify({cantidad})}); cerrarModal('repoFaltantesEditar'); await refrescar(); }
  catch(error) { mostrarError(error); await refrescar(); }
  finally { boton.disabled = false; mutaciones--; }
}
async function eliminarProducto() {
  if (!await autorizarRepo("eliminar")) return;
  if (!await confirmarFaltantes('Se eliminará este producto de la lista compartida para todos los usuarios.', 'Eliminar producto')) return;
  const boton = $('repoFaltantesEditarEliminar'); boton.disabled = true; mutaciones++;
  try { await api(`/${productoEnEdicion}`, {method:'DELETE'}); cerrarModal('repoFaltantesEditar'); await refrescar(); }
  catch(error) { mostrarError(error); await refrescar(); }
  finally { boton.disabled = false; mutaciones--; }
}

async function empezarNuevaLista() {
  if (!await autorizarRepo("reiniciar")) return;
  if (reinicioEnCurso || !items.length || errorConexion) return;
  if (!await confirmarFaltantes(`Se eliminarán todos los productos de ${nombreLista()} para todos los usuarios.`, 'Empezar nueva lista')) return;
  const ids = items.map(item => Number(item.id));
  reinicioEnCurso = true;
  dibujar();
  try {
    await api('', {method:'DELETE', body:JSON.stringify({ids})});
    await refrescar();
  } catch(error) {
    mostrarError(error);
    await refrescar();
  } finally {
    reinicioEnCurso = false;
    dibujar();
  }
}
function abrirEditor() { abrirModal('repoFaltantesModal'); $('repoFaltantesTexto')?.focus(); }
function cerrarEditor() { cerrarModal('repoFaltantesModal'); }
function parsearLineas(texto) {
  return texto.split(/\r?\n/).map(linea => linea.trim()).filter(Boolean).map(linea => {
    const m = linea.match(/^(\d+)\s+(.+)$/);
    return { nombre: (m ? m[2] : linea).trim(), cantidad: m ? Number(m[1]) : 1 };
  }).filter(x => x.nombre && Number.isInteger(x.cantidad) && x.cantidad > 0 && x.cantidad <= 99999);
}
async function refrescar() {
  const actual = ++peticion;
  try { const data = await api(''); if (actual === peticion) { items=Array.isArray(data.registros) ? data.registros : []; errorConexion=''; dibujar(); } }
  catch(e) { if (actual === peticion) { errorConexion=e.message || 'No se pudo conectar con el servidor compartido.'; dibujar(); } }
}
function ocultar() {
  visible = false;
  $('repoFaltantesPanel')?.classList.add('oculto');
  for (const id of pestañas) { $(id)?.classList.remove('activo'); $(id)?.setAttribute('aria-pressed','false'); }
  document.querySelector('#pantallaAnotar .repo-main-column')?.classList.remove('repo-mostrando-faltantes');
  document.querySelector('#pantallaAnotar .repo-workspace')?.classList.remove('repo-mostrando-faltantes');
  $('repoFaltantesResumen')?.classList.add('oculto');
  $('repoFaltantesRecientes')?.classList.add('oculto');
}
window.RepoFaltantes = { ocultar, activa: () => visible, abrirEditor, empezarNuevaLista };
function mostrar(nueva) {
  if (mutaciones || reinicioEnCurso || ['repoFaltantesModal','repoFaltantesEditar','repoFaltantesConfirmar'].some(id => !$(id)?.classList.contains('oculto'))) return;
  if (lista !== nueva) {
    ++peticion; items = []; errorConexion = ''; filtro = 'todos';
    $('repoFaltantesBuscar').value = '';
    $('repoFaltantesFiltroMenu').querySelectorAll('button').forEach(b => b.classList.toggle('activo', b.dataset.faltantesFiltro === 'todos'));
  }
  lista = nueva;
  visible = true;
  $('btnRepoNuevaListaDesktop')?.setAttribute('aria-label', `Empezar nueva lista ${nombreLista()}`);
  $('repoCompartidaTitulo').textContent = `Productos en ${nombreLista()}`;
  $('repoFaltantesPanel').setAttribute('aria-label', `Lista ${nombreLista()} compartida`);
  document.querySelectorAll('[data-repo-compartida-nombre]').forEach(el => el.textContent = `${nombreLista().toUpperCase()} · COMPARTIDA`);
  dibujar();
  document.querySelectorAll('#pantallaAnotar [data-repo-lista]').forEach(b=>b.classList.remove('activo'));
  for (const id of pestañas) { const activo = id === (lista === 'green' ? 'repoTabGreen' : 'repoTabFaltantes'); $(id).classList.toggle('activo', activo); $(id).setAttribute('aria-pressed', String(activo)); }
  $('repoFaltantesPanel').classList.remove('oculto');
  document.querySelector('#pantallaAnotar .repo-main-column')?.classList.add('repo-mostrando-faltantes');
  document.querySelector('#pantallaAnotar .repo-workspace')?.classList.add('repo-mostrando-faltantes');
  $('repoFaltantesResumen')?.classList.remove('oculto');
  $('repoFaltantesRecientes')?.classList.remove('oculto');
  refrescar();
}
function iniciar() {
  dibujar();
  $('repoTabFaltantes')?.addEventListener('click', () => mostrar('faltantes'));
  $('repoTabGreen')?.addEventListener('click', () => mostrar('green'));
  $('repoFaltantesBuscar')?.addEventListener('input', dibujar);
  $('repoFaltantesNueva')?.addEventListener('click', empezarNuevaLista);
  // El botón flotante es compartido con las listas personales. Cuando está
  // seleccionada Faltantes debe abrir SU editor, nunca el de Lista 1 o 2.
  document.addEventListener('click', event => {
    const fab = event.target?.closest?.('#repoFab');
    if (!fab || !visible) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    abrirEditor();
  }, true);
  $('repoFaltantesCerrar')?.addEventListener('click', cerrarEditor);
  $('repoFaltantesEditarCerrar')?.addEventListener('click', () => cerrarModal('repoFaltantesEditar'));
  $('repoFaltantesEditarGuardar')?.addEventListener('click', guardarProducto);
  $('repoFaltantesEditarEliminar')?.addEventListener('click', eliminarProducto);
  for (const [id, delta] of [['repoFaltantesEditarMenos',-1],['repoFaltantesEditarMas',1]]) {
    $(id)?.addEventListener('click', () => { const input = $('repoFaltantesEditarCantidad'); input.value = String(Math.max(1, Math.min(99999,(Number(input.value)||1)+delta))); });
  }
  $('repoFaltantesFiltroBoton')?.addEventListener('click', () => {
    const menu = $('repoFaltantesFiltroMenu'); const abrir = menu.classList.toggle('oculto') === false;
    $('repoFaltantesFiltroBoton').setAttribute('aria-expanded', String(abrir));
  });
  $('repoFaltantesFiltroMenu')?.addEventListener('click', e => {
    const btn = e.target.closest('[data-faltantes-filtro]'); if (!btn) return;
    filtro = btn.dataset.faltantesFiltro;
    $('repoFaltantesFiltroMenu').querySelectorAll('button').forEach(b => b.classList.toggle('activo', b === btn));
    $('repoFaltantesFiltroMenu').classList.add('oculto');
    $('repoFaltantesFiltroBoton').setAttribute('aria-expanded','false'); dibujar();
  });
  $('repoFaltantesForm')?.addEventListener('submit', async e => {
    e.preventDefault(); const lineas = parsearLineas($('repoFaltantesTexto').value);
    if (!lineas.length) { window.alert('Escribí al menos un producto.'); return; }
    const boton = e.currentTarget.querySelector('button[type="submit"]'); boton.disabled = true; mutaciones++;
    try {
      for (const {nombre,cantidad} of lineas) await api('', {method:'POST',body:JSON.stringify({nombre,cantidad})});
      $('repoFaltantesTexto').value=''; cerrarEditor(); await refrescar();
    } catch(error) { mostrarError(error); await refrescar(); } finally { boton.disabled=false; mutaciones--; }
  });
  $('repoFaltantesListado')?.addEventListener('click', async e => {
    const boton = e.target.closest('[data-accion]'); if (!boton) return;
    const id = boton.closest('[data-id]')?.dataset.id;
    if (boton.dataset.accion === 'estado') {
      mutaciones++;
      try { await api(`/${id}`, {method:'PATCH',body:JSON.stringify({conseguido:boton.getAttribute('aria-pressed') !== 'true'})}); await refrescar(); }
      catch(error) { mostrarError(error); await refrescar(); } finally { mutaciones--; }
    } else if (boton.dataset.accion === 'editar') { editarProducto(id); }
  });
  window.addEventListener('online', () => { if (visible) refrescar(); });
  document.addEventListener('visibilitychange', () => { if(visible && !document.hidden) refrescar(); });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
