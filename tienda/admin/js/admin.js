/* =========================================================
   MARGARITA GUEVARA — Panel de administración
   ========================================================= */

let csrfToken = "";
let allProducts = [];
let colorRowCount = 0;
let galleryPaths = [];
let editingId = null; // null = creando producto nuevo

const money = (n) => "$" + Number(n).toLocaleString("es-CO");
const escapeHtml = (str) => String(str ?? "").replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[c]));

// ---------------------------------------------------------
// Sesión / acceso
// ---------------------------------------------------------
async function checkAdminSession(){
  try {
    const res = await fetch("../api/session.php", { credentials: "include" });
    const data = await res.json();
    csrfToken = data.csrfToken || "";
    if (data.user && data.user.role === "admin"){
      document.getElementById("adminWelcome").textContent = `Hola, ${data.user.name}`;
      document.getElementById("adminApp").style.display = "block";
      document.getElementById("adminGate").style.display = "none";
      await loadProductsAdmin();
      await loadSettingsAdmin();
      await loadAppearanceAdmin();
      resetColorRows();
      addColorRow();
    } else {
      document.getElementById("adminApp").style.display = "none";
      document.getElementById("adminGate").style.display = "flex";
    }
  } catch (err) {
    console.error(err);
    document.getElementById("adminGate").style.display = "flex";
  }
}

document.getElementById("adminLogoutBtn").addEventListener("click", async () => {
  await fetch("../api/logout.php", { method: "POST", credentials: "include" });
  window.location.href = "../index.html";
});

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

function showFormMsg(msg, isError = true){
  const el = document.getElementById("formMsg");
  el.textContent = msg;
  el.className = "admin-msg" + (isError ? " error" : " success");
  el.style.display = "block";
}
function hideFormMsg(){
  document.getElementById("formMsg").style.display = "none";
}

// ---------------------------------------------------------
// Configuración de la tienda (número de WhatsApp)
// ---------------------------------------------------------
async function loadSettingsAdmin(){
  try {
    const res = await fetch("../api/settings.php", { credentials: "include" });
    const data = await res.json();
    if (data.ok && data.settings.whatsapp_number){
      document.getElementById("s_whatsapp").value = data.settings.whatsapp_number;
    }
  } catch (err) {
    console.error(err);
  }
}

document.getElementById("settingsForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msgEl = document.getElementById("settingsMsg");
  msgEl.style.display = "none";
  try {
    const res = await fetch("../api/settings.php", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
      body: JSON.stringify({ whatsapp_number: document.getElementById("s_whatsapp").value }),
    });
    const data = await res.json();
    if (!data.ok){
      msgEl.textContent = data.error || "No se pudo guardar.";
      msgEl.className = "admin-msg error";
      msgEl.style.display = "block";
      return;
    }
    showToast("Número de WhatsApp actualizado");
  } catch (err) {
    console.error(err);
    msgEl.textContent = "Error de conexión al guardar.";
    msgEl.className = "admin-msg error";
    msgEl.style.display = "block";
  }
});

// ---------------------------------------------------------
// Apariencia (colores de toda la tienda)
// ---------------------------------------------------------
const APPEARANCE_FIELDS = {
  color_primary:      "c_primary",
  color_primary_dark: "c_primary_dark",
  color_gold:         "c_gold",
  color_bg:           "c_bg",
  color_bg_alt:       "c_bg_alt",
};

async function loadAppearanceAdmin(){
  try {
    const res = await fetch("../api/settings.php", { credentials: "include" });
    const data = await res.json();
    if (!data.ok) return;
    Object.entries(APPEARANCE_FIELDS).forEach(([key, inputId]) => {
      if (data.settings[key]) document.getElementById(inputId).value = data.settings[key];
    });
  } catch (err) {
    console.error(err);
  }
}

document.getElementById("appearanceForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msgEl = document.getElementById("appearanceMsg");
  msgEl.style.display = "none";

  const body = {};
  Object.entries(APPEARANCE_FIELDS).forEach(([key, inputId]) => {
    body[key] = document.getElementById(inputId).value;
  });

  try {
    const res = await fetch("../api/settings.php", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!data.ok){
      msgEl.textContent = data.error || "No se pudo guardar.";
      msgEl.className = "admin-msg error";
      msgEl.style.display = "block";
      return;
    }
    showToast("Colores de la tienda actualizados");
  } catch (err) {
    console.error(err);
    msgEl.textContent = "Error de conexión al guardar.";
    msgEl.className = "admin-msg error";
    msgEl.style.display = "block";
  }
});

// ---------------------------------------------------------
// Listar productos
// ---------------------------------------------------------
async function loadProductsAdmin(){
  try {
    const res = await fetch("../api/products.php?includeInactive=1", { credentials: "include" });
    const data = await res.json();
    allProducts = data.products || [];
    renderProductsTable();
  } catch (err) {
    console.error(err);
  }
}

