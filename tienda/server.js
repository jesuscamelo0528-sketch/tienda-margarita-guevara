/**
 * =========================================================
 *  MARGARITA GUEVARA — Servidor Node.js (Express + SQLite)
 * =========================================================
 *  Reemplaza el backend PHP por Node.js. La base de datos
 *  vive en un archivo local (data/tienda.db), no necesitas
 *  instalar MySQL ni ningún motor aparte.
 *
 *  Para arrancar:
 *    1) npm install
 *    2) npm start
 *    3) Abre http://localhost:3000
 * =========================================================
 */
const path = require("path");
const crypto = require("crypto");
const express = require("express");
const session = require("express-session");
const multer = require("multer");
const bcrypt = require("bcryptjs");
const { db, init } = require("./db");

init();

const PORT = process.env.PORT || 3000;
// Cambia este código antes de "publicar" tu tienda: lo necesitas
// para crear una cuenta de administradora desde el formulario de registro.
const ADMIN_SIGNUP_CODE = process.env.ADMIN_SIGNUP_CODE || "CAMBIA-ESTE-CODIGO-2026";

const app = express();
app.use(express.json());
app.use(
  session({
    name: "mg_session",
    secret: "margarita-guevara-secreto-cambia-esto",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: false, // ponlo en true solo si sirves la tienda por HTTPS
      maxAge: 1000 * 60 * 60 * 24 * 7, // 7 días
    },
  })
);

// ---------- Helpers ----------
function currentUser(req) {
  if (!req.session.userId) return null;
  return {
    id: req.session.userId,
    name: req.session.userName || "",
    email: req.session.userEmail || "",
    role: req.session.userRole || "user",
  };
}

function requireLogin(req, res) {
  const user = currentUser(req);
  if (!user) {
    res.status(401).json({ ok: false, error: "Debes iniciar sesión." });
    return null;
  }
  return user;
}

function requireAdmin(req, res) {
  const user = requireLogin(req, res);
  if (!user) return null;
  if (user.role !== "admin") {
    res.status(403).json({ ok: false, error: "No tienes permisos de administradora." });
    return null;
  }
  return user;
}

function csrfToken(req) {
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString("hex");
  }
  return req.session.csrfToken;
}

function checkCsrf(req, res) {
  const sent = req.headers["x-csrf-token"] || "";
  const expected = req.session.csrfToken || "";
  const ok =
    expected.length > 0 &&
    sent.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(sent), Buffer.from(expected));
  if (!ok) {
    res.status(403).json({ ok: false, error: "Token de seguridad inválido, recarga la página." });
    return false;
  }
  return true;
}

function slugify(text) {
  let t = String(text || "").trim().toLowerCase();
  t = t.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); // quita tildes
  t = t.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return t || "producto-" + crypto.randomBytes(4).toString("hex").slice(0, 6);
}

function verifyPassword(password, hash) {
  // Los hashes bcrypt generados por PHP a veces usan el prefijo $2y$;
  // bcryptjs espera $2a$/$2b$, así que lo normalizamos antes de comparar.
  const normalized = hash.startsWith("$2y$") ? "$2a$" + hash.slice(4) : hash;
  return bcrypt.compareSync(password, normalized);
}

function formatProduct(row) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    tag: row.tag,
    price: Number(row.price),
    oldPrice: row.old_price !== null ? Number(row.old_price) : null,
    desc: row.description,
    sizes: row.sizes ? JSON.parse(row.sizes) : [],
    colors: row.colors ? JSON.parse(row.colors) : [],
    gallery: row.gallery ? JSON.parse(row.gallery) : null,
    video: row.video || null,
    active: !!row.active,
    soldOut: !!row.sold_out,
    sortOrder: Number(row.sort_order),
  };
}

// ---------- Freno simple contra fuerza bruta (en memoria) ----------
const loginAttempts = new Map(); // email -> [timestamps]
function tooManyAttempts(email) {
  const now = Date.now();
  const list = (loginAttempts.get(email) || []).filter((t) => t > now - 5 * 60 * 1000);
  loginAttempts.set(email, list);
  return list.length >= 10;
}
function recordAttempt(email) {
  const list = loginAttempts.get(email) || [];
  list.push(Date.now());
  loginAttempts.set(email, list);
}
function clearAttempts(email) {
  loginAttempts.set(email, []);
}

