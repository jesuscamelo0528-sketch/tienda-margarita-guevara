/**
 * =========================================================
 *  MARGARITA GUEVARA — Base de datos (archivo local, sin SQLite)
 * =========================================================
 *  Antes esto usaba "better-sqlite3", que necesita compilar
 *  codigo nativo al instalar (falla muy seguido en Windows si
 *  no tienes herramientas de desarrollo instaladas).
 *
 *  Ahora todo se guarda en un archivo de texto normal
 *  (data/tienda.json) - no hay nada que compilar, funciona en
 *  cualquier computador con Node.js instalado.
 *
 *  Este archivo imita las mismas funciones que usaba el
 *  servidor (db.prepare().get/.all/.run, db.exec, db.pragma,
 *  db.transaction) para que el resto del proyecto no tenga que
 *  cambiar ni una linea.
 * =========================================================
 */
const path = require("path");
const fs = require("fs");
const bcrypt = require("bcryptjs");

const DATA_DIR = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "tienda.json");
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

// ---------------------------------------------------------
// Carga / guardado del archivo
// ---------------------------------------------------------
function loadStore() {
  if (fs.existsSync(DATA_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
    } catch (err) {
      console.error("No se pudo leer data/tienda.json, se crea uno nuevo.", err);
    }
  }
  return { users: [], products: [], settings: {}, nextUserId: 1 };
}

let store = loadStore();

function save() {
  fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2));
}

const nowIso = () => new Date().toISOString();

// ---------------------------------------------------------
// Utilidades internas sobre "tablas"
// ---------------------------------------------------------
function normalize(sql) {
  return sql.replace(/\s+/g, " ").trim();
}

function findUserByEmail(email) {
  return store.users.find((u) => u.email === email) || undefined;
}

function findProductById(id) {
  return store.products.find((p) => p.id === id) || undefined;
}

function sortedProducts(onlyActive) {
  let rows = store.products.slice();
  if (onlyActive) rows = rows.filter((p) => p.active === 1);
  rows.sort((a, b) => {
    if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
    return a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0;
  });
  return rows;
}

