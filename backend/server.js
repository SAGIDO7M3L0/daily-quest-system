// backend/server.js
// Servidor principal Express — Daily Quest System

const express = require('express');
const cors = require('cors');
const path = require('path');
const { initDb, queryAll, queryOne, run } = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend')));

// ─────────────────────────────────────────────
// RUTAS: USUARIOS
// ─────────────────────────────────────────────

app.post('/api/usuarios', (req, res) => {
  const { nombre } = req.body;
  if (!nombre || nombre.trim() === '') return res.status(400).json({ error: 'Nombre requerido' });

  const nombreLimpio = nombre.trim();
  let usuario = queryOne('SELECT * FROM usuarios WHERE nombre = ?', [nombreLimpio]);

  if (!usuario) {
    const result = run('INSERT INTO usuarios (nombre) VALUES (?)', [nombreLimpio]);
    usuario = queryOne('SELECT * FROM usuarios WHERE id = ?', [result.lastInsertRowid]);
  }

  res.json(usuario);
});

app.get('/api/usuarios/:id', (req, res) => {
  const usuario = queryOne('SELECT * FROM usuarios WHERE id = ?', [req.params.id]);
  if (!usuario) return res.status(404).json({ error: 'Usuario no encontrado' });
  res.json(usuario);
});

// ─────────────────────────────────────────────
// RUTAS: MISIONES
// ─────────────────────────────────────────────

app.get('/api/misiones', (req, res) => {
  res.json(queryAll('SELECT * FROM misiones'));
});

// ─────────────────────────────────────────────
// RUTAS: PROGRESO DIARIO
// ─────────────────────────────────────────────

app.get('/api/progreso/:usuarioId', (req, res) => {
  const hoy = new Date().toISOString().split('T')[0];

  const progreso = queryAll(`
    SELECT 
      m.id as mision_id,
      m.nombre,
      m.descripcion,
      m.tipo,
      m.meta_valor,
      m.meta_unidad,
      COALESCE(pd.completada, 0) as completada,
      pd.id as progreso_id
    FROM misiones m
    LEFT JOIN progreso_diario pd 
      ON m.id = pd.mision_id 
      AND pd.usuario_id = ? 
      AND pd.fecha = ?
    ORDER BY m.id
  `, [req.params.usuarioId, hoy]);

  res.json({ fecha: hoy, misiones: progreso });
});

app.post('/api/progreso', (req, res) => {
  const { usuario_id, mision_id, completada } = req.body;
  const hoy = new Date().toISOString().split('T')[0];

  // Verificar si ya existe
  const existing = queryOne(
    'SELECT id FROM progreso_diario WHERE usuario_id = ? AND mision_id = ? AND fecha = ?',
    [usuario_id, mision_id, hoy]
  );

  if (existing) {
    run('UPDATE progreso_diario SET completada = ? WHERE id = ?', [completada ? 1 : 0, existing.id]);
  } else {
    run('INSERT INTO progreso_diario (usuario_id, mision_id, fecha, completada) VALUES (?, ?, ?, ?)',
      [usuario_id, mision_id, hoy, completada ? 1 : 0]);
  }

  res.json({ ok: true, fecha: hoy, completada });
});

// ─────────────────────────────────────────────
// RUTAS: PENALIZACIONES
// ─────────────────────────────────────────────

app.post('/api/penalizaciones/verificar', (req, res) => {
  const { usuario_id } = req.body;

  const ayer = new Date();
  ayer.setDate(ayer.getDate() - 1);
  const fechaAyer = ayer.toISOString().split('T')[0];

  const totalMisiones = queryOne('SELECT COUNT(*) as total FROM misiones').total;
  const completadasAyer = queryOne(
    'SELECT COUNT(*) as total FROM progreso_diario WHERE usuario_id = ? AND fecha = ? AND completada = 1',
    [usuario_id, fechaAyer]
  );

  if (completadasAyer && completadasAyer.total < totalMisiones) {
    const yaExiste = queryOne(
      'SELECT id FROM penalizaciones WHERE usuario_id = ? AND fecha = ?',
      [usuario_id, fechaAyer]
    );

    const hayRegistro = queryOne(
      'SELECT COUNT(*) as total FROM progreso_diario WHERE usuario_id = ? AND fecha = ?',
      [usuario_id, fechaAyer]
    );

    if (!yaExiste && hayRegistro && hayRegistro.total > 0) {
      run('INSERT INTO penalizaciones (usuario_id, fecha, motivo) VALUES (?, ?, ?)',
        [usuario_id, fechaAyer, `Misiones incompletas: ${completadasAyer.total}/${totalMisiones}`]);
      return res.json({ penalizado: true, fecha: fechaAyer });
    }
  }

  res.json({ penalizado: false });
});

// ─────────────────────────────────────────────
// RUTAS: SYSTEM QUERIES
// ─────────────────────────────────────────────

// Q1: Días completados
app.get('/api/queries/dias-completados/:usuarioId', (req, res) => {
  const totalMisiones = queryOne('SELECT COUNT(*) as total FROM misiones').total;
  const sql = `SELECT fecha, COUNT(*) as misiones_completadas, ${totalMisiones} as total_misiones
FROM progreso_diario
WHERE usuario_id = ? AND completada = 1
GROUP BY fecha
HAVING COUNT(*) = ${totalMisiones}
ORDER BY fecha DESC`;

  const resultado = queryAll(sql, [req.params.usuarioId]);
  res.json({ query: sql, columnas: ['fecha', 'misiones_completadas', 'total_misiones'], datos: resultado });
});

