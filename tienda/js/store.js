/* =========================================================
   MARGARITA GUEVARA — lógica de tienda
   Catálogo (desde la base de datos) + carrito (en memoria)
   + checkout por WhatsApp + sesión de usuaria/administradora
   ========================================================= */

// Número de WhatsApp por defecto (respaldo). El número real se
// administra desde el panel de administración → Configuración de
// la tienda, y se guarda en la base de datos.
let WHATSAPP_NUMBER = "573000000000";

// Mapa entre las claves de configuración (guardadas en la base de datos)
// y las variables CSS de la marca (definidas en :root, css/style.css).
// Así la administradora puede cambiar los colores de TODA la tienda desde
// el panel → "Apariencia", sin tocar ningún archivo de código.
const SITE_COLOR_VARS = {
  color_primary:      "--terracota",
  color_primary_dark: "--terracota-deep",
  color_gold:         "--gold",
  color_bg:           "--cream",
  color_bg_alt:       "--chalk-beige",
};

function applySiteColors(settings){
  const root = document.documentElement.style;
  Object.entries(SITE_COLOR_VARS).forEach(([key, cssVar]) => {
    if (settings[key]) root.setProperty(cssVar, settings[key]);
  });
}

async function loadSettings(){
  try {
    const res = await fetch("api/settings.php", { credentials: "include" });
    const data = await res.json();
    if (data && data.settings && data.settings.whatsapp_number) {
      WHATSAPP_NUMBER = data.settings.whatsapp_number;
    }
    if (data && data.settings) {
      applySiteColors(data.settings);
    }
  } catch (err) {
    console.error("No se pudo cargar la configuración, usando WhatsApp de respaldo:", err);
  }
}