// ---------------------------------------------------------
// Objeto "db" con la misma forma que better-sqlite3
// ---------------------------------------------------------
const db = {
  pragma() {
    // No hace falta nada: no hay motor SQL que ajustar.
  },

  exec(sql) {
    // Se usa solo para CREATE TABLE al iniciar - con este
    // almacenamiento no hay tablas que crear, asi que no hace nada.
    void sql;
  },

  transaction(fn) {
    // No necesitamos transacciones reales para un archivo JSON
    // local de una sola tienda: solo ejecutamos la funcion y
    // guardamos al final.
    return (...args) => {
      const result = fn(...args);
      save();
      return result;
    };
  },

  prepare(sqlRaw) {
    const sql = normalize(sqlRaw);

    return {
      get(...params) {
        // ---- usuarios ----
        if (sql === "SELECT * FROM users WHERE email = ?") {
          return findUserByEmail(params[0]);
        }
        if (sql === "SELECT id FROM users WHERE email = ?") {
          const u = findUserByEmail(params[0]);
          return u ? { id: u.id } : undefined;
        }
        if (sql === "SELECT COUNT(*) AS n FROM users") {
          return { n: store.users.length };
        }

        // ---- productos ----
        if (sql === "SELECT * FROM products WHERE id = ? AND active = 1") {
          const p = findProductById(params[0]);
          return p && p.active === 1 ? p : undefined;
        }
        if (sql === "SELECT id FROM products WHERE id = ?") {
          const p = findProductById(params[0]);
          return p ? { id: p.id } : undefined;
        }
        if (sql === "SELECT * FROM products WHERE id = ?") {
          return findProductById(params[0]);
        }
        if (sql === "SELECT COUNT(*) AS n FROM products") {
          return { n: store.products.length };
        }

        // ---- ajustes ----
        if (sql === "SELECT COUNT(*) AS n FROM settings") {
          return { n: Object.keys(store.settings).length };
        }

        throw new Error("Consulta no reconocida (get): " + sql);
      },

      all(...params) {
        if (sql === "SELECT * FROM products ORDER BY sort_order ASC, created_at ASC") {
          return sortedProducts(false);
        }
        if (sql === "SELECT * FROM products WHERE active = 1 ORDER BY sort_order ASC, created_at ASC") {
          return sortedProducts(true);
        }
        if (sql === "SELECT setting_key, setting_value FROM settings") {
          return Object.entries(store.settings).map(([setting_key, setting_value]) => ({
            setting_key,
            setting_value,
          }));
        }
        throw new Error("Consulta no reconocida (all): " + sql);
      },

      run(...args) {
        // ---- crear usuario ----
        if (sql === "INSERT INTO users (name, email, password_hash, role) VALUES (?,?,?,?)") {
          const [name, email, password_hash, role] = args;
          const id = store.nextUserId++;
          store.users.push({
            id,
            name,
            email,
            password_hash,
            role,
            created_at: nowIso(),
          });
          save();
          return { lastInsertRowid: id };
        }

        // ---- sembrar un ajuste (sin conflicto) ----
        if (sql === "INSERT INTO settings (setting_key, setting_value) VALUES (?, ?)") {
          const [k, v] = args;
          store.settings[k] = v;
          save();
          return { changes: 1 };
        }

        // ---- guardar/actualizar un ajuste (upsert) ----
        if (sql.startsWith("INSERT INTO settings") && sql.includes("ON CONFLICT")) {
          const [k, v] = args;
          store.settings[k] = v;
          save();
          return { changes: 1 };
        }

        // ---- sembrar un producto (parametros con nombre @xxx) ----
        if (sql.startsWith("INSERT INTO products") && sql.includes("@id")) {
          const item = args[0];
          store.products.push({
            id: item.id,
            name: item.name,
            category: item.category,
            tag: item.tag ?? null,
            price: item.price,
            old_price: item.old_price ?? null,
            description: item.description ?? "",
            sizes: item.sizes,
            colors: item.colors,
            gallery: item.gallery ?? null,
            video: item.video ?? null,
            active: 1,
            sold_out: 0,
            sort_order: item.sort_order ?? 100,
            created_at: nowIso(),
            updated_at: nowIso(),
          });
          save();
          return { changes: 1 };
        }

        // ---- crear producto desde el panel de administracion ----
        if (
          sql.startsWith("INSERT INTO products") &&
          sql.includes(
            "(id, name, category, tag, price, old_price, description, sizes, colors, gallery, video, active, sold_out, sort_order)"
          )
        ) {
          const [
            id, name, category, tag, price, old_price, description,
            sizes, colors, gallery, video, active, sold_out, sort_order,
          ] = args;
          store.products.push({
            id, name, category, tag, price, old_price, description,
            sizes, colors, gallery, video, active, sold_out, sort_order,
            created_at: nowIso(),
            updated_at: nowIso(),
          });
          save();
          return { changes: 1 };
        }

        // ---- editar producto ----
        if (sql.startsWith("UPDATE products SET")) {
          const [
            name, category, tag, price, old_price, description,
            sizes, colors, gallery, video, active, sold_out, sort_order, id,
          ] = args;
          const p = findProductById(id);
          if (p) {
            Object.assign(p, {
              name, category, tag, price, old_price, description,
              sizes, colors, gallery, video, active, sold_out, sort_order,
              updated_at: nowIso(),
            });
          }
          save();
          return { changes: p ? 1 : 0 };
        }

        // ---- borrar producto ----
        if (sql === "DELETE FROM products WHERE id = ?") {
          const before = store.products.length;
          store.products = store.products.filter((p) => p.id !== args[0]);
          save();
          return { changes: before - store.products.length };
        }

        throw new Error("Consulta no reconocida (run): " + sql);
      },
    };
  },
};

// ---------------------------------------------------------
// init() - igual que antes: crea los datos por defecto si
// el archivo esta vacio la primera vez que arranca la tienda.
// ---------------------------------------------------------
function init() {
  if (Object.keys(store.settings).length === 0) {
    const defaults = {
      whatsapp_number: "573000000000",
      color_primary: "#BD5F3B",
      color_primary_dark: "#9C4B2C",
      color_gold: "#B8925A",
      color_bg: "#F7F0E4",
      color_bg_alt: "#EFE4D2",
    };
    for (const [k, v] of Object.entries(defaults)) store.settings[k] = v;
  }

  if (store.users.length === 0) {
    const hash = bcrypt.hashSync("Admin123!", 10);
    store.users.push({
      id: store.nextUserId++,
      name: "Administradora",
      email: "admin@margaritaguevara.com",
      password_hash: hash,
      role: "admin",
      created_at: nowIso(),
    });
  }

  if (store.products.length === 0) {
    seedProducts();
  }

  save();
}

