/* =========================================================
   MARGARITA GUEVARA — sesión de usuaria / administradora
   ========================================================= */

let currentSession = null; // { id, name, email, role } o null
let csrfToken = "";

async function fetchSession(){
  try {
    const res = await fetch("api/session.php", { credentials: "include" });
    const data = await res.json();
    currentSession = data.user || null;
    csrfToken = data.csrfToken || "";
  } catch (err) {
    console.error("No se pudo comprobar la sesión:", err);
    currentSession = null;
  }
  renderAccountMenu();
}

function renderAccountMenu(){
  const menu = document.getElementById("accountMenu");
  if (!menu) return;

  if (!currentSession){
    menu.innerHTML = `
      <button type="button" onclick="openAuthModal('login')">Iniciar sesión</button>
      <button type="button" onclick="openAuthModal('register')">Crear cuenta</button>
    `;
    return;
  }

  const nameEsc = escapeHtmlSafe(currentSession.name);
  menu.innerHTML = `
    <div class="account-menu-hi">Hola, ${nameEsc}</div>
    ${currentSession.role === "admin" ? `<a href="admin/index.html">Panel de administración</a>` : ""}
    <button type="button" onclick="doLogout()">Cerrar sesión</button>
  `;
}

function escapeHtmlSafe(str){
  return String(str ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

function openAuthModal(tab = "login"){
  switchAuthTab(tab);
  document.getElementById("authModalOverlay").classList.add("open");
  document.body.style.overflow = "hidden";
  document.getElementById("accountMenu").classList.remove("open");
}

function closeAuthModal(){
  document.getElementById("authModalOverlay").classList.remove("open");
  document.body.style.overflow = "";
  hideAuthError();
}

function switchAuthTab(tab){
  const isLogin = tab === "login";
  document.getElementById("tabLogin").classList.toggle("active", isLogin);
  document.getElementById("tabRegister").classList.toggle("active", !isLogin);
  document.getElementById("loginForm").style.display = isLogin ? "flex" : "none";
  document.getElementById("registerForm").style.display = isLogin ? "none" : "flex";
  hideAuthError();
}

function showAuthError(msg){
  const el = document.getElementById("authError");
  el.textContent = msg;
  el.style.display = "block";
}
function hideAuthError(){
  const el = document.getElementById("authError");
  el.style.display = "none";
}

async function doLogout(){
  try {
    await fetch("api/logout.php", { method: "POST", credentials: "include" });
  } catch (err) { /* seguimos igual */ }
  currentSession = null;
  renderAccountMenu();
  showToast("Sesión cerrada");
}

document.addEventListener("DOMContentLoaded", () => {
  fetchSession();

  const accountToggle = document.getElementById("accountToggle");
  const accountMenu = document.getElementById("accountMenu");
  if (accountToggle){
    accountToggle.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!currentSession){
        openAuthModal("login");
      } else {
        accountMenu.classList.toggle("open");
      }
    });
  }
  document.addEventListener("click", (e) => {
    if (accountMenu && !accountMenu.contains(e.target) && e.target !== accountToggle){
      accountMenu.classList.remove("open");
    }
  });

  document.getElementById("authModalOverlay").addEventListener("click", (e) => {
    if (e.target.id === "authModalOverlay") closeAuthModal();
  });

  document.getElementById("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    hideAuthError();
    const fd = new FormData(e.target);
    try {
      const res = await fetch("api/login.php", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: fd.get("email"), password: fd.get("password") }),
      });
      const data = await res.json();
      if (!data.ok){ showAuthError(data.error || "No se pudo iniciar sesión."); return; }
      currentSession = data.user;
      await fetchSession();
      closeAuthModal();
      showToast(`¡Bienvenida, ${data.user.name}!`);
      e.target.reset();
    } catch (err) {
      showAuthError("Error de conexión. Intenta de nuevo.");
    }
  });

  document.getElementById("registerForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    hideAuthError();
    const fd = new FormData(e.target);
    try {
      const res = await fetch("api/register.php", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: fd.get("name"), email: fd.get("email"),
          password: fd.get("password"), adminCode: fd.get("adminCode"),
        }),
      });
      const data = await res.json();
      if (!data.ok){ showAuthError(data.error || "No se pudo crear la cuenta."); return; }
      currentSession = data.user;
      await fetchSession();
      closeAuthModal();
      showToast(`¡Cuenta creada! Bienvenida, ${data.user.name}!`);
      e.target.reset();
    } catch (err) {
      showAuthError("Error de conexión. Intenta de nuevo.");
    }
  });
});
