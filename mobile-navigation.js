(() => {
  const bar = document.getElementById('mobileNavigation');
  if (!bar) return;
  const buttons = [...bar.querySelectorAll('[data-mobile-destination]')];
  const auth = () => window.AutoservicioAuth;
  const drawer = document.getElementById('userDropdown');
  const screenIds = {inicio:'pantallaInicio', horarios:'pantallaHorarios', bano:'pantallaBano', precios:'pantallaPrecios'};
  const load = document.getElementById('mobileNavigationLoad');
  const mobile = window.matchMedia('(max-width:900px)');
  const fabIds = {pantallaLotes:'lotesFab', pantallaVencimientos:'vencimientosFab', pantallaEtiquetas:'etiquetasFab', pantallaPrecios:'preciosFab', pantallaAnotar:'repoFab', pantallaProductos:'inventarioFab', pantallaTareas:'btnConfigNuevaTarea'};
  const fabs = Object.values(fabIds).map(id => document.getElementById(id)).filter(Boolean);
  let currentFab = null;
  function availableFab(active) {
    if (active?.id === 'pantallaTareas' && document.body.dataset.tareasVista !== 'config') return null;
    const fab = document.getElementById(fabIds[active?.id] || '');
    if (!fab || fab.disabled || fab.closest('[hidden], .oculto, [aria-hidden="true"], [inert]') || fab.getAttribute('aria-disabled') === 'true') return null;
    if (fab.id === 'btnConfigNuevaTarea' && fab.classList.contains('mobile-nav-integrated')) return fab;
    const style = getComputedStyle(fab);
    return style.display !== 'none' && style.visibility === 'visible' && fab.getClientRects().length ? fab : null;
  }
  function refresh() {
    const allowed = key => key === 'inicio' || !!auth()?.puedeAccederModulo?.(key);
    const active = document.querySelector('.pantalla.activa');
    const show = !!auth()?.puedeAccederModulo?.('inicio') && !!active && document.getElementById('loginOverlay')?.classList.contains('oculto') && !document.body.classList.contains('login-bloqueado') && drawer?.classList.contains('oculto');
    bar.hidden = !show;
    document.body.classList.toggle('mobile-navigation-ready', !!show);
    currentFab = show && mobile.matches ? availableFab(active) : null;
    for (const fab of fabs) fab.classList.toggle('mobile-nav-integrated', fab === currentFab);
    load.hidden = !currentFab;
    if (currentFab) load.setAttribute('aria-label', currentFab.id === 'btnConfigNuevaTarea' ? 'Agregar tarea' : currentFab.getAttribute('aria-label') || 'Cargar');
    document.body.classList.toggle('mobile-task-action', currentFab?.id === 'btnConfigNuevaTarea');
    for (const button of buttons) {
      const key = button.dataset.mobileDestination;
      button.hidden = !allowed(key);
      if (active?.id === screenIds[key]) button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    }
  }
  load.addEventListener('click', () => {
    refresh();
    if (currentFab && !load.hidden) currentFab.click();
  });
  bar.addEventListener('click', event => {
    const button = event.target.closest('[data-mobile-destination]');
    if (!button || button.hidden) return;
    const key = button.dataset.mobileDestination;
    if (key === 'inicio' || auth()?.puedeAccederModulo?.(key)) {
      const target = key === 'bano' ? document.querySelector('#pantallaInicio [data-modulo="bano"]') : document.querySelector(`.pro-drawer-nav [data-modulo="${key}"]`);
      target?.click();
    }
  });
  let queued = false;
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; refresh(); }); } };
  const observer = new MutationObserver(schedule);
  for (const node of [document.body, drawer, document.getElementById('loginOverlay'), ...fabs, document.getElementById('tareasVistaConfig'), document.getElementById('tareasConfigContenido'), ...document.querySelectorAll('.pantalla, .pro-drawer-nav [data-modulo]')]) if (node) observer.observe(node,{attributes:true,attributeFilter:['class','hidden','style','aria-hidden','disabled','aria-disabled','inert','data-tareas-vista']});
  mobile.addEventListener('change', schedule);
  window.addEventListener('load', schedule);
  window.addEventListener('focus', schedule);
  refresh();
})();
