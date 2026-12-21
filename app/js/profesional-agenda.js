import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG, addGridAction, createGridNotifications, exportDataGridToExcel } from "./devextreme-config.js";
import { tienePermiso } from "./permisos.js";
import { abrirGestionCita } from "./profesional-citas-gestion.js";
import { abrirConsultaCita } from "./citas-consulta.js";

const notifications = createGridNotifications();

function colorPrioridad(prioridad) {
  const nombre = String(prioridad || "").trim().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").toUpperCase();
  const colores = { ALTA: "#b42318", MEDIA: "#a15c00", BAJA: "#237a45" };
  if (colores[nombre]) return colores[nombre];
  if (!nombre) return "#555";
  let hash = 0;
  for (const caracter of nombre) hash = (Math.imul(hash, 31) + caracter.charCodeAt(0)) >>> 0;
  return `hsl(${hash % 360}, 65%, 35%)`;
}

function crearAgenda(prefijo, rutaCitas, conFiltros) {
let grid;
let calendario;
let citas = [];
let mostrandoCalendario = false;
let seleccion;
let botonGestion;
let botonConsultar;
let botonActualizar;
let botonAplicar;
let filtroPeriodo;
let filtroProfesional;
let filtrosAplicados;
let opcionesCargadas = false;
let actualizando = false;
let posicionarHora = conFiltros;
let vistaPosicionada;
const elemento = sufijo => `#${prefijo}-${sufijo}`;
const permisoCita = (cita, accion) => tienePermiso(cita.origen === "expediente" ? "expedientes-citas" : "solicitudes-citas", accion);
const rutaDeCita = cita => cita.origen === "expediente" ? `${rutaCitas}/expedientes` : rutaCitas;

function ubicarHoraActual(componente) {
  if (!conFiltros || !$(componente.element()).is(":visible")) return;
  const vista = componente.option("currentView");
  if (!posicionarHora && vista === vistaPosicionada) return;
  posicionarHora = false;
  vistaPosicionada = vista;
  if (vista === "month") return;
  const ahora = new Date();
  const fecha = new Date(componente.option("currentDate"));
  fecha.setHours(ahora.getHours(), ahora.getMinutes(), 0, 0);
  componente.scrollTo(fecha);
}

function abrirDetalleCita(cita) {
  if (!permisoCita(cita, "consultar")) {
    notifications.warning("No tiene permiso para consultar esta cita.");
    return;
  }
  abrirConsultaCita(cita, rutaDeCita(cita));
}

function tooltipCita(modelo) {
  const cita = modelo.appointmentData;
  const inicio = new Date(cita.fecha_inicio);
  const fin = new Date(cita.fecha_fin);
  const mismoDia = inicio.getFullYear() === fin.getFullYear() &&
    inicio.getMonth() === fin.getMonth() && inicio.getDate() === fin.getDate();
  const formato = mismoDia ? "HH:mm" : "yyyy-MM-dd HH:mm";
  const horario = `${DevExpress.localization.formatDate(inicio, formato)} - ${DevExpress.localization.formatDate(fin, formato)}`;
  const item = $("<div>", { class: "dx-tooltip-appointment-item" });
  $("<div>", { class: "dx-tooltip-appointment-item-marker" })
    .append($("<div>", { class: "dx-tooltip-appointment-item-marker-body" })
      .css("background-color", colorPrioridad(cita.prioridad))).appendTo(item);
  const contenido = $("<div>", { class: "dx-tooltip-appointment-item-content" }).appendTo(item);
  $("<div>", { class: "dx-tooltip-appointment-item-content-subject" }).text(cita.solicitante).appendTo(contenido);
  $("<div>", { class: "dx-tooltip-appointment-item-content-date" }).text(horario).appendTo(contenido);
  item.on("dxclick", event => {
    event.stopPropagation();
    calendario.hideAppointmentTooltip();
    abrirDetalleCita(cita);
  });
  return item;
}

function init() {
  async function actualizar({ recargarOpciones = false } = {}) {
    if (actualizando) return;
    actualizando = true;
    if (botonActualizar) botonActualizar.option("disabled", true);
    if (botonAplicar) botonAplicar.option("disabled", true);
    try {
      if (conFiltros && (!opcionesCargadas || recargarOpciones)) await cargarOpciones(opcionesCargadas);
      seleccionarCita(null);
      await grid.clearSelection();
      await grid.refresh();
    } catch (error) {
      notifications.report(error);
    } finally {
      actualizando = false;
      if (botonActualizar) botonActualizar.option("disabled", false);
      if (botonAplicar) botonAplicar.option("disabled", !opcionesCargadas);
    }
  }

  async function cargarOpciones(conservarSeleccion = false) {
    const periodoSeleccionado = conservarSeleccion ? filtroPeriodo.option("value") : null;
    const profesionalSeleccionado = conservarSeleccion ? filtroProfesional.option("value") : null;
    const opciones = await apiRequest("/admin/agenda/opciones");
    if (!Array.isArray(opciones?.periodos) || !Array.isArray(opciones?.profesionales) ||
        !opciones.periodos.every(item => Number.isSafeInteger(item.id) && typeof item.descripcion === "string" && typeof item.activo === "boolean" && typeof item.es_actual === "boolean") ||
        !opciones.profesionales.every(item => Number.isSafeInteger(item.id) && typeof item.descripcion === "string" && typeof item.activo === "boolean")) {
      throw new Error("La respuesta de filtros de agenda no es válida.");
    }
    filtroPeriodo.option("dataSource", opciones.periodos);
    filtroProfesional.option("dataSource", opciones.profesionales);
    const actual = opciones.periodos.find(item => item.es_actual && item.activo);
    filtroPeriodo.option("value", conservarSeleccion ? periodoSeleccionado : actual?.id ?? null);
    if (conservarSeleccion) filtroProfesional.option("value", profesionalSeleccionado);
    opcionesCargadas = true;
    if (!actual && !conservarSeleccion) notifications.warning("No hay un período actual activo. Seleccione un período.");
  }

  if (grid) {
    if (conFiltros && mostrandoCalendario && calendario) {
      posicionarHora = true;
      calendario.repaint();
    }
    return actualizar({ recargarOpciones: true });
  }

  if (conFiltros) {
    const mostrarOpcion = item => item ? `${item.descripcion}${item.activo ? "" : " (Inactivo)"}` : "";
    filtroPeriodo = $(elemento("filtro-periodo")).dxSelectBox({
      ...DEVEXTREME_CONFIG.textBox, label: "Período", dataSource: [], valueExpr: "id",
      displayExpr: mostrarOpcion, searchEnabled: true, placeholder: "Seleccione un período",
    }).dxSelectBox("instance");
    filtroProfesional = $(elemento("filtro-profesional")).dxSelectBox({
      ...DEVEXTREME_CONFIG.textBox, label: "Profesional", dataSource: [], valueExpr: "id",
      displayExpr: mostrarOpcion, searchEnabled: true, placeholder: "Seleccione un profesional",
    }).dxSelectBox("instance");
    botonAplicar = $(elemento("aplicar-filtros")).dxButton({
      ...DEVEXTREME_CONFIG.modalPrimaryButton, text: "Aplicar filtros", icon: "filter", disabled: true,
      onClick: async () => {
        if (actualizando) return;
        const periodoId = filtroPeriodo.option("value");
        const profesionalId = filtroProfesional.option("value");
        if (!Number.isSafeInteger(periodoId) || !Number.isSafeInteger(profesionalId)) {
          notifications.error("Seleccione el período y el profesional para aplicar los filtros.");
          return;
        }
        filtrosAplicados = { periodo_id: periodoId, profesional_id: profesionalId };
        $(elemento("filtros-aplicados")).text(
          `Filtros aplicados: ${mostrarOpcion(filtroPeriodo.option("selectedItem"))} · ${mostrarOpcion(filtroProfesional.option("selectedItem"))}`
        );
        await actualizar();
        posicionarHora = true;
        if (calendario) {
          calendario.option("currentDate", new Date());
          if (mostrandoCalendario) {
            posicionarHora = true;
            calendario.repaint();
          }
        }
      },
    }).dxButton("instance");
  }

  function seleccionarCita(cita) {
    seleccion = cita;
    if (botonGestion) botonGestion.option({
      visible: !seleccion || permisoCita(seleccion, "gestion"),
      disabled: !seleccion,
    });
    if (botonConsultar) botonConsultar.option({
      visible: !seleccion || permisoCita(seleccion, "consultar"),
      disabled: !seleccion,
    });
    if (!cita) $(elemento("calendario")).find(".cita-seleccionada").removeClass("cita-seleccionada");
  }

  grid = $(elemento("grid")).dxDataGrid({
    ...DEVEXTREME_CONFIG.dataGrid,
    ...DEVEXTREME_CONFIG.dataGridList,
    dataSource: new DevExpress.data.CustomStore({
      key: "clave",
      load: async () => {
        try {
          const ruta = conFiltros && filtrosAplicados
            ? `${rutaCitas}?${new URLSearchParams(filtrosAplicados)}`
            : rutaCitas;
          const registros = conFiltros && !filtrosAplicados ? [] : await apiRequest(ruta);
          if (!Array.isArray(registros) || !registros.every(cita =>
            Number.isSafeInteger(cita?.id) &&
            (cita.origen === "solicitud" || cita.origen === "expediente") &&
            cita.clave === `${cita.origen}-${cita.id}`
          )) throw new Error("La respuesta de citas no es válida.");
          citas = registros;
          if (grid) grid.option("noDataText", "No hay citas activas para mostrar.");
          if (calendario) calendario.option("dataSource", citas);
          $(elemento("calendario-error")).hide().empty();
          return citas;
        } catch (error) {
          citas = [];
          if (calendario) calendario.option("dataSource", citas);
          $(elemento("calendario-error"))
            .text("No fue posible cargar las citas. " + (error?.message || String(error))).show();
          throw error;
        }
      },
    }),
    searchPanel: { visible: true, placeholder: "Buscar cita..." },
    noDataText: conFiltros ? "No hay citas activas para mostrar." : "No hay citas activas asignadas.",
    errorRowEnabled: false,
    selection: { mode: "single" },
    onSelectionChanged: event => seleccionarCita(event.selectedRowsData[0] || null),
    onDataErrorOccurred: event => {
      event.component.option("noDataText", "No fue posible cargar las citas. " + (event.error?.message || String(event.error)));
      notifications.report(event.error);
    },
    columns: [
      { dataField: "origen", caption: "Origen" },
      { dataField: "solicitud_id", caption: "Solicitud" },
      { dataField: "expediente_id", caption: "Expediente" },
      { dataField: "tipo_identificacion", caption: "Tipo de identificación" },
      { dataField: "numero_identificacion", caption: "Número de identificación" },
      { dataField: "solicitante", caption: "Solicitante" },
      { dataField: "periodo", caption: "Período" },
      { dataField: "prioridad", caption: "Prioridad" },
      { dataField: "fecha_inicio", caption: "Inicio", dataType: "datetime", format: "yyyy-MM-dd HH:mm" },
      { dataField: "fecha_fin", caption: "Fin", dataType: "datetime", format: "yyyy-MM-dd HH:mm" },
      { dataField: "estado", caption: "Estado" },
      { dataField: "usuario", caption: "Usuario" },
      { dataField: "reprogramada", caption: "Reprogramada", dataType: "boolean" },
    ],
    masterDetail: {
      enabled: true,
      template: function (container, options) {
        $("<strong>").text("Observaciones").appendTo(container);
        $("<div>").css({ whiteSpace: "pre-wrap", overflowWrap: "anywhere" })
          .text(options.data.observaciones).appendTo(container);
      },
    },
  }).dxDataGrid("instance");
  function mostrarVista(mostrarCalendario, boton) {
    mostrandoCalendario = mostrarCalendario;
    $(elemento("grid-panel")).toggle(!mostrandoCalendario);
    $(elemento("calendario-panel")).toggle(mostrandoCalendario);
    boton.option({
      icon: mostrandoCalendario ? "tableproperties" : "event",
      hint: mostrandoCalendario ? "Ver tabla" : "Ver calendario",
    });
    boton.element().attr("aria-label", mostrandoCalendario ? "Vista: ver tabla" : "Vista: ver calendario");
    if (mostrandoCalendario) {
      if (!calendario) {
        calendario = $(elemento("calendario")).dxScheduler({
          dataSource: citas,
          views: ["day", "week", "workWeek", "month"],
          currentView: "week",
          currentDate: new Date(),
          startDateExpr: "fecha_inicio",
          endDateExpr: "fecha_fin",
          textExpr: "solicitante",
          dateSerializationFormat: "yyyy-MM-ddTHH:mm:ss",
          editing: false,
          showViewSwitcher: true,
          height: 650,
          appointmentTooltipTemplate: tooltipCita,
          onContentReady: event => ubicarHoraActual(event.component),
          onAppointmentRendered: e => {
            $(e.appointmentElement).css({
              backgroundColor: colorPrioridad(e.appointmentData.prioridad),
              color: "#fff",
            }).toggleClass("cita-seleccionada", !!seleccion && seleccion.clave === e.appointmentData.clave);
          },
          onAppointmentClick: e => {
            seleccionarCita(e.appointmentData);
            $(elemento("calendario")).find(".cita-seleccionada").removeClass("cita-seleccionada");
            $(e.appointmentElement).addClass("cita-seleccionada");
          },
          onAppointmentFormOpening: e => {
            e.cancel = true;
            if (e.appointmentData) abrirDetalleCita(e.appointmentData);
          },
        }).dxScheduler("instance");
      } else {
        if (conFiltros) posicionarHora = true;
        calendario.repaint();
      }
    } else {
      grid.updateDimensions().catch(error => notifications.report(error));
    }
  }

  const botonVista = $("<div>").appendTo(elemento("actions")).dxButton({
    icon: "event",
    hint: "Ver calendario",
    stylingMode: "outlined",
    elementAttr: { "aria-label": "Vista: ver calendario" },
    onClick: event => {
      seleccionarCita(null);
      grid.clearSelection();
      mostrarVista(!mostrandoCalendario, event.component);
    },
  }).dxButton("instance");
  botonActualizar = addGridAction(elemento("actions"), "refresh", "Actualizar", actualizar);
  if (tienePermiso("solicitudes-citas", "gestion") || tienePermiso("expedientes-citas", "gestion")) {
    botonGestion = addGridAction(elemento("actions"), "checklist", "Gestionar", () => {
      if (seleccion && permisoCita(seleccion, "gestion")) void abrirGestionCita(seleccion.id, actualizar, rutaDeCita(seleccion));
    }, true);
  }
  if (tienePermiso("solicitudes-citas", "consultar") || tienePermiso("expedientes-citas", "consultar")) {
    botonConsultar = addGridAction(elemento("actions"), "search", "Consultar", () => {
      if (seleccion) abrirDetalleCita(seleccion);
    }, true);
  }
  if (tienePermiso("solicitudes-citas", "exportar") || tienePermiso("expedientes-citas", "exportar")) {
    addGridAction(elemento("actions"), "exportxlsx", "Exportar a Excel", async () => {
      try {
        if (citas.some(cita => !permisoCita(cita, "exportar"))) {
          notifications.warning("No tiene permiso para exportar todas las citas mostradas.");
          return;
        }
        await exportDataGridToExcel(grid, "agenda-citas", "Citas");
      } catch (error) {
        notifications.error("No fue posible exportar las citas: " + error.message);
      }
    });
  }
  mostrarVista(true, botonVista);
  if (conFiltros) return actualizar();
}

return init;
}

export const initAgendaProfesionalGrid = crearAgenda("profesional-agenda", "/admin/profesional/citas", false);
export const initAgendaGrid = crearAgenda("agenda", "/admin/agenda/citas", true);
