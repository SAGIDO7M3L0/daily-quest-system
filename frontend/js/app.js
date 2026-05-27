// frontend/js/app.js
// Daily Quest System — Lógica principal del frontend

const API = '/api';

// ─────────────────────────────────────────────
// ESTADO DE LA APLICACIÓN
// ─────────────────────────────────────────────
const state = {
  usuario: null,        // Objeto usuario activo
  misiones: [],         // Lista de misiones del día
  activeTab: 'missions' // Tab activa
};

// ─────────────────────────────────────────────
// REFERENCIAS AL DOM
// ─────────────────────────────────────────────
const $ = id => document.getElementById(id);

const loginScreen  = $('login-screen');
const app          = $('app');
const loginInput   = $('login-input');
const loginBtn     = $('login-btn');
const usernameDisplay = $('username-display');

// ─────────────────────────────────────────────
// UTILIDADES
// ─────────────────────────────────────────────

// Formatear fecha local
function formatDate(isoDate) {
  const d = new Date(isoDate + 'T12:00:00');
  return d.toLocaleDateString('es-CO', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
}

// Mostrar toast
let toastTimer;
function showToast(msg, type = '') {
  const toast = $('toast');
  toast.textContent = msg;
  toast.className = `toast ${type} show`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2500);
}

// Petición al API
async function api(method, path, body = null) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json' }
  };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(API + path, opts);
  if (!res.ok) throw new Error(`Error ${res.status}`);
  return res.json();
}

// ─────────────────────────────────────────────
// AUTENTICACIÓN / REGISTRO
// ─────────────────────────────────────────────

loginBtn.addEventListener('click', handleLogin);
loginInput.addEventListener('keypress', e => { if (e.key === 'Enter') handleLogin(); });

async function handleLogin() {
  const nombre = loginInput.value.trim();
  if (!nombre) { showToast('Ingresa tu nombre de operador', 'error'); return; }

  try {
    loginBtn.textContent = 'CONECTANDO...';
    loginBtn.disabled = true;

    const usuario = await api('POST', '/usuarios', { nombre });

    if (!usuario || !usuario.id) {
      showToast('Error al crear usuario', 'error');
      return;
    }

    state.usuario = usuario;
    localStorage.setItem('dqs_usuario', JSON.stringify(usuario));
    iniciarApp();

  } catch (err) {
    showToast('No se pudo conectar con el servidor. Intenta de nuevo.', 'error');
    console.error('Login error:', err);
  } finally {
    loginBtn.textContent = 'INICIAR SESIÓN';
    loginBtn.disabled = false;
  }
}

function handleLogout() {
  localStorage.removeItem('dqs_usuario');
  state.usuario = null;
  state.misiones = [];
  app.classList.remove('visible');
  loginScreen.style.display = 'flex';
  loginInput.value = '';
}

// ─────────────────────────────────────────────
// INICIAR APLICACIÓN
// ─────────────────────────────────────────────

async function iniciarApp() {
  loginScreen.style.display = 'none';
  app.classList.add('visible');
  usernameDisplay.textContent = state.usuario.nombre.toUpperCase();

  // Verificar penalización del día anterior
  try {
    await api('POST', '/penalizaciones/verificar', { usuario_id: state.usuario.id });
  } catch (_) {}

  // Cargar tab activa
  switchTab(state.activeTab);
}

// ─────────────────────────────────────────────
// NAVEGACIÓN POR TABS
// ─────────────────────────────────────────────

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

function switchTab(tab) {
  state.activeTab = tab;

  // Actualizar botones
  document.querySelectorAll('.tab-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === tab);
  });

  // Actualizar vistas
  document.querySelectorAll('.view').forEach(v => {
    v.classList.toggle('active', v.id === `view-${tab}`);
  });

  // Cargar contenido según tab
  if (tab === 'missions') loadMissions();
  if (tab === 'stats') loadStats();
  if (tab === 'history') loadHistory();
}

// ─────────────────────────────────────────────
// VISTA: MISIONES DIARIAS
// ─────────────────────────────────────────────