// =========================================================
// api/session.php — devuelve el usuario actual (si hay sesión)
// =========================================================
app.get("/api/session.php", (req, res) => {
  res.json({ ok: true, user: currentUser(req), csrfToken: csrfToken(req) });
});

// =========================================================
// api/login.php
// =========================================================
app.post("/api/login.php", (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password === "") {
    return res.status(422).json({ ok: false, error: "Escribe tu correo y tu contraseña." });
  }

  if (tooManyAttempts(email)) {
    return res.status(429).json({ ok: false, error: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo." });
  }

  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    recordAttempt(email);
    return res.status(401).json({ ok: false, error: "Correo o contraseña incorrectos." });
  }
  clearAttempts(email);

  req.session.regenerate((err) => {
    if (err) return res.status(500).json({ ok: false, error: "Error de sesión." });
    req.session.userId = user.id;
    req.session.userName = user.name;
    req.session.userEmail = user.email;
    req.session.userRole = user.role;
    res.json({
      ok: true,
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    });
  });
});

// =========================================================
// api/register.php
// =========================================================
app.post("/api/register.php", (req, res) => {
  const name = String(req.body.name || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const adminCode = String(req.body.adminCode || "").trim();

  if (name.length < 2) {
    return res.status(422).json({ ok: false, error: "Escribe tu nombre completo." });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(422).json({ ok: false, error: "El correo electrónico no es válido." });
  }
  if (password.length < 6) {
    return res.status(422).json({ ok: false, error: "La contraseña debe tener al menos 6 caracteres." });
  }

  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (existing) {
    return res.status(409).json({ ok: false, error: "Ya existe una cuenta con ese correo." });
  }

  let role = "user";
  if (adminCode !== "" && adminCode === ADMIN_SIGNUP_CODE) role = "admin";

  const hash = bcrypt.hashSync(password, 10);
  const info = db
    .prepare("INSERT INTO users (name, email, password_hash, role) VALUES (?,?,?,?)")
    .run(name, email, hash, role);

  req.session.regenerate((err) => {
    if (err) return res.status(500).json({ ok: false, error: "Error de sesión." });
    req.session.userId = info.lastInsertRowid;
    req.session.userName = name;
    req.session.userEmail = email;
    req.session.userRole = role;
    res.json({ ok: true, user: { id: info.lastInsertRowid, name, email, role } });
  });
});

// =========================================================
// api/logout.php
// =========================================================
app.post("/api/logout.php", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("mg_session");
    res.json({ ok: true });
  });
});

// =========================================================
// api/products.php  (GET público, POST/PUT/DELETE solo admin)
// =========================================================
app.get("/api/products.php", (req, res) => {
  const { id, includeInactive } = req.query;

  if (id) {
    const row = db.prepare("SELECT * FROM products WHERE id = ? AND active = 1").get(id);
    if (!row) return res.status(404).json({ ok: false, error: "Producto no encontrado" });
    return res.json({ ok: true, product: formatProduct(row) });
  }

  if (includeInactive !== undefined) {
    if (!requireAdmin(req, res)) return;
    const rows = db.prepare("SELECT * FROM products ORDER BY sort_order ASC, created_at ASC").all();
    return res.json({ ok: true, products: rows.map(formatProduct) });
  }

  const rows = db
    .prepare("SELECT * FROM products WHERE active = 1 ORDER BY sort_order ASC, created_at ASC")
    .all();
  res.json({ ok: true, products: rows.map(formatProduct) });
});