function renderProductsTable(){
  const body = document.getElementById("productsTableBody");
  if (allProducts.length === 0){
    body.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--neutral); padding:24px;">Todavía no hay productos.</td></tr>`;
    return;
  }
  body.innerHTML = allProducts.map(p => `
    <tr>
      <td><img src="../${p.colors[0].img}" alt="${escapeHtml(p.name)}" class="admin-thumb"></td>
      <td>${escapeHtml(p.name)}</td>
      <td>${p.category === "calzado" ? "Calzado" : "Ropa"}</td>
      <td>${money(p.price)}${p.oldPrice ? ` <span class="admin-oldprice">${money(p.oldPrice)}</span>` : ""}</td>
      <td>${p.active ? (p.soldOut ? '<span style="color:var(--terracota-deep);font-weight:600;">Agotado</span>' : "Sí") : "No"}</td>
      <td class="admin-row-actions">
        <button type="button" class="btn btn-outline btn-sm" onclick="startEdit('${p.id}')">Editar</button>
        <button type="button" class="btn btn-sm btn-danger" onclick="deleteProduct('${p.id}')">Eliminar</button>
      </td>
    </tr>
  `).join("");
}

// ---------------------------------------------------------
// Filas de color dinámicas
// ---------------------------------------------------------
function resetColorRows(){
  document.getElementById("colorRows").innerHTML = "";
  colorRowCount = 0;
}

function addColorRow(color = null){
  const idx = colorRowCount++;
  const wrap = document.getElementById("colorRows");
  const row = document.createElement("div");
  row.className = "color-row";
  row.dataset.idx = idx;
  row.innerHTML = `
    <input type="text" class="color-name" placeholder="Nombre (ej: Rojo)" value="${color ? escapeHtml(color.name) : ""}">
    <input type="color" class="color-hex" value="${color ? color.hex : "#BD5F3B"}">
    <label class="btn btn-outline btn-sm admin-file-btn">
      Imagen
      <input type="file" class="color-file" accept="image/*" style="display:none;">
    </label>
    <img class="color-preview" src="${color ? '../' + color.img : ''}" style="${color ? '' : 'display:none;'}">
    <input type="hidden" class="color-img-path" value="${color ? color.img : ''}">
    <button type="button" class="btn btn-sm btn-danger remove-color-btn">✕</button>
  `;
  wrap.appendChild(row);

  row.querySelector(".color-file").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const path = await uploadImage(file, currentFolderName());
    if (path){
      row.querySelector(".color-img-path").value = path;
      const img = row.querySelector(".color-preview");
      img.src = "../" + path;
      img.style.display = "block";
    }
  });
  row.querySelector(".remove-color-btn").addEventListener("click", () => row.remove());
}

document.getElementById("addColorBtn").addEventListener("click", () => addColorRow());

function currentFolderName(){
  const name = document.getElementById("p_name").value.trim();
  return editingId || name || "general";
}

// ---------------------------------------------------------
// Galería
// ---------------------------------------------------------
document.getElementById("galleryFileInput").addEventListener("change", async (e) => {
  const files = Array.from(e.target.files || []);
  for (const file of files){
    const path = await uploadImage(file, currentFolderName());
    if (path) galleryPaths.push(path);
  }
  renderGalleryPreview();
  e.target.value = "";
});

function renderGalleryPreview(){
  const wrap = document.getElementById("galleryPreview");
  wrap.innerHTML = galleryPaths.map((path, i) => `
    <div class="gallery-thumb">
      <img src="../${path}" alt="Imagen de galería ${i+1}">
      <button type="button" onclick="removeGalleryImage(${i})">✕</button>
    </div>
  `).join("");
}
function removeGalleryImage(i){
  galleryPaths.splice(i, 1);
  renderGalleryPreview();
}

// ---------------------------------------------------------
// Video del producto
// ---------------------------------------------------------
document.getElementById("videoFileInput").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const path = await uploadFile(file, currentFolderName(), "video");
  if (path){
    document.getElementById("p_video").value = path;
    renderVideoPreview(path);
  }
  e.target.value = "";
});

function renderVideoPreview(path){
  const wrap = document.getElementById("videoPreviewWrap");
  if (!path){ wrap.innerHTML = ""; return; }
  wrap.innerHTML = `
    <div class="video-preview">
      <video src="../${path}" controls muted></video>
      <button type="button" onclick="removeVideo()">✕ Quitar video</button>
    </div>
  `;
}
function removeVideo(){
  document.getElementById("p_video").value = "";
  renderVideoPreview(null);
}

// ---------------------------------------------------------
// Subida de imágenes / video
// ---------------------------------------------------------
async function uploadImage(file, folder){
  return uploadFile(file, folder, "image");
}

