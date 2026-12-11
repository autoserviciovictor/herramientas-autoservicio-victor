import { API_BASE_URL } from './config.js?v=1960-d21-cierre-etapa6-010926';
const $ = id => document.getElementById(id);
const admin = () => window.AutoservicioAuth?.puedeAdministrar?.() === true;
async function api(suffix='', options={}) {
  const r = await fetch(`${API_BASE_URL.replace(/\/$/,'')}/reposicion/permisos${suffix}`, {cache:'no-store', ...options, headers:{'Content-Type':'application/json'}});
  if (r.headers.get('X-Offline-Cache')) throw Error('Se necesita conexión al servidor para verificar permisos.');
  const d = await r.json();
  if (!r.ok || !d.ok) throw Error(d.mensaje || 'No se pudieron consultar los permisos.');
  return d;
}
function mostrarAvisoPermiso(titulo, mensaje) {
  const dialog = $('repoAvisoPermiso');
  $('repoAvisoPermisoTitulo').textContent = titulo;
  $('repoAvisoPermisoTexto').textContent = mensaje;
  if (!dialog.open) dialog.showModal();
}
export async function autorizarRepo(accion) {
  try {
    if ((await api()).permisos[accion]) return true;
  } catch (error) {
    mostrarAvisoPermiso('No se pudieron verificar los permisos', 'Comprobá la conexión al servidor e intentá nuevamente.');
    return false;
  }
  mostrarAvisoPermiso('Permiso requerido', accion === 'reiniciar'
    ? 'No tenés permiso para empezar una nueva lista compartida. Solicitá autorización a Administración.'
    : 'No tenés permiso para eliminar productos de una lista compartida. Solicitá autorización a Administración.');
  return false;
}
function iniciar() {
  const boton=$('btnRepoPermisos'), dialog=$('repoPermisosDialog'), guardar=$('repoPermisosGuardar'), estado=$('repoPermisosEstado'), cont=$('repoPermisosUsuarios');
  if (!boton || !dialog) return;
  const actualizar=()=>{boton.hidden=!admin(); if (!admin() && dialog.open) dialog.close();};
  window.addEventListener('autoservicio:sesion',actualizar); actualizar();
  let filas=[];
  boton.addEventListener('click',async()=>{
    if (!admin()) return;
    filas=[]; cont.replaceChildren(); guardar.disabled=true; estado.textContent='Cargando usuarios…'; dialog.showModal();
    try {
      const data=await api('/usuarios');
      for (const u of data.usuarios) {
        const row=document.createElement('div'); row.className='repo-permiso-fila';
        const nombre=document.createElement('strong'); nombre.textContent=u.nombre || u.usuario; row.append(nombre);
        const fila={usuario:u.usuario};
        for (const [key,label] of [['eliminar','Eliminar productos'],['reiniciar','Empezar nueva lista']]) {
          const l=document.createElement('label'), input=document.createElement('input'); input.type='checkbox'; input.checked=u[key]; input.disabled=u.admin; l.append(input,document.createTextNode(label)); row.append(l); fila[key]=input;
        }
        if (!u.admin) filas.push(fila); cont.append(row);
      }
      estado.textContent='Administración conserva ambos permisos.'; guardar.disabled=false;
    } catch(e) { estado.textContent='No se pudieron cargar los permisos. Verificá que el servidor esté actualizado.'; }
  });
  $('repoPermisosCerrar').addEventListener('click',()=>dialog.close());
  guardar.addEventListener('click',async()=>{
    guardar.disabled=true;
    try { await api('/usuarios',{method:'PUT',body:JSON.stringify({usuarios:filas.map(f=>({usuario:f.usuario,eliminar:f.eliminar.checked,reiniciar:f.reiniciar.checked}))})}); estado.textContent='Permisos guardados correctamente.'; }
    catch(e) { estado.textContent=e.message; }
    finally { guardar.disabled=false; }
  });
}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',iniciar,{once:true}); else iniciar();