async function loadMissions() {
  const container = $('missions-container');
  const penaltyAlert = $('penalty-alert');
  const dayBanner = $('day-complete-banner');

  // Mostrar fecha actual
  const hoy = new Date().toISOString().split('T')[0];
  $('current-date').textContent = formatDate(hoy);

  container.innerHTML = `<div class="loading-indicator">
    <span>◈</span>
    <span>CARGANDO MISIONES</span>
    <span class="loading-dots"><span>.</span><span>.</span><span>.</span></span>
  </div>`;

  try {
    const data = await api('GET', `/progreso/${state.usuario.id}`);
    state.misiones = data.misiones;

    // Revisar si hay penalización activa
    const tienePenalizacion = await checkPenaltyToday();
    penaltyAlert.style.display = tienePenalizacion ? 'flex' : 'none';

    renderMissions(data.misiones);
  } catch (err) {
    container.innerHTML = '<p class="result-empty">Error cargando misiones</p>';
  }
}

async function checkPenaltyToday() {
  try {
    const pens = await api('GET', `/queries/penalizaciones/${state.usuario.id}`);
    const hoy = new Date().toISOString().split('T')[0];
    const ayer = new Date(); ayer.setDate(ayer.getDate() - 1);
    const fechaAyer = ayer.toISOString().split('T')[0];
    return pens.datos.some(p => p.fecha === fechaAyer || p.fecha === hoy);
  } catch { return false; }
}

function renderMissions(misiones) {
  const container = $('missions-container');
  const dayBanner = $('day-complete-banner');

  // Calcular progreso
  const completadas = misiones.filter(m => m.completada).length;
  const total = misiones.length;
  const pct = total > 0 ? Math.round((completadas / total) * 100) : 0;

  // Actualizar barra de progreso
  $('progress-pct').textContent = pct + '%';
  const fill = $('progress-fill');
  fill.style.width = pct + '%';
  fill.className = `progress-fill${pct === 100 ? ' complete' : ''}`;
  $('progress-sub').textContent = `${completadas} de ${total} misiones completadas`;

  // Banner de día completo
  dayBanner.className = `day-complete-banner${pct === 100 ? ' show' : ''}`;

  // Renderizar tarjetas
  container.innerHTML = '';
  misiones.forEach(m => {
    const card = document.createElement('div');
    card.className = `mission-card fade-in${m.completada ? ' completed' : ''}`;
    card.dataset.misionId = m.mision_id;
    card.dataset.completada = m.completada ? '1' : '0';

    const badgeClass = {
      cardio: 'badge-cardio',
      fuerza: 'badge-fuerza',
      nutricion: 'badge-nutricion'
    }[m.tipo] || 'badge-nutricion';

    card.innerHTML = `
      <div class="mission-checkbox">${m.completada ? '✓' : ''}</div>
      <div class="mission-info">
        <div class="mission-name">${m.nombre}</div>
        <div class="mission-desc">${m.descripcion} — ${m.meta_valor} ${m.meta_unidad}</div>
      </div>
      <div class="mission-badge ${badgeClass}">${m.tipo}</div>
    `;

    card.addEventListener('click', () => toggleMission(card, m));
    container.appendChild(card);
  });
}

async function toggleMission(card, mision) {
  const nuevaCompletada = card.dataset.completada !== '1';

  // Actualizar UI optimistamente
  card.dataset.completada = nuevaCompletada ? '1' : '0';
  card.classList.toggle('completed', nuevaCompletada);
  card.querySelector('.mission-checkbox').textContent = nuevaCompletada ? '✓' : '';

  // Actualizar en state
  const m = state.misiones.find(m => m.mision_id === mision.mision_id);
  if (m) m.completada = nuevaCompletada ? 1 : 0;

  // Recalcular progreso
  const completadas = state.misiones.filter(m => m.completada).length;
  const total = state.misiones.length;
  const pct = Math.round((completadas / total) * 100);

  $('progress-pct').textContent = pct + '%';
  const fill = $('progress-fill');
  fill.style.width = pct + '%';
  fill.className = `progress-fill${pct === 100 ? ' complete' : ''}`;
  $('progress-sub').textContent = `${completadas} de ${total} misiones completadas`;
  $('day-complete-banner').className = `day-complete-banner${pct === 100 ? ' show' : ''}`;

  // Guardar en servidor
  try {
    await api('POST', '/progreso', {
      usuario_id: state.usuario.id,
      mision_id: mision.mision_id,
      completada: nuevaCompletada
    });
    showToast(nuevaCompletada ? '✓ Misión completada' : '— Misión desmarcada', nuevaCompletada ? 'success' : '');
  } catch (err) {
    showToast('Error al guardar', 'error');
  }
}