function seedProducts() {
  const j = (x) => JSON.stringify(x);

  const rows = [
    {
      id: "alpargatas-clasicas", name: "Alpargatas Clásicas", category: "calzado", tag: "Más vendida",
      price: 89900, old_price: null,
      description: "Alpargata plana en suede suave con suela de yute trenzado a mano. Ligera, cómoda para todo el día y disponible en 12 colores para combinar con cualquier look.",
      sizes: j(["35","36","37","38","39","40"]),
      colors: j([
        {name:"Guayaba",hex:"#E7A6A0",img:"img/alpargatas/guayaba.jpg"},
        {name:"Negro",hex:"#2B2724",img:"img/alpargatas/negro.jpg"},
        {name:"Blanco",hex:"#F2EFE8",img:"img/alpargatas/blanco.jpg"},
        {name:"Fucsia",hex:"#C6478A",img:"img/alpargatas/fucsia.jpg"},
        {name:"Gris",hex:"#9B978F",img:"img/alpargatas/gris.jpg"},
        {name:"Jean claro",hex:"#9DB4C9",img:"img/alpargatas/jean-claro.jpg"},
        {name:"Jean medio",hex:"#5E7C97",img:"img/alpargatas/jean-medio.jpg"},
        {name:"Jean oscuro",hex:"#33465A",img:"img/alpargatas/jean-oscuro.jpg"},
        {name:"Lila",hex:"#B7A6CE",img:"img/alpargatas/lila.jpg"},
        {name:"Miel",hex:"#C79256",img:"img/alpargatas/miel.jpg"},
        {name:"Rojo",hex:"#A73429",img:"img/alpargatas/rojo.jpg"},
        {name:"Terracota",hex:"#BD5F3B",img:"img/alpargatas/terracota.jpg"},
      ]),
      gallery: null, video: null, sort_order: 10,
    },
    {
      id: "alpargatas-flecos", name: "Alpargatas Flecos Natural", category: "calzado", tag: "Edición artesanal",
      price: 95900, old_price: 112000,
      description: "Lienzo crudo con flecos deshilados a mano y suela de yute. Una pieza artesanal, cómoda y versátil para el día a día.",
      sizes: j(["35","36","37","38","39","40"]),
      colors: j([{name:"Crudo natural",hex:"#EDE6D6",img:"img/alpargatas-flecos/1.jpg"}]),
      gallery: j(["img/alpargatas-flecos/1.jpg","img/alpargatas-flecos/2.jpg","img/alpargatas-flecos/3.jpg","img/alpargatas-flecos/4.jpg"]),
      video: null, sort_order: 20,
    },
    {
      id: "mafaldas-tejidas", name: "Mafaldas Tejidas", category: "calzado", tag: "Edición limitada",
      price: 110900, old_price: null,
      description: "Mafaldas en fibra tejida a mano con correa de tobillo y hebilla en cuero. Un clásico renovado, fresco y elegante para looks de entretiempo.",
      sizes: j(["35","36","37","38","39","40"]),
      colors: j([{name:"Tejido natural",hex:"#C79256",img:"img/mafaldas/1.jpg"}]),
      gallery: j(["img/mafaldas/1.jpg","img/mafaldas/2.jpg","img/mafaldas/3.jpg","img/mafaldas/4.jpg","img/mafaldas/5.jpg","img/mafaldas/6.jpg","img/mafaldas/7.jpg"]),
      video: "img/mafaldas/video.mp4", sort_order: 30,
    },
    {
      id: "sandalias-planas", name: "Sandalias Planas", category: "calzado", tag: "Nueva colección",
      price: 65900, old_price: null,
      description: "Sandalia plana tipo chancla en material sintético brillante, con plantilla grabada Margarita Guevara. Ligera, cómoda y perfecta para el uso diario o la playa.",
      sizes: j(["35","36","37","38","39","40"]),
      colors: j([
        {name:"Blanco",hex:"#F2EFE8",img:"img/sandalias-planas/blanco.jpg"},
        {name:"Negro",hex:"#171412",img:"img/sandalias-planas/negro.jpg"},
        {name:"Rojo",hex:"#B5121E",img:"img/sandalias-planas/rojo.jpg"},
      ]),
      gallery: null, video: null, sort_order: 35,
    },
    {
      id: "camiseta-caleb", name: "Camiseta Caleb", category: "ropa", tag: "Bordado exclusivo",
      price: 75900, old_price: null,
      description: "Camiseta 100% algodón con estampado del osito \"Caleb's Coffee\". Corte relajado, tela suave y estampado de alta duración.",
      sizes: j(["XS","S","M","L","XL"]),
      colors: j([
        {name:"Marfil",hex:"#EFE6D3",img:"img/caleb/marfil.jpg"},
        {name:"Mantequilla",hex:"#E9D9A8",img:"img/caleb/mantequilla.jpg"},
        {name:"Chocolate",hex:"#5B4030",img:"img/caleb/chocolate.jpg"},
        {name:"Burdeos",hex:"#5E1F27",img:"img/caleb/burdeos.jpg"},
      ]),
      gallery: null, video: null, sort_order: 40,
    },
    {
      id: "camiseta-carlota", name: "Camiseta Carlota", category: "ropa", tag: "Bordado exclusivo",
      price: 75900, old_price: null,
      description: "Camiseta 100% algodón con estampado de la osita \"Carlota\", con moño y bolso a juego. Corte relajado y tela suave.",
      sizes: j(["XS","S","M","L","XL"]),
      colors: j([
        {name:"Marfil",hex:"#EFE6D3",img:"img/carlota/marfil.jpg"},
        {name:"Mantequilla",hex:"#E9D9A8",img:"img/carlota/mantequilla.jpg"},
        {name:"Chocolate",hex:"#5B4030",img:"img/carlota/chocolate.jpg"},
        {name:"Burdeos",hex:"#5E1F27",img:"img/carlota/burdeos.jpg"},
      ]),
      gallery: null, video: null, sort_order: 50,
    },
    {
      id: "camiseta-emilio", name: "Camiseta Emilio", category: "ropa", tag: "Bordado exclusivo",
      price: 75900, old_price: null,
      description: "Camiseta 100% algodón con estampado del osito \"Emilio\". Corte relajado, tela suave y estampado de alta duración.",
      sizes: j(["XS","S","M","L","XL"]),
      colors: j([
        {name:"Marfil",hex:"#EFE6D3",img:"img/emilio/marfil.jpg"},
        {name:"Mantequilla",hex:"#E9D9A8",img:"img/emilio/mantequilla.jpg"},
        {name:"Chocolate",hex:"#5B4030",img:"img/emilio/chocolate.jpg"},
        {name:"Burdeos",hex:"#5E1F27",img:"img/emilio/burdeos.jpg"},
      ]),
      gallery: null, video: null, sort_order: 60,
    },
    {
      id: "camiseta-ramon", name: "Camiseta Ramón", category: "ropa", tag: "Bordado exclusivo",
      price: 75900, old_price: null,
      description: "Camiseta 100% algodón con estampado del osito \"Ramón\". Corte relajado, tela suave y estampado de alta duración.",
      sizes: j(["XS","S","M","L","XL"]),
      colors: j([
        {name:"Marfil",hex:"#EFE6D3",img:"img/ramon/marfil.jpg"},
        {name:"Mantequilla",hex:"#E9D9A8",img:"img/ramon/mantequilla.jpg"},
        {name:"Chocolate",hex:"#5B4030",img:"img/ramon/chocolate.jpg"},
        {name:"Burdeos",hex:"#5E1F27",img:"img/ramon/burdeos.jpg"},
      ]),
      gallery: null, video: null, sort_order: 70,
    },
  ];

  for (const item of rows) {
    store.products.push({
      id: item.id,
      name: item.name,
      category: item.category,
      tag: item.tag ?? null,
      price: item.price,
      old_price: item.old_price ?? null,
      description: item.description ?? "",
      sizes: item.sizes,
      colors: item.colors,
      gallery: item.gallery ?? null,
      video: item.video ?? null,
      active: 1,
      sold_out: 0,
      sort_order: item.sort_order ?? 100,
      created_at: nowIso(),
      updated_at: nowIso(),
    });
  }
}

module.exports = { db, init };
