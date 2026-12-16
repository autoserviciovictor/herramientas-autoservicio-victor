const $ = (id) => document.getElementById(id);
const SETTINGS_TEXT_SIZE_KEY = "autoservicio-settings-text-size";
const SETTINGS_SOUND_KEY = "autoservicio-settings-sound";
const SETTINGS_VIBRATION_KEY = "autoservicio-settings-vibration";
const SETTINGS_LAST_SYNC_KEY = "autoservicio-settings-last-sync";

function forceLightTheme() {
  // La aplicación funciona exclusivamente en tema claro.
  // Se limpia una preferencia antigua para que instalaciones existentes
  // no puedan reactivar el modo oscuro.
  localStorage.removeItem("autoservicio-app-theme");
  document.documentElement.dataset.theme = "light";
  document.body.classList.remove("pro-dark");
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = "#ffffff";
}

let drawerScrollY = 0;
let drawerBloqueado = false;

function bloquearScrollDrawer() {
  if (drawerBloqueado || window.innerWidth > 900) return;
  drawerScrollY = window.scrollY || document.documentElement.scrollTop || 0;
  drawerBloqueado = true;
  document.documentElement.classList.add("pro-drawer-open");
  document.body.classList.add("pro-drawer-open");
  document.body.style.top = `-${drawerScrollY}px`;
}

function liberarScrollDrawer() {
  if (!drawerBloqueado) return;
  drawerBloqueado = false;
  document.documentElement.classList.remove("pro-drawer-open");
  document.body.classList.remove("pro-drawer-open");
  document.body.style.top = "";
  window.scrollTo({ top: drawerScrollY, behavior: "auto" });
}

function syncDrawerState() {
  const drawer = $("userDropdown");
  if (!drawer) return;
  const abierto = !drawer.classList.contains("oculto");
  if (abierto) bloquearScrollDrawer();
  else liberarScrollDrawer();
}

function closeDrawer() {
  const drawer = $("userDropdown");
  drawer?.classList.add("oculto");
  drawer?.setAttribute("aria-hidden", "true");
  $("brandMenuBtn")?.setAttribute("aria-expanded", "false");
  syncDrawerState();
}

function currentModule() {
  const screen = document.body.dataset.screen || "inicio";
  if (
    ["productos", "cargados", "editarProducto", "inventario"].includes(screen)
  )
    return "inventario";
  // Configuración es una vista propia de cuenta/sistema y no pertenece
  // visualmente a ningún módulo del menú lateral.
  if (screen === "ajustes") return "ajustes";
  return screen;
}

function syncNavigation() {
  const current = currentModule();
  document.querySelectorAll("[data-pro-nav]").forEach((btn) => {
    const active = btn.dataset.proNav === current;
    btn.classList.toggle("activo", active);
    btn.setAttribute("aria-current", active ? "page" : "false");
  });
}

function syncContextualFabs() {
  const modulo = currentModule();
  const permitido = {
    inventario: "inventarioFab",
    vencimientos: "vencimientosFab",
    anotar: "repoFab",
    precios: "preciosFab",
  }[modulo] || "";

  ["inventarioFab", "vencimientosFab", "repoFab", "preciosFab"].forEach(
    (id) => {
      const fab = $(id);
      if (!fab) return;

      // La visibilidad del FAB activo la controla cada módulo. Acá sólo
      // ocultamos los FAB que no pertenecen a la pantalla actual. Evitamos
      // escribir pointer-events inline porque podía quedar heredado en
      // "none" y bloquear un botón visualmente visible al cambiar de módulo.
      fab.style.removeProperty("pointer-events");
      if (id !== permitido) fab.classList.add("oculto");
    },
  );
}

function roleLabel(role = "") {
  return {
    administrador: "Administrador del sistema",
    administracion: "Administración",
    supervisor: "Supervisor",
    personal: "Personal",
  }[role] || "Personal";
}

