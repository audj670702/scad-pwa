/* SCaD SYS · Instalación PWA transversal · v0.1.1
 * Cargar como script clásico en <head>, sin defer/async, antes de iniciar la APP.
 * Fuente inicial de tutorial compartida; no copiar el MP4 a nuevas APPs.
 */
(function (win) {
  'use strict';
  if (win.SCAD_PWA_INSTALL) return;

  const VERSION = '0.1.1';
  const TUTORIAL_URL = 'https://app.scad.mx/tutorial-ios/iphone-install.mp4';
  const doc = win.document;
  const nav = win.navigator;
  const display = win.matchMedia('(display-mode: standalone)');
  const ios = /iPad|iPhone|iPod/.test(nav.userAgent) ||
    (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  let pending = null, installedEvent = false, mounted = null, busy = false, nativeUnavailable = false;

  function standalone() { return display.matches || nav.standalone === true; }
  function readConfirmed() {
    if (!mounted) return false;
    try { return win.localStorage.getItem(mounted.key) === '1'; }
    catch (_) { return false; }
  }
  function remember(value) {
    if (!mounted) return;
    try {
      if (value) win.localStorage.setItem(mounted.key, '1');
      else win.localStorage.removeItem(mounted.key);
    } catch (_) { /* almacenamiento no disponible: conservar estado de esta sesión */ }
  }
  function confirmed() { return standalone() || installedEvent || readConfirmed(); }
  function state() {
    if (confirmed()) return 'installed';
    if (busy) return 'busy';
    if (ios || pending || (!nativeUnavailable && typeof nav.install === 'function')) return 'ready';
    return 'unavailable';
  }
  function render() {
    if (!mounted) return;
    if (standalone() || installedEvent) remember(true);
    const status = state();
    const { button, label, icon, indicator } = mounted;
    button.hidden = status === 'installed';
    indicator.hidden = status !== 'installed';
    button.disabled = status !== 'ready';
    button.title = status === 'unavailable' ? 'La instalación no está disponible en este momento.' : '';
    label.textContent = status === 'busy' ? 'Instalando…' : 'Instalar app';
    icon.textContent = '↓';
    button.setAttribute('aria-busy', String(status === 'busy'));
  }
  function closeTutorial() {
    if (!mounted || !mounted.dialog) return;
    mounted.video.pause();
    if (mounted.dialog.open) mounted.dialog.close();
  }
  function tutorial() {
    if (!mounted.dialog) {
      const dialog = doc.createElement('dialog');
      dialog.className = 'scad-pwa-install-dialog';
      dialog.setAttribute('aria-labelledby', 'scad-pwa-install-title');
      const heading = doc.createElement('h2');
      heading.id = 'scad-pwa-install-title';
      heading.textContent = 'Instalar app en iPhone';
      const close = doc.createElement('button');
      close.type = 'button';
      close.className = 'scad-pwa-install-close';
      close.textContent = 'Cerrar';
      close.addEventListener('click', closeTutorial);
      const video = doc.createElement('video');
      video.controls = true;
      video.playsInline = true;
      video.preload = 'metadata';
      video.src = TUTORIAL_URL;
      video.setAttribute('aria-label', 'Tutorial de instalación en iPhone');
      const error = doc.createElement('p');
      error.className = 'scad-pwa-install-error';
      error.hidden = true;
      error.textContent = 'El video no está disponible en este momento.';
      video.addEventListener('error', () => { error.hidden = false; });
      dialog.addEventListener('close', () => video.pause());
      dialog.append(heading, video, error, close);
      doc.body.append(dialog);
      mounted.dialog = dialog;
      mounted.video = video;
    }
    mounted.dialog.showModal();
    // La reproducción queda disponible mediante los controles nativos, sin descarga.
  }

  async function activate() {
    if (!mounted || state() !== 'ready') return;
    if (ios) { tutorial(); return; }
    const event = pending;
    const direct = !event && !nativeUnavailable && typeof nav.install === 'function';
    if (!event && !direct) return;
    pending = null;
    busy = true;
    render();
    try {
      // Debe ejecutarse directamente desde el toque, sin await previo ni modal propio.
      if (direct) {
        nativeUnavailable = true;
        await nav.install();
        return;
      }
      await event.prompt();
      // Aceptar la solicitud no certifica que la instalación haya concluido.
      await event.userChoice;
    } catch (_) {
      // Sin instrucciones manuales en Android: esperar otra oportunidad del navegador.
    } finally {
      busy = false;
      render();
    }
  }

  // Captura temprana, incluso si la interfaz todavía no existe.
  win.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    pending = event;
    nativeUnavailable = false;
    installedEvent = false;
    remember(false);
    render();
  });
  win.addEventListener('appinstalled', () => {
    pending = null;
    installedEvent = true;
    remember(true);
    closeTutorial();
    render();
  });
  const refreshDisplay = () => render();
  if (display.addEventListener) display.addEventListener('change', refreshDisplay);
  else if (display.addListener) display.addListener(refreshDisplay);
  win.addEventListener('storage', (event) => {
    if (mounted && event.key === mounted.key) render();
  });

  function mount({ target, app, context = 'default', name = 'app' } = {}) {
    if (mounted) throw new Error('Instalación PWA ya integrada en este documento.');
    if (!target || typeof target.append !== 'function' || !app) {
      throw new Error('Instalación PWA: target y app son obligatorios.');
    }
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'scad-pwa-install-button';
    const icon = doc.createElement('span');
    icon.className = 'scad-pwa-install-icon';
    icon.setAttribute('aria-hidden', 'true');
    const label = doc.createElement('span');
    button.append(icon, label);
    button.setAttribute('aria-label', 'Instalar ' + name);
    button.addEventListener('click', activate);

    const indicator = doc.createElement('span');
    indicator.className = 'scad-pwa-install-indicator';
    indicator.setAttribute('role', 'status');
    const check = doc.createElement('span');
    check.setAttribute('aria-hidden', 'true');
    check.textContent = '✓';
    const text = doc.createElement('span');
    text.textContent = 'App instalada';
    indicator.append(check, text);
    target.append(button, indicator);

    const key = 'scad.pwa.instalada.' + encodeURIComponent(app) + '.' + encodeURIComponent(context);
    mounted = { key, button, label, icon, indicator, dialog: null, video: null };
    // Un evento precoz indica que puede ofrecerse de nuevo; no confiar en marcas antiguas.
    if (pending && !standalone()) remember(false);
    render();
    return Object.freeze({ state, refresh: render });
  }

  win.SCAD_PWA_INSTALL = Object.freeze({ version: VERSION, mount });
})(window);
