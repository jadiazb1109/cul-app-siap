import { initUsuariosGrid } from "./grids.js";
import { initThemes } from "./themes.js";
import { initPeriodosGrid } from "./periodos.js";
import { initTiposIdentificacionGrid } from "./tipos-identificacion.js";
import { initCatalogoDescripcion } from "./catalogos-descripcion.js";
import { showCambiarClave } from "./cambiar-clave.js";
import { initAuditoriaGrid } from "./auditoria.js";
import { initProfesionalesGrid } from "./profesionales.js";
import { initSolicitudesGrid, initSolicitudesProfesionalGrid } from "./solicitudes.js";
import { initAgendaGrid, initAgendaProfesionalGrid } from "./profesional-agenda.js";
import { initDashboardIndicadores } from "./dashboard-indicadores.js";
import { initExpedientesGrid } from "./expedientes.js";
import { tienePermiso } from "./permisos.js";
import { iniciarCargaPagina, notify } from "./devextreme-config.js";

const titles = {
  dashboard: ["Inicio", "Bienvenido al sistema"],
  "dashboard-indicadores": ["Dashboard", "Indicadores de asesoría psicológica"],
  usuarios: ["Usuarios", "Administración de cuentas"],
  roles: ["Roles", "Configuración de permisos"],
  auditoria: ["Auditoría", "Registro de operaciones"],
  profesionales: ["Profesionales", "Administración de profesionales"],
  periodos: ["Períodos", "Administración académica"],
  "tipos-identificacion": ["Tipos de identificación", "Catálogo de documentos"],
  "tipos-solicitud": ["Tipos de solicitud", "Catálogo de solicitudes"],
  "tipos-remision": ["Tipos de remisión", "Catálogo de remisiones"],
  "tipos-documento": ["Tipos de documentos", "Catálogo de documentos"],
  poblaciones: ["Poblaciones", "Poblaciones atendidas"],
  programas: ["Programas", "Programas institucionales"],
  departamentos: ["Departamentos", "Catálogo geográfico"],
  prioridades: ["Prioridades", "Catálogo de prioridades"],
  cargos: ["Cargos", "Catálogo de cargos"],
  "estados-civil": ["Estados civiles", "Catálogo de estados civiles"],
  generos: ["Géneros", "Catálogo de géneros"],
  "motivos-solicitud": ["Motivos de solicitud", "Catálogo de motivos de solicitud"],
  "estados-solicitud": ["Estados de solicitud", "Catálogo de estados de solicitud"],
  "estados-cita": ["Estados de cita", "Catálogo de estados de cita"],
  "estados-expediente": ["Estados de expediente", "Catálogo de estados de expediente"],
  "tipos-gestion": ["Tipos de gestión", "Catálogo de tipos de gestión"],
  "tipos-contacto": ["Tipos de contacto", "Catálogo de tipos de contacto"],
  "resultados-gestion": ["Resultados de gestión", "Catálogo de resultados de gestión"],
  solicitudes: ["Solicitudes", "Asesorías psicológicas"],
  agenda: ["Agenda", "Citas por período y profesional"],
  expedientes: ["Expedientes", "Historia clínica psicológica"],
  "profesional-agenda": ["Agenda", "Citas asignadas"],
  "profesional-solicitudes": ["Solicitudes", "Solicitudes asignadas"],
  "profesional-expedientes": ["Expedientes", "Historia clínica psicológica"],
  "profesional-sesiones-csp": ["Sesiones CSP", "Sesiones del profesional"],
};

const pageGroups = {
  configuracion: ["usuarios", "roles", "auditoria", "profesionales"],
  administracion: [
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
    "motivos-solicitud",
    "estados-solicitud",
    "estados-cita",
    "estados-expediente",
    "tipos-gestion",
    "tipos-contacto",
    "resultados-gestion",
  ],
  gestiones: ["tipos-gestion", "tipos-contacto", "resultados-gestion"],
  asesoria: ["agenda", "solicitudes", "expedientes", "profesional-agenda", "profesional-solicitudes", "profesional-expedientes", "profesional-sesiones-csp"],
  "profesional-menu": ["profesional-agenda", "profesional-solicitudes", "profesional-expedientes", "profesional-sesiones-csp"],
};