function validateProductInput(body, isCreate, existing) {
  const name = String(body.name ?? existing?.name ?? "").trim();
  if (name === "") return { error: "El nombre del producto es obligatorio." };

  const category = String(body.category ?? existing?.category ?? "");
  if (!["calzado", "ropa"].includes(category)) {
    return { error: 'La categoría debe ser "calzado" o "ropa".' };
  }

  const priceRaw = body.price ?? existing?.price ?? null;
  if (priceRaw === null || isNaN(Number(priceRaw)) || Number(priceRaw) < 0) {
    return { error: "El precio debe ser un número válido." };
  }

  const oldPriceRaw = body.oldPrice ?? existing?.old_price ?? null;
  const oldPrice = oldPriceRaw === "" || oldPriceRaw === null ? null : Number(oldPriceRaw);

  let sizes = body.sizes ?? (existing ? JSON.parse(existing.sizes) : []);
  if (!Array.isArray(sizes) || sizes.length === 0) {
    return { error: "Agrega al menos una talla." };
  }
  sizes = sizes.map((s) => String(s).trim());

  let colors = body.colors ?? (existing ? JSON.parse(existing.colors) : []);
  if (!Array.isArray(colors) || colors.length === 0) {
    return { error: "Agrega al menos un color con su imagen." };
  }
  const cleanColors = [];
  for (const c of colors) {
    const cname = String(c?.name ?? "").trim();
    const chex = String(c?.hex ?? "#CCCCCC").trim();
    const cimg = String(c?.img ?? "").trim();
    if (cname === "" || cimg === "") {
      return { error: "Cada color necesita nombre e imagen." };
    }
    cleanColors.push({ name: cname, hex: chex, img: cimg });
  }

  let gallery = body.gallery ?? (existing && existing.gallery ? JSON.parse(existing.gallery) : null);
  if (Array.isArray(gallery)) {
    gallery = gallery.map((g) => String(g).trim()).filter(Boolean);
    if (gallery.length === 0) gallery = null;
  } else {
    gallery = null;
  }

  let video = String(body.video ?? existing?.video ?? "").trim();
  video = video !== "" ? video : null;

  return {
    data: {
      name,
      category,
      tag: String(body.tag ?? existing?.tag ?? "").trim() || null,
      price: Number(priceRaw),
      oldPrice,
      description: String(body.desc ?? existing?.description ?? "").trim(),
      sizes,
      colors: cleanColors,
      gallery,
      video,
      active: body.active !== undefined ? (body.active ? 1 : 0) : existing?.active ?? 1,
      soldOut: body.soldOut !== undefined ? (body.soldOut ? 1 : 0) : existing?.sold_out ?? 0,
      sortOrder: body.sortOrder !== undefined ? Number(body.sortOrder) : existing?.sort_order ?? 100,
    },
  };
}

app.post("/api/products.php", (req, res) => {
  if (!requireAdmin(req, res)) return;
  if (!checkCsrf(req, res)) return;

  const { error, data } = validateProductInput(req.body, true, null);
  if (error) return res.status(422).json({ ok: false, error });

  let id = String(req.body.id || "").trim();
  id = id !== "" ? slugify(id) : slugify(data.name);

  let baseId = id,
    n = 2;
  const existsStmt = db.prepare("SELECT id FROM products WHERE id = ?");
  while (existsStmt.get(id)) {
    id = `${baseId}-${n}`;
    n++;
  }

  db.prepare(
    `INSERT INTO products
      (id, name, category, tag, price, old_price, description, sizes, colors, gallery, video, active, sold_out, sort_order)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
  ).run(
    id,
    data.name,
    data.category,
    data.tag,
    data.price,
    data.oldPrice,
    data.description,
    JSON.stringify(data.sizes),
    JSON.stringify(data.colors),
    data.gallery !== null ? JSON.stringify(data.gallery) : null,
    data.video,
    data.active,
    data.soldOut,
    data.sortOrder
  );

  const row = db.prepare("SELECT * FROM products WHERE id = ?").get(id);
  res.status(201).json({ ok: true, product: formatProduct(row) });
});

app.put("/api/products.php", (req, res) => {
  if (!requireAdmin(req, res)) return;
  if (!checkCsrf(req, res)) return;

  const id = req.query.id || "";
  if (id === "") return res.status(422).json({ ok: false, error: "Falta el id del producto" });

  const existing = db.prepare("SELECT * FROM products WHERE id = ?").get(id);
  if (!existing) return res.status(404).json({ ok: false, error: "Producto no encontrado" });

  const { error, data } = validateProductInput(req.body, false, existing);
  if (error) return res.status(422).json({ ok: false, error });

  db.prepare(
    `UPDATE products SET
      name=?, category=?, tag=?, price=?, old_price=?, description=?, sizes=?, colors=?, gallery=?, video=?, active=?, sold_out=?, sort_order=?, updated_at=datetime('now')
      WHERE id = ?`
  ).run(
    data.name,
    data.category,
    data.tag,
    data.price,
    data.oldPrice,
    data.description,
    JSON.stringify(data.sizes),
    JSON.stringify(data.colors),
    data.gallery !== null ? JSON.stringify(data.gallery) : null,
    data.video,
    data.active,
    data.soldOut,
    data.sortOrder,
    id
  );

  const row = db.prepare("SELECT * FROM products WHERE id = ?").get(id);
  res.json({ ok: true, product: formatProduct(row) });
});

app.delete("/api/products.php", (req, res) => {
  if (!requireAdmin(req, res)) return;
  if (!checkCsrf(req, res)) return;

  const id = req.query.id || "";
  if (id === "") return res.status(422).json({ ok: false, error: "Falta el id del producto" });

  db.prepare("DELETE FROM products WHERE id = ?").run(id);
  res.json({ ok: true });
});

// =========================================================
// api/settings.php
// =========================================================
function getAllSettings() {
  const rows = db.prepare("SELECT setting_key, setting_value FROM settings").all();
  const settings = {};
  for (const r of rows) settings[r.setting_key] = r.setting_value;
  return settings;
}

app.get("/api/settings.php", (req, res) => {
  res.json({ ok: true, settings: getAllSettings() });
});

app.post("/api/settings.php", (req, res) => {
  if (!requireAdmin(req, res)) return;
  if (!checkCsrf(req, res)) return;

  const body = req.body || {};
  const updates = {};

  if (Object.prototype.hasOwnProperty.call(body, "whatsapp_number")) {
    let whatsapp = String(body.whatsapp_number || "").trim();
    whatsapp = whatsapp.replace(/[^0-9]/g, "");
    if (whatsapp === "" || whatsapp.length < 10) {
      return res.status(422).json({
        ok: false,
        error: "Escribe el número de WhatsApp completo, con el código de país (ej: 57 para Colombia) y sin espacios ni signos.",
      });
    }
    updates.whatsapp_number = whatsapp;
  }

  const colorKeys = ["color_primary", "color_primary_dark", "color_gold", "color_bg", "color_bg_alt"];
  for (const key of colorKeys) {
    if (!Object.prototype.hasOwnProperty.call(body, key)) continue;
    const value = String(body[key] || "").trim();
    if (!/^#[0-9a-fA-F]{6}$/.test(value)) {
      return res.status(422).json({ ok: false, error: `El color "${key}" no es un código hexadecimal válido (ejemplo: #BD5F3B).` });
    }
    updates[key] = value;
  }

  if (Object.keys(updates).length === 0) {
    return res.status(422).json({ ok: false, error: "No se recibió ningún dato para guardar." });
  }

  const upsert = db.prepare(`
    INSERT INTO settings (setting_key, setting_value) VALUES (?, ?)
    ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value
  `);
  const tx = db.transaction((entries) => {
    for (const [k, v] of entries) upsert.run(k, v);
  });
  tx(Object.entries(updates));

  res.json({ ok: true, settings: getAllSettings() });
});

