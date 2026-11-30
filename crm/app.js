/* ============================================================
   CROCANTI CRM · aplicación web (sin build, misma origen que la API)
   ============================================================ */
(() => {
  'use strict';

  // ----------------------------------------------------------
  // CONSTANTES Y ESTADO
  // ----------------------------------------------------------
  const API = '/api';
  const SESSION_KEY = 'crocanti_crm_session_v1';
  const LIMA = 'America/Lima';
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  const state = {
    token: null,
    user: null,
    route: 'resumen',
    date: todayISO(),
    cashDate: todayISO(),
    productionDate: todayISO(),
    orders: [],
    products: [],
    promos: [],
    couriers: [],
    dashboard: null,
    cash: null,
    cashHistory: [],
    production: null,
    credit: null,
    reviews: null,
    kitchen: [],
    openOrder: null,
    loadingRoute: null,
    timer: null,
    healthTimer: null,
    clockTimer: null,
    filters: {
      orders: { q: '', estado: '', tipo: '' },
      clients: { q: '' },
      products: { q: '', cat: '', vis: '' }
    }
  };

  const ESTADOS = {
    PENDIENTE: { label: 'Pendiente', tone: 'amber', color: '#e7a122' },
    RECIBIDO: { label: 'Recibido', tone: 'blue', color: '#3b82c4' },
    EN_COCINA: { label: 'En cocina', tone: 'coral', color: '#e85d26' },
    LISTO: { label: 'Listo', tone: 'green', color: '#2f9e6e' },
    EN_CAMINO: { label: 'En camino', tone: 'blue', color: '#3b82c4' },
    ENTREGADO: { label: 'Entregado', tone: 'purple', color: '#7c5cbf' },
    ENTREGADO_PAGADO: { label: 'Pagado', tone: 'green', color: '#1d6f4d' },
    NO_ENTREGADO: { label: 'No entregado', tone: 'red', color: '#d84a3a' },
    CANCELADO: { label: 'Cancelado', tone: 'muted', color: '#86766b' }
  };

  const ROLE_LABEL = { dueno: 'Dueño', cajero: 'Cajero', cocina: 'Cocina' };

  const ROUTE_META = {
    resumen: ['Resumen operativo', 'Ventas, pedidos y pulso del día'],
    pedidos: ['Pedidos', 'Cola completa y detalle de cada orden'],
    cocina: ['Cocina', 'Comandas activas, tiempos y avance'],
    clientes: ['Clientes', 'Historial y valor por cliente'],
    productos: ['Productos', 'Catálogo, precios y disponibilidad'],
    promociones: ['Promociones', 'Descuentos activos del catálogo'],
    repartidores: ['Repartidores', 'Turno, disponibilidad y carga'],
    caja: ['Caja', 'Cierre, conciliación QR y efectivo'],
    produccion: ['Producción', 'Pronóstico ML-01 por franja'],
    credito: ['Crédito', 'Solicitudes, cuotas y simulación'],
    resenas: ['Reseñas', 'Satisfacción de los clientes']
  };

  const NAV = [
    { group: 'Operación', id: 'resumen', label: 'Resumen', icon: 'dashboard', roles: ['dueno', 'cajero'] },
    { group: 'Operación', id: 'pedidos', label: 'Pedidos', icon: 'receipt', roles: ['dueno', 'cajero', 'cocina'], badge: 'pedidos' },
    { group: 'Operación', id: 'cocina', label: 'Cocina', icon: 'flame', roles: ['dueno', 'cajero', 'cocina'], badge: 'cocina' },
    { group: 'Operación', id: 'clientes', label: 'Clientes', icon: 'users', roles: ['dueno', 'cajero'] },
    { group: 'Catálogo', id: 'productos', label: 'Productos', icon: 'box', roles: ['dueno', 'cajero'] },
    { group: 'Catálogo', id: 'promociones', label: 'Promociones', icon: 'tag', roles: ['dueno'] },
    { group: 'Equipo', id: 'repartidores', label: 'Repartidores', icon: 'truck', roles: ['dueno', 'cajero'] },
    { group: 'Finanzas', id: 'caja', label: 'Caja', icon: 'wallet', roles: ['dueno', 'cajero'] },
    { group: 'Finanzas', id: 'produccion', label: 'Producción', icon: 'chef', roles: ['dueno', 'cocina'] },
    { group: 'Finanzas', id: 'credito', label: 'Crédito', icon: 'bank', roles: ['dueno'] },
    { group: 'Experiencia', id: 'resenas', label: 'Reseñas', icon: 'star', roles: ['dueno'] }
  ];

  const ICONS = {
    dashboard: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    receipt: '<path d="M5 3h14v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    flame: '<path d="M12 3c1 4 5 5 5 9a5 5 0 01-10 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3 1-5 1-8z"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 20c.4-3.3 2.4-5.3 5.5-5.3s5.1 2 5.5 5.3"/><path d="M16 5.2a3 3 0 010 5.6M18 20c-.2-2.6-1-4.3-2.5-5.2"/>',
    box: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
    tag: '<path d="M20.6 13.4L11 3.8H4v7l9.6 9.6a2 2 0 002.8 0l4.2-4.2a2 2 0 000-2.8z"/><circle cx="7.8" cy="7.8" r="1.2"/>',
    truck: '<path d="M3 6h11v10H3z"/><path d="M14 9h4l3 3v4h-7z"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
    wallet: '<path d="M3 7h18v12H3z"/><path d="M3 7l3-3h12l3 3"/><circle cx="16.5" cy="13" r="1.2"/>',
    chef: '<path d="M7 12a4 4 0 01-.7-7.9A4.2 4.2 0 0112 2a4.2 4.2 0 015.7 2.1A4 4 0 0117 12"/><path d="M7 12h10v8H7z"/><path d="M6 20h12"/>',
    bank: '<path d="M3 10l9-6 9 6"/><path d="M5 10v8M9 10v8M15 10v8M19 10v8"/><path d="M3 20h18"/>',
    star: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9L12 3z"/>',
    logout: '<path d="M10 4H5v16h5"/><path d="M14 8l4 4-4 4"/><path d="M18 12H9"/>',
    refresh: '<path d="M21 12a9 9 0 11-3-6.7"/><path d="M21 3v6h-6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    close: '<path d="M5 5l14 14M19 5L5 19"/>',
    edit: '<path d="M4 20h4l10.5-10.5a2.1 2.1 0 00-3-3L5 17v3z"/><path d="M13.5 7.5l3 3"/>',
    trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 14h10l1-14"/><path d="M10 11v6M14 11v6"/>',
    check: '<path d="M5 12l4.5 4.5L19 7"/>',
    chevron: '<path d="M9 6l6 6-6 6"/>',
    phone: '<path d="M6 3h4l2 5-3 2a16 16 0 006 6l2-3 5 2v4a2 2 0 01-2 2A18 18 0 014 5a2 2 0 012-2z"/>',
    map: '<path d="M12 21s7-6 7-12a7 7 0 10-14 0c0 6 7 12 7 12z"/><circle cx="12" cy="9" r="2.4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    alert: '<path d="M12 3l9.5 17H2.5L12 3z"/><path d="M12 9v5"/><path d="M12 17h.01"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    external: '<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5H5V6h5"/>',
    download: '<path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 21h16"/>',
    eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.5"/>',
    eyeoff: '<path d="M3 3l18 18"/><path d="M10.6 6.2A10 10 0 0112 6c6.5 0 10 6 10 6a17 17 0 01-3.1 3.7"/><path d="M6.6 6.7C3.8 8.4 2 12 2 12s3.5 6 10 6a10 10 0 004.7-1.2"/>',
    arrow: '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
    filter: '<path d="M3 5h18l-7 8v6l-4 2v-8L3 5z"/>',
    card: '<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M2.5 10h19"/><path d="M7 15h4"/>',
    checkcircle: '<circle cx="12" cy="12" r="9"/><path d="M8 12l2.7 2.7L16 9"/>',
    spark: '<path d="M12 3l1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6L12 3z"/>',
    dot: '<circle cx="12" cy="12" r="4"/>'
  };

  function icon(name, size = 18) {
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.dot}</svg>`;
  }

  // ----------------------------------------------------------
  // UTILIDADES
  // ----------------------------------------------------------
  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  const moneyFmt = new Intl.NumberFormat('es-PE', {
    style: 'currency', currency: 'PEN', minimumFractionDigits: 2, maximumFractionDigits: 2
  });
  const intFmt = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 0 });
  const decFmt = new Intl.NumberFormat('es-PE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  function money(value) { return moneyFmt.format(Number(value) || 0); }
  function int(value) { return intFmt.format(Number(value) || 0); }
  function pct(value) { return `${decFmt.format(Number(value) || 0)}%`; }

  function todayISO() {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: LIMA, year: 'numeric', month: '2-digit', day: '2-digit'
      }).formatToParts(new Date());
      const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
      return `${map.year}-${map.month}-${map.day}`;
    } catch (_) {
      return new Date().toISOString().slice(0, 10);
    }
  }

  function parseDate(value) {
    if (!value) return null;
    if (value instanceof Date) return isNaN(value) ? null : value;
    const str = String(value).trim();
    if (!str) return null;
    const dateOnly = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dateOnly) {
      const [, y, m, d] = dateOnly;
      return new Date(Date.UTC(Number(y), Number(m) - 1, Number(d), 12, 0, 0));
    }
    const local = str.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2}))?/);
    if (local) {
      const [, d, m, y, hh = '00', mm = '00'] = local;
      const date = new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm));
      return isNaN(date) ? null : date;
    }
    const iso = new Date(str);
    return isNaN(iso) ? null : iso;
  }

  function fmtDate(value) {
    const d = parseDate(value);
    if (!d) return '—';
    return new Intl.DateTimeFormat('es-PE', {
      day: '2-digit', month: 'short', year: 'numeric', timeZone: LIMA
    }).format(d);
  }

  function fmtShortDate(value) {
    const d = parseDate(value);
    if (!d) return '—';
    return new Intl.DateTimeFormat('es-PE', {
      day: '2-digit', month: 'short', timeZone: LIMA
    }).format(d);
  }

  function fmtTime(value) {
    const d = parseDate(value);
    if (!d) return '—';
    return new Intl.DateTimeFormat('es-PE', {
      hour: '2-digit', minute: '2-digit', hour12: false, timeZone: LIMA
    }).format(d);
  }

  function fmtDateTime(value) {
    const d = parseDate(value);
    if (!d) return '—';
    return `${fmtDate(d)} · ${fmtTime(d)}`;
  }

  function orderDate(order) {
    return order.creadoEn || order.fecha || null;
  }

  function minutesSince(value) {
    const d = parseDate(value);
    if (!d) return null;
    return Math.max(0, Math.floor((Date.now() - d.getTime()) / 60000));
  }

  function humanMinutes(value) {
    if (value === null || value === undefined) return '—';
    const mins = Math.max(0, Math.round(Number(value)));
    if (mins < 60) return `${mins} min`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h} h ${m} min`;
  }

  function initials(name) {
    const parts = String(name || 'C').trim().split(/\s+/).filter(Boolean);
    return ((parts[0]?.[0] || 'C') + (parts[1]?.[0] || '')).toUpperCase().slice(0, 2);
  }

  function avatarTone(name) {
    const code = String(name || '').split('').reduce((a, ch) => a + ch.charCodeAt(0), 0);
    return ['', 'green', 'blue', 'purple'][code % 4];
  }

  function normalizeEstado(value) {
    return String(value || '').trim().toUpperCase();
  }

  function estadoBadge(value) {
    const key = normalizeEstado(value);
    const cfg = ESTADOS[key] || { label: value || 'Sin estado', tone: 'muted' };
    return `<span class="badge ${cfg.tone}">${esc(cfg.label)}</span>`;
  }

  function pagoBadge(order) {
    const tipo = String(order.tipoPago || '').toUpperCase();
    if (tipo.includes('EFECTIVO')) {
      return `<span class="badge muted plain">Efectivo</span>`;
    }
    if (order.pagoBancoConfirmado) {
      return `<span class="badge green plain">QR confirmado</span>`;
    }
    return `<span class="badge amber plain">QR pendiente</span>`;
  }

  function entregaBadge(order) {
    const delivery = String(order.tipoEntrega || '').toUpperCase() === 'DELIVERY';
    return `<span class="badge ${delivery ? 'blue' : 'muted'} plain">${delivery ? 'Delivery' : 'Recojo'}</span>`;
  }

  function trend(value, label = 'vs. semana anterior') {
    const n = Number(value);
    if (!Number.isFinite(n)) return '';
    const cls = n > 0 ? 'up' : n < 0 ? 'down' : '';
    const arrow = n > 0 ? '▲' : n < 0 ? '▼' : '•';
    return `<span class="${cls}">${arrow} ${decFmt.format(Math.abs(n))}%</span><span>${esc(label)}</span>`;
  }

  function statusLabel(value) {
    return ESTADOS[normalizeEstado(value)]?.label || value || '—';
  }

  // ----------------------------------------------------------
  // API Y SESIÓN
  // ----------------------------------------------------------
  async function api(path, options = {}) {
    const { method = 'GET', body, headers = {}, ...rest } = options;
    const h = { ...headers };
    if (state.token) h.Authorization = `Bearer ${state.token}`;
    let payload;
    if (body !== undefined && body !== null) {
      h['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const response = await fetch(path, { method, headers: h, body: payload, ...rest });
    const text = await response.text();
    let data = null;
    if (text) {
      try { data = JSON.parse(text); } catch (_) { data = { error: text }; }
    }
    if (response.status === 401 && state.token) {
      logout(true);
      throw new Error('Tu sesión expiró. Vuelve a iniciar sesión.');
    }
    if (!response.ok) {
      const error = new Error(data?.error || `No se pudo completar la operación (${response.status})`);
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data;
  }

  function normalizeUser(data) {
    const raw = String(data?.rol || '').trim().toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    let role = null;
    if (['administrador', 'admin', 'dueno', 'propietario'].includes(raw)) role = 'dueno';
    else if (raw === 'cajero') role = 'cajero';
    else if (['cocina', 'cocinero'].includes(raw)) role = 'cocina';
    return {
      id: data?.id,
      nombre: data?.nombre || data?.correo || 'Usuario',
      correo: data?.correo || '',
      telefono: data?.telefono || '',
      rol: data?.rol || '',
      role
    };
  }

  function saveSession() {
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token: state.token, user: state.user }));
    } catch (_) { /* almacenamiento no disponible */ }
  }

  function restoreSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return false;
      const saved = JSON.parse(raw);
      if (!saved?.token || !saved?.user) return false;
      const user = normalizeUser(saved.user);
      if (!user.role) return false;
      state.token = saved.token;
      state.user = user;
      return true;
    } catch (_) {
      return false;
    }
  }

  function logout(expired = false) {
    clearTimers();
    closeModal();
    state.token = null;
    state.user = null;
    state.route = 'resumen';
    state.orders = [];
    state.products = [];
    state.promos = [];
    state.couriers = [];
    state.dashboard = null;
    state.cash = null;
    state.cashHistory = [];
    state.production = null;
    state.credit = null;
    state.reviews = null;
    state.kitchen = [];
    state.openOrder = null;
    state.loadingRoute = null;
    state.filters.orders = { q: '', estado: '', tipo: '' };
    state.filters.clients = { q: '' };
    state.filters.products = { q: '', cat: '', vis: '' };
    try { sessionStorage.removeItem(SESSION_KEY); } catch (_) {}
    renderLogin(expired ? 'Tu sesión expiró. Vuelve a iniciar sesión.' : '');
  }

  function clearTimers() {
    if (state.timer) { clearInterval(state.timer); state.timer = null; }
  }

  function allowedNav() {
    const role = state.user?.role;
    return NAV.filter((item) => item.roles.includes(role));
  }

  function defaultRoute() {
    if (state.user?.role === 'cocina') return 'cocina';
    return 'resumen';
  }

  function routeFromHash() {
    const hash = location.hash.replace(/^#\/?/, '').trim();
    return hash || defaultRoute();
  }

  // ----------------------------------------------------------
  // BOOT Y LOGIN
  // ----------------------------------------------------------
  async function init() {
    bindGlobalEvents();
    if (restoreSession()) {
      renderShell();
      navigate(routeFromHash(), { replace: !location.hash });
      checkHealth();
    } else {
      renderLogin();
    }
    state.clockTimer = setInterval(updateClock, 30000);
    updateClock();
    state.healthTimer = setInterval(checkHealth, 60000);
  }

  function updateClock() {
    const el = $('#topbar-date');
    if (!el) return;
    el.textContent = new Intl.DateTimeFormat('es-PE', {
      weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
      timeZone: LIMA
    }).format(new Date()).replace(',', ' ·');
  }

  async function checkHealth() {
    const conn = $('#connection');
    if (!conn) return;
    try {
      const r = await fetch(`${API}/health`, { cache: 'no-store' });
      const data = await r.json();
      const ok = r.ok && data?.ok;
      conn.classList.toggle('off', !ok);
      conn.innerHTML = `<i></i>${ok ? 'API en línea' : 'API sin conexión'}`;
    } catch (_) {
      conn.classList.add('off');
      conn.innerHTML = '<i></i>API sin conexión';
    }
  }

  function renderLogin(message = '') {
    clearTimers();
    document.title = 'Crocanti CRM · Acceso';
    $('#app').className = '';
    $('#app').innerHTML = `
      <div class="login">
        <section class="login-brand">
          <div class="brand-lock">
            <span class="brand-emoji">🍗</span>
            <span>Crocanti<small>CRM de operaciones</small></span>
          </div>
          <div>
            <span class="eyebrow" style="color:#f3a17f">Cocina, caja y calle en una sola vista</span>
            <h1>El pulso de<br><em>Crocanti</em>, en vivo.</h1>
            <p class="lead">Pedidos, comandas, repartidores, caja y analítica conectados al mismo backend que usan las tres apps.</p>
            <div class="login-stats">
              <div class="login-stat"><b>3</b><span>apps conectadas</span></div>
              <div class="login-stat"><b>13</b><span>migraciones SQL</span></div>
              <div class="login-stat"><b>24/7</b><span>operación</span></div>
            </div>
          </div>
          <div class="login-foot">Crocanti Chicken · Chiclayo · Operaciones</div>
        </section>
        <section class="login-panel">
          <form class="login-card" id="login-form" autocomplete="on">
            <span class="eyebrow">Acceso staff</span>
            <h2>Iniciar sesión</h2>
            <p class="hint">Usa tu cuenta de Crocanti para entrar al CRM.</p>
            <div class="field">
              <label for="login-correo">Correo</label>
              <input id="login-correo" name="correo" type="email" autocomplete="username" placeholder="tu@crocanti.com" required>
            </div>
            <div class="field login-show">
              <label for="login-clave">Contraseña</label>
              <input id="login-clave" name="clave" type="password" autocomplete="current-password" placeholder="••••••••" required>
              <button type="button" data-action="toggle-password" aria-label="Mostrar contraseña">${icon('eye', 17)}</button>
            </div>
            <button class="btn btn-primary" type="submit">${icon('arrow', 16)} Entrar al CRM</button>
            <div class="login-error" id="login-error">${esc(message)}</div>
            <div class="login-note"><b>Roles del CRM:</b> dueño, cajero y cocina. Los clientes y repartidores usan sus aplicaciones móviles.</div>
          </form>
        </section>
      </div>`;
  }

  async function handleLogin(form) {
    const errorEl = $('#login-error');
    const button = form.querySelector('button[type="submit"]');
    const fd = new FormData(form);
    const correo = String(fd.get('correo') || '').trim();
    const clave = String(fd.get('clave') || '');
    if (!correo || !clave) {
      if (errorEl) errorEl.textContent = 'Escribe tu correo y contraseña.';
      return;
    }
    if (errorEl) errorEl.textContent = '';
    const original = button.innerHTML;
    button.disabled = true;
    button.innerHTML = `${icon('refresh', 16)} Validando…`;
    try {
      const data = await api(`${API}/auth/login`, { method: 'POST', body: { correo, clave } });
      const user = normalizeUser(data);
      if (!user.role) {
        if (errorEl) errorEl.textContent = 'Esta cuenta no tiene acceso al CRM. Usa la app CLIENTE o REPARTIDOR.';
        return;
      }
      state.token = data.token;
      state.user = user;
      state.date = todayISO();
      state.cashDate = todayISO();
      state.productionDate = todayISO();
      saveSession();
      toast(`Bienvenido, ${user.nombre.split(' ')[0]}.`);
      renderShell();
      navigate(defaultRoute(), { replace: true });
      checkHealth();
    } catch (error) {
      if (errorEl) errorEl.textContent = error.message;
    } finally {
      button.disabled = false;
      button.innerHTML = original;
    }
  }

  // ----------------------------------------------------------
  // SHELL
  // ----------------------------------------------------------
  function renderShell() {
    const nav = allowedNav();
    const groups = [...new Set(nav.map((n) => n.group))];
    const navHtml = groups.map((group) => `
      <div class="nav-group">${esc(group)}</div>
      ${nav.filter((item) => item.group === group).map((item) => `
        <button class="nav-item" type="button" data-nav="${item.id}">
          ${icon(item.icon)}
          <span>${esc(item.label)}</span>
          ${item.badge ? `<span class="badge-count" data-badge="${item.badge}" hidden>0</span>` : ''}
        </button>`).join('')}
    `).join('');

    $('#app').className = '';
    $('#app').innerHTML = `
      <div class="shell">
        <aside class="sidebar" id="sidebar">
          <div class="brand">
            <span class="brand-emoji">🍗</span>
            <div><strong>Crocanti</strong><small>CRM · operaciones</small></div>
          </div>
          <div class="store-pill"><i></i> Chiclayo · 3 tiendas</div>
          <nav class="side-nav" aria-label="Secciones del CRM">
            ${navHtml}
            <div class="nav-sep"></div>
            <button class="nav-item" type="button" data-action="logout">${icon('logout')}<span>Cerrar sesión</span></button>
          </nav>
          <div class="side-foot">
            <div class="user-mini">
              <span class="avatar ${avatarTone(state.user.nombre)}">${esc(initials(state.user.nombre))}</span>
              <div style="min-width:0"><b>${esc(state.user.nombre)}</b><small>${esc(ROLE_LABEL[state.user.role] || state.user.rol)}</small></div>
            </div>
          </div>
        </aside>
        <div class="scrim" data-action="close-sidebar"></div>
        <div class="main">
          <header class="topbar">
            <div class="topbar-left">
              <button class="menu-btn" type="button" data-action="toggle-sidebar" aria-label="Abrir menú">${icon('menu', 19)}</button>
              <div style="min-width:0">
                <h1 id="topbar-title">Resumen operativo</h1>
                <div class="sub" id="topbar-sub">Ventas, pedidos y pulso del día</div>
              </div>
            </div>
            <div class="topbar-right">
              <span class="conn" id="connection"><i></i>API en línea</span>
              <span class="clock">${icon('clock', 14)}<span id="topbar-date"></span></span>
              <button class="icon-btn" type="button" data-action="refresh-route" title="Actualizar datos" aria-label="Actualizar datos">${icon('refresh', 15)}</button>
              <div class="user-chip">
                <span class="avatar sm ${avatarTone(state.user.nombre)}">${esc(initials(state.user.nombre))}</span>
                <div><b>${esc(state.user.nombre)}</b><small>${esc(ROLE_LABEL[state.user.role] || state.user.rol)}</small></div>
              </div>
            </div>
          </header>
          <main class="view" id="view"></main>
        </div>
      </div>`;
    updateClock();
    bindShellEvents();
  }

  function bindShellEvents() {
    // La navegación y las acciones se resuelven por delegación global.
  }

  function closeSidebar() {
    $('#sidebar')?.classList.remove('open');
  }

  function updateNav() {
    $$('.nav-item[data-nav]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.nav === state.route);
    });
    const [title, sub] = ROUTE_META[state.route] || ['Crocanti CRM', ''];
    const titleEl = $('#topbar-title');
    const subEl = $('#topbar-sub');
    if (titleEl) titleEl.textContent = title;
    if (subEl) subEl.textContent = sub;
  }

  function navigate(route, options = {}) {
    const allowed = allowedNav().map((n) => n.id);
    const target = allowed.includes(route) ? route : defaultRoute();
    const view = $('#view');
    if (!view) return;
    if (!options.force && state.route === target && (view.dataset.route === target || state.loadingRoute === target)) {
      if (options.replace === false) history.replaceState(null, '', `#/${target}`);
      return;
    }
    state.route = target;
    if (options.replace) history.replaceState(null, '', `#/${target}`);
    else if (location.hash !== `#/${target}`) location.hash = `#/${target}`;
    updateNav();
    closeSidebar();
    clearTimers();
    view.dataset.route = '';
    loadRoute(target);
  }

  async function loadRoute(route) {
    const view = $('#view');
    if (!view) return;
    state.loadingRoute = route;
    view.innerHTML = pageSkeleton();
    const loaders = {
      resumen: loadDashboard,
      pedidos: loadOrders,
      cocina: loadKitchen,
      clientes: loadClients,
      productos: loadProducts,
      promociones: loadPromotions,
      repartidores: loadCouriers,
      caja: loadCash,
      produccion: loadProduction,
      credito: loadCredit,
      resenas: loadReviews
    };
    try {
      await loaders[route]?.();
      if (state.route === route) view.dataset.route = route;
    } catch (error) {
      if (error.status === 401) return;
      if (state.route === route) renderRouteError(error);
    } finally {
      if (state.loadingRoute === route) state.loadingRoute = null;
    }
  }

  function pageSkeleton() {
    return `
      <div class="skel-grid">
        <div class="skeleton skel-kpi"></div><div class="skeleton skel-kpi"></div>
        <div class="skeleton skel-kpi"></div><div class="skeleton skel-kpi"></div>
        <div class="skeleton skel-card"></div>
      </div>`;
  }

  function renderRouteError(error) {
    const view = $('#view');
    if (!view) return;
    view.dataset.route = '';
    view.innerHTML = `
      <div class="card">
        <div class="empty">
          <div class="empty-icon">${icon('alert', 22)}</div>
          <b>No se pudo cargar esta sección</b>
          <p>${esc(error.message || 'Revisa la conexión con la API e inténtalo otra vez.')}</p>
          <div style="display:flex;gap:8px;margin-top:14px">
            <button class="btn btn-ghost btn-sm" data-action="retry">${icon('refresh', 14)} Reintentar</button>
            <button class="btn btn-soft btn-sm" data-action="logout">Cerrar sesión</button>
          </div>
        </div>
      </div>`;
  }

  // ----------------------------------------------------------
  // COMPONENTES COMUNES
  // ----------------------------------------------------------
  function toolbar({ left = '', right = '', note = '' } = {}) {
    return `<div class="toolbar"><div class="filters">${left}</div><div class="page-actions">${right}</div></div>${note ? `<div class="toolbar-note" style="margin:-4px 0 12px">${note}</div>` : ''}`;
  }

  function kpi({ label, value, foot = '', iconName = 'spark', tone = '' }) {
    return `<article class="kpi ${tone}">
      <div class="kpi-top"><span class="kpi-label">${esc(label)}</span><span class="kpi-icon">${icon(iconName, 16)}</span></div>
      <strong>${value}</strong>
      ${foot ? `<div class="kpi-foot">${foot}</div>` : ''}
    </article>`;
  }

  function emptyState(title, text, iconName = 'spark') {
    return `<div class="empty"><div class="empty-icon">${icon(iconName, 22)}</div><b>${esc(title)}</b><p>${esc(text)}</p></div>`;
  }

  function card(title, body, { subtitle = '', actions = '', className = '', tight = false } = {}) {
    return `<section class="card ${className}">
      ${title ? `<div class="card-head"><div><h3>${esc(title)}</h3>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}</div><div class="page-actions">${actions}</div></div>` : ''}
      <div class="card-body ${tight ? 'tight' : ''}">${body}</div>
    </section>`;
  }

  function donut(items, centerLabel = 'total') {
    const list = (items || []).map((item) => ({
      label: item.label,
      value: Number(item.value) || 0,
      color: item.color || '#e85d26'
    })).filter((item) => item.value > 0);
    const total = list.reduce((sum, item) => sum + item.value, 0);
    if (!total) {
      return `<div class="donut-wrap">${emptyState('Sin datos', 'Aún no hay pedidos para graficar.', 'receipt')}</div>`;
    }
    let accumulated = 0;
    const stops = list.map((item) => {
      const start = (accumulated / total) * 100;
      accumulated += item.value;
      const end = (accumulated / total) * 100;
      return `${item.color} ${start}% ${end}%`;
    }).join(', ');
    return `<div class="donut-wrap">
      <div class="donut" style="background:conic-gradient(${stops})"><div class="donut-center"><strong>${int(total)}</strong><span>${esc(centerLabel)}</span></div></div>
      <div class="legend">${list.map((item) => `<div class="legend-row"><span class="left"><i style="background:${item.color}"></i>${esc(item.label)}</span><b>${int(item.value)}</b></div>`).join('')}</div>
    </div>`;
  }

  function barList(items, { valueKey = 'unidades', labelKey = 'nombre', format = int, color = 'var(--coral)' } = {}) {
    if (!items?.length) return emptyState('Sin datos', 'No hay registros para este periodo.', 'spark');
    const max = Math.max(...items.map((item) => Number(item[valueKey]) || 0), 1);
    return `<div class="bar-list">${items.map((item) => {
      const value = Number(item[valueKey]) || 0;
      const width = Math.max(2, (value / max) * 100);
      return `<div class="bar-row"><span class="bar-label" title="${esc(item[labelKey])}">${esc(item[labelKey] || '—')}</span><div class="bar-track"><div class="bar-fill" style="width:${width}%;background:${color}"></div></div><span class="bar-value">${format(value)}</span></div>`;
    }).join('')}</div>`;
  }

  function lineChart(points) {
    const data = (points || []).map((p) => ({
      label: fmtShortDate(p.fecha),
      value: Number(p.total) || 0,
      raw: p.fecha
    }));
    if (!data.some((p) => p.value > 0)) {
      return `<div class="chart-empty">Sin ventas registradas en los últimos 7 días.</div>`;
    }
    const W = 700, H = 232, L = 42, R = 16, T = 18, B = 30;
    const max = Math.max(...data.map((p) => p.value));
    const top = max * 1.15 || 1;
    const innerW = W - L - R;
    const innerH = H - T - B;
    const xAt = (i) => L + (data.length === 1 ? innerW / 2 : (i * innerW) / (data.length - 1));
    const yAt = (v) => T + innerH - (v / top) * innerH;
    const coords = data.map((p, i) => [xAt(i), yAt(p.value)]);
    const path = coords.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
    const area = `${path} L${coords[coords.length - 1][0].toFixed(1)} ${H - B} L${coords[0][0].toFixed(1)} ${H - B} Z`;
    const grid = [0, 1, 2, 3].map((i) => {
      const y = T + (innerH * i) / 3;
      const val = top * (1 - i / 3);
      return `<line class="grid-line" x1="${L}" y1="${y}" x2="${W - R}" y2="${y}"/><text class="axis-label" x="${L - 8}" y="${y + 3}" text-anchor="end">${int(val)}</text>`;
    }).join('');
    const dots = data.map((p, i) => `<circle class="dot" cx="${xAt(i)}" cy="${yAt(p.value)}" r="3.2"><title>${esc(p.label)}: ${money(p.value)}</title></circle>`).join('');
    const labels = data.map((p, i) => `<text class="axis-label" x="${xAt(i)}" y="${H - 8}" text-anchor="middle">${esc(p.label)}</text>`).join('');
    return `<div class="chart-wrap"><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Ventas de los últimos siete días">
      <defs><linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#e85d26" stop-opacity=".22"/><stop offset="100%" stop-color="#e85d26" stop-opacity="0"/></linearGradient></defs>
      ${grid}<path class="area" d="${area}"/><path class="line" d="${path}"/>${dots}${labels}
    </svg></div>`;
  }

  function dateInput(id, value) {
    return `<input class="date-input" type="date" id="${id}" value="${esc(value)}" max="${todayISO()}" aria-label="Fecha">`;
  }

  function ordersTable(orders, { compact = false } = {}) {
    if (!orders?.length) {
      return emptyState('No hay pedidos', 'Prueba con otro filtro o espera a que entre un pedido.', 'receipt');
    }
    return `<div class="table-wrap"><table class="data">
      <thead><tr>
        <th>Pedido</th><th>Cliente</th><th>Entrega</th><th>Pago</th><th class="num">Total</th><th>Estado</th>${compact ? '' : '<th>Repartidor</th>'}<th></th>
      </tr></thead>
      <tbody>${orders.map((o) => `
        <tr class="clickable" data-action="open-order" data-id="${Number(o.id)}">
          <td><span class="order-code">#${esc(o.numeroOrden || o.id)}</span><span class="cell-sub">${esc(fmtTime(orderDate(o)))}</span></td>
          <td><div class="customer"><span class="avatar sm ${avatarTone(o.clienteNombre)}">${esc(initials(o.clienteNombre))}</span><div><div class="name">${esc(o.clienteNombre || 'Cliente')}</div><div class="email">${esc(o.clienteCorreo || '')}</div></div></div></td>
          <td>${entregaBadge(o)}</td>
          <td>${pagoBadge(o)}</td>
          <td class="num">${money(o.total)}</td>
          <td>${estadoBadge(o.estado)}</td>
          ${compact ? '' : `<td class="muted">${esc(o.repartidorNombre || '—')}</td>`}
          <td><div class="row-actions"><button class="icon-btn" type="button" data-action="open-order" data-id="${Number(o.id)}" title="Ver detalle" aria-label="Ver pedido ${esc(o.numeroOrden || o.id)}">${icon('chevron', 15)}</button></div></td>
        </tr>`).join('')}
      </tbody>
    </table></div>`;
  }

  function productTable(products) {
    if (!products?.length) return emptyState('Sin productos', 'No hay productos que coincidan con el filtro.', 'box');
    const canEdit = state.user.role === 'dueno';
    return `<div class="table-wrap"><table class="data">
      <thead><tr><th>Producto</th><th>Categoría</th><th class="num">Precio</th><th>Promo</th><th>Estado</th><th></th></tr></thead>
      <tbody>${products.map((p) => `
        <tr>
          <td><div class="product-cell"><span class="product-thumb">${esc(p.imagenEmoji || '🍗')}</span><div><b>${esc(p.nombre)}</b><small>${esc(p.descripcion || 'Sin descripción')}</small></div></div></td>
          <td><span class="category-chip">${esc(p.categoria || '—')}</span></td>
          <td class="num"><span class="price">${money(p.precio)}</span></td>
          <td>${p.enPromocion ? '<span class="badge coral plain">En promo</span>' : '<span class="muted">—</span>'}</td>
          <td>${canEdit ? `<button class="switch ${p.disponible ? 'on' : ''}" type="button" data-action="toggle-product" data-id="${Number(p.id)}" aria-label="${p.disponible ? 'Ocultar' : 'Mostrar'} ${esc(p.nombre)}" aria-pressed="${p.disponible}"></button>` : `<span class="badge ${p.disponible ? 'green' : 'muted'}">${p.disponible ? 'Disponible' : 'Oculto'}</span>`}</td>
          <td><div class="row-actions">${canEdit ? `<button class="icon-btn" type="button" data-action="edit-product" data-id="${Number(p.id)}" title="Editar">${icon('edit', 15)}</button><button class="icon-btn danger" type="button" data-action="delete-product" data-id="${Number(p.id)}" title="Eliminar">${icon('trash', 15)}</button>` : ''}</div></td>
        </tr>`).join('')}
      </tbody>
    </table></div>`;
  }

  // ----------------------------------------------------------
  // DASHBOARD
  // ----------------------------------------------------------
  async function loadDashboard() {
    const date = state.date;
    if (state.user.role === 'dueno') {
      const [dashboard, orders, production] = await Promise.all([
        api(`${API}/analitica/tablero?fecha=${encodeURIComponent(date)}`),
        api(`${API}/pedidos`),
        api(`${API}/produccion/sugerida?fecha=${encodeURIComponent(date)}`).catch(() => null)
      ]);
      state.dashboard = dashboard;
      state.orders = orders;
      state.production = production;
      updateBadges();
      renderDashboardOwner(dashboard, orders, production);
    } else {
      const [cash, orders] = await Promise.all([
        api(`${API}/caja/cierre?fecha=${encodeURIComponent(date)}`),
        api(`${API}/pedidos`)
      ]);
      state.cash = cash;
      state.orders = orders;
      updateBadges();
      renderDashboardCash(cash, orders);
    }
  }

  function dashboardToolbar(extra = '') {
    return toolbar({
      left: `${dateInput('dashboard-date', state.date)}${extra}`,
      right: `<button class="btn btn-ghost btn-sm" type="button" data-action="refresh-route">${icon('refresh', 14)} Actualizar</button>`
    });
  }

  function bindDashboardDate() {
    $('#dashboard-date')?.addEventListener('change', (event) => {
      if (!event.target.value) return;
      state.date = event.target.value;
      loadDashboard().catch(renderRouteError);
    });
  }

  function renderDashboardOwner(d, orders, production) {
    const view = $('#view');
    const hoy = d.hoy || d;
    const comp = d.comparacion || {};
    const top = d.topProductos || [];
    const estados = (d.pedidosPorEstado || []).map((item) => ({
      label: statusLabel(item.estado),
      value: Number(item.cantidad) || 0,
      color: ESTADOS[normalizeEstado(item.estado)]?.color || '#86766b'
    }));
    const latest = [...(orders || [])].sort((a, b) => Number(b.id) - Number(a.id)).slice(0, 6);
    const franjas = d.ventasPorFranja || [];
    const nextFranjas = production?.franjas?.slice(0, 3) || [];
    view.innerHTML = `
      ${dashboardToolbar()}
      <div class="kpis">
        ${kpi({ label: 'Ventas del día', value: money(hoy.ventas), foot: trend(comp.variacionVentasPct), iconName: 'wallet', tone: '' })}
        ${kpi({ label: 'Pedidos', value: int(hoy.pedidos), foot: trend(comp.variacionPedidosPct), iconName: 'receipt', tone: 'blue' })}
        ${kpi({ label: 'Ticket promedio', value: money(hoy.ticketPromedio), foot: trend(comp.variacionTicketPct), iconName: 'card', tone: 'amber' })}
        ${kpi({ label: 'Pagos digitales', value: pct(hoy.pagosDigitalesPct), foot: `<b>${money(hoy.totalQr)}</b><span>QR · ${money(hoy.totalEfectivo)} efectivo</span>`, iconName: 'spark', tone: 'green' })}
      </div>
      <div class="kpis">
        ${kpi({ label: 'Tiempo medio de entrega', value: humanMinutes(hoy.tiempoMedioEntregaMin), foot: '<span>pedidos entregados</span>', iconName: 'clock', tone: 'blue' })}
        ${kpi({ label: 'Merma de pollo', value: `${int(hoy.mermaUnidades)} u.`, foot: '<span>producción del día</span>', iconName: 'flame', tone: 'amber' })}
        ${kpi({ label: 'Calificación', value: `${decFmt.format(d.calificacionPromedio || 0)} / 5`, foot: `<span>${int(d.calificacionesCount)} reseña(s)</span>`, iconName: 'star', tone: 'green' })}
        ${kpi({ label: 'Pronóstico de ventas', value: money(d.pronostico?.ventas), foot: trend(d.pronostico?.variacionVentasPct, 'vs. hoy'), iconName: 'spark', tone: '' })}
      </div>
      <div class="dash-grid">
        <section class="card">
          <div class="card-head"><div><h3>Ventas de los últimos 7 días</h3><p>Pedidos entregados por día</p></div><span class="badge green plain">${money(d.ventasPorDia?.reduce((sum, p) => sum + Number(p.total || 0), 0) || 0)}</span></div>
          <div class="card-body">${lineChart(d.ventasPorDia)}</div>
        </section>
        <section class="card">
          <div class="card-head"><div><h3>Pedidos por estado</h3><p>Distribución histórica</p></div></div>
          <div class="card-body">${donut(estados, 'pedidos')}</div>
        </section>
      </div>
      <div class="dash-grid three">
        <section class="card"><div class="card-head"><div><h3>Top productos</h3><p>Unidades vendidas hoy</p></div></div><div class="card-body">${barList(top, { valueKey: 'unidades', labelKey: 'nombre' })}</div></section>
        <section class="card"><div class="card-head"><div><h3>Ventas por franja</h3><p>Distribución horaria</p></div></div><div class="card-body">${barList(franjas, { valueKey: 'ventas', labelKey: 'label', format: money, color: 'var(--amber)' })}</div></section>
        <section class="card"><div class="card-head"><div><h3>Producción sugerida</h3><p>ML-01 · próximas franjas</p></div><a class="btn btn-soft btn-sm" href="#/produccion">${icon('arrow', 13)} Ver</a></div><div class="card-body">${nextFranjas.length ? nextFranjas.map((f) => `<div class="money-row"><span>${esc(f.label)}</span><b>${int(f.esperado)} pollos</b></div>`).join('') : emptyState('Sin pronóstico', 'No hay franjas disponibles.', 'flame')}</div></section>
      </div>
      <div class="split wide">
        <section class="card">
          <div class="card-head"><div><h3>Últimos pedidos</h3><p>Actividad reciente de la tienda</p></div><a class="btn btn-ghost btn-sm" href="#/pedidos">Ver todos ${icon('arrow', 13)}</a></div>
          <div class="card-body tight">${ordersTable(latest, { compact: true })}</div>
        </section>
        <section class="card">
          <div class="card-head"><div><h3>Resumen del día</h3><p>Cómo se está moviendo la caja</p></div></div>
          <div class="card-body">
            <div class="money-row"><span>Ventas entregadas</span><b>${money(hoy.ventas)}</b></div>
            <div class="money-row"><span>Pagos QR</span><b>${money(hoy.totalQr)}</b></div>
            <div class="money-row"><span>Pagos en efectivo</span><b>${money(hoy.totalEfectivo)}</b></div>
            <div class="money-row"><span>Pedidos del día</span><b>${int(hoy.pedidos)}</b></div>
            <div class="money-row"><span>Ticket promedio</span><b>${money(hoy.ticketPromedio)}</b></div>
            <div class="alert ${hoy.pagosDigitalesPct >= 50 ? 'ok' : 'amber'}" style="margin-top:14px">${icon('spark', 17)}<div><strong>${hoy.pagosDigitalesPct >= 50 ? 'Pagos digitales al mando' : 'Ojo con la caja'}</strong>${pct(hoy.pagosDigitalesPct)} de los pagos del día son QR.</div></div>
          </div>
        </section>
      </div>`;
    bindDashboardDate();
  }

  function renderDashboardCash(cash, orders) {
    const latest = [...(orders || [])].sort((a, b) => Number(b.id) - Number(a.id)).slice(0, 8);
    $('#view').innerHTML = `
      ${dashboardToolbar()}
      <div class="kpis">
        ${kpi({ label: 'Ventas del día', value: money(cash.totalVentas), foot: `${int(cash.pedidos)} pedidos`, iconName: 'wallet' })}
        ${kpi({ label: 'Cobrado / entregado', value: money(cash.totalEntregado), foot: 'pedidos entregados', iconName: 'checkcircle', tone: 'green' })}
        ${kpi({ label: 'QR', value: money(cash.totalQr), foot: 'recojo + contraentrega', iconName: 'spark', tone: 'blue' })}
        ${kpi({ label: 'Efectivo', value: money(cash.totalEfectivo), foot: 'cobro contra entrega', iconName: 'card', tone: 'amber' })}
      </div>
      <div class="split wide">
        <section class="card">
          <div class="card-head"><div><h3>Últimos pedidos</h3><p>Para gestionar cobros y asignaciones</p></div><a class="btn btn-soft btn-sm" href="#/pedidos">Abrir pedidos ${icon('arrow', 13)}</a></div>
          <div class="card-body tight">${ordersTable(latest, { compact: true })}</div>
        </section>
        <section class="card">
          <div class="card-head"><div><h3>Cierre de caja</h3><p>${esc(fmtDate(cash.fecha))}</p></div><a class="btn btn-soft btn-sm" href="#/caja">Ir a caja ${icon('arrow', 13)}</a></div>
          <div class="card-body">
            <div class="money-row"><span>Abonos confirmados</span><b>${money(cash.totalAbonos)}</b></div>
            <div class="money-row"><span>Diferencia QR</span><b>${money(cash.diferencia)}</b></div>
            <div class="money-row"><span>Pedidos QR sin abono</span><b>${int(cash.cantidadDiferencias || 0)}</b></div>
            <div class="alert ${cash.requiereJustificacion ? '' : 'ok'}" style="margin-top:14px">${icon(cash.requiereJustificacion ? 'alert' : 'checkcircle', 17)}<div><strong>${cash.requiereJustificacion ? 'Hay diferencias por conciliar' : 'Caja conciliada'}</strong>${cash.requiereJustificacion ? 'Revisa los abonos antes de cerrar.' : 'Los abonos del banco coinciden con los pedidos QR.'}</div></div>
            <button class="btn btn-primary" type="button" data-action="close-cash" style="width:100%;margin-top:14px">${icon('wallet', 15)} Cerrar caja</button>
          </div>
        </section>
      </div>`;
    bindDashboardDate();
  }

  function updateBadges() {
    const active = (state.orders || []).filter((o) => ['PENDIENTE', 'RECIBIDO', 'EN_COCINA', 'LISTO'].includes(normalizeEstado(o.estado))).length;
    const kitchen = (state.orders || []).filter((o) => ['PENDIENTE', 'RECIBIDO', 'EN_COCINA'].includes(normalizeEstado(o.estado))).length;
    setBadge('pedidos', active);
    setBadge('cocina', kitchen);
  }

  function setBadge(name, value) {
    const el = $(`[data-badge="${name}"]`);
    if (!el) return;
    el.textContent = String(value);
    el.hidden = !value;
  }

  // ----------------------------------------------------------
  // PEDIDOS
  // ----------------------------------------------------------
  async function loadOrders() {
    const canSeeCouriers = ['dueno', 'cajero'].includes(state.user.role);
    const [orders, couriers] = await Promise.all([
      api(`${API}/pedidos`),
      canSeeCouriers ? api(`${API}/repartidores`).catch(() => []) : Promise.resolve([])
    ]);
    state.orders = orders;
    state.couriers = couriers;
    updateBadges();
    renderOrders();
  }

  function renderOrders() {
    const f = state.filters.orders;
    $('#view').innerHTML = `
      ${toolbar({
        left: `<div class="search">${icon('search', 15)}<input id="orders-search" type="search" placeholder="Buscar orden, cliente o teléfono…" value="${esc(f.q)}"></div>
          <select class="filter-select" id="orders-estado"><option value="">Todos los estados</option>${Object.keys(ESTADOS).map((key) => `<option value="${key}" ${f.estado === key ? 'selected' : ''}>${esc(ESTADOS[key].label)}</option>`).join('')}</select>
          <select class="filter-select" id="orders-tipo"><option value="">Delivery y recojo</option><option value="DELIVERY" ${f.tipo === 'DELIVERY' ? 'selected' : ''}>Delivery</option><option value="RECOJO" ${f.tipo === 'RECOJO' ? 'selected' : ''}>Recojo</option></select>`,
        right: `<button class="btn btn-ghost btn-sm" type="button" data-action="export-orders">${icon('download', 14)} CSV</button><button class="btn btn-ghost btn-sm" type="button" data-action="refresh-route">${icon('refresh', 14)} Actualizar</button>`
      })}
      <div class="card">
        <div class="card-head"><div><h3>Cola de pedidos</h3><p id="orders-count">${state.orders.length} pedidos</p></div><span class="badge coral plain">${state.orders.filter((o) => ['PENDIENTE', 'RECIBIDO', 'EN_COCINA', 'LISTO'].includes(normalizeEstado(o.estado))).length} activos</span></div>
        <div id="orders-table">${filteredOrdersTable()}</div>
      </div>`;
    $('#orders-search')?.addEventListener('input', (event) => {
      f.q = event.target.value;
      refreshOrdersTable();
    });
    $('#orders-estado')?.addEventListener('change', (event) => {
      f.estado = event.target.value;
      refreshOrdersTable();
    });
    $('#orders-tipo')?.addEventListener('change', (event) => {
      f.tipo = event.target.value;
      refreshOrdersTable();
    });
  }

  function filteredOrders() {
    const f = state.filters.orders;
    const q = f.q.trim().toLowerCase();
    return [...state.orders]
      .sort((a, b) => Number(b.id) - Number(a.id))
      .filter((order) => {
        if (f.estado && normalizeEstado(order.estado) !== f.estado) return false;
        if (f.tipo && String(order.tipoEntrega || '').toUpperCase() !== f.tipo) return false;
        if (!q) return true;
        return [
          order.numeroOrden, order.clienteNombre, order.clienteCorreo,
          order.telefonoEntrega, order.repartidorNombre, order.codigoOperacion
        ].some((value) => String(value || '').toLowerCase().includes(q));
      });
  }

  function filteredOrdersTable() {
    const orders = filteredOrders();
    const count = $('#orders-count');
    if (count) count.textContent = `${orders.length} pedido${orders.length === 1 ? '' : 's'}`;
    return ordersTable(orders);
  }

  function refreshOrdersTable() {
    const container = $('#orders-table');
    if (container) container.innerHTML = filteredOrdersTable();
  }

  async function openOrder(id) {
    let order = state.orders.find((item) => Number(item.id) === Number(id));
    if (!order) {
      order = await api(`${API}/pedidos/${Number(id)}`);
      state.orders = [...state.orders.filter((item) => Number(item.id) !== Number(id)), order];
    }
    if (['dueno', 'cajero'].includes(state.user.role) && !state.couriers.length) {
      try { state.couriers = await api(`${API}/repartidores`); } catch (_) { state.couriers = []; }
    }
    state.openOrder = order;
    openModal({
      title: `Pedido #${order.numeroOrden || order.id}`,
      subtitle: `${estadoBadge(order.estado)} ${order.repartidorNombre ? `· ${esc(order.repartidorNombre)}` : ''}`,
      drawer: true,
      body: orderDetail(order),
      footer: `<button class="btn btn-ghost" type="button" data-action="close-modal">Cerrar</button>`
    });
    loadOrderTimeline(order.id);
  }

  function orderDetail(order) {
    const delivery = String(order.tipoEntrega || '').toUpperCase() === 'DELIVERY';
    const detalles = order.detalles || [];
    const subtotal = detalles.reduce((sum, item) => sum + Number(item.subtotal || 0), 0);
    const costo = Number(order.costoDelivery || 0);
    return `
      <div class="detail-hero">
        <div><div class="code">#${esc(order.numeroOrden || order.id)}</div><div class="meta">${esc(fmtDateTime(orderDate(order)))} · ${esc(order.tiendaNombre || order.tienda || 'Tienda')}</div></div>
        <div style="text-align:right"><div style="font:750 1.25rem var(--mono)">${money(order.total)}</div><div class="meta">${pagoBadge(order)}</div></div>
      </div>
      <div class="detail-grid">
        <div class="detail-item"><small>Cliente</small><b>${esc(order.clienteNombre || 'Cliente')}</b><span class="detail-sub">${esc(order.clienteCorreo || '—')}</span></div>
        <div class="detail-item"><small>Teléfono</small><b>${esc(order.telefonoEntrega || '—')}</b></div>
        <div class="detail-item"><small>Entrega</small><b>${delivery ? 'Delivery' : 'Recojo en tienda'}</b><span class="detail-sub">${delivery ? esc(order.direccionEntrega || 'Sin dirección') : 'El cliente recoge en tienda'}</span></div>
        <div class="detail-item"><small>Repartidor</small><b>${esc(order.repartidorNombre || 'Sin asignar')}</b><span class="detail-sub">${esc(order.repartidorCorreo || '')}</span></div>
        <div class="detail-item"><small>Pago</small><b>${esc(order.tipoPago || '—')}</b><span class="detail-sub">${order.pagoBancoConfirmado ? 'Abono confirmado por el banco' : order.pagoEstado ? `Estado: ${esc(order.pagoEstado)}` : 'Sin confirmación bancaria'}</span></div>
        <div class="detail-item"><small>Referencia QR</small><b>${esc(order.pagoReferencia || order.codigoOperacion || '—')}</b></div>
      </div>
      <div class="card" style="box-shadow:none;margin-bottom:16px"><div class="card-head"><div><h3>Productos</h3><p>${detalles.reduce((sum, item) => sum + Number(item.cantidad || 0), 0)} unidades</p></div></div><div class="card-body">
        ${detalles.length ? `<table class="item-lines">${detalles.map((item) => `<tr><td>${int(item.cantidad)}x</td><td><span class="name">${esc(item.nombreProducto || 'Producto')}</span><span class="unit">${money(item.precioUnitario)} c/u</span></td><td>${money(item.subtotal)}</td></tr>`).join('')}</table>` : '<p class="note">Sin detalle de productos.</p>'}
        <div class="totals">
          <div class="row"><span>Subtotal</span><b>${money(subtotal || Number(order.total) - costo)}</b></div>
          <div class="row"><span>Delivery</span><b>${money(costo)}</b></div>
          <div class="row grand"><span>Total</span><b>${money(order.total)}</b></div>
        </div>
      </div></div>
      <div style="margin-bottom:16px">${orderActions(order)}</div>
      <div class="card" style="box-shadow:none"><div class="card-head"><div><h3>Historial del pedido</h3><p>Eventos registrados en la API</p></div></div><div class="card-body" id="order-timeline"><p class="note">Cargando historial…</p></div></div>`;
  }

  function orderActions(order) {
    const estado = normalizeEstado(order.estado);
    const role = state.user.role;
    const delivery = String(order.tipoEntrega || '').toUpperCase() === 'DELIVERY';
    const isCocina = role === 'cocina';
    const isDueno = role === 'dueno';
    const isCajero = role === 'cajero';
    const actions = [];

    if (isCocina) {
      if (['PENDIENTE', 'RECIBIDO'].includes(estado)) actions.push({ estado: 'EN_COCINA', label: 'A cocina', icon: 'flame', cls: 'btn-primary' });
      if (estado === 'EN_COCINA') actions.push({ estado: 'LISTO', label: 'Marcar listo', icon: 'check', cls: 'btn-green' });
    }

    if (isDueno) {
      if (['PENDIENTE', 'RECIBIDO'].includes(estado)) actions.push({ estado: 'EN_COCINA', label: 'A cocina', icon: 'flame', cls: 'btn-primary' });
      if (estado === 'EN_COCINA') actions.push({ estado: 'LISTO', label: 'Marcar listo', icon: 'check', cls: 'btn-green' });
      if (estado === 'LISTO' && !delivery) actions.push({ estado: 'ENTREGADO', label: 'Marcar entregado', icon: 'checkcircle', cls: 'btn-primary' });
      if (estado === 'LISTO' && delivery && order.repartidorId) actions.push({ estado: 'EN_CAMINO', label: 'En camino', icon: 'truck', cls: 'btn-primary' });
      if (estado === 'EN_CAMINO') actions.push({ estado: 'ENTREGADO', label: 'Marcar entregado', icon: 'checkcircle', cls: 'btn-primary' });
      if (estado === 'ENTREGADO' && (order.pagoBancoConfirmado || String(order.tipoPago || '').toUpperCase().includes('EFECTIVO'))) {
        actions.push({ estado: 'ENTREGADO_PAGADO', label: 'Marcar pagado', icon: 'wallet', cls: 'btn-green' });
      }
      if (estado === 'LISTO' && !delivery && (order.pagoBancoConfirmado || String(order.tipoPago || '').toUpperCase().includes('EFECTIVO'))) {
        actions.push({ estado: 'ENTREGADO_PAGADO', label: 'Entregado y pagado', icon: 'checkcircle', cls: 'btn-green' });
      }
    }

    if (isCajero) {
      // El backend bloquea al cajero en el cambio de estado; se le informa.
    }

    const canAssign = (isDueno || isCajero) && delivery && estado === 'LISTO' && !order.repartidorId;
    const assign = canAssign ? assignBox(order) : '';
    const cajeroNote = isCajero
      ? `<div class="note" style="margin-bottom:10px">${icon('alert', 13)} El cajero puede asignar repartidores y cobrar; el cambio de estado lo realiza cocina o el dueño.</div>`
      : '';
    const paidWarning = estado !== 'ENTREGADO_PAGADO' && String(order.tipoPago || '').toUpperCase().includes('QR') && !order.pagoBancoConfirmado
      ? `<div class="alert amber">${icon('alert', 17)}<div><strong>QR sin confirmar</strong>El pedido no puede marcarse como pagado hasta que el banco confirme el abono.</div></div>` : '';

    if (!actions.length && !assign && !cajeroNote) {
      return `<div class="drawer-note">No hay acciones pendientes para tu rol en este pedido.</div>`;
    }

    return `<div class="card" style="box-shadow:none"><div class="card-head"><div><h3>Acciones</h3><p>El estado se valida en el servidor; no se puede retroceder.</p></div></div><div class="card-body"><div class="action-stack">
      ${cajeroNote}
      ${actions.map((action) => action.disabled
        ? `<button class="btn ${action.cls}" type="button" disabled>${icon(action.icon, 15)} ${esc(action.label)}</button>`
        : `<button class="btn ${action.cls}" type="button" data-action="advance-order" data-id="${Number(order.id)}" data-estado="${action.estado}">${icon(action.icon, 15)} ${esc(action.label)}</button>`).join('')}
      ${assign}
      ${paidWarning}
    </div></div></div>`;
  }

  function assignBox(order) {
    const couriers = (state.couriers || []).filter((c) => c.turnoActivo && c.disponible && Number(c.pedidosActivos || 0) < 3);
    if (!couriers.length) {
      return `<div class="assign-box"><span class="title">Asignar repartidor</span><div class="note">No hay repartidores con turno y capacidad disponible. Activa un turno desde la app REPARTIDOR.</div></div>`;
    }
    return `<div class="assign-box"><span class="title">Asignar repartidor</span><div class="assign-row"><select id="assign-courier" aria-label="Repartidor"><option value="">Elige un repartidor…</option>${couriers.map((c) => `<option value="${Number(c.id)}">${esc(c.nombre)} · ${int(c.pedidosActivos)}/3 activos</option>`).join('')}</select><button class="btn btn-primary btn-sm" type="button" data-action="assign-order" data-id="${Number(order.id)}">${icon('truck', 14)} Asignar</button></div><div class="note">Solo pedidos LISTOS, de delivery y sin repartidor. Máximo 3 pedidos por salida.</div></div>`;
  }

  async function loadOrderTimeline(id) {
    const container = $('#order-timeline');
    if (!container) return;
    try {
      const events = await api(`${API}/pedidos/${Number(id)}/eventos`);
      if (!$('#order-timeline')) return;
      if (!events?.length) {
        container.innerHTML = '<p class="note">Este pedido aún no tiene eventos registrados.</p>';
        return;
      }
      container.innerHTML = `<div class="timeline">${[...events].reverse().map((event) => `
        <div class="tl-item">
          <span class="tl-dot"></span>
          <div class="tl-body"><b>${esc(statusLabel(event.estado))}</b><span>${esc(fmtDateTime(event.fechaHora))}${event.usuarioNombre ? ` · ${esc(event.usuarioNombre)}` : ''}</span>${event.nota ? `<p>${esc(event.nota)}</p>` : ''}</div>
        </div>`).join('')}</div>`;
    } catch (error) {
      if ($('#order-timeline')) container.innerHTML = `<p class="note">No se pudo cargar el historial: ${esc(error.message)}</p>`;
    }
  }

  async function advanceOrder(id, estado) {
    const order = state.orders.find((item) => Number(item.id) === Number(id));
    if (!order) return;
    const label = statusLabel(estado);
    if (estado === 'CANCELADO' && !confirm(`¿Cancelar el pedido #${order.numeroOrden || order.id}?`)) return;
    try {
      await api(`${API}/pedidos/${Number(id)}/estado`, {
        method: 'PUT',
        body: { estado, usuarioCorreo: state.user.correo }
      });
      toast(`Pedido #${order.numeroOrden || order.id}: ${label}.`);
      closeModal();
      await refreshAfterOrderChange();
    } catch (error) {
      const extra = error.data?.transicionesPermitidas?.length ? ` Permitido: ${error.data.transicionesPermitidas.join(', ')}.` : '';
      toast(`${error.message}${extra}`, 'error');
    }
  }

  async function assignOrder(id) {
    const select = $('#assign-courier');
    const repartidorId = Number(select?.value);
    if (!repartidorId) {
      toast('Elige un repartidor para asignar.', 'amber');
      return;
    }
    const order = state.orders.find((item) => Number(item.id) === Number(id));
    try {
      await api(`${API}/pedidos/${Number(id)}/asignar`, {
        method: 'PUT',
        body: { repartidorId, pedidoIds: [Number(id)] }
      });
      toast(`Pedido #${order?.numeroOrden || id} asignado.`);
      closeModal();
      await refreshAfterOrderChange();
    } catch (error) {
      toast(error.message, 'error');
    }
  }

  async function refreshAfterOrderChange() {
    const route = state.route;
    if (route === 'pedidos') await loadOrders();
    else if (route === 'cocina') await loadKitchen();
    else if (route === 'resumen') await loadDashboard();
    else {
      state.orders = await api(`${API}/pedidos`);
      updateBadges();
    }
  }

  function exportOrdersCsv() {
    const orders = filteredOrders();
    if (!orders.length) { toast('No hay pedidos para exportar.', 'amber'); return; }
    const rows = [
      ['Pedido', 'Fecha', 'Cliente', 'Correo', 'Teléfono', 'Entrega', 'Dirección', 'Pago', 'Total', 'Estado', 'Repartidor'],
      ...orders.map((o) => [
        o.numeroOrden || o.id, fmtDateTime(orderDate(o)), o.clienteNombre || '', o.clienteCorreo || '',
        o.telefonoEntrega || '', o.tipoEntrega || '', o.direccionEntrega || '', o.tipoPago || '',
        Number(o.total || 0).toFixed(2), o.estado || '', o.repartidorNombre || ''
      ])
    ];
    const csv = rows.map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `crocanti-pedidos-${todayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast(`${orders.length} pedidos exportados.`);
  }

  // ----------------------------------------------------------
  // COCINA
  // ----------------------------------------------------------
  async function loadKitchen() {
    const comandas = await api(`${API}/cocina/comandas`);
    state.kitchen = comandas;
    setBadge('cocina', comandas.length);
    setBadge('pedidos', comandas.length);
    renderKitchen(comandas);
    clearTimers();
    state.timer = setInterval(() => {
      if (!$('#view') || state.route !== 'cocina' || $('.modal-backdrop')) return;
      loadKitchen().catch(() => {});
    }, 30000);
  }

  function renderKitchen(comandas) {
    const columns = [
      { key: 'recibido', title: 'Recibido', states: ['PENDIENTE', 'RECIBIDO'], next: 'EN_COCINA', action: 'A cocina', tone: 'amber' },
      { key: 'cocina', title: 'En cocina', states: ['EN_COCINA'], next: 'LISTO', action: 'Marcar listo', tone: 'coral' },
      { key: 'listo', title: 'Listo', states: ['LISTO'], next: null, action: null, tone: 'green' }
    ];
    const canAdvance = ['dueno', 'cocina'].includes(state.user.role);
    $('#view').innerHTML = `
      ${toolbar({
        left: `<span class="badge ${comandas.length ? 'coral' : 'muted'} plain">${comandas.length} comandas activas</span><span class="toolbar-note">${icon('refresh', 13)} actualiza cada 30 s</span>`,
        right: `<button class="btn btn-ghost btn-sm" type="button" data-action="refresh-route">${icon('refresh', 14)} Actualizar ahora</button>`
      })}
      <div class="kanban">${columns.map((column) => {
        const orders = comandas.filter((o) => column.states.includes(normalizeEstado(o.estado))).sort((a, b) => Number(a.id) - Number(b.id));
        return `<section class="column"><div class="column-head"><h3>${esc(column.title)}</h3><span class="count">${orders.length}</span></div><div class="column-body">${orders.length ? orders.map((order) => kitchenCard(order, column, canAdvance)).join('') : `<div class="column-empty">Sin comandas en ${esc(column.title.toLowerCase())}.</div>`}</div></section>`;
      }).join('')}</div>`;
  }

  function kitchenCard(order, column, canAdvance) {
    const since = order.enCocinaDesde || order.creadoEn || order.fecha;
    const minutes = minutesSince(since);
    const late = column.key === 'cocina' && minutes !== null && minutes > 20;
    const timeText = column.key === 'listo' ? fmtTime(orderDate(order)) : humanMinutes(minutes);
    const items = (order.detalles || []).map((d) => `${d.cantidad}× ${d.nombreProducto}`).join(' · ');
    return `<article class="korder ${late ? 'late' : ''}" data-action="open-order" data-id="${Number(order.id)}">
      <div class="korder-top"><b>#${esc(order.numeroOrden || order.id)}</b><span class="time ${late ? 'late' : ''}">${icon('clock', 12)} ${esc(timeText)}</span></div>
      <div class="client">${esc(order.clienteNombre || 'Cliente')}</div>
      <div class="items">${esc(items || 'Sin detalle')}</div>
      <div class="kfoot"><div><span class="total">${money(order.total)}</span><div class="type">${esc(String(order.tipoEntrega || '').toUpperCase() === 'DELIVERY' ? 'Delivery' : 'Recojo')} · ${esc(String(order.tipoPago || ''))}</div></div>
      ${canAdvance && column.next ? `<button class="btn btn-sm ${column.key === 'cocina' ? 'btn-green' : 'btn-primary'}" type="button" data-action="advance-order" data-id="${Number(order.id)}" data-estado="${column.next}">${icon(column.key === 'cocina' ? 'check' : 'flame', 13)} ${esc(column.action)}</button>` : ''}</div>
      ${late ? `<div class="note" style="color:var(--red);margin-top:6px">Más de 20 minutos en cocina.</div>` : ''}
    </article>`;
  }

  // ----------------------------------------------------------
  // CLIENTES
  // ----------------------------------------------------------
  async function loadClients() {
    const orders = await api(`${API}/pedidos`);
    state.orders = orders;
    updateBadges();
    renderClients();
  }

  function deriveClients() {
    const map = new Map();
    const ordered = [...state.orders].sort((a, b) => Number(b.id) - Number(a.id));
    for (const order of ordered) {
      const key = String(order.clienteCorreo || order.clienteNombre || `usuario-${order.usuarioId}`).toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          key,
          name: order.clienteNombre || 'Cliente',
          email: order.clienteCorreo || '',
          phone: order.telefonoEntrega || '',
          orders: 0,
          total: 0,
          last: order,
          delivered: 0
        });
      }
      const client = map.get(key);
      client.orders += 1;
      if (normalizeEstado(order.estado).startsWith('ENTREGADO')) {
        client.total += Number(order.total) || 0;
        client.delivered += 1;
      }
    }
    return [...map.values()];
  }

  function renderClients() {
    const q = state.filters.clients.q.trim().toLowerCase();
    const clients = deriveClients().filter((client) => !q || [client.name, client.email, client.phone].some((value) => String(value || '').toLowerCase().includes(q)));
    $('#view').innerHTML = `
      ${toolbar({
        left: `<div class="search">${icon('search', 15)}<input id="clients-search" type="search" placeholder="Buscar cliente, correo o teléfono…" value="${esc(state.filters.clients.q)}"></div>`,
        right: `<button class="btn btn-ghost btn-sm" type="button" data-action="refresh-route">${icon('refresh', 14)} Actualizar</button>`
      })}
      <div class="kpis">
        ${kpi({ label: 'Clientes únicos', value: int(clients.length), foot: '<span>en la base de pedidos</span>', iconName: 'users' })}
        ${kpi({ label: 'Pedidos totales', value: int(clients.reduce((sum, c) => sum + c.orders, 0)), foot: '<span>histórico del CRM</span>', iconName: 'receipt', tone: 'blue' })}
        ${kpi({ label: 'Consumo acumulado', value: money(clients.reduce((sum, c) => sum + c.total, 0)), foot: '<span>pedidos entregados</span>', iconName: 'wallet', tone: 'green' })}
        ${kpi({ label: 'Ticket por cliente', value: money(clients.length ? clients.reduce((sum, c) => sum + c.total, 0) / clients.length : 0), foot: '<span>promedio histórico</span>', iconName: 'card', tone: 'amber' })}
      </div>
      <div class="card"><div class="card-head"><div><h3>Directorio de clientes</h3><p>${clients.length} cliente(s) con pedidos</p></div><span class="badge blue plain">CRM</span></div>
        ${clients.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>Cliente</th><th>Contacto</th><th class="num">Pedidos</th><th class="num">Consumo</th><th>Último pedido</th><th></th></tr></thead><tbody>
          ${clients.map((client) => `<tr>
            <td><div class="customer"><span class="avatar ${avatarTone(client.name)}">${esc(initials(client.name))}</span><div><div class="name">${esc(client.name)}</div><div class="email">${esc(client.email || 'Sin correo')}</div></div></div></td>
            <td><span class="cell-main">${esc(client.phone || '—')}</span><span class="cell-sub">${int(client.delivered)} entregado(s)</span></td>
            <td class="num">${int(client.orders)}</td>
            <td class="num">${money(client.total)}</td>
            <td><span class="cell-main">#${esc(client.last.numeroOrden || client.last.id)}</span><span class="cell-sub">${esc(fmtDateTime(orderDate(client.last)))}</span></td>
            <td><div class="row-actions"><button class="btn btn-ghost btn-sm" type="button" data-action="view-client-orders" data-email="${esc(client.email)}" data-name="${esc(client.name)}">Ver pedidos ${icon('arrow', 13)}</button></div></td>
          </tr>`).join('')}
        </tbody></table></div>` : emptyState('Sin clientes', 'Aún no hay pedidos registrados.', 'users')}
      </div>`;
    $('#clients-search')?.addEventListener('input', (event) => {
      const position = event.target.selectionStart || 0;
      state.filters.clients.q = event.target.value;
      renderClients();
      const input = $('#clients-search');
      if (input) {
        input.focus();
        input.setSelectionRange(position, position);
      }
    });
  }

  // ----------------------------------------------------------
  // PRODUCTOS
  // ----------------------------------------------------------
  async function loadProducts() {
    const products = await api(`${API}/productos?incluirNoDisponibles=true`);
    state.products = products;
    renderProducts();
  }

  function renderProducts() {
    const canEdit = state.user.role === 'dueno';
    const categories = [...new Set(state.products.map((p) => p.categoria).filter(Boolean))].sort();
    const f = state.filters.products;
    $('#view').innerHTML = `
      ${toolbar({
        left: `<div class="search">${icon('search', 15)}<input id="products-search" type="search" placeholder="Buscar producto…" value="${esc(f.q)}"></div>
          <select class="filter-select" id="products-cat"><option value="">Todas las categorías</option>${categories.map((c) => `<option value="${esc(c)}" ${f.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
          <select class="filter-select" id="products-vis"><option value="">Visibilidad</option><option value="1" ${f.vis === '1' ? 'selected' : ''}>Disponibles</option><option value="0" ${f.vis === '0' ? 'selected' : ''}>Ocultos</option></select>`,
        right: `${canEdit ? `<button class="btn btn-primary btn-sm" type="button" data-action="open-product">${icon('plus', 14)} Nuevo producto</button>` : ''}<button class="btn btn-ghost btn-sm" type="button" data-action="refresh-route">${icon('refresh', 14)} Actualizar</button>`
      })}${!canEdit ? `<div class="alert amber" style="margin-bottom:14px">${icon('alert', 17)}<div><strong>Modo lectura</strong>Tu rol puede consultar el catálogo, pero solo el dueño puede crear, editar o eliminar productos.</div></div>` : ''}
      <div class="card"><div class="card-head"><div><h3>Catálogo</h3><p id="products-count">${state.products.length} productos</p></div><span class="badge coral plain">${state.products.filter((p) => p.disponible).length} disponibles</span></div>
        <div id="products-table">${filteredProductsTable()}</div>
      </div>`;
    $('#products-search')?.addEventListener('input', (event) => { f.q = event.target.value; refreshProductsTable(); });
    $('#products-cat')?.addEventListener('change', (event) => { f.cat = event.target.value; refreshProductsTable(); });
    $('#products-vis')?.addEventListener('change', (event) => { f.vis = event.target.value; refreshProductsTable(); });
  }

  function filteredProducts() {
    const f = state.filters.products;
    const q = f.q.trim().toLowerCase();
    return [...state.products].sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es')).filter((p) => {
      if (f.cat && p.categoria !== f.cat) return false;
      if (f.vis === '1' && !p.disponible) return false;
      if (f.vis === '0' && p.disponible) return false;
      if (!q) return true;
      return [p.nombre, p.categoria, p.descripcion].some((value) => String(value || '').toLowerCase().includes(q));
    });
  }

  function filteredProductsTable() {
    const products = filteredProducts();
    const count = $('#products-count');
    if (count) count.textContent = `${products.length} producto${products.length === 1 ? '' : 's'}`;
    return productTable(products);
  }

  function refreshProductsTable() {
    const container = $('#products-table');
    if (container) container.innerHTML = filteredProductsTable();
  }

  function openProductForm(product = null) {
    if (state.user.role !== 'dueno') return;
    const categories = [...new Set([...state.products.map((p) => p.categoria), 'Pollo', 'Combos', 'Bebidas', 'Postres', 'Adicionales'].filter(Boolean))].sort();
    openModal({
      title: product ? 'Editar producto' : 'Nuevo producto',
      subtitle: 'Los cambios se guardan directamente en Neon.',
      body: `<form id="product-form" class="form-grid" data-id="${product ? Number(product.id) : ''}">
        <div class="field"><label for="pf-nombre">Nombre</label><input id="pf-nombre" name="nombre" required maxlength="120" value="${esc(product?.nombre || '')}" placeholder="Ej. Combo Familiar"></div>
        <div class="field-row">
          <div class="field"><label for="pf-categoria">Categoría</label><input id="pf-categoria" name="categoria" list="pf-categorias" required value="${esc(product?.categoria || '')}" placeholder="Pollo"><datalist id="pf-categorias">${categories.map((c) => `<option value="${esc(c)}"></option>`).join('')}</datalist></div>
          <div class="field"><label for="pf-precio">Precio (S/)</label><input id="pf-precio" name="precio" type="number" min="0.1" step="0.1" required value="${product ? Number(product.precio) : ''}" placeholder="0.00"></div>
        </div>
        <div class="field"><label for="pf-descripcion">Descripción</label><textarea id="pf-descripcion" name="descripcion" maxlength="300" placeholder="Qué incluye o cómo se prepara…">${esc(product?.descripcion || '')}</textarea></div>
        <div class="field-row">
          <div class="field"><label for="pf-emoji">Emoji</label><input id="pf-emoji" name="imagenEmoji" maxlength="8" value="${esc(product?.imagenEmoji || '🍗')}" placeholder="🍗"></div>
          <div class="field"><label for="pf-imagen">URL de imagen (opcional)</label><input id="pf-imagen" name="imagenUrl" type="url" value="${esc(product?.imagenUrl || '')}" placeholder="https://…"></div>
        </div>
        <div style="display:flex;gap:18px;flex-wrap:wrap">
          <label class="check"><input type="checkbox" name="disponible" ${product ? (product.disponible ? 'checked' : '') : 'checked'}> Disponible para clientes</label>
          <label class="check"><input type="checkbox" name="enPromocion" ${product?.enPromocion ? 'checked' : ''}> Marcar en promoción</label>
        </div>
        <div class="form-error" id="form-error"></div>
      </form>`,
      footer: `<button class="btn btn-ghost" type="button" data-action="close-modal">Cancelar</button><button class="btn btn-primary" type="submit" form="product-form">${icon('check', 15)} Guardar producto</button>`
    });
  }

  async function saveProduct(form) {
    const fd = new FormData(form);
    const id = Number(form.dataset.id) || null;
    const body = {
      nombre: String(fd.get('nombre') || '').trim(),
      categoria: String(fd.get('categoria') || '').trim(),
      precio: Number(fd.get('precio')),
      descripcion: String(fd.get('descripcion') || '').trim(),
      imagenEmoji: String(fd.get('imagenEmoji') || '').trim(),
      imagenUrl: String(fd.get('imagenUrl') || '').trim() || null,
      disponible: fd.get('disponible') === 'on',
      enPromocion: fd.get('enPromocion') === 'on'
    };
    const errorEl = $('#form-error');
    if (!body.nombre || !body.categoria || !body.precio || body.precio <= 0) {
      if (errorEl) errorEl.textContent = 'Nombre, categoría y precio mayor a 0 son obligatorios.';
      return;
    }
    try {
      if (id) await api(`${API}/productos/${id}`, { method: 'PUT', body });
      else await api(`${API}/productos`, { method: 'POST', body });
      closeModal();
      toast(id ? 'Producto actualizado.' : 'Producto creado.');
      await loadProducts();
    } catch (error) {
      if (errorEl) errorEl.textContent = error.message;
      else toast(error.message, 'error');
    }
  }

  async function toggleProduct(id) {
    const product = state.products.find((p) => Number(p.id) === Number(id));
    if (!product) return;
    try {
      await api(`${API}/productos/${Number(id)}`, {
        method: 'PUT',
        body: {
          nombre: product.nombre, categoria: product.categoria, precio: product.precio,
          descripcion: product.descripcion || '', imagenEmoji: product.imagenEmoji || '',
          imagenUrl: product.imagenUrl || null, disponible: !product.disponible,
          enPromocion: Boolean(product.enPromocion)
        }
      });
      toast(product.disponible ? 'Producto oculto.' : 'Producto disponible.');
      await loadProducts();
    } catch (error) {
      toast(error.message, 'error');
    }
  }

  async function deleteProduct(id) {
    const product = state.products.find((p) => Number(p.id) === Number(id));
    if (!product) return;
    if (!confirm(`¿Eliminar "${product.nombre}" del catálogo? Esta acción no se puede deshacer.`)) return;
    try {
      await api(`${API}/productos/${Number(id)}`, { method: 'DELETE' });
      toast('Producto eliminado.');
      await loadProducts();
    } catch (error) {
      toast(error.message, 'error');
    }
  }

  // ----------------------------------------------------------
  // PROMOCIONES
  // ----------------------------------------------------------
  async function loadPromotions() {
    const [promos, products] = await Promise.all([
      api(`${API}/promociones`),
      api(`${API}/productos?incluirNoDisponibles=true`)
    ]);
    state.promos = promos;
    state.products = products;
    renderPromotions();
  }

  function renderPromotions() {
    const map = new Map(state.products.map((p) => [Number(p.id), p]));
    const active = state.promos.filter((p) => p.activa).length;
    $('#view').innerHTML = `
      ${toolbar({
        left: `<span class="badge ${active ? 'green' : 'muted'} plain">${active} promoción(es) activa(s)</span>`,
        right: `<button class="btn btn-primary btn-sm" type="button" data-action="open-promo">${icon('plus', 14)} Nueva promoción</button><button class="btn btn-ghost btn-sm" type="button" data-action="refresh-route">${icon('refresh', 14)} Actualizar</button>`
      })}
      <div class="kpis">
        ${kpi({ label: 'Promociones', value: int(state.promos.length), foot: '<span>en el catálogo</span>', iconName: 'tag' })}
        ${kpi({ label: 'Activas', value: int(active), foot: '<span>visibles para clientes</span>', iconName: 'checkcircle', tone: 'green' })}
        ${kpi({ label: 'Productos en promo', value: int(state.products.filter((p) => p.enPromocion).length), foot: '<span>marcados en el catálogo</span>', iconName: 'box', tone: 'blue' })}
        ${kpi({ label: 'Descuento promedio', value: pct(state.promos.length ? state.promos.reduce((sum, p) => sum + Number(p.descuentoPorcentaje || 0), 0) / state.promos.length : 0), foot: '<span>sobre precio de lista</span>', iconName: 'spark', tone: 'amber' })}
      </div>
      <div class="card"><div class="card-head"><div><h3>Promociones del catálogo</h3><p>El descuento se aplica en la app CLIENTE</p></div><span class="badge purple plain">Campañas</span></div>
        ${state.promos.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>Producto</th><th class="num">Descuento</th><th class="num">Precio final</th><th>Estado</th><th></th></tr></thead><tbody>
          ${state.promos.map((promo) => {
            const product = map.get(Number(promo.productoId));
            const final = product ? Number(product.precio) * (1 - Number(promo.descuentoPorcentaje) / 100) : 0;
            return `<tr>
              <td><div class="product-cell"><span class="product-thumb">${esc(product?.imagenEmoji || '🍗')}</span><div><b>${esc(product?.nombre || `Producto #${promo.productoId}`)}</b><small>${esc(product?.categoria || '—')}</small></div></div></td>
              <td class="num"><span class="badge coral plain">-${decFmt.format(Number(promo.descuentoPorcentaje))}%</span></td>
              <td class="num"><div class="offer-price"><s>${money(product?.precio || 0)}</s><b>${money(final)}</b></div></td>
              <td><button class="switch ${promo.activa ? 'on' : ''}" type="button" data-action="toggle-promo" data-id="${Number(promo.id)}" aria-label="${promo.activa ? 'Desactivar' : 'Activar'} promoción" aria-pressed="${promo.activa}"></button></td>
              <td><div class="row-actions"><button class="icon-btn" type="button" data-action="edit-promo" data-id="${Number(promo.id)}" title="Editar">${icon('edit', 15)}</button><button class="icon-btn danger" type="button" data-action="delete-promo" data-id="${Number(promo.id)}" title="Eliminar">${icon('trash', 15)}</button></div></td>
            </tr>`;
          }).join('')}
        </tbody></table></div>` : emptyState('Sin promociones', 'Crea una promoción para activar un descuento en el catálogo.', 'tag')}
      </div>`;
  }

  function openPromoForm(promo = null) {
    const options = [...state.products].sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'));
    openModal({
      title: promo ? 'Editar promoción' : 'Nueva promoción',
      subtitle: 'El descuento se guarda en la tabla promociones.',
      body: `<form id="promo-form" class="form-grid" data-id="${promo ? Number(promo.id) : ''}">
        <div class="field"><label for="pr-producto">Producto</label><select id="pr-producto" name="productoId" required><option value="">Elige un producto…</option>${options.map((p) => `<option value="${Number(p.id)}" ${promo && Number(promo.productoId) === Number(p.id) ? 'selected' : ''}>${esc(p.nombre)} · ${money(p.precio)}</option>`).join('')}</select></div>
        <div class="field"><label for="pr-descuento">Descuento (%)</label><input id="pr-descuento" name="descuentoPorcentaje" type="number" min="1" max="100" step="0.5" required value="${promo ? Number(promo.descuentoPorcentaje) : 10}"><span class="help">Entre 1 y 100 %. Se aplica sobre el precio de lista.</span></div>
        <label class="check"><input type="checkbox" name="activa" ${promo ? (promo.activa ? 'checked' : '') : 'checked'}> Promoción activa</label>
        <div class="form-error" id="form-error"></div>
      </form>`,
      footer: `<button class="btn btn-ghost" type="button" data-action="close-modal">Cancelar</button><button class="btn btn-primary" type="submit" form="promo-form">${icon('check', 15)} Guardar promoción</button>`
    });
  }

  async function savePromo(form) {
    const fd = new FormData(form);
    const id = Number(form.dataset.id) || null;
    const body = {
      productoId: Number(fd.get('productoId')),
      descuentoPorcentaje: Number(fd.get('descuentoPorcentaje')),
      activa: fd.get('activa') === 'on'
    };
    const errorEl = $('#form-error');
    if (!body.productoId || !body.descuentoPorcentaje || body.descuentoPorcentaje < 1 || body.descuentoPorcentaje > 100) {
      if (errorEl) errorEl.textContent = 'Selecciona un producto y un descuento entre 1 y 100 %.';
      return;
    }
    try {
      if (id) await api(`${API}/promociones/${id}`, { method: 'PUT', body });
      else await api(`${API}/promociones`, { method: 'POST', body });
      closeModal();
      toast(id ? 'Promoción actualizada.' : 'Promoción creada.');
      await loadPromotions();
    } catch (error) {
      if (errorEl) errorEl.textContent = error.message;
      else toast(error.message, 'error');
    }
  }

  async function togglePromo(id) {
    const promo = state.promos.find((p) => Number(p.id) === Number(id));
    if (!promo) return;
    try {
      await api(`${API}/promociones/${Number(id)}`, {
        method: 'PUT',
        body: { productoId: promo.productoId, descuentoPorcentaje: promo.descuentoPorcentaje, activa: !promo.activa }
      });
      toast(promo.activa ? 'Promoción desactivada.' : 'Promoción activada.');
      await loadPromotions();
    } catch (error) {
      toast(error.message, 'error');
    }
  }

  async function deletePromo(id) {
    const promo = state.promos.find((p) => Number(p.id) === Number(id));
    if (!promo) return;
    if (!confirm('¿Eliminar esta promoción del catálogo?')) return;
    try {
      await api(`${API}/promociones/${Number(id)}`, { method: 'DELETE' });
      toast('Promoción eliminada.');
      await loadPromotions();
    } catch (error) {
      toast(error.message, 'error');
    }
  }

  // ----------------------------------------------------------
  // REPARTIDORES
  // ----------------------------------------------------------
  async function loadCouriers() {
    const couriers = await api(`${API}/repartidores`);
    state.couriers = couriers;
    renderCouriers();
  }

  function renderCouriers() {
    const available = state.couriers.filter((c) => c.turnoActivo && c.disponible);
    $('#view').innerHTML = `
      ${toolbar({
        left: `<span class="badge ${available.length ? 'green' : 'muted'} plain">${available.length} disponible(s)</span><span class="toolbar-note">El turno se activa desde la app REPARTIDOR.</span>`,
        right: `<a class="btn btn-ghost btn-sm" href="#/pedidos">${icon('receipt', 14)} Pedidos listos</a><button class="btn btn-ghost btn-sm" type="button" data-action="refresh-route">${icon('refresh', 14)} Actualizar</button>`
      })}
      <div class="kpis">
        ${kpi({ label: 'Repartidores', value: int(state.couriers.length), foot: '<span>registrados</span>', iconName: 'truck' })}
        ${kpi({ label: 'Con turno activo', value: int(state.couriers.filter((c) => c.turnoActivo).length), foot: '<span>en calle</span>', iconName: 'checkcircle', tone: 'green' })}
        ${kpi({ label: 'Pedidos en calle', value: int(state.couriers.reduce((sum, c) => sum + Number(c.pedidosActivos || 0), 0)), foot: '<span>carga total</span>', iconName: 'receipt', tone: 'blue' })}
        ${kpi({ label: 'Capacidad libre', value: int(state.couriers.reduce((sum, c) => sum + Math.max(0, 3 - Number(c.pedidosActivos || 0)), 0)), foot: '<span>pedidos por salida</span>', iconName: 'spark', tone: 'amber' })}
      </div>
      ${state.couriers.length ? `<div class="dash-grid three">${state.couriers.map((courier) => {
        const load = Number(courier.pedidosActivos || 0);
        const loadPct = Math.min(100, (load / 3) * 100);
        return `<section class="card"><div class="card-body">
          <div class="customer" style="margin-bottom:12px"><span class="avatar lg ${avatarTone(courier.nombre)}">${esc(initials(courier.nombre))}</span><div><div class="name" style="font-size:.95rem">${esc(courier.nombre)}</div><div class="email">${esc(courier.correo)}</div><div style="margin-top:5px">${courier.turnoActivo ? '<span class="badge green plain">Turno activo</span>' : '<span class="badge muted plain">Sin turno</span>'} ${courier.disponible ? '<span class="badge blue plain">Disponible</span>' : '<span class="badge amber plain">Ocupado</span>'}</div></div></div>
          <div class="money-row"><span>Teléfono</span><b>${esc(courier.telefono || '—')}</b></div>
          <div class="money-row"><span>Pedidos activos</span><b>${int(load)} / 3</b></div>
          <div class="progress" style="margin:8px 0 4px"><i style="width:${loadPct}%;background:${loadPct >= 100 ? 'var(--red)' : 'var(--green)'}"></i></div>
          <div class="note">Última ubicación: ${courier.actualizadoEn ? esc(fmtDateTime(courier.actualizadoEn)) : 'sin reportar'}</div>
          ${courier.latitud && courier.longitud ? `<a class="btn btn-ghost btn-sm" style="margin-top:12px" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${encodeURIComponent(courier.latitud)},${encodeURIComponent(courier.longitud)}">${icon('map', 14)} Ver ubicación</a>` : ''}
        </div></section>`;
      }).join('')}</div>` : `<div class="card">${emptyState('Sin repartidores', 'Cuando un repartidor se registre aparecerá aquí.', 'truck')}</div>`}
      <div class="alert amber" style="margin-top:16px">${icon('alert', 17)}<div><strong>Cómo asignar salidas</strong>Abre un pedido LISTO de delivery y elige un repartidor con turno activo y capacidad libre. El backend valida el máximo de 3 pedidos y la cercanía de la salida.</div></div>`;
  }

  // ----------------------------------------------------------
  // CAJA
  // ----------------------------------------------------------
  async function loadCash() {
    const date = state.cashDate;
    const [cash, history] = await Promise.all([
      api(`${API}/caja/cierre?fecha=${encodeURIComponent(date)}`),
      api(`${API}/caja/cierres`)
    ]);
    state.cash = cash;
    state.cashHistory = history;
    renderCash(cash, history);
  }

  function renderCash(cash, history) {
    const closed = Boolean(cash.cierre);
    $('#view').innerHTML = `
      ${toolbar({
        left: dateInput('cash-date', state.cashDate),
        right: `<button class="btn btn-ghost btn-sm" type="button" data-action="refresh-route">${icon('refresh', 14)} Actualizar</button><button class="btn btn-primary btn-sm" type="button" data-action="close-cash">${icon('wallet', 14)} ${closed ? 'Actualizar cierre' : 'Cerrar caja'}</button>`
      })}
      <div class="kpis">
        ${kpi({ label: 'Ventas del día', value: money(cash.totalVentas), foot: `${int(cash.pedidos)} pedidos`, iconName: 'wallet' })}
        ${kpi({ label: 'Entregado', value: money(cash.totalEntregado), foot: '<span>pedidos entregados</span>', iconName: 'checkcircle', tone: 'green' })}
        ${kpi({ label: 'QR', value: money(cash.totalQr), foot: `<span>${money(cash.totalQrRecojo)} recojo · ${money(cash.totalQrContraentrega)} contraentrega</span>`, iconName: 'spark', tone: 'blue' })}
        ${kpi({ label: 'Efectivo', value: money(cash.totalEfectivo), foot: '<span>cobro contra entrega</span>', iconName: 'card', tone: 'amber' })}
      </div>
      <div class="split wide">
        <section class="card">
          <div class="card-head"><div><h3>Conciliación del día</h3><p>${esc(fmtDate(cash.fecha))} · abonos confirmados por el Banco Andino</p></div>${closed ? '<span class="badge green">Caja cerrada</span>' : '<span class="badge amber">Abierta</span>'}</div>
          <div class="card-body">
            <div class="money-row"><span>Total pedidos QR</span><b>${money(cash.totalQr)}</b></div>
            <div class="money-row"><span>Abonos confirmados</span><b>${money(cash.totalAbonos)}</b></div>
            <div class="money-row"><span>Diferencia</span><b style="color:${Math.abs(cash.diferencia) > 0.009 ? 'var(--red)' : 'var(--green)'}">${money(cash.diferencia)}</b></div>
            <div class="money-row"><span>Pedidos QR sin abono</span><b>${int(cash.pedidosSinAbono?.length || 0)}</b></div>
            <div class="money-row"><span>Abonos sin pedido</span><b>${int(cash.abonosSinPedido?.length || 0)}</b></div>
            ${closed ? `<div class="alert ok" style="margin-top:14px">${icon('checkcircle', 17)}<div><strong>Cierre registrado</strong>${esc(fmtDateTime(cash.cierre.cerradoEn))}${cash.cierre.justificacion ? ` · ${esc(cash.cierre.justificacion)}` : ''}</div></div>` : ''}
            ${cash.requiereJustificacion ? `<div class="alert" style="margin-top:14px">${icon('alert', 17)}<div><strong>Diferencias por justificar</strong>Hay ${int(cash.cantidadDiferencias || 0)} diferencia(s). Escribe una justificación al cerrar la caja.</div></div>` : `<div class="alert ok" style="margin-top:14px">${icon('checkcircle', 17)}<div><strong>Todo conciliado</strong>Los abonos coinciden con los pedidos QR del día.</div></div>`}
          </div>
        </section>
        <section class="card">
          <div class="card-head"><div><h3>Desglose de pagos</h3><p>Cómo se cobró el día</p></div></div>
          <div class="card-body">
            <div class="money-row"><span>QR recojo</span><b>${money(cash.totalQrRecojo)}</b></div>
            <div class="money-row"><span>QR contraentrega</span><b>${money(cash.totalQrContraentrega)}</b></div>
            <div class="money-row"><span>Efectivo</span><b>${money(cash.totalEfectivo)}</b></div>
            <div class="money-row"><span>Total entregado</span><b>${money(cash.totalEntregado)}</b></div>
            <div class="money-row"><span>Abonos del banco</span><b>${money(cash.abonosBanco)}</b></div>
            <div style="margin-top:14px">${donut([
              { label: 'QR recojo', value: cash.totalQrRecojo, color: '#3b82c4' },
              { label: 'QR contraentrega', value: cash.totalQrContraentrega, color: '#7c5cbf' },
              { label: 'Efectivo', value: cash.totalEfectivo, color: '#e7a122' }
            ], 'cobrado')}</div>
          </div>
        </section>
      </div>
      ${(cash.pedidosSinAbono?.length || cash.abonosSinPedido?.length) ? `<section class="card" style="margin-top:16px"><div class="card-head"><div><h3>Pendientes de conciliación</h3><p>Revisa antes de cerrar la caja</p></div></div><div class="card-body tight">
        <div class="table-wrap"><table class="data"><thead><tr><th>Tipo</th><th>Pedido</th><th>Estado</th><th class="num">Monto</th></tr></thead><tbody>
          ${(cash.pedidosSinAbono || []).map((p) => `<tr><td><span class="badge amber">Pedido sin abono</span></td><td>${esc(p.numero_orden || p.numeroOrden || `#${p.id}`)}</td><td>${esc(p.estado || '—')}</td><td class="num">${money(p.total)}</td></tr>`).join('')}
          ${(cash.abonosSinPedido || []).map((a) => `<tr><td><span class="badge blue">Abono sin pedido</span></td><td>${esc(a.nro_operacion_banco || a.referencia || '—')}</td><td>${esc(a.estado || 'CONFIRMADO')}</td><td class="num">${money(a.monto)}</td></tr>`).join('')}
        </tbody></table></div>
      </div></section>` : ''}
      <section class="card" style="margin-top:16px"><div class="card-head"><div><h3>Historial de cierres</h3><p>Últimos 30 días</p></div></div>
        ${history.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>Fecha</th><th class="num">Ventas</th><th class="num">QR</th><th class="num">Efectivo</th><th class="num">Diferencia</th><th>Estado</th><th>Cierre</th></tr></thead><tbody>
          ${history.map((row) => `<tr><td><b>${esc(fmtDate(row.fecha))}</b></td><td class="num">${money(row.totalVentas)}</td><td class="num">${money(row.totalQr)}</td><td class="num">${money(row.totalEfectivo)}</td><td class="num" style="color:${Math.abs(row.diferencia) > 0.009 ? 'var(--red)' : 'var(--green)'}">${money(row.diferencia)}</td><td>${esc(row.estado || '—')}</td><td class="muted">${esc(fmtDateTime(row.cerradoEn))}</td></tr>`).join('')}
        </tbody></table></div>` : emptyState('Sin cierres', 'Cuando cierres la caja, el historial aparecerá aquí.', 'wallet')}
      </section>`;
    $('#cash-date')?.addEventListener('change', (event) => {
      if (!event.target.value) return;
      state.cashDate = event.target.value;
      loadCash().catch(renderRouteError);
    });
  }

  function openCashClose() {
    const cash = state.cash;
    if (!cash) return;
    openModal({
      title: `Cerrar caja · ${fmtDate(cash.fecha)}`,
      subtitle: 'Se registrará el cierre con los abonos confirmados por el banco.',
      body: `<form id="cash-form" class="form-grid">
        <div class="alert ${cash.requiereJustificacion ? '' : 'ok'}">${icon(cash.requiereJustificacion ? 'alert' : 'checkcircle', 17)}<div><strong>${cash.requiereJustificacion ? 'Hay diferencias' : 'Caja conciliada'}</strong>Diferencia: ${money(cash.diferencia)} · ${int(cash.cantidadDiferencias || 0)} pendiente(s).</div></div>
        <div class="money-row"><span>Ventas</span><b>${money(cash.totalVentas)}</b></div>
        <div class="money-row"><span>QR</span><b>${money(cash.totalQr)}</b></div>
        <div class="money-row"><span>Efectivo</span><b>${money(cash.totalEfectivo)}</b></div>
        <div class="money-row"><span>Abonos</span><b>${money(cash.totalAbonos)}</b></div>
        <div class="field"><label for="cash-justificacion">Justificación ${cash.requiereJustificacion ? '(obligatoria)' : '(opcional)'}</label><textarea id="cash-justificacion" name="justificacion" placeholder="Ej. abono conciliado al día siguiente…">${cash.cierre?.justificacion ? esc(cash.cierre.justificacion) : ''}</textarea></div>
        <div class="form-error" id="form-error"></div>
      </form>`,
      footer: `<button class="btn btn-ghost" type="button" data-action="close-modal">Cancelar</button><button class="btn btn-primary" type="submit" form="cash-form">${icon('check', 15)} Confirmar cierre</button>`
    });
  }

  async function saveCash(form) {
    const fd = new FormData(form);
    const justificacion = String(fd.get('justificacion') || '').trim();
    const errorEl = $('#form-error');
    try {
      await api(`${API}/caja/cerrar`, { method: 'POST', body: { fecha: state.cashDate, justificacion } });
      closeModal();
      toast('Caja cerrada correctamente.');
      await loadCash();
    } catch (error) {
      if (errorEl) errorEl.textContent = error.message;
      else toast(error.message, 'error');
    }
  }

  // ----------------------------------------------------------
  // PRODUCCIÓN
  // ----------------------------------------------------------
  async function loadProduction() {
    const production = await api(`${API}/produccion/sugerida?fecha=${encodeURIComponent(state.productionDate)}`);
    state.production = production;
    renderProduction(production);
  }

  function renderProduction(production) {
    const franjas = production.franjas || [];
    $('#view').innerHTML = `
      ${toolbar({
        left: dateInput('production-date', state.productionDate),
        right: `<span class="badge purple plain">${esc(production.modelo || 'ML-01')}</span><button class="btn btn-ghost btn-sm" type="button" data-action="refresh-route">${icon('refresh', 14)} Actualizar</button>`
      })}
      <div class="kpis">
        ${kpi({ label: 'Producción esperada', value: `${int(production.totalSugerido)} pollos`, foot: '<span>próximas franjas</span>', iconName: 'flame', tone: 'coral' })}
        ${kpi({ label: 'Preparado', value: `${int(production.totalPreparado)} pollos`, foot: '<span>registrado hoy</span>', iconName: 'chef', tone: 'blue' })}
        ${kpi({ label: 'Vendido', value: `${int(production.totalVendido)} pollos`, foot: '<span>pedidos no cancelados</span>', iconName: 'checkcircle', tone: 'green' })}
        ${kpi({ label: 'Sobrante / merma', value: `${int(production.totalSobrante)} pollos`, foot: '<span>contra lo preparado</span>', iconName: 'alert', tone: 'amber' })}
      </div>
      ${production.sinMasFranjasHoy ? `<div class="alert amber" style="margin-bottom:14px">${icon('clock', 17)}<div><strong>No quedan franjas por delante</strong>El pronóstico muestra las franjas del día seleccionado.</div></div>` : ''}
      <div class="card"><div class="card-head"><div><h3>Pronóstico por franja</h3><p>${esc(production.diaSemana || '')} · ${esc(fmtDate(production.fecha))}</p></div><span class="badge green plain">${state.user.role === 'cocina' ? 'Cocina' : 'Dueño'}</span></div>
        ${franjas.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>Franja</th><th class="num">Esperado</th><th class="num">Rango</th><th class="num">Preparado</th><th class="num">Vendido</th><th class="num">Sobrante</th><th>Confianza</th><th></th></tr></thead><tbody>
          ${franjas.map((f) => `<tr>
            <td><b>${esc(f.label)}</b>${f.respaldo ? '<span class="cell-sub">modelo de respaldo</span>' : ''}</td>
            <td class="num">${int(f.esperado)}</td>
            <td class="num muted">${int(f.minimo)} – ${int(f.maximo)}</td>
            <td class="num">${int(f.preparado)}</td>
            <td class="num">${int(f.vendido)}</td>
            <td class="num" style="color:${Number(f.sobrante) > 0 ? 'var(--red)' : 'var(--muted)'}">${int(f.sobrante)}</td>
            <td><span class="badge ${Number(f.confianzaPct) >= 60 ? 'green' : 'amber'} plain">${pct(f.confianzaPct)}</span></td>
            <td><button class="btn btn-ghost btn-sm" type="button" data-action="production-entry" data-franja="${esc(f.franja)}">${icon('edit', 13)} Registrar</button></td>
          </tr>`).join('')}
        </tbody></table></div>` : emptyState('Sin franjas', 'No hay pronóstico para esta fecha.', 'flame')}
      </div>`;
    $('#production-date')?.addEventListener('change', (event) => {
      if (!event.target.value) return;
      state.productionDate = event.target.value;
      loadProduction().catch(renderRouteError);
    });
  }

  function openProductionForm(franjaId) {
    const franja = state.production?.franjas?.find((f) => f.franja === franjaId);
    if (!franja) return;
    openModal({
      title: `Registrar producción · ${franja.label}`,
      subtitle: `Esperado: ${int(franja.esperado)} pollos · rango ${int(franja.minimo)}–${int(franja.maximo)}`,
      body: `<form id="production-form" class="form-grid" data-franja="${esc(franja.franja)}">
        <div class="field-row">
          <div class="field"><label for="prod-preparado">Preparado</label><input id="prod-preparado" name="preparado" type="number" min="0" step="1" required value="${int(franja.preparado || franja.esperado)}"></div>
          <div class="field"><label for="prod-sobrante">Sobrante (opcional)</label><input id="prod-sobrante" name="sobrante" type="number" min="0" step="1" value="${franja.sobrante ? int(franja.sobrante) : ''}" placeholder="Se calcula si lo dejas vacío"></div>
        </div>
        <div class="note">El sobrante no puede superar lo preparado. Si lo dejas vacío, el backend calcula preparado − vendido.</div>
        <div class="form-error" id="form-error"></div>
      </form>`,
      footer: `<button class="btn btn-ghost" type="button" data-action="close-modal">Cancelar</button><button class="btn btn-primary" type="submit" form="production-form">${icon('check', 15)} Guardar registro</button>`
    });
  }

  async function saveProduction(form) {
    const fd = new FormData(form);
    const body = {
      fecha: state.productionDate,
      franja: form.dataset.franja,
      preparado: Number(fd.get('preparado'))
    };
    const sobrante = String(fd.get('sobrante') || '').trim();
    if (sobrante !== '') body.sobrante = Number(sobrante);
    const errorEl = $('#form-error');
    if (!Number.isInteger(body.preparado) || body.preparado < 0) {
      if (errorEl) errorEl.textContent = 'La cantidad preparada debe ser un entero mayor o igual a 0.';
      return;
    }
    try {
      await api(`${API}/produccion/preparado`, { method: 'POST', body });
      closeModal();
      toast('Producción registrada.');
      await loadProduction();
    } catch (error) {
      if (errorEl) errorEl.textContent = error.message;
      else toast(error.message, 'error');
    }
  }

  // ----------------------------------------------------------
  // CRÉDITO
  // ----------------------------------------------------------
  async function loadCredit() {
    const credit = await api(`${API}/credito/resumen`);
    state.credit = credit;
    renderCredit(credit);
  }

  function renderCredit(credit) {
    const solicitudes = credit.solicitudes || [];
    const cronograma = credit.cronograma;
    const active = credit.solicitudActiva;
    $('#view').innerHTML = `
      ${toolbar({
        left: `<span class="badge purple plain">Tasa anual ${pct(credit.tasaAnual)}</span><span class="toolbar-note">Plazos: ${(credit.plazosDisponibles || []).join(', ')} meses</span>`,
        right: `<button class="btn btn-ghost btn-sm" type="button" data-action="refresh-route">${icon('refresh', 14)} Actualizar</button>`
      })}
      <div class="kpis">
        ${kpi({ label: 'Ventas último mes', value: money(credit.ventasUltimoMes), foot: `${int(credit.pedidosUltimoMes)} pedidos`, iconName: 'wallet' })}
        ${kpi({ label: 'Ticket promedio', value: money(credit.ticketPromedio), foot: '<span>base de evaluación</span>', iconName: 'card', tone: 'blue' })}
        ${kpi({ label: 'Solicitudes', value: int(solicitudes.length), foot: '<span>histórico reciente</span>', iconName: 'bank', tone: 'purple' })}
        ${kpi({ label: 'Crédito activo', value: active ? money(active.montoSolicitado) : '—', foot: active ? `<span>${esc(active.estado)} · ${int(active.plazoMeses)} meses</span>` : '<span>sin crédito vigente</span>', iconName: 'checkcircle', tone: 'green' })}
      </div>
      <div class="split wide">
        <section class="card">
          <div class="card-head"><div><h3>Simular cuota</h3><p>Calcula la cuota antes de solicitar el crédito</p></div></div>
          <div class="card-body">
            <form id="credit-form" class="form-grid">
              <div class="field-row">
                <div class="field"><label for="cr-monto">Monto (S/)</label><input id="cr-monto" name="monto" type="number" min="100" step="50" value="3000" required></div>
                <div class="field"><label for="cr-plazo">Plazo</label><select id="cr-plazo" name="plazoMeses">${(credit.plazosDisponibles || [6, 12]).map((p) => `<option value="${p}" ${p === 6 ? 'selected' : ''}>${p} meses</option>`).join('')}</select></div>
              </div>
              <button class="btn btn-primary" type="submit">${icon('spark', 15)} Calcular cuota</button>
            </form>
            <div id="credit-sim-result"></div>
          </div>
        </section>
        <section class="card">
          <div class="card-head"><div><h3>Crédito vigente</h3><p>${active ? `Solicitud #${active.id} · ${esc(active.estado)}` : 'Sin crédito activo'}</p></div></div>
          <div class="card-body">
            ${active ? `
              <div class="money-row"><span>Monto</span><b>${money(active.montoSolicitado)}</b></div>
              <div class="money-row"><span>Cuota mensual</span><b>${money(active.cuotaMensual)}</b></div>
              <div class="money-row"><span>Total a pagar</span><b>${money(active.totalPagar)}</b></div>
              <div class="money-row"><span>Plazo</span><b>${int(active.plazoMeses)} meses</b></div>
              ${cronograma?.cuotas?.length ? `<div class="table-wrap" style="margin-top:12px"><table class="data"><thead><tr><th>Cuota</th><th>Vence</th><th class="num">Monto</th><th>Estado</th></tr></thead><tbody>${cronograma.cuotas.map((c) => `<tr><td>#${int(c.numero)}</td><td>${esc(fmtDate(c.fechaVencimiento))}</td><td class="num">${money(c.cuota)}</td><td><span class="badge ${c.estado === 'PAGADA' ? 'green' : c.estado === 'VENCIDA' ? 'red' : 'amber'} plain">${esc(c.estado)}</span></td></tr>`).join('')}</tbody></table></div>` : '<p class="note" style="margin-top:10px">El cronograma se genera cuando el crédito está aprobado.</p>'}
            ` : `<div class="empty" style="padding:28px 12px"><div class="empty-icon">${icon('bank', 22)}</div><b>Sin crédito vigente</b><p>Las solicitudes aprobadas aparecerán aquí con su cronograma.</p></div>`}
          </div>
        </section>
      </div>
      <section class="card" style="margin-top:16px"><div class="card-head"><div><h3>Solicitudes de crédito</h3><p>Historial y estado</p></div></div>
        ${solicitudes.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>Solicitud</th><th>Fecha</th><th class="num">Monto</th><th class="num">Plazo</th><th class="num">Cuota</th><th>Estado</th><th>Observación</th></tr></thead><tbody>
          ${solicitudes.map((s) => `<tr><td><b>#${int(s.id)}</b></td><td class="muted">${esc(fmtDate(s.creadoEn))}</td><td class="num">${money(s.montoSolicitado)}</td><td class="num">${int(s.plazoMeses)} m</td><td class="num">${money(s.cuotaMensual)}</td><td><span class="badge ${s.estado === 'APROBADO' || s.estado === 'DESEMBOLSADO' ? 'green' : s.estado === 'RECHAZADO' ? 'red' : 'amber'} plain">${esc(s.estado)}</span></td><td class="muted">${esc(s.observacion || '—')}</td></tr>`).join('')}
        </tbody></table></div>` : emptyState('Sin solicitudes', 'Las solicitudes del dueño aparecerán aquí.', 'bank')}
      </section>`;
  }

  async function simulateCredit(form) {
    const fd = new FormData(form);
    const monto = Number(fd.get('monto'));
    const plazoMeses = Number(fd.get('plazoMeses'));
    const resultEl = $('#credit-sim-result');
    if (!monto || monto <= 0) {
      toast('Ingresa un monto válido.', 'amber');
      return;
    }
    try {
      const data = await api(`${API}/credito/cuota`, { method: 'POST', body: { monto, plazoMeses } });
      if (!resultEl) return;
      resultEl.innerHTML = `<div class="sim-result"><span class="subtle">Cuota mensual estimada</span><div class="big">${money(data.cuotaMensual)}</div><div class="sim-grid"><div><span>Total a pagar</span><b>${money(data.totalPagar)}</b></div><div><span>Intereses</span><b>${money(data.totalIntereses)}</b></div><div><span>Monto</span><b>${money(data.monto)}</b></div><div><span>Plazo</span><b>${int(data.plazoMeses)} meses</b></div></div><div class="note" style="margin-top:8px">Tasa anual ${pct(data.tasaAnual)}. Cálculo académico; la decisión final es humana.</div></div>`;
    } catch (error) {
      toast(error.message, 'error');
    }
  }

  // ----------------------------------------------------------
  // RESEÑAS
  // ----------------------------------------------------------
  async function loadReviews() {
    const reviews = await api(`${API}/calificaciones/resumen`);
    state.reviews = reviews;
    renderReviews(reviews);
  }

  function renderReviews(reviews) {
    const recientes = reviews.recientes || [];
    $('#view').innerHTML = `
      <div class="kpis">
        ${kpi({ label: 'Calificación promedio', value: `${decFmt.format(reviews.promedio || 0)} / 5`, foot: `<span>${int(reviews.total)} reseña(s)</span>`, iconName: 'star', tone: 'amber' })}
        ${kpi({ label: 'Reseñas recibidas', value: int(reviews.total), foot: '<span>histórico</span>', iconName: 'users', tone: 'blue' })}
        ${kpi({ label: 'Satisfacción', value: pct((Number(reviews.promedio || 0) / 5) * 100), foot: '<span>sobre 5 estrellas</span>', iconName: 'checkcircle', tone: 'green' })}
        ${kpi({ label: 'Última reseña', value: recientes[0] ? fmtShortDate(recientes[0].creadoEn) : '—', foot: '<span>actividad reciente</span>', iconName: 'clock', tone: 'purple' })}
      </div>
      <div class="split wide">
        <section class="card"><div class="card-head"><div><h3>Reseñas recientes</h3><p>Comentarios de los clientes</p></div></div><div class="card-body">
          ${recientes.length ? `<div class="review-list">${recientes.map((review) => `<div class="review"><span class="avatar ${avatarTone(review.numeroOrden)}">${esc(initials(review.numeroOrden || 'C'))}</span><div class="body"><b>Pedido #${esc(review.numeroOrden || review.pedidoId)}</b> <span class="stars">${'★'.repeat(Math.max(0, Math.min(5, Number(review.estrellas) || 0)))}${'☆'.repeat(Math.max(0, 5 - (Number(review.estrellas) || 0)))}</span><p>${esc(review.comentario || 'Sin comentario.')}</p><small>${esc(fmtDateTime(review.creadoEn))}</small></div></div>`).join('')}</div>` : emptyState('Sin reseñas', 'Cuando un cliente califique un pedido aparecerá aquí.', 'star')}
        </div></section>
        <section class="card"><div class="card-head"><div><h3>Pulso de satisfacción</h3><p>Cómo va la experiencia</p></div></div><div class="card-body">
          <div class="star-summary"><div><div class="star-big">${decFmt.format(reviews.promedio || 0)}</div><div class="stars" style="font-size:1.3rem">${'★'.repeat(Math.round(Number(reviews.promedio) || 0))}${'☆'.repeat(Math.max(0, 5 - Math.round(Number(reviews.promedio) || 0)))}</div><small class="note">${int(reviews.total)} calificaciones</small></div><div style="flex:1;min-width:160px"><div class="bar-row"><span class="bar-label">Promedio</span><div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, ((Number(reviews.promedio) || 0) / 5) * 100)}%;background:var(--amber)"></div></div><span class="bar-value">${decFmt.format(reviews.promedio || 0)}/5</span></div><div class="bar-row"><span class="bar-label">Reseñas</span><div class="bar-track"><div class="bar-fill" style="width:100%;background:var(--green)"></div></div><span class="bar-value">${int(reviews.total)}</span></div></div></div>
          <div class="alert ok" style="margin-top:16px">${icon('checkcircle', 17)}<div><strong>Resumen general</strong>La calificación se calcula sobre los pedidos reales registrados en Neon.</div></div>
        </div></section>
      </div>`;
  }

  // ----------------------------------------------------------
  // MODAL
  // ----------------------------------------------------------
  function openModal({ title, subtitle = '', body = '', footer = '', drawer = false }) {
    closeModal();
    const root = $('#modal-root');
    root.innerHTML = `<div class="modal-backdrop ${drawer ? 'drawer-wrap' : ''}">
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div class="modal-head"><div><h2 id="modal-title">${esc(title)}</h2>${subtitle ? `<p>${subtitle}</p>` : ''}</div><button class="modal-close" type="button" data-action="close-modal" aria-label="Cerrar">${icon('close', 15)}</button></div>
        <div class="modal-body">${body}</div>
        ${footer ? `<div class="modal-foot">${footer}</div>` : ''}
      </div>
    </div>`;
    document.body.style.overflow = 'hidden';
    const backdrop = root.firstElementChild;
    backdrop?.addEventListener('click', (event) => {
      if (event.target === backdrop) closeModal();
    });
    setTimeout(() => {
      const focusable = root.querySelector('input, select, textarea, button');
      focusable?.focus();
    }, 30);
  }

  function closeModal() {
    const root = $('#modal-root');
    if (root) root.innerHTML = '';
    document.body.style.overflow = '';
    state.openOrder = null;
  }

  // ----------------------------------------------------------
  // TOASTS
  // ----------------------------------------------------------
  function toast(message, type = 'success') {
    const root = $('#toasts');
    if (!root) return;
    const el = document.createElement('div');
    el.className = `toast ${type === 'error' ? 'error' : type === 'amber' ? 'amber' : ''}`;
    el.innerHTML = `${icon(type === 'error' ? 'alert' : type === 'amber' ? 'clock' : 'checkcircle', 17)}<span>${esc(message)}</span>`;
    root.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(6px)';
      el.style.transition = 'opacity .2s, transform .2s';
      setTimeout(() => el.remove(), 220);
    }, 3800);
  }

  // ----------------------------------------------------------
  // EVENTOS GLOBALES
  // ----------------------------------------------------------
  function bindGlobalEvents() {
    window.addEventListener('hashchange', () => {
      if (!state.user) return;
      navigate(routeFromHash());
    });

    document.addEventListener('click', (event) => {
      const nav = event.target.closest('[data-nav]');
      if (nav) {
        event.preventDefault();
        navigate(nav.dataset.nav);
        return;
      }
      const actionEl = event.target.closest('[data-action]');
      if (!actionEl) return;
      const action = actionEl.dataset.action;
      const id = Number(actionEl.dataset.id);
      switch (action) {
        case 'logout':
          if (confirm('¿Cerrar la sesión del CRM?')) logout();
          break;
        case 'close-modal':
          closeModal();
          break;
        case 'toggle-sidebar':
          $('#sidebar')?.classList.toggle('open');
          break;
        case 'close-sidebar':
          closeSidebar();
          break;
        case 'refresh-route':
          loadRoute(state.route);
          break;
        case 'retry':
          loadRoute(state.route);
          break;
        case 'toggle-password': {
          const input = $('#login-clave');
          if (input) {
            const show = input.type === 'password';
            input.type = show ? 'text' : 'password';
            actionEl.innerHTML = icon(show ? 'eyeoff' : 'eye', 17);
          }
          break;
        }
        case 'open-order':
          if (id) openOrder(id).catch((error) => toast(error.message, 'error'));
          break;
        case 'advance-order':
          if (id && actionEl.dataset.estado) advanceOrder(id, actionEl.dataset.estado);
          break;
        case 'assign-order':
          if (id) assignOrder(id);
          break;
        case 'export-orders':
          exportOrdersCsv();
          break;
        case 'view-client-orders': {
          const term = actionEl.dataset.email || actionEl.dataset.name || '';
          state.filters.orders.q = term;
          navigate('pedidos', { force: true });
          break;
        }
        case 'open-product':
          openProductForm();
          break;
        case 'edit-product': {
          const product = state.products.find((p) => Number(p.id) === id);
          if (product) openProductForm(product);
          break;
        }
        case 'delete-product':
          if (id) deleteProduct(id);
          break;
        case 'toggle-product':
          if (id) toggleProduct(id);
          break;
        case 'open-promo':
          openPromoForm();
          break;
        case 'edit-promo': {
          const promo = state.promos.find((p) => Number(p.id) === id);
          if (promo) openPromoForm(promo);
          break;
        }
        case 'delete-promo':
          if (id) deletePromo(id);
          break;
        case 'toggle-promo':
          if (id) togglePromo(id);
          break;
        case 'close-cash':
          openCashClose();
          break;
        case 'production-entry':
          if (actionEl.dataset.franja) openProductionForm(actionEl.dataset.franja);
          break;
        default:
          break;
      }
    });

    document.addEventListener('submit', (event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      if (form.id === 'login-form') {
        event.preventDefault();
        handleLogin(form);
      } else if (form.id === 'product-form') {
        event.preventDefault();
        saveProduct(form);
      } else if (form.id === 'promo-form') {
        event.preventDefault();
        savePromo(form);
      } else if (form.id === 'cash-form') {
        event.preventDefault();
        saveCash(form);
      } else if (form.id === 'production-form') {
        event.preventDefault();
        saveProduction(form);
      } else if (form.id === 'credit-form') {
        event.preventDefault();
        simulateCredit(form);
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        if ($('#modal-root')?.children.length) closeModal();
        closeSidebar();
      }
    });
  }

  // ----------------------------------------------------------
  // INICIO
  // ----------------------------------------------------------
  init();
})();