let currentMenuPage = null;
let personalizacionMenuInstance = null;
let mainMenuInitialized = false;
let cancelarCargaPagina;

function esperarCargaGrid(pageId, completar) {
  const element = $("#" + pageId + "-grid");
  const grid = element.length && DevExpress.ui.dxDataGrid.getInstance(element[0]);
  if (!grid) {
    completar();
    return () => {};
  }
  const source = grid.getDataSource();
  if (!source || (source.isLoaded() && !source.isLoading())) {
    completar();
    return () => {};
  }

  const finalizar = () => {
    grid.off("contentReady", alRenderizar);
    source.off("loadError", finalizar);
    source.off("loadingChanged", alCambiarCarga);
    completar();
  };
  const alRenderizar = () => {
    if (source.isLoaded() && !source.isLoading()) finalizar();
  };
  const alCambiarCarga = cargando => {
    if (!cargando && source.isLoaded()) finalizar();
  };
  grid.on("contentReady", alRenderizar);
  source.on("loadError", finalizar);
  source.on("loadingChanged", alCambiarCarga);
  alRenderizar();
  return () => {
    grid.off("contentReady", alRenderizar);
    source.off("loadError", finalizar);
    source.off("loadingChanged", alCambiarCarga);
  };
}

function menuPermitido(items) {
  return items.flatMap(item => {
    if (item.items) {
      const children = menuPermitido(item.items);
      return children.length ? [{ ...item, items: children }] : [];
    }
    return tienePermiso(item.id, "ver") ? [item] : [];
  });
}

function updateSelectedMenuStyle(event) {
  const menu = event.component.element();
  menu.find(".dx-treeview-node")
    .removeClass("dx-button dx-button-mode-contained dx-button-default");
  menu.find(".dx-treeview-node.dx-state-selected")
    .addClass("dx-button dx-button-mode-contained dx-button-default");
}

function initPersonalizacionMenu() {
  const container = $("#personalizacion-menu");
  if (!container.length || container.hasClass("dx-treeview")) return;

  personalizacionMenuInstance = container.dxTreeView({
    items: [{
      id: "personalizacion",
      text: "Personalización",
      icon: "preferences",
      expanded: false,
      items: [
        { id: "temas", text: "Estilos", icon: "color" },
        { id: "cambiar-clave", text: "Cambiar contraseña", icon: "key" },
      ],
    }],
    dataStructure: "tree",
    expandAllEnabled: false,
    expandEvent: "click",
    animationEnabled: true,
    selectionMode: "single",
    selectByClick: false,
    onSelectionChanged: updateSelectedMenuStyle,
    onItemClick: function (event) {
      if (event.itemData.items) return;
      if (event.itemData.id === "temas") {
        event.component.unselectAll();
        event.component.collapseItem("personalizacion");
        initThemes();
        return;
      }
      if (event.itemData.id === "cambiar-clave") {
        event.component.unselectAll();
        event.component.collapseItem("personalizacion");
        showCambiarClave();
        return;
      }
      if (!titles[event.itemData.id]) return;
      navigate(event.itemData.id);
      event.component.collapseItem("personalizacion");
    },
  }).dxTreeView("instance");
}