// ─────────────────────────────────────────────
// VISTA: ESTADÍSTICAS
// ─────────────────────────────────────────────

async function loadStats() {
  try {
    const stats = await api('GET', `/stats/${state.usuario.id}`);
    const rachaData = await api('GET', `/queries/racha/${state.usuario.id}`);
    const racha = rachaData.datos[0]?.racha_actual ?? 0;

    $('stat-dias').textContent = stats.diasCompletos;
    $('stat-racha').textContent = racha;
    $('stat-penalizaciones').textContent = stats.penalizaciones;
    $('stat-hoy').textContent = `${stats.hoy.completadas}/${stats.hoy.total}`;

    // Color dinámico para estadísticas
    $('stat-racha').className = `stat-value ${racha >= 3 ? 'green' : racha > 0 ? '' : 'red'}`;
    $('stat-penalizaciones').className = `stat-value ${stats.penalizaciones > 0 ? 'red' : 'green'}`;

    // Fecha de inicio
    const member = new Date(state.usuario.fecha_creacion + 'T12:00:00');
    $('member-since').textContent = member.toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric' });

  } catch (err) {
    showToast('Error cargando estadísticas', 'error');
  }
}

// ─────────────────────────────────────────────
// VISTA: HISTORIAL
// ─────────────────────────────────────────────

async function loadHistory() {
  const container = $('history-container');
  container.innerHTML = `<div class="loading-indicator">
    <span>◈</span><span>CARGANDO HISTORIAL</span>
    <span class="loading-dots"><span>.</span><span>.</span><span>.</span></span>
  </div>`;

  try {
    const data = await api('GET', `/queries/historial/${state.usuario.id}`);
    const penData = await api('GET', `/queries/penalizaciones/${state.usuario.id}`);
    const penFechas = new Set(penData.datos.map(p => p.fecha));

    if (data.datos.length === 0) {
      container.innerHTML = '<p class="result-empty">[ SIN REGISTROS AÚN ]</p>';
      return;
    }

    container.innerHTML = '';
    data.datos.forEach(row => {
      const pct = row.porcentaje_dia;
      const esPenalizado = penFechas.has(row.fecha);
      const item = document.createElement('div');
      item.className = 'history-item fade-in';
      item.innerHTML = `
        <span class="history-date">${row.fecha}</span>
        <div class="history-bar-wrap">
          <div class="history-bar">
            <div class="history-bar-fill${pct === 100 ? ' full' : ''}" style="width:${pct}%"></div>
          </div>
        </div>
        <span class="history-pct" style="color:${pct === 100 ? 'var(--green)' : esPenalizado ? 'var(--red)' : 'var(--text-secondary)'}">${pct}%</span>
      `;
      container.appendChild(item);
    });
  } catch (err) {
    container.innerHTML = '<p class="result-empty">Error cargando historial</p>';
  }
}

// ─────────────────────────────────────────────
// VISTA: SYSTEM QUERIES
// ─────────────────────────────────────────────

const QUERIES_MAP = {
  'dias-completados': { label: '01 / DÍAS COMPLETADOS', endPoint: 'dias-completados' },
  'penalizaciones':   { label: '02 / PENALIZACIONES',   endPoint: 'penalizaciones' },
  'racha':            { label: '03 / RACHA ACTUAL',      endPoint: 'racha' },
  'porcentaje':       { label: '04 / % CUMPLIMIENTO',    endPoint: 'porcentaje' },
  'historial':        { label: '05 / HISTORIAL',         endPoint: 'historial' },
  'mision-fallada':   { label: '06 / MISIÓN MÁS FALLADA', endPoint: 'mision-fallada' }
};

