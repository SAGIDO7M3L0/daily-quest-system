# ◈ Daily Quest System

Sistema de misiones diarias tipo RPG para seguimiento de hábitos físicos.  
Proyecto universitario — Bases de Datos Relacionales con SQLite.

---

## Tecnologías

| Capa       | Tecnología         |
|------------|--------------------|
| Frontend   | HTML, CSS, JavaScript (vanilla) |
| Backend    | Node.js + Express  |
| Base de datos | SQLite (better-sqlite3) |
| Estilos    | CSS custom (sin frameworks) |

---

## Estructura del Proyecto

```
daily-quest-system/
├── backend/
│   ├── server.js        ← Servidor Express + todas las rutas API
│   ├── database.js      ← Inicialización SQLite y esquema SQL
│   └── quest_system.db  ← Base de datos (se genera automáticamente)
├── frontend/
│   ├── index.html       ← Aplicación SPA (Single Page App)
│   ├── css/
│   │   └── style.css    ← Estilos HUD minimalista oscuro
│   └── js/
│       └── app.js       ← Lógica completa del frontend
├── package.json
└── README.md
```

---

## Instalación y Ejecución Local

### Requisitos
- Node.js v18 o superior
- npm

### Pasos

```bash
# 1. Clonar o descomprimir el proyecto
cd daily-quest-system

# 2. Instalar dependencias
npm install

# 3. Iniciar el servidor
npm start

# 4. Abrir en el navegador
# http://localhost:3000
```

Para modo desarrollo con recarga automática:
```bash
npm run dev
```

---

## Esquema de Base de Datos

```sql
-- Usuarios del sistema
CREATE TABLE usuarios (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre         TEXT NOT NULL UNIQUE,
  fecha_creacion TEXT DEFAULT (date('now'))
);

-- Misiones disponibles (3 fijas: correr, rutina, hidratación)
CREATE TABLE misiones (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre      TEXT NOT NULL,
  descripcion TEXT,
  tipo        TEXT NOT NULL,
  meta_valor  REAL,
  meta_unidad TEXT
);

-- Registro diario de cumplimiento por misión y usuario
CREATE TABLE progreso_diario (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id  INTEGER NOT NULL REFERENCES usuarios(id),
  mision_id   INTEGER NOT NULL REFERENCES misiones(id),
  fecha       TEXT NOT NULL DEFAULT (date('now')),
  completada  INTEGER NOT NULL DEFAULT 0,
  UNIQUE(usuario_id, mision_id, fecha)
);

-- Penalizaciones por días incompletos
CREATE TABLE penalizaciones (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id  INTEGER NOT NULL REFERENCES usuarios(id),
  fecha       TEXT NOT NULL,
  motivo      TEXT
);
```

---

## Endpoints de la API

| Método | Ruta | Descripción |
|--------|------|-------------|
| POST | `/api/usuarios` | Registrar/recuperar usuario |
| GET | `/api/usuarios/:id` | Obtener usuario por ID |
| GET | `/api/misiones` | Listar misiones disponibles |
| GET | `/api/progreso/:usuarioId` | Progreso del día actual |
| POST | `/api/progreso` | Marcar/desmarcar misión |
| POST | `/api/penalizaciones/verificar` | Verificar penalización día anterior |
| GET | `/api/stats/:usuarioId` | Estadísticas rápidas |
| GET | `/api/queries/dias-completados/:id` | Query: Días completados |
| GET | `/api/queries/penalizaciones/:id` | Query: Penalizaciones |
| GET | `/api/queries/racha/:id` | Query: Racha actual |
| GET | `/api/queries/porcentaje/:id` | Query: % cumplimiento |
| GET | `/api/queries/historial/:id` | Query: Historial 30 días |
| GET | `/api/queries/mision-fallada/:id` | Query: Misión más fallada |

---

## Funcionalidades

- **Registro de usuario** — nombre único, sesión guardada en localStorage
- **Misiones diarias** — 3 misiones: correr, rutina, hidratación
- **Marcar progreso** — clic para completar/desmarcar, guardado inmediato en DB
- **Penalizaciones automáticas** — se detectan al abrir la app si ayer fue incompleto
- **Historial** — últimos 30 días con porcentaje por día
- **Estadísticas** — días totales, racha, penalizaciones, progreso hoy
- **System Queries** — 6 consultas SQL reales ejecutadas desde el backend

---

## Despliegue en Render / Railway

1. Subir el proyecto a un repositorio GitHub
2. En Render: **New Web Service** → conectar repositorio
3. Configurar:
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Environment**: Node
4. El puerto se toma automáticamente de `process.env.PORT`

> **Nota**: SQLite persiste en disco. En plataformas con filesystem efímero (Render free tier), los datos se resetean en cada deploy. Para persistencia, considera Railway con volumen persistente o migrar a PostgreSQL.

---

## Autor

Proyecto universitario — Demostración de Bases de Datos Relacionales  
Asignatura: Bases de Datos / Desarrollo Web