export function initNavigation(initialPageId = "dashboard") {
  if (mainMenuInitialized) {
    navigate(initialPageId, false);
    setTimeout(initPersonalizacionMenu, 0);
    return;
  }
  mainMenuInitialized = true;
  $("#main-menu").dxTreeView({
    items: menuPermitido([
      { id: "dashboard", text: "Inicio", icon: "home" },
      { id: "dashboard-indicadores", text: "Dashboard", icon: "chart" },
      {
        id: "configuracion",
        text: "Configuración",
        icon: "preferences",
        expanded: false,
        items: [
          { id: "usuarios", text: "Usuarios", icon: "group" },
          { id: "roles", text: "Roles", icon: "key" },
          { id: "auditoria", text: "Auditoría", icon: "clock" },
          { id: "profesionales", text: "Profesionales", icon: "runner" },
        ],
      },
      {
        id: "administracion",
        text: "Administración",
        icon: "product",
        expanded: false,
        items: [
          { id: "periodos", text: "Períodos", icon: "event" },
          { id: "tipos-identificacion", text: "Tipos de identificación", icon: "card" },
          { id: "tipos-solicitud", text: "Tipos de solicitud", icon: "contains" },
          { id: "tipos-remision", text: "Tipos de remisión", icon: "redo" },
          { id: "tipos-documento", text: "Tipos de documentos", icon: "columnchooser" },
          { id: "poblaciones", text: "Poblaciones", icon: "group" },
          { id: "programas", text: "Programas", icon: "box" },
          { id: "departamentos", text: "Departamentos", icon: "map" },
          { id: "prioridades", text: "Prioridades", icon: "clock" },
          { id: "cargos", text: "Cargos", icon: "detailslayout" },
          { id: "estados-civil", text: "Estados civiles", icon: "bulletlist" },
          { id: "generos", text: "Géneros", icon: "bulletlist" },
          { id: "motivos-solicitud", text: "Motivos de solicitud", icon: "taskhelpneeded" },
          { id: "estados-solicitud", text: "Estados de solicitud", icon: "bulletlist" },
          { id: "estados-cita", text: "Estados de cita", icon: "bulletlist" },
          { id: "estados-expediente", text: "Estados de expediente", icon: "bulletlist" },
          {
            id: "gestiones",
            text: "Gestiones",
            icon: "checklist",
            expanded: false,
            items: [
              { id: "tipos-gestion", text: "Tipos de gestión", icon: "bulletlist" },
              { id: "tipos-contacto", text: "Tipos de contacto", icon: "bulletlist" },
              { id: "resultados-gestion", text: "Resultados de gestión", icon: "bulletlist" },
            ],
          },
        ],
      },
      {
        id: "asesoria",
        text: "Asesoría",
        icon: "folder",
        expanded: false,
        items: [
          {
            id: "profesional-menu", text: "Profesional", icon: "runner", expanded: false,
            items: [
              { id: "profesional-agenda", text: "Agenda", icon: "event" },
              { id: "profesional-solicitudes", text: "Solicitudes", icon: "bulletlist" },
              { id: "profesional-expedientes", text: "Expedientes", icon: "folder" },
              { id: "profesional-sesiones-csp", text: "Sesiones CSP", icon: "comment" },
            ],
          },
          { id: "agenda", text: "Agenda", icon: "event" },
          { id: "solicitudes", text: "Solicitudes", icon: "event" },
          { id: "expedientes", text: "Expedientes", icon: "folder" },
        ],
      },
    ]),
    dataStructure: "tree",
    expandAllEnabled: false,
    expandEvent: "click",
    animationEnabled: true,
    selectionMode: "single",
    selectByClick: false,
    onSelectionChanged: updateSelectedMenuStyle,
    onItemClick: function (event) {
      if (event.itemData.items) return;
      if (!titles[event.itemData.id]) return;
      navigate(event.itemData.id);
    },
  });

  setTimeout(initPersonalizacionMenu, 0);

  $("#menu-toggle").off("click").on("click", function () {
    if (window.innerWidth <= 900) {
      $(".sidebar").toggleClass("open");
    } else {
      $(".sidebar").toggleClass("collapsed");
      $(".app-shell").toggleClass("sidebar-collapsed");
    }
  });
  $("#sidebar-backdrop").off("click").on("click", function () {
    $(".sidebar").removeClass("open");
  });
  navigate(initialPageId, false);

  window.addEventListener("popstate", function () {
    navigate(getRoutePage(), false);
  });
}

