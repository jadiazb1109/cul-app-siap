import { initLogin, initLogout, showLogin } from "./auth.js";
import { clearAuth, getAuth, getAuthUserName, isAuthValid } from "./session.js";
import { initNavigation, getRoutePage } from "./navigation.js";
import { initDashboard } from "./dashboard.js";
import { finalizarCargaInicial, iniciarCargaInicial, initializeDevExtreme, notify } from "./devextreme-config.js";
import { applySessionTheme } from "./themes.js";
import { cargarPermisos } from "./permisos.js";
import { initRecuperacion, showRecuperacion } from "./recuperacion.js";
import { initSolicitudAsesoria } from "./solicitud-asesoria.js";
import { apiRequest } from "./api.js";

function showEnvironment() {
  const config = window.SIAP_CONFIG || {};
  const environment = config.environment || "No configurado";
  if (environment.trim().toUpperCase() === "PROD") return;

  if (!window.SIAP_GIT_BRANCH_BASE64) {
    throw new Error("No fue posible obtener la rama del repositorio de la aplicación.");
  }
  const branch = new TextDecoder().decode(Uint8Array.from(
    atob(window.SIAP_GIT_BRANCH_BASE64), character => character.charCodeAt(0)
  ));
  document.getElementById("environment-info").textContent =
    "Ambiente: " + environment +
    " | API configurada: " + (config.apiDisplayUrl || "No configurada") +
    " | Rama app: " + branch;
  document.querySelector(".environment-banner").classList.remove("hidden");
}

async function loadTemplate(containerId, path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error("No fue posible cargar " + path);
  document.getElementById(containerId).innerHTML = await response.text();
}

async function loadApplicationHtml() {
  await Promise.all([
    loadTemplate("login-container", "/siap/pages/login.html"),
    loadTemplate("recovery-container", "/siap/pages/recuperar-clave.html"),
    loadTemplate("solicitud-asesoria-container", "/siap/pages/solicitud-asesoria.html"),
    loadTemplate("app-container", "/siap/pages/app-shell.html"),
  ]);

  const loginView = document.querySelector("#login-view");
  const recoveryView = document.querySelector("#recovery-view");
  document.querySelector("#solicitud-asesoria-view").prepend(
    loginView.querySelector(".login-bg-decor").cloneNode(true)
  );
  recoveryView.prepend(loginView.querySelector(".login-bg-decor").cloneNode(true));
  recoveryView.querySelector(".login-background-tint").after(
    loginView.querySelector(".welcome-panel").cloneNode(true)
  );
  document.querySelector(".workspace > .theme-tint").after(
    loginView.querySelector(".login-bg-decor").cloneNode(true)
  );
  const pageContent = document.getElementById("page-content");
  const pages = [
    "dashboard",
    "dashboard-indicadores",
    "usuarios",
    "roles",
    "auditoria",
    "profesionales",
    "notificaciones",
    "eps",
    "periodos",
    "tipos-identificacion",
    "tipos-solicitud",
    "tipos-remision",
    "tipos-documento",
    "poblaciones",
    "programas",
    "departamentos",
    "prioridades",
    "cargos",
    "estados-civil",
    "generos",
    "parentescos",
    "motivos-solicitud",
    "estados-solicitud",
    "estados-cita",
    "estados-sesiones-csp",
    "estados-expediente",
    "tipos-gestion",
    "tipos-contacto",
    "resultados-gestion",
    "agenda",
    "solicitudes",
    "expedientes",
    "sesiones-csp",
    "remisiones-externas",
    "profesional-agenda",
    "profesional-solicitudes",
    "profesional-expedientes",
    "profesional-sesiones-csp",
    "profesional-remisiones-externas",
  ];
  await Promise.all(pages.map(async function (page) {
    const response = await fetch("/siap/pages/" + page + ".html");
    if (!response.ok) throw new Error("No fue posible cargar la página " + page);
    pageContent.insertAdjacentHTML("beforeend", await response.text());
  }));
  $("#app-view .panel").addClass("dx-card dx-theme-background-color dx-theme-text-color");
  $("#app-view .empty-state").addClass("dx-theme-background-color dx-theme-text-color");
}

