// backend/database.js
// Base de datos SQLite usando sql.js (pure JavaScript, sin dependencias nativas)

const initSqlJs = require('sql.js');
const path = require('path');
const fs = require('fs');

const DB_PATH = path.join(__dirname, 'quest_system.db');

let db = null;

// Guardar la base de datos en disco
function saveDb() {
  if (db) {
    const data = db.export();
    fs.writeFileSync(DB_PATH, Buffer.from(data));
  }
}

// Inicializar la base de datos (async)
async function initDb() {
  const SQL = await initSqlJs();

  // Cargar desde archivo si existe, o crear nueva
  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  // Activar foreign keys
  db.run('PRAGMA foreign_keys = ON;');

  // Crear tablas
  db.run(`
    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL UNIQUE,
      fecha_creacion TEXT DEFAULT (date('now'))
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS misiones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      descripcion TEXT,
      tipo TEXT NOT NULL,
      meta_valor REAL,
      meta_unidad TEXT
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS progreso_diario (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      usuario_id INTEGER NOT NULL,
      mision_id INTEGER NOT NULL,
      fecha TEXT NOT NULL DEFAULT (date('now')),
      completada INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
      FOREIGN KEY (mision_id) REFERENCES misiones(id) ON DELETE CASCADE,
      UNIQUE(usuario_id, mision_id, fecha)
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS penalizaciones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      usuario_id INTEGER NOT NULL,
      fecha TEXT NOT NULL,
      motivo TEXT,
      FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
    );
  `);

  // Insertar misiones base si no existen
  const misionCount = queryOne('SELECT COUNT(*) as count FROM misiones');
  if (!misionCount || misionCount.count === 0) {
    db.run("INSERT INTO misiones (nombre, descripcion, tipo, meta_valor, meta_unidad) VALUES (?, ?, ?, ?, ?)",
      ['Carrera Diaria', 'Correr la distancia objetivo del día', 'cardio', 3, 'km']);
    db.run("INSERT INTO misiones (nombre, descripcion, tipo, meta_valor, meta_unidad) VALUES (?, ?, ?, ?, ?)",
      ['Rutina de Ejercicios', 'Completar la rutina de fuerza y resistencia', 'fuerza', 1, 'sesión']);
    db.run("INSERT INTO misiones (nombre, descripcion, tipo, meta_valor, meta_unidad) VALUES (?, ?, ?, ?, ?)",
      ['Hidratación', 'Consumir la cantidad diaria de agua recomendada', 'nutricion', 2, 'litros']);
    saveDb();
  }

  return db;
}

// Ejecutar query que retorna múltiples filas
function queryAll(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

// Ejecutar query que retorna una sola fila
function queryOne(sql, params = []) {
  const rows = queryAll(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

// Ejecutar INSERT/UPDATE/DELETE
function run(sql, params = []) {
  db.run(sql, params);
  saveDb();
  // Obtener lastInsertRowid
  const result = queryOne('SELECT last_insert_rowid() as id');
  return { lastInsertRowid: result ? result.id : null };
}

module.exports = { initDb, queryAll, queryOne, run, saveDb };
