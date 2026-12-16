import { API_BASE_URL } from './config.js?v=1960-d21-cierre-etapa6-010926';
const $ = id => document.getElementById(id);
const edit = $('newsEdit'), form = $('newsForm'), input = $('newsText'), save = $('newsSave'), status = $('newsStatus'), list = $('newsList');
let messages = [], loaded = false, generation = 0, busy = false;
const auth = () => window.AutoservicioAuth;
const allowed = () => ['administrador','administracion'].includes(auth()?.getUsuario()?.rol);
const endpoint = `${API_BASE_URL}/inicio/novedades`;
function render() {
  list.replaceChildren();
  for (const message of messages.length ? messages : ['Sin novedades por el momento.']) {
    const p = document.createElement('p'); p.textContent = message; list.append(p);
  }
}
function close() { form.hidden = true; list.hidden = false; edit.hidden = !allowed() || !loaded; }
async function refresh() {
  if (!auth()?.getToken() || !form.hidden || busy) return;
  const current = ++generation;
  try {
    const response = await fetch(endpoint, {cache:'no-store'});
    const data = await response.json();
    if (current !== generation) return;
    if (!response.ok || !data.ok || !Array.isArray(data.mensajes)) throw Error();
    messages = data.mensajes; loaded = !response.headers.has('X-Offline-Cache'); render();
    status.textContent = loaded ? '' : 'Sin conexión. Mostrando novedades anteriores.';
  } catch { if (current !== generation) return; loaded = false; status.textContent = 'No se pudieron cargar las novedades.'; }
  if (current === generation) edit.hidden = !allowed() || !loaded;
}
function sessionChanged() { generation++; loaded = false; messages = []; list.replaceChildren(); status.textContent = ''; close(); refresh(); }
edit.addEventListener('click', () => { if (!allowed() || !loaded) return; input.value = messages.join('\n'); form.hidden = false; list.hidden = true; edit.hidden = true; input.focus(); });
$('newsCancel').addEventListener('click', () => { if (!busy) { status.textContent = ''; close(); refresh(); } });
form.addEventListener('submit', async event => {
  event.preventDefault(); if (!allowed() || busy || !loaded) return;
  const next = input.value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (next.length > 8 || next.some(s => s.length > 200)) { status.textContent = 'Revisá el límite de novedades y caracteres.'; return; }
  const current = ++generation; busy = true; save.disabled = true;
  try {
    const response = await fetch(endpoint, {method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify({mensajes:next})});
    const data = await response.json();
    if (current !== generation) return;
    if (!response.ok || !data.ok || !Array.isArray(data.mensajes)) throw Error(data.mensaje || 'No se pudieron guardar las novedades.');
    messages = data.mensajes; render(); close(); status.textContent = 'Novedades guardadas.';
  } catch (error) { if (current === generation) status.textContent = error.message || 'No se pudieron guardar las novedades.'; }
  finally { busy = false; save.disabled = false; if (current !== generation) refresh(); }
});
window.addEventListener('autoservicio:sesion', sessionChanged);
window.addEventListener('focus', refresh);
window.addEventListener('online', refresh);
setInterval(() => { if (!document.hidden && document.getElementById('pantallaInicio').classList.contains('activa')) refresh(); }, 30000);
sessionChanged();