async function showApp() {
  const auth = getAuth();
  if (!auth) {
    showLogin();
    return;
  }

  await cargarPermisos();
  if (!isAuthValid()) return;
  const nombre = getAuthUserName();
  try {
    const perfil = await apiRequest("/admin/usuarios/me/cargo");
    if (getAuth()?.access_token !== auth.access_token) return;
    if (perfil.cargo !== null && typeof perfil.cargo !== "string") {
      throw new Error("La API devolvió un cargo inválido.");
    }
    $(".profile-cargo").text(perfil.cargo || "").toggleClass("hidden", !perfil.cargo);
  } catch (error) {
    if (!isAuthValid() || getAuth()?.access_token !== auth.access_token) return;
    $(".profile-cargo").text("").addClass("hidden");
    notify("No fue posible consultar el cargo del usuario: " + error.message, "error");
  }

  document.getElementById("topbar-environment").append(document.querySelector(".environment-banner"));
  $("#login-view").addClass("hidden");
  $("#app-view").removeClass("hidden");
  $(".profile-name").text(nombre);
  const initialPage = getRoutePage();
  if (/\/login\/?$/.test(window.location.pathname) || /\/siap\/recuperar-clave\/?$/.test(window.location.pathname) || /\/siap\/?$/.test(window.location.pathname)
      || /\/siap\/admin\/cambiar-clave\/?$/.test(window.location.pathname)) {
    const routeId = initialPage === "dashboard" ? "inicio" : initialPage;
    window.history.replaceState({ page: initialPage }, "", "/siap/admin/" + routeId);
  }
  initNavigation(initialPage);
  initDashboard();
}

$(function () {
  let redirigiendo = false;
  Promise.resolve().then(async function () {
    initializeDevExtreme();
    showEnvironment();

    const path = window.location.pathname;
    if (!isAuthValid() && /^\/siap\/admin(?:\/|$)/.test(path)) {
      clearAuth();
      window.location.replace("/siap/login");
      redirigiendo = true;
      return;
    }

    await loadApplicationHtml();
    initLogin(async function () {
      iniciarCargaInicial();
      try {
        window.history.replaceState({ page: "dashboard" }, "", "/siap/admin/inicio");
        window.location.reload();
      } catch (error) {
        finalizarCargaInicial();
        throw error;
      }
    });
    initLogout(() => showLogin());

    window.addEventListener("siap:unauthorized", function () {
      clearAuth();
      showLogin();
    });

    const authValid = isAuthValid();
    const rutaActual = window.location.pathname;
    const isLoginRoute = /^\/siap\/login\/?$/.test(rutaActual);
    const isRecoveryRoute = /^\/siap\/recuperar-clave\/?$/.test(rutaActual);
    const isSolicitudRoute = /^\/siap\/solicitud-asesoria\/?$/.test(rutaActual);
    const isRootRoute = rutaActual === "/" || /^\/siap\/?$/.test(rutaActual);

    if (isSolicitudRoute) {
      document.getElementById("solicitud-iniciar-sesion").after(document.querySelector(".environment-banner"));
      $("#login-view").addClass("hidden");
      $("#solicitud-asesoria-view").removeClass("hidden");
      await initSolicitudAsesoria();
      return;
    }

    if (!authValid) {
      clearAuth();
      if (isRecoveryRoute) {
        initRecuperacion();
        showRecuperacion();
        return;
      }
      if (!isLoginRoute) {
        window.history.replaceState({ page: "login" }, "", "/siap/login");
      }
      showLogin();
      return;
    }

    if (isLoginRoute || isRootRoute) {
      window.history.replaceState({ page: "dashboard" }, "", "/siap/admin/inicio");
    }
    try {
      if (await applySessionTheme()) {
        redirigiendo = true;
        return;
      }
    } catch (error) {
      notify("No fue posible obtener el estilo del usuario: " + error.message, "error");
      if (!isAuthValid()) return;
    }
    await showApp();
  }).catch(function (error) {
    notify(error.message, "error");
    document.body.insertAdjacentHTML("afterbegin",
      '<div class="alert" style="display:block;margin:20px">' +
      $("<div>").text(error.message).html() +
      "</div>");
  }).finally(function () {
    if (!redirigiendo) finalizarCargaInicial();
  });
});