async function uploadFile(file, folder, type = "image"){
  const fd = new FormData();
  fd.append("image", file);
  fd.append("folder", folder);
  fd.append("type", type);
  try {
    const res = await fetch("../api/upload.php", {
      method: "POST",
      credentials: "include",
      headers: { "X-CSRF-Token": csrfToken },
      body: fd,
    });
    const data = await res.json();
    if (!data.ok){ showToast(data.error || "No se pudo subir el archivo"); return null; }
    return data.path;
  } catch (err) {
    console.error(err);
    showToast("Error al subir el archivo");
    return null;
  }
}

// ---------------------------------------------------------
// Crear / editar producto
// ---------------------------------------------------------
function startEdit(id){
  const p = allProducts.find(x => x.id === id);
  if (!p) return;
  editingId = id;

  document.getElementById("formTitle").textContent = `Editando: ${p.name}`;
  document.getElementById("submitProductBtn").textContent = "Guardar cambios";
  document.getElementById("cancelEditBtn").style.display = "inline-block";
  document.getElementById("p_originalId").value = p.id;
  document.getElementById("p_name").value = p.name;
  document.getElementById("p_category").value = p.category;
  document.getElementById("p_tag").value = p.tag || "";
  document.getElementById("p_price").value = p.price;
  document.getElementById("p_oldPrice").value = p.oldPrice || "";
  document.getElementById("p_sizes").value = (p.sizes || []).join(",");
  document.getElementById("p_desc").value = p.desc || "";
  document.getElementById("p_active").checked = !!p.active;
  document.getElementById("p_soldOut").checked = !!p.soldOut;

  resetColorRows();
  (p.colors || []).forEach(c => addColorRow(c));

  galleryPaths = Array.isArray(p.gallery) ? [...p.gallery] : [];
  renderGalleryPreview();

  document.getElementById("p_video").value = p.video || "";
  renderVideoPreview(p.video || null);

  hideFormMsg();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.getElementById("cancelEditBtn").addEventListener("click", resetForm);

function resetForm(){
  editingId = null;
  document.getElementById("productForm").reset();
  document.getElementById("p_active").checked = true;
  document.getElementById("p_soldOut").checked = false;
  document.getElementById("formTitle").textContent = "Agregar nuevo producto";
  document.getElementById("submitProductBtn").textContent = "Crear producto";
  document.getElementById("cancelEditBtn").style.display = "none";
  document.getElementById("p_originalId").value = "";
  resetColorRows();
  addColorRow();
  galleryPaths = [];
  renderGalleryPreview();
  document.getElementById("p_video").value = "";
  renderVideoPreview(null);
  hideFormMsg();
}

document.getElementById("productForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  hideFormMsg();

  const sizes = document.getElementById("p_sizes").value
    .split(",").map(s => s.trim()).filter(Boolean);

  const colors = Array.from(document.querySelectorAll("#colorRows .color-row")).map(row => ({
    name: row.querySelector(".color-name").value.trim(),
    hex: row.querySelector(".color-hex").value,
    img: row.querySelector(".color-img-path").value.trim(),
  }));

  if (colors.some(c => !c.name || !c.img)){
    showFormMsg("Cada color necesita un nombre y una imagen subida.");
    return;
  }

  const payload = {
    name: document.getElementById("p_name").value.trim(),
    category: document.getElementById("p_category").value,
    tag: document.getElementById("p_tag").value.trim(),
    price: Number(document.getElementById("p_price").value),
    oldPrice: document.getElementById("p_oldPrice").value ? Number(document.getElementById("p_oldPrice").value) : null,
    desc: document.getElementById("p_desc").value.trim(),
    sizes,
    colors,
    gallery: galleryPaths.length ? galleryPaths : null,
    video: document.getElementById("p_video").value.trim() || null,
    active: document.getElementById("p_active").checked,
    soldOut: document.getElementById("p_soldOut").checked,
  };

  try {
    const url = editingId ? `../api/products.php?id=${encodeURIComponent(editingId)}` : "../api/products.php";
    const res = await fetch(url, {
      method: editingId ? "PUT" : "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!data.ok){ showFormMsg(data.error || "No se pudo guardar el producto."); return; }

    showToast(editingId ? "Producto actualizado" : "Producto creado");
    resetForm();
    await loadProductsAdmin();
  } catch (err) {
    console.error(err);
    showFormMsg("Error de conexión al guardar el producto.");
  }
});

async function deleteProduct(id){
  const p = allProducts.find(x => x.id === id);
  if (!p) return;
  if (!confirm(`¿Eliminar "${p.name}" de la tienda? Esta acción no se puede deshacer.`)) return;

  try {
    const res = await fetch(`../api/products.php?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
      credentials: "include",
      headers: { "X-CSRF-Token": csrfToken },
    });
    const data = await res.json();
    if (!data.ok){ showToast(data.error || "No se pudo eliminar."); return; }
    showToast("Producto eliminado");
    await loadProductsAdmin();
  } catch (err) {
    console.error(err);
    showToast("Error de conexión al eliminar.");
  }
}

document.addEventListener("DOMContentLoaded", checkAdminSession);