// El catálogo se carga desde api/products.php (la base de datos).
// Así, cuando la administradora agrega o edita un producto desde el
// panel, se ve reflejado en la tienda al instante.
//
// Si todavía no está conectada la base de datos (por ejemplo, si
// estás probando el archivo directamente en tu computador, o el
// hosting aún no está configurado), se usa este catálogo de
// RESPALDO para que la tienda nunca se vea vacía. Tiene exactamente
// los mismos productos e imágenes originales — no se quitó nada.
const FALLBACK_PRODUCTS = [
  {
    id: "alpargatas-clasicas", name: "Alpargatas Clásicas", category: "calzado",
    tag: "Más vendida", price: 89900, oldPrice: null,
    desc: "Alpargata plana en suede suave con suela de yute trenzado a mano. Ligera, cómoda para todo el día y disponible en 12 colores para combinar con cualquier look.",
    sizes: ["35","36","37","38","39","40"],
    colors: [
      { name: "Guayaba", hex: "#E7A6A0", img: "img/alpargatas/guayaba.jpg" },
      { name: "Negro", hex: "#2B2724", img: "img/alpargatas/negro.jpg" },
      { name: "Blanco", hex: "#F2EFE8", img: "img/alpargatas/blanco.jpg" },
      { name: "Fucsia", hex: "#C6478A", img: "img/alpargatas/fucsia.jpg" },
      { name: "Gris", hex: "#9B978F", img: "img/alpargatas/gris.jpg" },
      { name: "Jean claro", hex: "#9DB4C9", img: "img/alpargatas/jean-claro.jpg" },
      { name: "Jean medio", hex: "#5E7C97", img: "img/alpargatas/jean-medio.jpg" },
      { name: "Jean oscuro", hex: "#33465A", img: "img/alpargatas/jean-oscuro.jpg" },
      { name: "Lila", hex: "#B7A6CE", img: "img/alpargatas/lila.jpg" },
      { name: "Miel", hex: "#C79256", img: "img/alpargatas/miel.jpg" },
      { name: "Rojo", hex: "#A73429", img: "img/alpargatas/rojo.jpg" },
      { name: "Terracota", hex: "#BD5F3B", img: "img/alpargatas/terracota.jpg" }
    ]
  },
  {
    id: "alpargatas-flecos", name: "Alpargatas Flecos Natural", category: "calzado",
    tag: "Edición artesanal", price: 95900, oldPrice: 112000,
    desc: "Lienzo crudo con flecos deshilados a mano y suela de yute. Una pieza artesanal, cómoda y versátil para el día a día.",
    sizes: ["35","36","37","38","39","40"],
    colors: [{ name: "Crudo natural", hex: "#EDE6D6", img: "img/alpargatas-flecos/1.jpg" }],
    gallery: ["img/alpargatas-flecos/1.jpg","img/alpargatas-flecos/2.jpg","img/alpargatas-flecos/3.jpg","img/alpargatas-flecos/4.jpg"]
  },
  {
    id: "mafaldas-tejidas", name: "Mafaldas Tejidas", category: "calzado",
    tag: "Edición limitada", price: 110900, oldPrice: null,
    desc: "Mafaldas en fibra tejida a mano con correa de tobillo y hebilla en cuero. Un clásico renovado, fresco y elegante para looks de entretiempo.",
    sizes: ["35","36","37","38","39","40"],
    colors: [{ name: "Tejido natural", hex: "#C79256", img: "img/mafaldas/1.jpg" }],
    gallery: ["img/mafaldas/1.jpg","img/mafaldas/2.jpg","img/mafaldas/3.jpg","img/mafaldas/4.jpg","img/mafaldas/5.jpg","img/mafaldas/6.jpg","img/mafaldas/7.jpg"],
    video: "img/mafaldas/video.mp4"
  },
  {
    id: "sandalias-planas", name: "Sandalias Planas", category: "calzado",
    tag: "Nueva colección", price: 65900, oldPrice: null,
    desc: "Sandalia plana tipo chancla en material sintético brillante, con plantilla grabada Margarita Guevara. Ligera, cómoda y perfecta para el uso diario o la playa.",
    sizes: ["35","36","37","38","39","40"],
    colors: [
      { name: "Blanco", hex: "#F2EFE8", img: "img/sandalias-planas/blanco.jpg" },
      { name: "Negro", hex: "#171412", img: "img/sandalias-planas/negro.jpg" },
      { name: "Rojo", hex: "#B5121E", img: "img/sandalias-planas/rojo.jpg" }
    ]
  },
  {
    id: "camiseta-caleb", name: "Camiseta Caleb", category: "ropa",
    tag: "Bordado exclusivo", price: 75900, oldPrice: null,
    desc: "Camiseta 100% algodón con estampado del osito \"Caleb's Coffee\". Corte relajado, tela suave y estampado de alta duración.",
    sizes: ["XS","S","M","L","XL"],
    colors: [
      { name: "Marfil", hex: "#EFE6D3", img: "img/caleb/marfil.jpg" },
      { name: "Mantequilla", hex: "#E9D9A8", img: "img/caleb/mantequilla.jpg" },
      { name: "Chocolate", hex: "#5B4030", img: "img/caleb/chocolate.jpg" },
      { name: "Burdeos", hex: "#5E1F27", img: "img/caleb/burdeos.jpg" }
    ]
  },
  {
    id: "camiseta-carlota", name: "Camiseta Carlota", category: "ropa",
    tag: "Bordado exclusivo", price: 75900, oldPrice: null,
    desc: "Camiseta 100% algodón con estampado de la osita \"Carlota\", con moño y bolso a juego. Corte relajado y tela suave.",
    sizes: ["XS","S","M","L","XL"],
    colors: [
      { name: "Marfil", hex: "#EFE6D3", img: "img/carlota/marfil.jpg" },
      { name: "Mantequilla", hex: "#E9D9A8", img: "img/carlota/mantequilla.jpg" },
      { name: "Chocolate", hex: "#5B4030", img: "img/carlota/chocolate.jpg" },
      { name: "Burdeos", hex: "#5E1F27", img: "img/carlota/burdeos.jpg" }
    ]
  },
  {
    id: "camiseta-emilio", name: "Camiseta Emilio", category: "ropa",
    tag: "Bordado exclusivo", price: 75900, oldPrice: null,
    desc: "Camiseta 100% algodón con estampado del osito \"Emilio\". Corte relajado, tela suave y estampado de alta duración.",
    sizes: ["XS","S","M","L","XL"],
    colors: [
      { name: "Marfil", hex: "#EFE6D3", img: "img/emilio/marfil.jpg" },
      { name: "Mantequilla", hex: "#E9D9A8", img: "img/emilio/mantequilla.jpg" },
      { name: "Chocolate", hex: "#5B4030", img: "img/emilio/chocolate.jpg" },
      { name: "Burdeos", hex: "#5E1F27", img: "img/emilio/burdeos.jpg" }
    ]
  },
  {
    id: "camiseta-ramon", name: "Camiseta Ramón", category: "ropa",
    tag: "Bordado exclusivo", price: 75900, oldPrice: null,
    desc: "Camiseta 100% algodón con estampado del osito \"Ramón\". Corte relajado, tela suave y estampado de alta duración.",
    sizes: ["XS","S","M","L","XL"],
    colors: [
      { name: "Marfil", hex: "#EFE6D3", img: "img/ramon/marfil.jpg" },
      { name: "Mantequilla", hex: "#E9D9A8", img: "img/ramon/mantequilla.jpg" },
      { name: "Chocolate", hex: "#5B4030", img: "img/ramon/chocolate.jpg" },
      { name: "Burdeos", hex: "#5E1F27", img: "img/ramon/burdeos.jpg" }
    ]
  }
];