function initialsFor(name = "") {
  return String(name)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0])
    .join("")
    .toUpperCase() || "AV";
}

function syncUser() {
  const user = window.AutoservicioAuth?.getUsuario?.();
  if (!user) return;
  const name = user.nombre || user.usuario || "Usuario";
  const role = user.rol || "personal";
  const initials = initialsFor(name);
  const welcome = $("proWelcomeName");
  if (welcome) welcome.textContent = name.split(/\s+/)[0];
  document.querySelectorAll(".pro-user-avatar").forEach((el) => {
    el.textContent = initials;
  });

  if ($("settingsProfileAvatar")) $("settingsProfileAvatar").textContent = initials.slice(0, 1);
  if ($("settingsProfileName")) $("settingsProfileName").textContent = name;
  if ($("settingsProfileRole")) $("settingsProfileRole").textContent = roleLabel(role);
  if ($("settingsProfileAccount")) {
    const account = user.usuario ? `@${user.usuario}` : "Cuenta de usuario";
    $("settingsProfileAccount").textContent = account;
  }

  const adminVisible = ["administrador", "administracion"].includes(role);
  document
    .querySelectorAll(".pro-admin-nav-label,.pro-admin-nav")
    .forEach((el) => el.classList.toggle("oculto", !adminVisible));
}


function dialogAlert(title, message) {
  return window.AutoservicioDialog?.alert?.({ title, message }) || Promise.resolve();
}

async function openAdminTab(tab) {
  if (!window.AutoservicioAuth?.esAdmin?.()) {
    await dialogAlert(
      "Acceso administrado",
      "Esta acción se gestiona desde Administración. Pedile a un administrador que realice el cambio.",
    );
    return false;
  }
  await window.AutoservicioNavigate?.("admin");
  await window.AdminModule?.abrirTab?.(tab);
  return true;
}

function openUserSettings() {
  closeDrawer();
  window.AutoservicioNavigate?.("ajustes");
  requestAnimationFrame(() => $("userSettingsTitle")?.focus?.());
}

function syncSettingsSelectControl(select) {
  if (!select) return;
  const root = document.querySelector(`[data-settings-select="${select.id}"]`);
  if (!root) return;
  const selected = select.options?.[select.selectedIndex] || null;
  const value = selected?.value ?? select.value;
  const label = selected?.textContent?.trim() || value;
  const valueNode = root.querySelector("[data-settings-select-value]");
  if (valueNode) valueNode.textContent = label;
  root.querySelectorAll('[role="option"][data-value]').forEach((option) => {
    option.setAttribute("aria-selected", option.dataset.value === value ? "true" : "false");
  });
}

function closeSettingsSelects(except = null) {
  document.querySelectorAll(".user-settings-modern-select.is-open").forEach((root) => {
    if (root === except) return;
    root.classList.remove("is-open");
    const trigger = root.querySelector(".user-settings-select-trigger");
    const menu = root.querySelector(".user-settings-select-menu");
    trigger?.setAttribute("aria-expanded", "false");
    if (menu) menu.hidden = true;
  });
}

function openSettingsSelect(root, focusSelected = false) {
  if (!root) return;
  closeSettingsSelects(root);
  const trigger = root.querySelector(".user-settings-select-trigger");
  const menu = root.querySelector(".user-settings-select-menu");
  if (!trigger || !menu) return;
  root.classList.add("is-open");
  trigger.setAttribute("aria-expanded", "true");
  menu.hidden = false;
  if (focusSelected) {
    const selected = menu.querySelector('[role="option"][aria-selected="true"]');
    (selected || menu.querySelector('[role="option"]'))?.focus();
  }
}