export function getRoutePage() {
  const match = window.location.pathname.match(
    /\/siap\/admin\/(inicio|dashboard|usuarios|roles|auditoria|profesionales|periodos|tipos-identificacion|tipos-solicitud|tipos-remision|tipos-documento|poblaciones|programas|departamentos|prioridades|cargos|estados-civil|generos|motivos-solicitud|estados-solicitud|estados-cita|estados-expediente|tipos-gestion|tipos-contacto|resultados-gestion|agenda|solicitudes|expedientes|profesional-agenda|profesional-solicitudes|profesional-expedientes|profesional-sesiones-csp)\/?$/
  );
  if (!match) return "dashboard";
  if (match[1] === "inicio") return "dashboard";
  return match[1] === "dashboard" ? "dashboard-indicadores" : match[1];
}

export function navigate(pageId, updateUrl = true) {
  if (cancelarCargaPagina) cancelarCargaPagina();
  if (!titles[pageId]) pageId = "dashboard";
  if (!tienePermiso(pageId, "ver")) {
    notify("No tiene permiso para ver esta página.", "warning");
    pageId = "dashboard";
    if (!updateUrl) window.history.replaceState({ page: pageId }, "", "/siap/admin/inicio");
  }

  if (updateUrl) {
    const routeId = pageId === "dashboard" ? "inicio" : pageId === "dashboard-indicadores" ? "dashboard" : pageId;
    window.history.pushState({ page: pageId }, "", "/siap/admin/" + routeId);
  }

  const menuInstance = $("#main-menu").dxTreeView("instance");
  if (menuInstance) syncMenuState(pageId, menuInstance);

  $(".page").removeClass("active");
  $("#" + pageId + "-page").addClass("active");
  $(".sidebar").removeClass("open");

  const carga = iniciarCargaPagina();
  let cancelada = false;
  let dejarDeEsperar = () => {};
  cancelarCargaPagina = () => {
    cancelada = true;
    dejarDeEsperar();
    carga.cancelar();
    cancelarCargaPagina = null;
  };
  try {
    let inicializacion;
    if (pageId === "usuarios") inicializacion = initUsuariosGrid();
    if (pageId === "auditoria") inicializacion = initAuditoriaGrid();
    if (pageId === "profesionales") inicializacion = initProfesionalesGrid();
    if (pageId === "solicitudes") inicializacion = initSolicitudesGrid();
    if (pageId === "agenda") inicializacion = initAgendaGrid();
    if (pageId === "expedientes") inicializacion = initExpedientesGrid();
    if (pageId === "dashboard-indicadores") inicializacion = initDashboardIndicadores();
    if (pageId === "profesional-solicitudes") inicializacion = initSolicitudesProfesionalGrid();
    if (pageId === "profesional-agenda") inicializacion = initAgendaProfesionalGrid();
    if (pageId === "periodos") inicializacion = initPeriodosGrid();
    if (pageId === "tipos-identificacion") inicializacion = initTiposIdentificacionGrid();
    initCatalogoDescripcion(pageId);
    Promise.resolve(inicializacion).then(() => {
      if (!cancelada) dejarDeEsperar = esperarCargaGrid(pageId, carga.completar);
    }).catch(error => {
      if (!cancelada) {
        carga.cancelar();
        notify("No fue posible cargar la página: " + error.message, "error");
      }
    });
  } catch (error) {
    carga.cancelar();
    throw error;
  }
}

function syncMenuState(pageId, menuInstance) {
  if (currentMenuPage === pageId) return;
  currentMenuPage = pageId;
  menuInstance.unselectAll();

  Object.entries(pageGroups).forEach(function ([groupId, pageIds]) {
    const shouldExpand = pageIds.includes(pageId);
    if (shouldExpand) menuInstance.expandItem(groupId);
    else menuInstance.collapseItem(groupId);
  });

  if (pageId === "dashboard") {
    menuInstance.selectItem("dashboard");
  } else {
    menuInstance.selectItem(pageId);
  }

  const personalizacionMenu = personalizacionMenuInstance;
  if (personalizacionMenu) {
    personalizacionMenu.unselectAll();
  }
}