let PRODUCTS = [];

async function loadProducts(){
  try {
    const res = await fetch("api/products.php", { credentials: "include" });
    const data = await res.json();
    const list = (data && data.products) ? data.products : [];
    PRODUCTS = list.length ? list : FALLBACK_PRODUCTS;
  } catch (err) {
    console.error("No se pudo conectar con la base de datos, usando catálogo de respaldo:", err);
    PRODUCTS = FALLBACK_PRODUCTS;
  }
}

const money = (n) => "$" + n.toLocaleString("es-CO");
const escapeHtml = (str) => String(str ?? "").replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[c]));

// ---------------------------------------------------------
// Estado del carrito (en memoria — se reinicia al recargar)
// ---------------------------------------------------------
let cart = [];
let activeProduct = null;
let activeColorIdx = 0;
let activeSizeIdx = 0;
let activeQty = 1;

function cartKey(productId, color, size){ return `${productId}__${color}__${size}`; }

function addToCart(product, color, size, qty){
  const key = cartKey(product.id, color, size);
  const existing = cart.find(i => i.key === key);
  if (existing){
    existing.qty += qty;
  } else {
    cart.push({
      key, id: product.id, name: product.name, price: product.price,
      color, size, qty, img: (product.colors.find(c=>c.name===color) || product.colors[0]).img
    });
  }
  renderCart();
  showToast(`${product.name} añadida a tu bolsa`);
  openCart();
}

function removeFromCart(key){
  cart = cart.filter(i => i.key !== key);
  renderCart();
}

function changeQty(key, delta){
  const item = cart.find(i => i.key === key);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0){ removeFromCart(key); return; }
  renderCart();
}

function cartTotal(){ return cart.reduce((s,i) => s + i.price * i.qty, 0); }
function cartCount(){ return cart.reduce((s,i) => s + i.qty, 0); }