function initSettingsModernSelects() {
  document.querySelectorAll(".user-settings-modern-select[data-settings-select]").forEach((root) => {
    if (root.dataset.enhanced === "1") return;
    const select = $(root.dataset.settingsSelect);
    const trigger = root.querySelector(".user-settings-select-trigger");
    const menu = root.querySelector(".user-settings-select-menu");
    if (!select || !trigger || !menu) return;
    root.dataset.enhanced = "1";
    syncSettingsSelectControl(select);

    trigger.addEventListener("click", () => {
      if (root.classList.contains("is-open")) closeSettingsSelects();
      else openSettingsSelect(root, false);
    });
    trigger.addEventListener("keydown", (event) => {
      if (!["ArrowDown", "ArrowUp"].includes(event.key)) return;
      event.preventDefault();
      openSettingsSelect(root, true);
    });

    menu.addEventListener("click", (event) => {
      const option = event.target.closest('[role="option"][data-value]');
      if (!option) return;
      select.value = option.dataset.value;
      syncSettingsSelectControl(select);
      select.dispatchEvent(new Event("change", { bubbles: true }));
      closeSettingsSelects();
      trigger.focus();
    });

    menu.addEventListener("keydown", (event) => {
      const options = [...menu.querySelectorAll('[role="option"]')];
      const current = options.indexOf(document.activeElement);
      if (event.key === "Escape") {
        event.preventDefault();
        closeSettingsSelects();
        trigger.focus();
        return;
      }
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      let next = current;
      if (event.key === "Home") next = 0;
      else if (event.key === "End") next = options.length - 1;
      else if (event.key === "ArrowDown") next = current < 0 ? 0 : (current + 1) % options.length;
      else next = current < 0 ? options.length - 1 : (current - 1 + options.length) % options.length;
      options[next]?.focus();
    });
  });

  if (!document.documentElement.dataset.settingsSelectGlobalHandlers) {
    document.documentElement.dataset.settingsSelectGlobalHandlers = "1";
    document.addEventListener("pointerdown", (event) => {
      if (!event.target.closest(".user-settings-modern-select")) closeSettingsSelects();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      const open = document.querySelector(".user-settings-modern-select.is-open");
      if (!open) return;
      const trigger = open.querySelector(".user-settings-select-trigger");
      closeSettingsSelects();
      trigger?.focus();
    });
  }
}

function applyTextSize(value = "medium") {
  const normalized = ["small", "medium", "large"].includes(value)
    ? value
    : "medium";
  document.documentElement.dataset.textSize = normalized;
  localStorage.setItem(SETTINGS_TEXT_SIZE_KEY, normalized);
  const select = $("settingsTextSizeSelect");
  if (select && select.value !== normalized) select.value = normalized;
  syncSettingsSelectControl(select);
}

function restoreFeedbackPreferences() {
  const sound = $("checkSonidos");
  const vibration = $("checkVibracion");
  if (sound) {
    const stored = localStorage.getItem(SETTINGS_SOUND_KEY);
    if (stored !== null) sound.checked = stored !== "0";
    sound.dispatchEvent(new Event("change", { bubbles: true }));
  }
  if (vibration) {
    const stored = localStorage.getItem(SETTINGS_VIBRATION_KEY);
    if (stored !== null) vibration.checked = stored !== "0";
    vibration.dispatchEvent(new Event("change", { bubbles: true }));
  }
}

