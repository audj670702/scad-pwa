/* SCaD SYS · Instalación PWA transversal · v0.1.2
 * Cargar como script clásico en <head>, sin defer/async, antes de iniciar la APP.
 * Fuente inicial de tutorial compartida; no copiar el MP4 a nuevas APPs.
 */
(function (win) {
  'use strict';
  if (win.SCAD_PWA_INSTALL) return;

  const VERSION = '0.1.2';
  const TUTORIAL_URL = 'https://app.scad.mx/tutorial-ios/iphone-install.mp4';
  const doc = win.document;
  const nav = win.navigator;
  const display = win.matchMedia('(display-mode: standalone)');
  const ios = /iPad|iPhone|iPod/.test(nav.userAgent) ||
    (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  let pending = null, installedEvent = false, mounted = null, busy = false, nativeFailed = false, nativeBlocked = false, feedback = '';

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
  function directAvailable() { return !nativeBlocked && typeof nav.install === 'function'; }
  function state() {
    if (confirmed()) return 'installed';
    if (busy) return 'busy';
    if (ios || pending || directAvailable()) return 'ready';
    return 'unavailable';
  }
  function render() {
    if (!mounted) return;
    if (standalone() || installedEvent) remember(true);
    const status = state();
    const { button, label, icon, indicator, message } = mounted;
    button.hidden = status === 'installed';
    indicator.hidden = status !== 'installed';
    // No deshabilitar físicamente el control durante la activación nativa: evita perder foco.
    button.disabled = status === 'unavailable' || status === 'installed';
    button.setAttribute('aria-disabled', String(status !== 'ready'));
    button.title = status === 'unavailable' ? 'La instalación no está disponible en este momento.' : '';
    label.textContent = status === 'busy' ? 'Instalando…' : 'Instalar app';
    icon.textContent = '↓';
    button.setAttribute('aria-busy', String(status === 'busy'));
    message.textContent = feedback;
    message.hidden = status === 'installed' || !feedback;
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
    feedback = '';
    if (ios) { render(); tutorial(); return; }
    // API preferida por Chrome. Si falla, conservar el evento compatible para
    // un nuevo toque; no llamar otro prompt tras perder la activación del usuario.
    const direct = directAvailable() && (!pending || !nativeFailed);
    const event = direct ? null : pending;
    if (!direct && !event) return;
    if (event) pending = null;
    busy = true;
    try {
      // Invocar la API inmediatamente, antes de cambiar el estado visual.
      const request = direct ? nav.install() : event.prompt();
      render();
      const result = await request;
      if (direct) {
        if (result && typeof result.manifestId === 'string' && result.manifestId) {
          // La API resuelve con el ID cuando instala o abre una app existente.
          installedEvent = true; pending = null; remember(true);
        } else if (!confirmed()) {
          feedback = 'Solicitud terminada sin confirmación de instalación.';
          nativeFailed = true;
        }
      } else {
        const choice = result?.outcome ? result : await event.userChoice;
        if (choice?.outcome === 'dismissed' && !confirmed()) feedback = 'Instalación cancelada.';
      }
    } catch (error) {
      const code = typeof error?.name === 'string' && /^[A-Za-z][A-Za-z0-9]{0,39}$/.test(error.name) ? error.name : 'Error';
      if (direct) {
        nativeFailed = true;
        nativeBlocked = ['DataError','InvalidStateError','TypeError','NotSupportedError','SecurityError'].includes(code);
      }
      if (!confirmed()) feedback = 'No se abrió la instalación (' + code + ').';
      // El rechazo no implica instalación ni autoriza iniciar otro diálogo sin toque.
    } finally {
      busy = false;
      render();
    }
  }

  // Captura temprana, incluso si la interfaz todavía no existe.
  win.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    pending = event;
    feedback = '';
    installedEvent = false;
    remember(false);
    render();
  });
  win.addEventListener('appinstalled', () => {
    pending = null;
    installedEvent = true;
    feedback = '';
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
    const message = doc.createElement('span');
    message.className = 'scad-pwa-install-feedback';
    message.setAttribute('role', 'status');
    message.hidden = true;
    target.classList?.add('scad-pwa-install-host');
    target.append(button, indicator, message);

    const key = 'scad.pwa.instalada.' + encodeURIComponent(app) + '.' + encodeURIComponent(context);
    mounted = { key, button, label, icon, indicator, message, dialog: null, video: null };
    // Un evento precoz indica que puede ofrecerse de nuevo; no confiar en marcas antiguas.
    if (pending && !standalone()) remember(false);
    render();
    return Object.freeze({ state, refresh: render });
  }

  win.SCAD_PWA_INSTALL = Object.freeze({ version: VERSION, mount });
})(window);