function renderCart(){
  const countEls = document.querySelectorAll(".cart-count");
  countEls.forEach(el => el.textContent = cartCount());

  const itemsEl = document.getElementById("cartItems");
  const footEl = document.getElementById("cartFoot");

  if (cart.length === 0){
    itemsEl.innerHTML = `
      <div class="cart-empty">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 6h2l2.4 12.2a2 2 0 0 0 2 1.6h8.6a2 2 0 0 0 2-1.6L22 8H6"/><circle cx="9" cy="21" r="1"/><circle cx="18" cy="21" r="1"/></svg>
        <p>Tu bolsa está vacía.<br>Explora la colección y encuentra tu próxima pieza favorita.</p>
      </div>`;
    footEl.style.display = "none";
    return;
  }

  footEl.style.display = "block";
  itemsEl.innerHTML = cart.map(item => `
    <div class="cart-item">
      <img src="${item.img}" alt="${escapeHtml(item.name)}">
      <div class="cart-item-info">
        <h5>${escapeHtml(item.name)}</h5>
        <span>${escapeHtml(item.color)} · Talla ${escapeHtml(item.size)}</span>
        <div class="cart-item-row">
          <div class="cart-item-qty">
            <button onclick="changeQty('${item.key}', -1)" aria-label="Quitar una unidad">–</button>
            <span>${item.qty}</span>
            <button onclick="changeQty('${item.key}', 1)" aria-label="Añadir una unidad">+</button>
          </div>
          <strong>${money(item.price * item.qty)}</strong>
        </div>
        <button class="cart-item-remove" onclick="removeFromCart('${item.key}')">Eliminar</button>
      </div>
    </div>
  `).join("");

  document.getElementById("cartSubtotal").textContent = money(cartTotal());
}

function openCart(){
  document.getElementById("cartOverlay").classList.add("open");
  document.getElementById("cartDrawer").classList.add("open");
}
function closeCart(){
  document.getElementById("cartOverlay").classList.remove("open");
  document.getElementById("cartDrawer").classList.remove("open");
}