function formatLastSync(timestamp) {
  const value = Number(timestamp);
  if (!Number.isFinite(value) || value <= 0) return "Sin registro reciente";
  const date = new Date(value);
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  const time = new Intl.DateTimeFormat("es-AR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
  return `${sameDay ? "Hoy" : new Intl.DateTimeFormat("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" }).format(date)}, ${time}`;
}

function syncLastSyncLabel() {
  if ($("settingsLastSync"))
    $("settingsLastSync").textContent = formatLastSync(localStorage.getItem(SETTINGS_LAST_SYNC_KEY));
}

function syncNotificationSettings() {
  const button = $("btnActivarNotificaciones");
  const expiry = $("settingsExpiryAlertsStatus");
  const supported = "Notification" in window;
  const permission = supported ? Notification.permission : "unsupported";
  const pushState = button?.dataset?.pushState || "";
  const on = permission === "granted" && pushState === "active";
  button?.classList.toggle("is-on", on);
  button?.classList.toggle("is-blocked", permission === "denied");
  if (button) {
    button.setAttribute(
      "aria-label",
      on
        ? "Notificaciones activadas"
        : permission === "denied"
          ? "Notificaciones bloqueadas por el navegador"
          : "Activar notificaciones",
    );
  }
  expiry?.classList.toggle("is-on", on);
  expiry?.classList.toggle("is-disabled", !on);
}

async function resetUserPreferences() {
  const confirmed = await (window.AutoservicioDialog?.confirm?.({
    title: "Restablecer preferencias",
    message: "Se restaurarán el tamaño de texto, el sonido y la vibración a sus valores predeterminados.",
    confirmText: "Restablecer",
  }) ?? Promise.resolve(false));
  if (!confirmed) return;

  localStorage.removeItem(SETTINGS_TEXT_SIZE_KEY);
  localStorage.removeItem(SETTINGS_SOUND_KEY);
  localStorage.removeItem(SETTINGS_VIBRATION_KEY);

  forceLightTheme();
  applyTextSize("medium");
  if ($("checkSonidos")) $("checkSonidos").checked = true;
  if ($("checkVibracion")) $("checkVibracion").checked = true;
  $("checkSonidos")?.dispatchEvent(new Event("change", { bubbles: true }));
  $("checkVibracion")?.dispatchEvent(new Event("change", { bubbles: true }));
}

function abrirCambioPassword() {
  if (document.getElementById("settingsPasswordDialog")) return;
  const dialog = document.createElement("dialog");
  dialog.id = "settingsPasswordDialog";
  dialog.setAttribute("aria-labelledby", "settingsPasswordTitle");
  const eye = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/><path class="password-eye-slash" d="M3 3l18 18"/></svg>`;
  const field = (name, title, autocomplete, min = "") => `<label class="password-field"><span>${title}</span><span class="password-input-wrap"><input name="${name}" type="password" autocomplete="${autocomplete}" required ${min} maxlength="256"><button class="password-eye" type="button" data-field="${name}" aria-label="Mostrar ${title.toLowerCase()}" aria-pressed="false">${eye}</button></span></label>`;
  dialog.innerHTML = `<form><header class="password-header"><span class="password-lock"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg></span><div><span class="password-kicker">SEGURIDAD</span><h2 id="settingsPasswordTitle">Cambiar contraseña</h2><p>Actualizá la seguridad de tu cuenta.</p></div><button type="button" class="password-mobile-close" aria-label="Cerrar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></header>
    <div class="password-body">${field("actual", "Contraseña actual", "current-password")}${field("nueva", "Nueva contraseña", "new-password", 'minlength="6"')}${field("confirmar", "Confirmar nueva contraseña", "new-password", 'minlength="6"')}<p class="password-hint">Usá al menos 6 caracteres para tu nueva contraseña.</p><p role="status" class="password-status"></p></div><footer class="password-actions"><button class="password-cancel" type="button">Cancelar</button><button type="submit">Guardar contraseña</button></footer></form>`;
  document.body.append(dialog);
  const form = dialog.querySelector("form"), status = dialog.querySelector("[role=status]"), save = form.querySelector("[type=submit]"), cancel = form.querySelector(".password-cancel");
  form.noValidate = true;
  dialog.addEventListener("close", () => { form.reset(); dialog.remove(); });
  dialog.addEventListener("cancel", e => { if (save.disabled) e.preventDefault(); });
  cancel.onclick = () => dialog.close();
  dialog.querySelector(".password-mobile-close").onclick = () => { if (!save.disabled) dialog.close(); };
  form.querySelectorAll(".password-eye").forEach(button => {
    button.onclick = () => {
      const input = form.elements[button.dataset.field];
      const visible = input.type === "password";
      input.type = visible ? "text" : "password";
      button.setAttribute("aria-pressed", String(visible));
      button.setAttribute("aria-label", button.getAttribute("aria-label").replace(/^(Mostrar|Ocultar)/, visible ? "Ocultar" : "Mostrar"));
    };
  });
  form.onsubmit = async e => {
    e.preventDefault();
    if (save.disabled) return;
    const {actual,nueva,confirmar} = Object.fromEntries(new FormData(form));
    if (!actual || nueva.length < 6 || nueva !== confirmar || nueva === actual) { status.textContent = "Ingresá la contraseña actual y una nueva distinta de al menos 6 caracteres. Ambas contraseñas nuevas deben coincidir."; return; }
    save.disabled = cancel.disabled = true;
    status.textContent = "Guardando…";
    try {
      const r = await fetch(`${window.API_BASE_URL}/auth/password`, {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({actual,nueva,confirmar})});
      const data = await r.json();
      if (!r.ok || !data.ok || !data.token) throw new Error(data.mensaje || "No se pudo guardar.");
      window.AutoservicioAuth.actualizarSesionPassword(data);
      dialog.close();
      await dialogAlert("Contraseña actualizada", "Tu contraseña se guardó correctamente. Las otras sesiones fueron invalidadas.");
    } catch (error) { status.textContent = error.message || "No se pudo conectar con el servidor."; }
    finally { save.disabled = cancel.disabled = false; }
  };
  dialog.showModal();
}

function initUserSettings() {
  $("btnMobileUserSettings")?.addEventListener("click", openUserSettings);
  $("btnDesktopUserSettings")?.addEventListener("click", openUserSettings);
  initSettingsModernSelects();


  syncSettingsSelectControl($("settingsLanguageSelect"));

  const size = localStorage.getItem(SETTINGS_TEXT_SIZE_KEY) || "medium";
  applyTextSize(size);
  $("settingsTextSizeSelect")?.addEventListener("change", (event) =>
    applyTextSize(event.currentTarget.value),
  );

  restoreFeedbackPreferences();
  $("checkSonidos")?.addEventListener("change", (event) =>
    localStorage.setItem(SETTINGS_SOUND_KEY, event.currentTarget.checked ? "1" : "0"),
  );
  $("checkVibracion")?.addEventListener("change", (event) =>
    localStorage.setItem(SETTINGS_VIBRATION_KEY, event.currentTarget.checked ? "1" : "0"),
  );

  $("settingsOpenNotifications")?.addEventListener("click", () =>
    $("btnMenuNotificaciones")?.click(),
  );
  const notificationButton = $("btnActivarNotificaciones");
  if (notificationButton) {
    new MutationObserver(syncNotificationSettings).observe(notificationButton, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["disabled", "class"],
    });
  }
  syncNotificationSettings();

  $("settingsEditProfile")?.addEventListener("click", abrirCambioPassword);
  $("settingsPasswordAction")?.addEventListener("click", () => openAdminTab("usuarios"));
  $("settingsQuickPassword")?.addEventListener("click", () => openAdminTab("usuarios"));
  $("settingsBackupAction")?.addEventListener("click", () => openAdminTab("sistema"));

  $("settingsPinAction")?.addEventListener("click", () =>
    dialogAlert(
      "Bloqueo con PIN",
      "El acceso de la app ya está protegido por la sesión de usuario. La configuración de un PIN adicional todavía no está habilitada en el servidor.",
    ),
  );
  $("settingsSessionsAction")?.addEventListener("click", () =>
    dialogAlert(
      "Sesiones activas",
      "Por seguridad, el cierre remoto de otras sesiones se realiza actualmente al cambiar la contraseña desde Administración.",
    ),
  );

  $("settingsResetPreferences")?.addEventListener("click", resetUserPreferences);
  $("settingsQuickLogout")?.addEventListener("click", () => window.AutoservicioCerrarSesion?.());

  syncLastSyncLabel();
  window.addEventListener("autoservicio:sincronizado", () => {
    localStorage.setItem(SETTINGS_LAST_SYNC_KEY, String(Date.now()));
    syncLastSyncLabel();
  });
  window.addEventListener("focus", syncNotificationSettings);
}

function modalVisibleSuperior() {
  const visibles = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].filter(
    (dialogo) => {
      if (!dialogo.isConnected || dialogo.getClientRects().length === 0)
        return false;
      const contenedorOculto = dialogo.closest('[aria-hidden="true"], .oculto');
      return !contenedorOculto;
    },
  );
  return visibles.at(-1) || null;
}

function mantenerFocoEnModal(event) {
  if (event.key !== "Tab") return;
  const dialogo = modalVisibleSuperior();
  if (!dialogo) return;
  const focos = [...dialogo.querySelectorAll(
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
  )].filter((el) => el.getClientRects().length > 0);
  if (!focos.length) {
    event.preventDefault();
    dialogo.setAttribute("tabindex", "-1");
    dialogo.focus();
    return;
  }
  const primero = focos[0];
  const ultimo = focos.at(-1);
  if (event.shiftKey && (document.activeElement === primero || !dialogo.contains(document.activeElement))) {
    event.preventDefault();
    ultimo.focus();
  } else if (!event.shiftKey && document.activeElement === ultimo) {
    event.preventDefault();
    primero.focus();
  }
}


function portalizarFlujosProducto() {
  const selectores = [
    ".product-loader-modal",
    "#repoFab",
    "#repoMobileLoadMenu",
    "#repoEscribirModal",
    "#repoEditarProductoModal",
    "#repoNuevaListaModal",
  ].join(",");

  document.querySelectorAll(selectores).forEach((elemento) => {
    if (elemento.parentElement !== document.body) document.body.appendChild(elemento);
  });
}

function bridgeNotifications() {
  $("proHeaderNotifications")?.addEventListener("click", () =>
    $("btnMenuNotificaciones")?.click(),
  );
  const source = $("menuNotificacionesBadge");
  const target = $("proHeaderNotificationBadge");
  if (!source || !target) return;
  const sync = () => {
    const raw = String(source.textContent || "").trim();
    const match = raw.match(/\d+/);
    const count = match ? Number(match[0]) : 0;

    target.textContent = count > 99 ? "99+" : String(count);
    target.dataset.digits = count > 99 ? "3" : String(count).length;
    target.classList.toggle(
      "oculto",
      source.classList.contains("oculto") ||
        !Number.isFinite(count) ||
        count <= 0,
    );
  };
  new MutationObserver(sync).observe(source, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["class"],
  });
  sync();
}

function init() {
  forceLightTheme();
  portalizarFlujosProducto();

  const drawer = $("userDropdown");
  if (drawer) {
    new MutationObserver(syncDrawerState).observe(drawer, {
      attributes: true,
      attributeFilter: ["class", "aria-hidden"],
    });
    syncDrawerState();
  }
  initUserSettings();
  document
    .querySelector(".pro-drawer-close")
    ?.addEventListener("click", closeDrawer);
  document
    .querySelectorAll(".pro-global-nav[data-modulo]")
    .forEach((btn) =>
      btn.addEventListener("click", () => setTimeout(closeDrawer, 0)),
    );
  bridgeNotifications();
  document.addEventListener("keydown", mantenerFocoEnModal);
  syncNavigation();
  syncContextualFabs();
  syncUser();
  new MutationObserver(() => {
    syncNavigation();
    syncContextualFabs();
    syncUser();
  }).observe(document.body, {
    attributes: true,
    attributeFilter: ["class", "data-screen"],
  });
  window.addEventListener("autoservicio:sesion", syncUser);
  window.addEventListener("resize", () => {
    if (window.innerWidth > 900) liberarScrollDrawer();
    else syncDrawerState();
  });
}

if (document.readyState === "loading")
  document.addEventListener("DOMContentLoaded", init);
else init();
