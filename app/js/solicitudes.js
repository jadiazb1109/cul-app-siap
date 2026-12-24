import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG, addGridAction, conCargaNormal, createGridNotifications, createPersistentGridEditing, exportDataGridToExcel, notify, prepareModalGridEditor, styleGridEditPopupButtons } from "./devextreme-config.js";
import { tienePermiso } from "./permisos.js";
import { abrirDocumentosSolicitud, columnasDocumentos, visualizarDocumento } from "./solicitudes-documentos.js";
import { abrirGestionesSolicitud } from "./solicitudes-gestiones.js";
import { esSolicitudRemision } from "./solicitud-tipo.js";
import { abrirAsignacionExpediente } from "./solicitudes-expediente.js";
import { renderizarHistorial, validarHistorial, validarHistorialCita } from "./historial-estados.js";
import { abrirResultadosSolicitud, consultarResultadoPrueba, descripcionPrueba, mostrarCargaResultados, mostrarResultado, validarPruebasRealizadas } from "./solicitudes-resultados.js";

const resource = "/admin/solicitudes-asesoria";

function crearModuloSolicitudes(prefijo, profesional) {
const notifications = createGridNotifications();
let grid;
let editButton;
let detailButton;
let documentosButton;
let gestionesButton;
let asignarExpedienteButton;
let testButton;
let opcionesPromise;
let solicitudEditandoId;
let editando = false;
let categoriaEditando;
let tipoEditando;
let asignacionesOriginales;
let historialContainer;
let historialEstados = [];
let cantidadEstados = null;
let mensajeHistorial = "Cargando estados...";
let versionHistorial = 0;
let listadoPromise;

function listadoProfesional() {
  if (!listadoPromise) {
    listadoPromise = apiRequest("/admin/profesional/solicitudes").then(registros => {
      if (!Array.isArray(registros)) throw new Error("La respuesta de solicitudes no es válida.");
      return registros;
    }).catch(error => {
      listadoPromise = null;
      throw error;
    });
  }
  return listadoPromise;
}

function catalogosDeSolicitudes(registros) {
  const campos = {
    periodos: ["periodo_id", "periodo"], prioridades: ["prioridad_id", "prioridad"],
    motivos: ["motivo_id", "motivo"], estados: ["estado_id", "estado"],
    profesionales: ["profesional_id", "profesional"], tipos_identificacion: ["tipo_identificacion_id", "tipo_identificacion"],
    poblaciones: ["poblacion_id", "poblacion"], programas: ["programa_id", "programa"],
    departamentos: ["departamento_id", "departamento"],
  };
  return Object.fromEntries(Object.entries(campos).map(([nombre, [id, texto]]) => {
    const items = new Map();
    registros.forEach(registro => {
      if (registro[id] != null && registro[texto] != null) {
        items.set(registro[id], { id: registro[id], descripcion: registro[texto], categoria: registro.poblacion_categoria });
      }
    });
    return [nombre, [...items.values()]];
  }));
}

function actualizarTituloEstados() {
  if (!historialContainer) return;
  const titulo = cantidadEstados === null ? "Estados" : `Estados - ${cantidadEstados} actualizaciones`;
  historialContainer.closest(".dx-form-group").children(".dx-form-group-caption").text(titulo);
}

function mostrarHistorial() {
  if (historialContainer) renderizarHistorial(historialContainer, historialEstados, mensajeHistorial);
}

async function cargarHistorial(id) {
  const version = ++versionHistorial;
  cantidadEstados = null;
  mensajeHistorial = "Cargando estados...";
  actualizarTituloEstados();
  mostrarHistorial();
  try {
    const registros = validarHistorial(await conCargaNormal(() => apiRequest(resource + "/" + id + "/estados")));
    if (!editando || solicitudEditandoId !== id || versionHistorial !== version) return;
    historialEstados = registros;
    cantidadEstados = registros.length;
    mensajeHistorial = registros.length ? "" : "No hay cambios de estado registrados.";
    actualizarTituloEstados();
    mostrarHistorial();
  } catch (error) {
    if (!editando || solicitudEditandoId !== id || versionHistorial !== version) return;
    mensajeHistorial = "No fue posible cargar el historial de estados.";
    mostrarHistorial();
    notifications.report(error);
  }
}

function opciones() {
  if (!opcionesPromise) {
    const cargar = () => profesional && !tienePermiso("solicitudes", "ver")
      ? listadoProfesional().then(catalogosDeSolicitudes)
      : apiRequest("/admin/solicitudes-asesoria-opciones");
    opcionesPromise = (editando ? conCargaNormal(cargar) : cargar()).catch(error => {
      opcionesPromise = null;
      throw error;
    });
  }
  return opcionesPromise;
}

function catalogo(nombre) {
  return new DevExpress.data.CustomStore({
    key: "id",
    loadMode: "raw",
    load: async () => (await opciones())[nombre],
  });
}

const periodos = catalogo("periodos");
const prioridades = catalogo("prioridades");
const motivos = catalogo("motivos");
const estados = catalogo("estados");
const profesionales = catalogo("profesionales");
const tiposIdentificacion = catalogo("tipos_identificacion");
const poblaciones = catalogo("poblaciones");
const programas = catalogo("programas");
const departamentos = catalogo("departamentos");
const catalogos = [periodos, prioridades, motivos, estados, profesionales, tiposIdentificacion, poblaciones, programas, departamentos];
const descripcion = item => item ? item.descripcion + (item.activo === false ? " (inactivo)" : "") : "";
const lookup = store => ({ dataSource: store, valueExpr: "id", displayExpr: descripcion });
const requerido = message => [{ type: "required", message }];
const obligatorioPorTipo = campo => tipoEditando === "VOLUNTARIA" ||
  (campo === "correo" && tipoEditando !== "REMISION");
const requeridoPorTipo = (campo, message) => [{
  type: "custom", ignoreEmptyValue: false, reevaluate: true, message,
  validationCallback: event => !obligatorioPorTipo(campo) ||
    (typeof event.value === "string" ? Boolean(event.value.trim()) : event.value != null),
}];

function limpiarCacheCatalogos() {
  opcionesPromise = null;
  listadoPromise = null;
  catalogos.forEach(store => store.clearRawDataCache());
}

function actualizarSolicitudes(component) {
  limpiarCacheCatalogos();
  return component.refresh();
}

function payload(values) {
  const texto = value => typeof value === "string" ? value.trim() || null : value ?? null;
  return {
    periodo_id: values.periodo_id,
    prioridad_id: values.prioridad_id ?? null,
    motivo_id: values.motivo_id ?? null,
    motivo_descripcion: texto(values.motivo_descripcion),
    estado_id: values.estado_id ?? null,
    profesional_id: values.profesional_id ?? null,
    poblacion_id: values.poblacion_id,
    programa_id: values.programa_id ?? null,
    departamento_id: values.departamento_id ?? null,
    nombre_completo: texto(values.nombre_completo),
    tipo_identificacion_id: values.tipo_identificacion_id ?? null,
    numero_identificacion: texto(values.numero_identificacion),
    telefono: texto(values.telefono),
    correo: texto(values.correo),
  };
}

async function showDetail() {
  const key = grid.getSelectedRowKeys()[0];
  if (key === undefined) return;
  detailButton.option("disabled", true);
  try {
    const row = await conCargaNormal(() => apiRequest(resource + "/" + key));
    const pruebasRealizadas = validarPruebasRealizadas(row.pruebas_realizadas);
    const field = (dataField, text, colSpan = 1) => ({
      dataField, label: { text }, colSpan, editorOptions: { ...DEVEXTREME_CONFIG.textBox },
    });
    const fecha = (dataField, caption) => ({ dataField, caption, dataType: "datetime", format: "yyyy-MM-dd HH:mm" });
    const esRemision = esSolicitudRemision(row.tipo_solicitud);
    const puedeVerDocumentos = tienePermiso("solicitudes-documentos", "ver");
    const puedeVerGestiones = tienePermiso("solicitudes-gestiones", "ver");
    const host = $("<div>").appendTo("body");
    let cerrado = false;
    let gestionesPromise;
    let viendoDocumento = false;
    const grids = new Map();
    function cargarGestiones() {
      if (!gestionesPromise) {
        gestionesPromise = apiRequest(resource + "/" + key + "/gestiones").then(datos => {
          if (!Array.isArray(datos)) throw new Error("La respuesta de seguimiento no es válida.");
          return datos;
        }).catch(error => {
          gestionesPromise = null;
          throw error;
        });
      }
      return gestionesPromise;
    }
    const tabs = [
      { title: "Solicitud", icon: "detailslayout", tipo: "solicitud" },
      { title: "Documentos", icon: "attach", tipo: "documentos" },
      { title: "Gestiones", icon: "comment", tipo: "seguimiento" },
      { title: "Citas", icon: "event", tipo: "citas" },
      { title: "Test", icon: "bulletlist", tipo: "test" },
    ];
    const detailPopup = host.dxPopup({
      ...DEVEXTREME_CONFIG.gridPopup,
      title: "Consultar solicitud #" + key,
      width: 850,
      maxWidth: "95vw",
      height: "85vh",
      dragEnabled: false,
      wrapperAttr: { class: "grid-detail-popup" },
      toolbarItems: [{
        widget: "dxButton", toolbar: "bottom", location: "after",
        options: { ...DEVEXTREME_CONFIG.modalSecondaryButton, text: "Cerrar", onClick: () => detailPopup.hide() },
      }],
      onHidden: event => { cerrado = true; event.component.dispose(); host.remove(); },
      contentTemplate: function (content) {
        $("<div>").appendTo(content).dxTabPanel({
          items: tabs,
          tabsPosition: "top",
          iconPosition: "start",
          height: "100%",
          deferRendering: true,
          animationEnabled: false,
          onSelectionChanged: function (event) {
            const tipo = event.addedItems[0]?.tipo;
            setTimeout(() => {
              const lista = grids.get(tipo);
              if (!cerrado && lista) lista.updateDimensions().catch(error => notifications.report(error));
            }, 0);
          },
          itemTemplate: function (item, _index, element) {
            const scroll = $("<div>").appendTo(element).dxScrollView({ height: "100%" }).dxScrollView("instance");
            const container = $("<div>", { class: "solicitudes-consulta-tab-content" }).appendTo(scroll.content());
            if (item.tipo === "solicitud") {
              $("<div>").appendTo(container).dxForm({
                ...DEVEXTREME_CONFIG.modalForm,
                formData: row,
                readOnly: true,
                colCount: 1,
                items: [
                  { itemType: "group", colCount: 3, items: [
                    field("periodo", "Período"), field("prioridad", "Prioridad"), field("estado", "Estado"),
                    field("motivo", "Motivo"), field("motivo_descripcion", "Descripción del motivo", 2),
                    field("tipo_solicitud", "Tipo"), field("profesional", "Profesional", 2),
                  ] },
                  { itemType: "group", caption: "Remitente", colCount: 2, visible: esRemision, items: [
                    field("tipo_remision", "Tipo de remisión"), field("remitente_nombre", "Remite nombre"),
                    field("remitente_cargo", "Remite cargo"), field("remitente_telefono", "Remite teléfono"),
                    field("remitente_correo", "Remite correo"),
                  ] },
                  { itemType: "group", caption: "Solicitante", colCount: 6, items: [
                    field("poblacion", "Población", 2),
                    { ...field("programa", "Programa", 4), visible: row.poblacion_categoria === "PROGRAMA" },
                    { ...field("departamento", "Departamento", 4), visible: row.poblacion_categoria === "DEPARTAMENTO" },
                    field("nombre_completo", "Nombre completo", 6),
                    field("tipo_identificacion", "Tipo de identificación", 3), field("numero_identificacion", "Número de identificación", 3),
                    field("telefono", "Teléfono", 3), field("correo", "Correo electrónico", 3),
                  ] },
                  { dataField: "fecha", label: { text: "Fecha" }, editorType: "dxDateBox", editorOptions: { ...DEVEXTREME_CONFIG.textBox, type: "datetime", displayFormat: "yyyy-MM-dd HH:mm" } },
                  { dataField: "observaciones", label: { text: "Observaciones" }, editorType: "dxTextArea", editorOptions: { height: 110 } },
                  { itemType: "group", caption: "Estados", cssClass: "solicitudes-consulta-historial", items: [{
                    itemType: "simple",
                    label: { visible: false },
                    template: function (_data, target) {
                      const historial = $("<div>", { "aria-live": "polite" }).appendTo(target);
                      renderizarHistorial(historial, [], "Cargando estados...");
                      apiRequest(resource + "/" + key + "/estados").then(validarHistorial).then(registros => {
                        if (cerrado) return;
                        historial.closest(".dx-form-group").children(".dx-form-group-caption").text(`Estados - ${registros.length} actualizaciones`);
                        renderizarHistorial(historial, registros, registros.length ? "" : "No hay cambios de estado registrados.");
                        scroll.update().catch(error => notifications.report(error));
                      }).catch(error => {
                        if (cerrado) return;
                        renderizarHistorial(historial, [], "No fue posible cargar el historial de estados.");
                        notifications.report(error);
                      });
                    },
                  }] },
                ],
              });
              return;
            }
            if (item.tipo === "test") {
              const panel = $("<div>", { class: "panel documentos-grid-panel dx-card dx-theme-background-color dx-theme-text-color" }).appendTo(container);
              const gridElement = $("<div>").appendTo(panel);
              const seccionResultado = $("<div>").appendTo(container).hide();
              $("<h2>", { class: "solicitud-resultados-separador dx-theme-accent-as-border-color" }).text("Resultado test").appendTo(seccionResultado);
              const resultados = $("<div>", { class: "solicitud-resultados-lista", "aria-live": "polite" }).appendTo(seccionResultado);
              let versionResultado = 0;
              const lista = gridElement.dxDataGrid({
                ...DEVEXTREME_CONFIG.dataGrid,
                ...DEVEXTREME_CONFIG.dataGridList,
                dataSource: pruebasRealizadas,
                keyExpr: "id",
                columns: [
                  { dataField: "nombre", caption: "Test" },
                  { dataField: "periodo", caption: "Período" },
                  { dataField: "fecha", caption: "Fecha" },
                  { dataField: "usuario", caption: "Usuario", calculateCellValue: prueba => prueba.usuario || "Sin registrar" },
                  { dataField: "realizada", caption: "Realizada", calculateCellValue: prueba => prueba.realizada ? "REALIZADA" : "PENDIENTE" },
                  { dataField: "correo_destinatario", caption: "Correo enviado", calculateCellValue: prueba => prueba.correo_destinatario || "No registrado" },
                ],
                selection: { mode: "single" },
                onSelectionChanged: async event => {
                  const seleccion = event.selectedRowsData[0];
                  const version = ++versionResultado;
                  const puedeResultados = tienePermiso("solicitudes-test", "ver") &&
                    tienePermiso("solicitudes-test", "consultar_resultados");
                  seccionResultado.toggle(!!seleccion && puedeResultados);
                  if (!seleccion || !puedeResultados || !seleccion.realizada) {
                    resultados.empty();
                    if (seleccion && puedeResultados && !seleccion.realizada) resultados.text("Este test está pendiente de respuestas.");
                    return;
                  }
                  mostrarCargaResultados(resultados);
                  try {
                    const resultado = await consultarResultadoPrueba(key, seleccion.id);
                    if (cerrado || version !== versionResultado) return;
                    mostrarResultado(resultados, resultado);
                    await scroll.update();
                  } catch (error) {
                    if (cerrado || version !== versionResultado) return;
                    resultados.empty().text("No fue posible consultar los resultados.");
                    notifications.report(error);
                  }
                },
                searchPanel: { visible: true, placeholder: "Buscar..." },
                noDataText: "No hay test realizados activos.",
              }).dxDataGrid("instance");
              grids.set(item.tipo, lista);
              return;
            }
            if (item.tipo === "documentos" ? !puedeVerDocumentos : !puedeVerGestiones) {
              $("<div>").text("No tiene permiso para consultar esta información.").appendTo(container);
              return;
            }
            const cargar = item.tipo === "documentos" ? async () => {
              const datos = await apiRequest(resource + "/" + key + "/documentos");
              if (!Array.isArray(datos)) throw new Error("La respuesta de documentos no es válida.");
              return datos.filter(documento => documento.activo === true);
            } : async () => {
              const datos = await cargarGestiones();
              return item.tipo === "seguimiento"
                ? datos.filter(gestion => gestion.activo === true)
                : datos.filter(gestion => gestion.cita_activa === true && gestion.cita_es_origen === true);
            };
            const columnas = item.tipo === "documentos" ? columnasDocumentos(async documento => {
              if (viendoDocumento) return;
              viendoDocumento = true;
              try {
                await visualizarDocumento(resource + "/" + key + "/documentos", documento);
              } finally {
                viendoDocumento = false;
              }
            }) : item.tipo === "seguimiento" ? [
              fecha("fecha", "Fecha"), { dataField: "periodo", caption: "Período" },
              { dataField: "tipo", caption: "Tipo" }, { dataField: "tipo_contacto", caption: "Tipo de contacto" },
              { dataField: "resultado", caption: "Resultado" }, { dataField: "medio", caption: "Medio" },
              { dataField: "agendo_cita", caption: "Agendó cita", dataType: "boolean" }, { dataField: "usuario", caption: "Usuario" },
            ] : [
              { dataField: "periodo", caption: "Período" },
              { dataField: "cita_prioridad", caption: "Prioridad" }, fecha("cita_fecha_inicio", "Inicio"),
              fecha("cita_fecha_fin", "Fin"), { dataField: "cita_profesional", caption: "Profesional" },
              { dataField: "cita_estado", caption: "Estado" },
              { dataField: "cita_reprogramada", caption: "Reprogramada", dataType: "boolean" },
              { dataField: "cita_usuario", caption: "Usuario" },
            ];
            const panel = $("<div>", { class: "panel documentos-grid-panel dx-card dx-theme-background-color dx-theme-text-color" }).appendTo(container);
            const gridElement = $("<div>").appendTo(panel);
            let detalleForm;
            let detalleElement;
            let mensajeDetalle;
            let seleccionDetalle;
            let historialCitaElement;
            let historialCita;
            let versionHistorialCita = 0;
            const esCita = item.tipo === "citas";
            if (item.tipo !== "documentos") {
              $("<h3>").text(esCita ? "Datos de la cita" : "Datos de la gestión")
                .css({ marginTop: "24px", marginBottom: "8px" }).appendTo(container);
              $("<hr>", { class: "inicio-divider dx-theme-accent-as-border-color" }).appendTo(container);
              mensajeDetalle = $("<div>").text(esCita ? "Seleccione una cita para ver sus datos." : "Seleccione una gestión para ver sus datos.").appendTo(container);
              detalleElement = $("<div>").appendTo(container);
              const campoFecha = (dataField, text) => ({
                dataField, label: { text }, editorType: "dxDateBox",
                editorOptions: { ...DEVEXTREME_CONFIG.textBox, type: "datetime", displayFormat: "yyyy-MM-dd HH:mm" },
              });
              const check = (dataField, text, colSpan = 1) => ({
                dataField, label: { text }, colSpan, editorType: "dxCheckBox",
              });
              const texto = (dataField, text) => ({
                dataField, label: { text }, colSpan: 2, editorType: "dxTextArea", editorOptions: { height: 100 },
              });
              const camposCita = [
                field("periodo", "Período"), field("cita_prioridad", "Prioridad"),
                campoFecha("cita_fecha_inicio", "Fecha de inicio"), campoFecha("cita_fecha_fin", "Fecha final"),
                field("cita_profesional", "Profesional"), field("cita_estado", "Estado"),
                field("cita_usuario", "Usuario"), check("cita_reprogramada", "Reprogramada"),
                texto("cita_observaciones", "Observaciones"),
              ];
              detalleForm = detalleElement.dxForm({
                ...DEVEXTREME_CONFIG.modalForm,
                formData: {},
                readOnly: true,
                colCount: 2,
                customizeItem: function (campo) {
                  if (campo.name === "citaAsociada") campo.visible = !!seleccionDetalle?.agendo_cita;
                  if (campo.name === "camposCita") campo.visible = !!seleccionDetalle?.cita_id;
                  if (campo.name === "sinCita") campo.visible = !seleccionDetalle?.cita_id;
                },
                items: esCita ? camposCita : [
                  campoFecha("fecha", "Fecha"), field("periodo", "Período"),
                  field("tipo", "Tipo"), field("tipo_contacto", "Tipo de contacto"),
                  field("resultado", "Resultado"), field("medio", "Medio"),
                  field("usuario", "Usuario", 2),
                  texto("gestion", "Gestión"),
                  { ...check("agendo_cita", "Agendó cita", 2), cssClass: "solicitudes-consulta-agendo-cita" },
                  { itemType: "group", name: "citaAsociada", caption: "Datos de la cita", colSpan: 2, colCount: 2, items: [
                    { itemType: "simple", name: "sinCita", colSpan: 2, label: { visible: false },
                      template: (_data, target) => $("<div>").text("Esta gestión no tiene una cita registrada.").appendTo(target) },
                    { itemType: "group", name: "camposCita", colSpan: 2, colCount: 2, items: camposCita },
                  ] },
                ],
              }).dxForm("instance");
              detalleElement.hide();
              if (esCita) {
                historialCitaElement = $("<div>", { class: "solicitudes-consulta-historial" }).appendTo(container).dxForm({
                  ...DEVEXTREME_CONFIG.modalForm,
                  items: [{ itemType: "group", caption: "Estados", items: [{
                    itemType: "simple", label: { visible: false },
                    template: (_data, target) => {
                      historialCita = $("<div>", { "aria-live": "polite" }).appendTo(target);
                    },
                  }] }],
                }).hide();
              }
            }
            const lista = gridElement.dxDataGrid({
                ...DEVEXTREME_CONFIG.dataGrid,
                ...DEVEXTREME_CONFIG.dataGridList,
                dataSource: new DevExpress.data.CustomStore({ key: item.tipo === "citas" ? "cita_id" : "id", loadMode: "raw", load: cargar }),
                columns: columnas,
                searchPanel: { visible: true, placeholder: "Buscar..." },
                noDataText: item.tipo === "documentos" ? "No hay documentos activos." : item.tipo === "seguimiento" ? "No hay gestiones activas." : "No hay citas activas.",
                onDataErrorOccurred: event => {
                  if (cerrado) return;
                  event.component.option("noDataText", "No fue posible cargar la información.");
                  notifications.report(event.error);
                },
                ...(["seguimiento", "citas"].includes(item.tipo) ? {
                  selection: { mode: "single" },
                  onSelectionChanged: function (event) {
                    const seleccion = event.selectedRowsData[0];
                    seleccionDetalle = seleccion;
                    detalleForm.option("formData", seleccion || {});
                    mensajeDetalle.toggle(!seleccion);
                    detalleElement.toggle(!!seleccion);
                    if (seleccion) detalleForm.repaint();
                    if (esCita) {
                      const version = ++versionHistorialCita;
                      historialCitaElement.toggle(!!seleccion);
                      if (seleccion) {
                        historialCita.closest(".dx-form-group").children(".dx-form-group-caption").text("Estados");
                        renderizarHistorial(historialCita, [], "Cargando estados...");
                        apiRequest(resource + "/citas/" + seleccion.cita_id + "/estados")
                          .then(validarHistorialCita)
                          .then(registros => {
                            if (cerrado || version !== versionHistorialCita) return;
                            historialCita.closest(".dx-form-group").children(".dx-form-group-caption").text(`Estados - ${registros.length} actualizaciones`);
                            renderizarHistorial(historialCita, registros, registros.length ? "" : "No hay cambios de estado registrados.", true);
                            scroll.update().catch(error => notifications.report(error));
                          }).catch(error => {
                            if (cerrado || version !== versionHistorialCita) return;
                            renderizarHistorial(historialCita, [], "No fue posible cargar el historial de estados.");
                            notifications.report(error);
                            scroll.update().catch(updateError => notifications.report(updateError));
                          });
                      }
                    }
                    scroll.update().catch(error => notifications.report(error));
                  },
                  masterDetail: {
                    enabled: true,
                    template: function (detalle, options) {
                      $("<strong>").text(item.tipo === "citas" ? "Observaciones" : "Gestión").appendTo(detalle);
                      $("<div>").css({ whiteSpace: "pre-wrap", overflowWrap: "anywhere" })
                        .text(item.tipo === "citas" ? options.data.cita_observaciones : options.data.gestion).appendTo(detalle);
                    },
                  },
                } : {}),
              }).dxDataGrid("instance");
            grids.set(item.tipo, lista);
          },
        });
      },
    }).dxPopup("instance");
    detailPopup.show();
  } catch (error) {
    notifications.report(error);
  } finally {
    detailButton.option("disabled", grid.getSelectedRowKeys().length !== 1);
  }
}

function initSolicitudesGrid() {
  if (grid) return actualizarSolicitudes(grid);
  async function actualizar() {
    try {
      await actualizarSolicitudes(grid);
    } catch (error) {
      notifications.report(error);
    }
  }
  const edicion = createPersistentGridEditing(notifications, () => ({}), { update: "Solicitud actualizada" }, actualizar);
  grid = $("#" + prefijo + "-grid").dxDataGrid({
    ...DEVEXTREME_CONFIG.dataGrid,
    ...DEVEXTREME_CONFIG.dataGridList,
    ...edicion,
    onSaving: function (event) {
      const popup = event.component.element().find(".dx-datagrid-edit-popup").dxPopup("instance");
      const form = $(popup.content()).find(".dx-form").dxForm("instance");
      const validacion = form.validate();
      if (!validacion.isValid) {
        event.cancel = true;
        notifications.error(validacion.brokenRules[0]?.message || "Revise los campos de la solicitud.");
        return;
      }
      edicion.onSaving(event);
    },
    onEditingStart: function (event) {
      editando = true;
      edicion.onEditingStart(event);
      limpiarCacheCatalogos();
      solicitudEditandoId = event.data.id;
      categoriaEditando = event.data.poblacion_categoria;
      asignacionesOriginales = {
        poblacion_id: event.data.poblacion_id,
        programa_id: event.data.programa_id,
        departamento_id: event.data.departamento_id,
      };
      void cargarHistorial(solicitudEditandoId);
      tipoEditando = (event.data.tipo_solicitud || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase();
      event.component.option("editing.form.items[1].visible", tipoEditando === "REMISION");
    },
    onEditorPreparing: function (event) {
      prepareModalGridEditor(event);
      if (event.parentType === "dataRow" && event.editorName === "dxSelectBox") {
        event.editorOptions.searchEnabled = true;
        if (event.dataField === "periodo_id") {
          event.editorOptions.displayExpr = item => item ? descripcion(item) + (item.is_actual ? " - Actual" : "") : "";
        }
        if (event.dataField === "motivo_id") event.editorOptions.dataSource = motivos;
        if (event.dataField === "estado_id") event.editorOptions.dataSource = { store: estados, filter: ["activo", "=", true] };
        if (event.dataField === "profesional_id") {
          event.editorOptions.dataSource = profesionales;
          event.editorOptions.displayExpr = item => item ? item.cargo + " - " + descripcion(item) : "";
        }
        const catalogosPoblacion = { poblacion_id: poblaciones, programa_id: programas, departamento_id: departamentos };
        if (catalogosPoblacion[event.dataField]) {
          const original = asignacionesOriginales[event.dataField];
          event.editorOptions.dataSource = {
            store: catalogosPoblacion[event.dataField],
            filter: original == null ? ["activo", "=", true] : [["activo", "=", true], "or", ["id", "=", original]],
          };
        }
        if (event.dataField === "poblacion_id") {
          const cambiar = event.editorOptions.onValueChanged;
          event.editorOptions.onValueChanged = function (args) {
            if (args.event && args.value !== args.previousValue) {
              categoriaEditando = args.component.option("selectedItem")?.categoria;
            }
            if (cambiar) cambiar(args);
            else event.setValue(args.value);
          };
        }
        if (event.dataField !== "periodo_id") event.editorOptions.showClearButton = true;
      }
    },
    onEditorPrepared: function (event) {
      if (event.parentType === "dataRow" && (event.dataField === "programa_id" || event.dataField === "departamento_id")) {
        $(event.editorElement).find("input.dx-texteditor-input").attr("aria-required", "true");
      }
    },
    dataSource: new DevExpress.data.CustomStore({
      key: "id",
      load: async () => {
        const registros = await (profesional ? listadoProfesional() : apiRequest(resource));
        if (profesional && grid) grid.option("noDataText", "No hay solicitudes activas asignadas.");
        return registros;
      },
      update: async (key, values) => {
        const resultado = await apiRequest(resource + "/" + key, {
          method: "PUT", body: JSON.stringify(payload(values)),
        });
        if (editando && solicitudEditandoId === key) void cargarHistorial(key);
        return resultado;
      },
    }),
    selection: { mode: "single" },
    columnFixing: { enabled: true },
    summary: {
      groupItems: [{ column: "id", summaryType: "count", displayFormat: "{0} solicitudes" }],
    },
    masterDetail: {
      enabled: true,
      template: function (container, options) {
        const list = $("<ul>").appendTo(container);
        const observaciones = $("<li>").appendTo(list);
        $("<strong>").text("Observaciones").appendTo(observaciones);
        $("<div>").css({ whiteSpace: "pre-wrap", overflowWrap: "anywhere" })
          .text(options.data.observaciones).appendTo(observaciones);
        const motivo = $("<li>").css("margin-top", "12px").appendTo(list);
        $("<strong>").text("Motivo").appendTo(motivo);
        $("<div>").css({ whiteSpace: "pre-wrap", overflowWrap: "anywhere" })
          .text([options.data.motivo, options.data.motivo_descripcion].filter(Boolean).join(" - ")).appendTo(motivo);
        const test = $("<li>").css("margin-top", "12px").appendTo(list);
        $("<strong>").text("Test").appendTo(test);
        const pruebas = $("<div>").css({ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }).appendTo(test);
        try {
          const realizadas = validarPruebasRealizadas(options.data.pruebas_realizadas);
          if (!realizadas.length) pruebas.text("No hay test realizados activos.");
          else realizadas.forEach(prueba => $("<div>").text(descripcionPrueba(prueba)).appendTo(pruebas));
        } catch (error) {
          pruebas.text("No fue posible cargar los test.");
          notifications.report(error);
        }
      },
    },
    editing: {
      allowUpdating: tienePermiso("solicitudes", "ver") && tienePermiso("solicitudes", "modificar"),
      mode: "popup",
      texts: { saveRowChanges: "Guardar", cancelRowChanges: "Cancelar" },
      form: {
        ...DEVEXTREME_CONFIG.modalForm,
        colCount: 1,
        customizeItem: function (item) {
          if (item.dataField === "programa_id") item.visible = categoriaEditando === "PROGRAMA";
          if (item.dataField === "departamento_id") item.visible = categoriaEditando === "DEPARTAMENTO";
          if (["tipo_identificacion_id", "numero_identificacion", "telefono", "correo"].includes(item.dataField)) {
            item.cssClass = obligatorioPorTipo(item.dataField) ? "solicitudes-campo-obligatorio" : "";
          }
        },
        items: [
          { itemType: "group", colCount: 3, items: [
            "periodo_id", "prioridad_id", "estado_id",
            "motivo_id", { dataField: "motivo_descripcion", colSpan: 2 },
            { dataField: "tipo_solicitud", editorOptions: { readOnly: true } },
            { dataField: "profesional_id", colSpan: 2 },
          ] },
          { itemType: "group", caption: "Remitente", colCount: 2, visible: false, items: [
            { dataField: "tipo_remision", editorOptions: { readOnly: true } },
            { dataField: "remitente_nombre", editorOptions: { readOnly: true } },
            { dataField: "remitente_cargo", editorOptions: { readOnly: true } },
            { dataField: "remitente_telefono", editorOptions: { readOnly: true } },
            { dataField: "remitente_correo", editorOptions: { readOnly: true } },
          ] },
          { itemType: "group", caption: "Solicitante", colCount: 6, items: [
            { dataField: "poblacion_id", colSpan: 2 },
            { dataField: "programa_id", colSpan: 4 },
            { dataField: "departamento_id", colSpan: 4 },
            { dataField: "nombre_completo", colSpan: 6 },
            { dataField: "tipo_identificacion_id", colSpan: 3 },
            { dataField: "numero_identificacion", colSpan: 3 },
            { dataField: "telefono", colSpan: 3 },
            { dataField: "correo", colSpan: 3 },
          ] },
          { itemType: "group", caption: "Estados", items: [{
            itemType: "simple",
            label: { visible: false },
            template: function (_data, container) {
              historialContainer = $("<div>", { "aria-live": "polite" }).appendTo(container);
              actualizarTituloEstados();
              mostrarHistorial();
            },
          }] },
        ],
      },
      popup: {
        ...DEVEXTREME_CONFIG.gridPopup,
        showTitle: true,
        title: "Modificar solicitud",
        width: 850,
        maxWidth: "95vw",
        height: "85vh",
        wrapperAttr: { class: "dx-datagrid-edit-popup grid-edit-popup solicitudes-edit-popup" },
        onShowing: function (event) {
          styleGridEditPopupButtons(event.component, grid);
          event.component.option("title", "Modificar solicitud #" + solicitudEditandoId);
        },
        onHidden: function () {
          editando = false;
          versionHistorial++;
          historialContainer = null;
        },
      },
    },
    searchPanel: { visible: true, placeholder: "Buscar solicitud..." },
    errorRowEnabled: false,
    onDataErrorOccurred: event => {
      if (profesional) event.component.option("noDataText", "No fue posible cargar las solicitudes. " + (event.error?.message || String(event.error)));
      notifications.report(event.error);
    },
    onRowValidating: function (event) {
      if (event.brokenRules.length) notifications.error(event.brokenRules[0].message);
      else notifications.clear();
    },
    onSelectionChanged: function (event) {
      const disabled = event.selectedRowKeys.length !== 1;
      if (editButton) editButton.option("disabled", disabled);
      if (detailButton) detailButton.option("disabled", disabled);
      if (documentosButton) documentosButton.option("disabled", disabled);
      if (gestionesButton) gestionesButton.option("disabled", disabled);
      if (asignarExpedienteButton) asignarExpedienteButton.option("disabled", disabled);
      if (testButton) testButton.option("disabled", disabled);
    },
    columns: [
      { dataField: "id", caption: "ID", fixed: true, allowEditing: false },
      { dataField: "expediente_id", caption: "Expediente", allowEditing: false },
      { dataField: "fecha", caption: "Fecha", fixed: true, dataType: "datetime", format: "yyyy-MM-dd HH:mm", allowEditing: false },
      { dataField: "periodo_id", caption: "Período", fixed: true, lookup: lookup(periodos), validationRules: requerido("El período es obligatorio.") },
      { dataField: "estado_id", caption: "Estado", fixed: true, lookup: lookup(estados) },
      { dataField: "prioridad_id", caption: "Prioridad", fixed: true, lookup: lookup(prioridades) },
      { dataField: "profesional_id", caption: "Profesional", lookup: lookup(profesionales), groupIndex: 0 },
      { dataField: "tipo_solicitud", caption: "Tipo", allowEditing: false },
      { dataField: "motivo_id", caption: "Motivo", lookup: lookup(motivos) },
      { dataField: "motivo_descripcion", caption: "Descripción del motivo", visible: false, showInColumnChooser: false, formItem: { visible: true }, editorOptions: { maxLength: 500 }, validationRules: [{ type: "stringLength", max: 500, message: "La descripción del motivo no puede superar los 500 caracteres." }] },
      { dataField: "tipo_remision", caption: "Tipo de remisión", allowEditing: false },
      { dataField: "remitente_nombre", caption: "Remite nombre", allowEditing: false },
      { dataField: "remitente_cargo", caption: "Remite cargo", allowEditing: false },
      { dataField: "remitente_telefono", caption: "Remite teléfono", allowEditing: false },
      { dataField: "remitente_correo", caption: "Remite correo", allowEditing: false },
      { dataField: "poblacion", caption: "Población", allowEditing: false },
      { dataField: "departamento", caption: "Departamento", allowEditing: false },
      { dataField: "programa", caption: "Programa", allowEditing: false },
      {
        dataField: "poblacion_id", caption: "Población", visible: false, showInColumnChooser: false,
        formItem: { visible: true }, lookup: lookup(poblaciones), validationRules: requerido("La población es obligatoria."),
        setCellValue: function (newData, value) {
          newData.poblacion_id = value;
          newData.programa_id = null;
          newData.departamento_id = null;
        },
      },
      {
        dataField: "programa_id", caption: "Programa", visible: false, showInColumnChooser: false,
        formItem: { visible: true, cssClass: "solicitudes-campo-obligatorio" }, lookup: lookup(programas),
        validationRules: [{ type: "custom", ignoreEmptyValue: false, reevaluate: true, message: "El programa es obligatorio.", validationCallback: event => categoriaEditando !== "PROGRAMA" || !!event.value }],
      },
      {
        dataField: "departamento_id", caption: "Departamento", visible: false, showInColumnChooser: false,
        formItem: { visible: true, cssClass: "solicitudes-campo-obligatorio" }, lookup: lookup(departamentos),
        validationRules: [{ type: "custom", ignoreEmptyValue: false, reevaluate: true, message: "El departamento es obligatorio.", validationCallback: event => categoriaEditando !== "DEPARTAMENTO" || !!event.value }],
      },
      { dataField: "nombre_completo", caption: "Nombre completo", editorOptions: { maxLength: 180 }, validationRules: requerido("El nombre completo es obligatorio.") },
      { dataField: "tipo_identificacion_id", caption: "Tipo de identificación", lookup: lookup(tiposIdentificacion), validationRules: requeridoPorTipo("tipo_identificacion_id", "El tipo de identificación es obligatorio.") },
      { dataField: "numero_identificacion", caption: "Número de identificación", editorOptions: { maxLength: 40 }, validationRules: requeridoPorTipo("numero_identificacion", "El número de identificación es obligatorio.") },
      { dataField: "telefono", caption: "Teléfono", editorOptions: { maxLength: 30, mode: "tel" }, validationRules: requeridoPorTipo("telefono", "El teléfono es obligatorio.") },
      { dataField: "correo", caption: "Correo electrónico", editorOptions: { maxLength: 160, mode: "email" }, validationRules: [...requeridoPorTipo("correo", "El correo electrónico es obligatorio."), { type: "email", message: "Ingrese un correo electrónico válido." }] },
      { type: "buttons", visible: false, showInColumnChooser: false },
    ],
  }).dxDataGrid("instance");

  const acciones = "#" + prefijo + "-actions";
  const permisoSolicitud = accion => tienePermiso("solicitudes", "ver") && tienePermiso("solicitudes", accion);
  addGridAction(acciones, "refresh", "Actualizar", actualizar);
  if (permisoSolicitud("modificar")) editButton = addGridAction(acciones, "edit", "Modificar", function () {
    const index = grid.getRowIndexByKey(grid.getSelectedRowKeys()[0]);
    if (index >= 0) grid.editRow(index);
    else notify("Seleccione una solicitud visible para modificarla.", "warning");
  }, true);
  if (permisoSolicitud("consultar")) detailButton = addGridAction(acciones, "search", "Consultar", showDetail, true);
  if (tienePermiso("solicitudes-documentos", "ver")) documentosButton = addGridAction(acciones, "attach", "Documentos", function () {
    const id = grid.getSelectedRowKeys()[0];
    if (id !== undefined) void abrirDocumentosSolicitud(id);
  }, true);
  if (tienePermiso("solicitudes-gestiones", "ver")) gestionesButton = addGridAction(acciones, "comment", "Gestiones", function () {
    const solicitud = grid.getSelectedRowsData()[0];
    if (solicitud) void abrirGestionesSolicitud({ ...solicitud });
  }, true);
  if (!profesional && permisoSolicitud("asignar_expediente")) asignarExpedienteButton = addGridAction(acciones, "folder", "Asignar expediente", function () {
    const solicitud = grid.getSelectedRowsData()[0];
    if (solicitud) void abrirAsignacionExpediente({ ...solicitud }, () => actualizarSolicitudes(grid));
  }, true);
  if (tienePermiso("solicitudes-test", "ver")) {
    testButton = addGridAction(acciones, "bulletlist", "Test", async () => {
      const id = grid.getSelectedRowKeys()[0];
      if (id === undefined) return;
      testButton.option("disabled", true);
      try {
        await abrirResultadosSolicitud(id, profesional, () => actualizarSolicitudes(grid), grid.getSelectedRowsData()[0]?.correo);
      } catch (error) {
        notifications.report(error);
      } finally {
        testButton.option("disabled", grid.getSelectedRowKeys().length !== 1);
      }
    }, true);
  }
  if (permisoSolicitud("exportar")) addGridAction(acciones, "exportxlsx", "Exportar a Excel", async function () {
    try {
      await exportDataGridToExcel(grid, "solicitudes-asesoria", "Solicitudes");
    } catch (error) {
      notifications.error("No fue posible exportar las solicitudes: " + error.message);
    }
  });
}

return initSolicitudesGrid;
}

export const initSolicitudesGrid = crearModuloSolicitudes("solicitudes", false);
export const initSolicitudesProfesionalGrid = crearModuloSolicitudes("profesional-solicitudes", true);