function checkoutWhatsApp(){
  if (cart.length === 0) return;
  let msg = "¡Hola Margarita Guevara! Quiero hacer este pedido:%0A%0A";
  cart.forEach(i => {
    msg += `• ${i.name} — ${i.color}, talla ${i.size} x${i.qty} — ${money(i.price*i.qty)}%0A`;
  });
  msg += `%0ATotal: ${money(cartTotal())}%0A%0A¿Me confirman disponibilidad y forma de envío?`;
  window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${msg}`, "_blank");
}

// ---------------------------------------------------------
// Render del catálogo
// ---------------------------------------------------------
function productCardHTML(p){
  const img = p.colors[0].img;
  return `
    <article class="product-card${p.soldOut ? ' is-sold-out' : ''}" data-category="${p.category}">
      <div class="product-media" onclick="openProduct('${p.id}')">
        ${p.soldOut ? `<span class="product-tag sold-out-tag">Agotado</span>` : (p.tag ? `<span class="product-tag">${escapeHtml(p.tag)}</span>` : "")}
        <img src="${img}" alt="${escapeHtml(p.name)}" loading="lazy">
        <button class="product-quickadd" onclick="event.stopPropagation(); openProduct('${p.id}')" aria-label="Ver producto">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 5v14M5 12h14"/></svg>
        </button>
      </div>
      <div class="product-info">
        <span class="p-cat">${p.category === "calzado" ? "Calzado" : "Ropa"}</span>
        <h4 onclick="openProduct('${p.id}')">${escapeHtml(p.name)}</h4>
        <div class="swatches">
          ${p.colors.slice(0,6).map(c => `<span class="swatch" style="background:${c.hex}" title="${escapeHtml(c.name)}"></span>`).join("")}
          ${p.colors.length > 6 ? `<span style="font-size:.7rem;color:var(--neutral);align-self:center;">+${p.colors.length-6}</span>` : ""}
        </div>
        <div class="p-price">${p.oldPrice ? `<span class="old">${money(p.oldPrice)}</span>` : ""}${money(p.price)}</div>
      </div>
    </article>
  `;
}

function renderGrid(filter = "todos"){
  const grid = document.getElementById("productGrid");
  const list = filter === "todos" ? PRODUCTS : PRODUCTS.filter(p => p.category === filter);
  grid.innerHTML = list.map(productCardHTML).join("");
  grid.querySelectorAll(".product-card").forEach((card, i) => {
    card.style.animationDelay = `${i * 60}ms`;
  });
}

function setupFilters(){
  const btns = document.querySelectorAll(".filter-btn");
  btns.forEach(btn => {
    btn.addEventListener("click", () => {
      btns.forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      renderGrid(btn.dataset.filter);
    });
  });
}

// ---------------------------------------------------------
// Modal de producto
// ---------------------------------------------------------
function openProduct(id){
  const p = PRODUCTS.find(p => p.id === id);
  if (!p) return;
  activeProduct = p;
  activeColorIdx = 0;
  activeSizeIdx = 0;
  activeQty = 1;
  renderModal();
  document.getElementById("productModalOverlay").classList.add("open");
  document.body.style.overflow = "hidden";
}

function closeProduct(){
  document.getElementById("productModalOverlay").classList.remove("open");
  document.body.style.overflow = "";
}

function renderModal(){
  const p = activeProduct;
  const gallery = p.gallery || p.colors.map(c => c.img);
  const mainImg = p.gallery ? p.gallery[0] : p.colors[activeColorIdx].img;

  document.getElementById("modalBody").innerHTML = `
    <button class="modal-close" onclick="closeProduct()" aria-label="Cerrar">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M18 6 6 18M6 6l12 12"/></svg>
    </button>
    <div class="modal-gallery">
      <div class="modal-gallery-main" id="modalGalleryMain"><img id="modalMainImg" src="${mainImg}" alt="${escapeHtml(p.name)}"></div>
      <div class="modal-thumbs">
        ${gallery.map((src,i) => `<img src="${src}" class="${i===0?'active':''}" onclick="setModalImage(this,'${src}')">`).join("")}
        ${p.video ? `<div class="modal-thumb-video" onclick="setModalVideo(this)" title="Ver video" aria-label="Ver video del producto">
          <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
        </div>` : ""}
      </div>
    </div>
    <div class="modal-details">
      <span class="p-cat">${p.category === "calzado" ? "Calzado" : "Ropa"}</span>
      <h3>${escapeHtml(p.name)}</h3>
      <div class="modal-price">${money(p.price)}</div>
      <p class="modal-desc">${escapeHtml(p.desc)}</p>

      <div class="modal-option-label">Color <span id="modalColorName">${escapeHtml(p.colors[0].name)}</span></div>
      <div class="modal-swatches" id="modalSwatches">
        ${p.colors.map((c,i) => `<button style="background:${c.hex}" class="${i===0?'active':''}" title="${escapeHtml(c.name)}" onclick="selectColor(${i})"></button>`).join("")}
      </div>

      <div class="modal-option-label">Talla</div>
      <div class="modal-swatches" id="modalSizes">
        ${p.sizes.map((s,i) => `<button style="width:auto;border-radius:8px;padding:0 12px;font-size:.8rem;background:var(--white-beige);color:var(--peanut);${i===0?'outline:2px solid var(--terracota);':''}" onclick="selectSize(${i}, this)">${s}</button>`).join("")}
      </div>

      <div class="qty-row">
        <div class="qty-control">
          <button onclick="changeModalQty(-1)">–</button>
          <span id="modalQty">1</span>
          <button onclick="changeModalQty(1)">+</button>
        </div>
      </div>

      <div class="modal-actions">
        ${p.soldOut
          ? `<button class="btn btn-primary btn-block" disabled style="opacity:.5;cursor:not-allowed;">Agotado</button>`
          : `<button class="btn btn-primary btn-block" onclick="addActiveToCart()">Añadir a la bolsa</button>`}
      </div>
      <div class="stock-note">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6 9 17l-5-5"/></svg>
        ${p.soldOut ? "Sin unidades disponibles por ahora" : "Hecho a pedido · Envío en 2-5 días hábiles"}
      </div>
    </div>
  `;
}

function setModalImage(el, src){
  document.getElementById("modalGalleryMain").innerHTML = `<img id="modalMainImg" src="${src}" alt="">`;
  document.querySelectorAll(".modal-thumbs img, .modal-thumb-video").forEach(i => i.classList.remove("active"));
  el.classList.add("active");
}

function setModalVideo(el){
  const p = activeProduct;
  if (!p.video) return;
  document.getElementById("modalGalleryMain").innerHTML = `<video src="${p.video}" controls playsinline></video>`;
  document.querySelectorAll(".modal-thumbs img, .modal-thumb-video").forEach(i => i.classList.remove("active"));
  el.classList.add("active");
}

function selectColor(i){
  activeColorIdx = i;
  const p = activeProduct;
  document.getElementById("modalColorName").textContent = p.colors[i].name;
  document.querySelectorAll("#modalSwatches button").forEach((b,idx) => b.classList.toggle("active", idx===i));
  if (!p.gallery){
    document.getElementById("modalGalleryMain").innerHTML = `<img id="modalMainImg" src="${p.colors[i].img}" alt="${escapeHtml(p.name)}">`;
    document.querySelectorAll(".modal-thumbs img, .modal-thumb-video").forEach(t => t.classList.remove("active"));
  }
}

function selectSize(i, el){
  activeSizeIdx = i;
  document.querySelectorAll("#modalSizes button").forEach(b => b.style.outline = "none");
  el.style.outline = "2px solid var(--terracota)";
}

function changeModalQty(delta){
  activeQty = Math.max(1, activeQty + delta);
  document.getElementById("modalQty").textContent = activeQty;
}

function addActiveToCart(){
  const p = activeProduct;
  addToCart(p, p.colors[activeColorIdx].name, p.sizes[activeSizeIdx], activeQty);
  closeProduct();
}

// ---------------------------------------------------------
// Toast
// ---------------------------------------------------------
let toastTimer;
function showToast(msg){
  const t = document.getElementById("toast");
  t.querySelector("span").textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
}

// ---------------------------------------------------------
// Init
// ---------------------------------------------------------
document.addEventListener("DOMContentLoaded", async () => {
  await Promise.all([loadProducts(), loadSettings()]);
  renderGrid("todos");
  setupFilters();
  renderCart();

  document.getElementById("cartToggle").addEventListener("click", openCart);
  document.getElementById("cartClose").addEventListener("click", closeCart);
  document.getElementById("cartOverlay").addEventListener("click", closeCart);
  document.getElementById("checkoutBtn").addEventListener("click", checkoutWhatsApp);
  document.getElementById("productModalOverlay").addEventListener("click", (e) => {
    if (e.target.id === "productModalOverlay") closeProduct();
  });

  const newsletterForm = document.getElementById("newsletterForm");
  if (newsletterForm){
    newsletterForm.addEventListener("submit", (e) => {
      e.preventDefault();
      showToast("¡Gracias por suscribirte!");
      newsletterForm.reset();
    });
  }

  const navToggle = document.getElementById("navToggle");
  if (navToggle){
    navToggle.addEventListener("click", () => {
      document.querySelector(".main-nav").classList.toggle("mobile-open");
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape"){ closeProduct(); closeCart(); }
  });

  setupScrollReveal();
  setupHeaderScroll();
  setupScrollSpy();
});

// ---------------------------------------------------------
// Pulido visual: revelado en scroll, header dinámico, scrollspy
// ---------------------------------------------------------
function setupScrollReveal(){
  const targets = document.querySelectorAll(
    ".categories .cat-grid, .shop .section-head, .shop .filters, .story-gallery, .story-copy, .reviews-head, .review-grid, .cta-band .container, .footer-grid"
  );
  targets.forEach(el => el.classList.add("reveal"));

  if (!("IntersectionObserver" in window)){
    targets.forEach(el => el.classList.add("in-view"));
    return;
  }
  const io = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting){
        entry.target.classList.add("in-view");
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15, rootMargin: "0px 0px -60px 0px" });
  targets.forEach(el => io.observe(el));
}

function setupHeaderScroll(){
  const header = document.querySelector(".site-header");
  if (!header) return;
  const onScroll = () => header.classList.toggle("scrolled", window.scrollY > 30);
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });
}

function setupScrollSpy(){
  const links = Array.from(document.querySelectorAll('.main-nav a[href^="#"]'));
  const sections = links
    .map(a => document.querySelector(a.getAttribute("href")))
    .filter(Boolean);
  if (!sections.length || !("IntersectionObserver" in window)) return;

  const io = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting){
        const id = "#" + entry.target.id;
        links.forEach(a => a.classList.toggle("active", a.getAttribute("href") === id));
      }
    });
  }, { rootMargin: "-45% 0px -50% 0px" });

  sections.forEach(s => io.observe(s));
}