// Q2: Penalizaciones
app.get('/api/queries/penalizaciones/:usuarioId', (req, res) => {
  const sql = `SELECT fecha, motivo
FROM penalizaciones
WHERE usuario_id = ?
ORDER BY fecha DESC`;

  const resultado = queryAll(sql, [req.params.usuarioId]);
  res.json({ query: sql, columnas: ['fecha', 'motivo'], datos: resultado });
});

// Q3: Racha actual
app.get('/api/queries/racha/:usuarioId', (req, res) => {
  const totalMisiones = queryOne('SELECT COUNT(*) as total FROM misiones').total;
  const sql = `SELECT COUNT(DISTINCT fecha) as dias_completados
FROM progreso_diario
WHERE usuario_id = ? AND completada = 1`;

  const diasCompletados = queryAll(
    `SELECT fecha FROM progreso_diario
     WHERE usuario_id = ? AND completada = 1
     GROUP BY fecha
     HAVING COUNT(*) = ${totalMisiones}
     ORDER BY fecha DESC`,
    [req.params.usuarioId]
  );

  let racha = 0;
  const hoy = new Date();
  for (let i = 0; i < diasCompletados.length; i++) {
    const fecha = new Date(diasCompletados[i].fecha + 'T12:00:00');
    const esperada = new Date(hoy);
    esperada.setDate(hoy.getDate() - i);
    if (fecha.toISOString().split('T')[0] === esperada.toISOString().split('T')[0]) {
      racha++;
    } else break;
  }

  const totalRow = queryOne(sql, [req.params.usuarioId]);
  res.json({
    query: sql,
    columnas: ['racha_actual', 'total_dias_completados'],
    datos: [{ racha_actual: racha, total_dias_completados: totalRow ? totalRow.dias_completados : 0 }]
  });
});

// Q4: Porcentaje cumplimiento
app.get('/api/queries/porcentaje/:usuarioId', (req, res) => {
  const sql = `SELECT 
  COUNT(*) as total_registros,
  SUM(completada) as total_completadas,
  ROUND(CAST(SUM(completada) AS FLOAT) / COUNT(*) * 100, 1) as porcentaje
FROM progreso_diario
WHERE usuario_id = ?`;

  const resultado = queryOne(sql, [req.params.usuarioId]);
  res.json({ query: sql, columnas: ['total_registros', 'total_completadas', 'porcentaje'], datos: resultado ? [resultado] : [] });
});

// Q5: Historial
app.get('/api/queries/historial/:usuarioId', (req, res) => {
  const sql = `SELECT 
  pd.fecha,
  COUNT(*) as misiones_completadas,
  (SELECT COUNT(*) FROM misiones) as total_misiones,
  ROUND(CAST(COUNT(*) AS FLOAT) / (SELECT COUNT(*) FROM misiones) * 100, 0) as porcentaje_dia
FROM progreso_diario pd
WHERE pd.usuario_id = ? AND pd.completada = 1
GROUP BY pd.fecha
ORDER BY pd.fecha DESC
LIMIT 30`;

  const resultado = queryAll(sql, [req.params.usuarioId]);
  res.json({ query: sql, columnas: ['fecha', 'misiones_completadas', 'total_misiones', 'porcentaje_dia'], datos: resultado });
});

// Q6: Misión más fallada
app.get('/api/queries/mision-fallada/:usuarioId', (req, res) => {
  const sql = `SELECT 
  m.nombre as mision,
  m.tipo,
  COUNT(pd.id) as veces_fallada
FROM misiones m
LEFT JOIN progreso_diario pd 
  ON m.id = pd.mision_id AND pd.usuario_id = ? AND pd.completada = 0
GROUP BY m.id, m.nombre, m.tipo
ORDER BY veces_fallada DESC`;

  const resultado = queryAll(sql, [req.params.usuarioId]);
  res.json({ query: sql, columnas: ['mision', 'tipo', 'veces_fallada'], datos: resultado });
});

// ─────────────────────────────────────────────
// ESTADÍSTICAS RÁPIDAS
// ─────────────────────────────────────────────

app.get('/api/stats/:usuarioId', (req, res) => {
  const uid = req.params.usuarioId;
  const totalMisiones = queryOne('SELECT COUNT(*) as total FROM misiones').total;
  const hoy = new Date().toISOString().split('T')[0];

  const hoyCompletadas = queryOne(
    'SELECT COUNT(*) as total FROM progreso_diario WHERE usuario_id = ? AND fecha = ? AND completada = 1',
    [uid, hoy]
  ).total;

  const totalPen = queryOne(
    'SELECT COUNT(*) as total FROM penalizaciones WHERE usuario_id = ?',
    [uid]
  ).total;

  const diasArr = queryAll(
    `SELECT fecha FROM progreso_diario WHERE usuario_id = ? AND completada = 1
     GROUP BY fecha HAVING COUNT(*) = ${totalMisiones}`,
    [uid]
  );

  res.json({
    hoy: { completadas: hoyCompletadas, total: totalMisiones },
    diasCompletos: diasArr.length,
    penalizaciones: totalPen
  });
});

// ─────────────────────────────────────────────
// INICIAR SERVIDOR
// ─────────────────────────────────────────────

initDb().then(() => {
  app.listen(PORT, () => {
    console.log(`\n  ◈ DAILY QUEST SYSTEM — Backend activo`);
    console.log(`  ◈ Servidor en http://localhost:${PORT}\n`);
  });
}).catch(err => {
  console.error('Error iniciando DB:', err);
  process.exit(1);
});