document.querySelectorAll('.query-btn').forEach(btn => {
  btn.addEventListener('click', () => runQuery(btn.dataset.query, btn));
});

async function runQuery(queryKey, btnEl) {
  document.querySelectorAll('.query-btn').forEach(b => b.classList.remove('active'));
  btnEl.classList.add('active');

  const resultDiv = $('query-result');
  resultDiv.className = 'query-result visible';
  resultDiv.innerHTML = `<div class="loading-indicator">
    <span>◈</span><span>EJECUTANDO QUERY</span>
    <span class="loading-dots"><span>.</span><span>.</span><span>.</span></span>
  </div>`;

  try {
    const data = await api('GET', `/queries/${queryKey}/${state.usuario.id}`);
    renderQueryResult(data, QUERIES_MAP[queryKey].label);
  } catch (err) {
    resultDiv.innerHTML = '<p class="result-empty">[ ERROR EN CONSULTA ]</p>';
  }
}

function renderQueryResult(data, titulo) {
  const resultDiv = $('query-result');

  // Resaltar palabras clave SQL
  const sqlHighlighted = data.query
    .replace(/\b(SELECT|FROM|WHERE|GROUP BY|ORDER BY|HAVING|JOIN|LEFT JOIN|ON|AS|AND|OR|NOT|DISTINCT|LIMIT|COUNT|SUM|ROUND|CAST|COALESCE|INSERT|UPDATE|INTO|VALUES)\b/g, '<span class="kw">$1</span>')
    .replace(/\b(COUNT|SUM|ROUND|CAST|COALESCE|FLOAT)\b/g, '<span class="fn">$1</span>')
    .replace(/\b(\d+(\.\d+)?)\b/g, '<span class="num">$1</span>');

  let tableHTML = '';
  if (!data.datos || data.datos.length === 0) {
    tableHTML = '<p class="result-empty">[ SIN RESULTADOS ]</p>';
  } else {
    const cols = data.columnas;
    const rows = data.datos;

    tableHTML = `
      <div class="result-table-wrap">
        <table class="result-table">
          <thead>
            <tr>${cols.map(c => `<th>${c.replace(/_/g, ' ')}</th>`).join('')}</tr>
          </thead>
          <tbody>
            ${rows.map(row =>
              `<tr>${cols.map(c => `<td>${row[c] ?? '—'}</td>`).join('')}</tr>`
            ).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  resultDiv.innerHTML = `
    <div class="section-header" style="margin-bottom:0.75rem">
      <span class="section-tag">RESULTADO ACTIVO</span>
      <span style="font-family:var(--font-display);font-size:1rem;font-weight:600;letter-spacing:.05em;">${titulo}</span>
    </div>
    <div class="query-sql-block">
      <span class="query-sql-label">▸ SQL EJECUTADO</span>
      <pre class="query-sql-code">${sqlHighlighted}</pre>
    </div>
    ${tableHTML}
  `;
}

// ─────────────────────────────────────────────
// LOGOUT
// ─────────────────────────────────────────────
$('logout-btn').addEventListener('click', handleLogout);

// ─────────────────────────────────────────────
// ARRANQUE: VERIFICAR SESIÓN GUARDADA
// ─────────────────────────────────────────────
(function init() {
  const savedUser = localStorage.getItem('dqs_usuario');
  if (savedUser) {
    try {
      const usuario = JSON.parse(savedUser);
      // Verificar que el usuario sigue existiendo en la base de datos
      fetch(`/api/usuarios/${usuario.id}`)
        .then(res => {
          if (res.ok) {
            state.usuario = usuario;
            iniciarApp();
          } else {
            // El usuario no existe en DB (Render reinició), limpiar y mostrar login
            localStorage.removeItem('dqs_usuario');
          }
        })
        .catch(() => {
          localStorage.removeItem('dqs_usuario');
        });
    } catch {
      localStorage.removeItem('dqs_usuario');
    }
  }
})();