// =========================================================
// api/upload.php — subida de imágenes/video con Multer
// =========================================================
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 40 * 1024 * 1024 } });

app.post("/api/upload.php", upload.single("image"), (req, res) => {
  if (!requireAdmin(req, res)) return;
  if (!checkCsrf(req, res)) return;

  if (!req.file) {
    return res.status(422).json({ ok: false, error: "No se recibió ningún archivo." });
  }

  const type = req.body.type === "video" ? "video" : "image";
  const maxSize = type === "video" ? 40 * 1024 * 1024 : 5 * 1024 * 1024;
  if (req.file.size > maxSize) {
    const limitTxt = type === "video" ? "40 MB" : "5 MB";
    return res.status(422).json({ ok: false, error: `El archivo no debe superar ${limitTxt}.` });
  }

  const allowedImage = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
  const allowedVideo = { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm" };
  const allowed = type === "image" ? allowedImage : allowedVideo;
  const ext = allowed[req.file.mimetype];
  if (!ext) {
    const msg = type === "image" ? "Solo se permiten imágenes JPG, PNG o WEBP." : "Solo se permiten videos MP4, MOV o WEBM.";
    return res.status(422).json({ ok: false, error: msg });
  }

  const folderInput = String(req.body.folder || "general").trim();
  const folder = slugify(folderInput || "general");
  const targetDir = path.join(__dirname, "img", "productos", folder);
  const fs = require("fs");
  if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

  const filename = crypto.randomBytes(8).toString("hex") + "." + ext;
  fs.writeFileSync(path.join(targetDir, filename), req.file.buffer);

  const publicPath = `img/productos/${folder}/${filename}`;
  res.json({ ok: true, path: publicPath });
});

// =========================================================
// Archivos estáticos (la tienda pública y el panel admin)
// =========================================================
app.use(express.static(__dirname));

app.listen(PORT, () => {
  console.log(`Tienda Margarita Guevara corriendo en http://localhost:${PORT}`);
});
