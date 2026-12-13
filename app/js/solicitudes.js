import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG, addGridAction, conCargaInicial, createGridNotifications, createPersistentGridEditing, exportDataGridToExcel, notify, prepareModalGridEditor, styleGridEditPopupButtons } from "./devextreme-config.js";
import { tienePermiso } from "./permisos.js";
import { abrirDocumentosSolicitud } from "./solicitudes-documentos.js";

const resource = "/admin/solicitudes-asesoria";
const notifications = createGridNotifications();
let grid;
let editButton;
let detailButton;
let documentosButton;
let detailPopup;
let detailForm;
let opcionesPromise;
let solicitudEditandoId;
let editando = false;

function opciones() {
  if (!opcionesPromise) {
    const cargar = () => apiRequest("/admin/solicitudes-asesoria-opciones");
    opcionesPromise = (editando ? conCargaInicial(cargar) : cargar()).catch(error => {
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
const profesionales = catalogo("profesionales");
const tiposIdentificacion = catalogo("tipos_identificacion");
const catalogos = [periodos, prioridades, motivos, profesionales, tiposIdentificacion];
const descripcion = item => item ? item.descripcion + (item.activo ? "" : " (inactivo)") : "";
const lookup = store => ({ dataSource: store, valueExpr: "id", displayExpr: descripcion });
const requerido = message => [{ type: "required", message }];

function limpiarCacheCatalogos() {
  opcionesPromise = null;
  catalogos.forEach(store => store.clearRawDataCache());
}

function payload(values) {
  const texto = value => typeof value === "string" ? value.trim() || null : value ?? null;
  return {
    periodo_id: values.periodo_id,
    prioridad_id: values.prioridad_id ?? null,
    motivo_id: values.motivo_id ?? null,
    profesional_id: values.profesional_id ?? null,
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
    const row = await conCargaInicial(() => apiRequest(resource + "/" + key));
    if (!detailPopup) {
      const field = (dataField, text, colSpan = 1) => ({
        dataField, label: { text }, colSpan, editorOptions: { ...DEVEXTREME_CONFIG.textBox },
      });
      detailPopup = $("<div>").appendTo("body").dxPopup({
        ...DEVEXTREME_CONFIG.gridPopup,
        title: "Consultar solicitud",
        width: 850,
        maxWidth: "95vw",
        height: "85vh",
        dragEnabled: false,
        wrapperAttr: { class: "grid-detail-popup" },
        toolbarItems: [{
          widget: "dxButton", toolbar: "bottom", location: "after",
          options: { ...DEVEXTREME_CONFIG.modalSecondaryButton, text: "Cerrar", onClick: () => detailPopup.hide() },
        }],
        contentTemplate: function (content) {
          const scroll = $("<div>").appendTo(content).dxScrollView({ height: "100%" }).dxScrollView("instance");
          detailForm = $("<div>").appendTo(scroll.content()).dxForm({
            ...DEVEXTREME_CONFIG.modalForm,
            readOnly: true,
            colCount: 2,
            items: [
              { dataField: "fecha", label: { text: "Fecha" }, editorType: "dxDateBox", editorOptions: { ...DEVEXTREME_CONFIG.textBox, type: "datetime", displayFormat: "yyyy-MM-dd HH:mm" } },
              field("periodo", "Período"),
              field("prioridad", "Prioridad"),
              field("motivo", "Motivo de solicitud"),
              field("profesional", "Profesional"),
              field("tipo_solicitud", "Tipo de solicitud"),
              field("tipo_remision", "Tipo de remisión"),
              field("remitente_nombre", "Remite nombre"),
              field("remitente_cargo", "Remite cargo"),
              field("remitente_telefono", "Remite teléfono"),
              field("remitente_correo", "Remite correo"),
              field("poblacion", "Población"),
              field("programa", "Programa"),
              field("departamento", "Departamento"),
              field("nombre_completo", "Nombre completo", 2),
              field("tipo_identificacion", "Tipo de identificación"),
              field("numero_identificacion", "Cédula"),
              field("telefono", "Teléfono"),
              field("correo", "Correo electrónico"),
              { dataField: "observaciones", label: { text: "Observaciones" }, editorType: "dxTextArea", editorOptions: { height: 110 }, colSpan: 2 },
            ],
          }).dxForm("instance");
        },
      }).dxPopup("instance");
    }
    detailPopup.show();
    detailForm.option("formData", row);
  } catch (error) {
    notifications.report(error);
  } finally {
    detailButton.option("disabled", grid.getSelectedRowKeys().length !== 1);
  }
}

export function initSolicitudesGrid() {
  if (grid) return;
  const edicion = createPersistentGridEditing(notifications, () => ({}), { update: "Solicitud actualizada" });
  grid = $("#solicitudes-grid").dxDataGrid({
    ...DEVEXTREME_CONFIG.dataGrid,
    ...DEVEXTREME_CONFIG.dataGridList,
    ...edicion,
    onEditingStart: function (event) {
      editando = true;
      edicion.onEditingStart(event);
      limpiarCacheCatalogos();
      solicitudEditandoId = event.data.id;
      const tipo = (event.data.tipo_solicitud || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase();
      event.component.option("editing.form.items[1].visible", tipo === "REMISION");
    },
    onEditorPreparing: function (event) {
      prepareModalGridEditor(event);
      if (event.parentType === "dataRow" && event.editorName === "dxSelectBox") {
        event.editorOptions.searchEnabled = true;
        if (event.dataField === "periodo_id") {
          event.editorOptions.displayExpr = item => item ? descripcion(item) + (item.is_actual ? " - Actual" : "") : "";
        }
        if (event.dataField === "motivo_id") event.editorOptions.dataSource = motivos;
        if (event.dataField === "profesional_id") {
          event.editorOptions.dataSource = profesionales;
          event.editorOptions.displayExpr = item => item ? item.cargo + " - " + descripcion(item) : "";
        }
        if (event.dataField !== "periodo_id") event.editorOptions.showClearButton = true;
      }
    },
    dataSource: new DevExpress.data.CustomStore({
      key: "id",
      load: () => apiRequest(resource),
      update: (key, values) => apiRequest(resource + "/" + key, {
        method: "PUT", body: JSON.stringify(payload(values)),
      }),
    }),
    selection: { mode: "single" },
    columnFixing: { enabled: true },
    summary: {
      groupItems: [{ column: "id", summaryType: "count", displayFormat: "{0} solicitudes" }],
    },
    masterDetail: {
      enabled: true,
      template: function (container, options) {
        $("<strong>").text("Observaciones").appendTo(container);
        $("<div>").css({ whiteSpace: "pre-wrap", overflowWrap: "anywhere" })
          .text(options.data.observaciones).appendTo(container);
      },
    },
    editing: {
      allowUpdating: tienePermiso("solicitudes", "modificar"),
      mode: "popup",
      texts: { saveRowChanges: "Guardar", cancelRowChanges: "Cancelar" },
      form: {
        ...DEVEXTREME_CONFIG.modalForm,
        colCount: 1,
        items: [
          { itemType: "group", colCount: 3, items: [
            "periodo_id", "prioridad_id", "motivo_id",
            { dataField: "profesional_id", colSpan: 2 },
            { dataField: "tipo_solicitud", editorOptions: { readOnly: true } },
          ] },
          { itemType: "group", caption: "Remitente", colCount: 2, visible: false, items: [
            { dataField: "tipo_remision", editorOptions: { readOnly: true } },
            { dataField: "remitente_nombre", editorOptions: { readOnly: true } },
            { dataField: "remitente_cargo", editorOptions: { readOnly: true } },
            { dataField: "remitente_telefono", editorOptions: { readOnly: true } },
            { dataField: "remitente_correo", editorOptions: { readOnly: true } },
          ] },
          { itemType: "group", caption: "Solicitante", colCount: 2, items: [
            { dataField: "nombre_completo", colSpan: 2 },
            "tipo_identificacion_id", "numero_identificacion", "telefono", "correo",
          ] },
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
        onHidden: function () { editando = false; },
      },
    },
    searchPanel: { visible: true, placeholder: "Buscar solicitud..." },
    toolbar: { items: ["groupPanel", "searchPanel"] },
    errorRowEnabled: false,
    onDataErrorOccurred: event => notifications.report(event.error),
    onRowValidating: function (event) {
      if (event.brokenRules.length) notifications.error(event.brokenRules[0].message);
      else notifications.clear();
    },
    onSelectionChanged: function (event) {
      const disabled = event.selectedRowKeys.length !== 1;
      if (editButton) editButton.option("disabled", disabled);
      if (detailButton) detailButton.option("disabled", disabled);
      if (documentosButton) documentosButton.option("disabled", disabled);
    },
    columns: [
      { dataField: "id", caption: "ID", fixed: true, allowEditing: false },
      { dataField: "fecha", caption: "Fecha", fixed: true, dataType: "datetime", format: "yyyy-MM-dd HH:mm", allowEditing: false },
      { dataField: "periodo_id", caption: "Período", fixed: true, lookup: lookup(periodos), validationRules: requerido("El período es obligatorio.") },
      { dataField: "prioridad_id", caption: "Prioridad", fixed: true, lookup: lookup(prioridades) },
      { dataField: "profesional_id", caption: "Profesional", lookup: lookup(profesionales), groupIndex: 0 },
      { dataField: "tipo_solicitud", caption: "Tipo de solicitud", allowEditing: false },
      { dataField: "motivo_id", caption: "Motivo de solicitud", lookup: lookup(motivos) },
      { dataField: "tipo_remision", caption: "Tipo de remisión", allowEditing: false },
      { dataField: "remitente_nombre", caption: "Remite nombre", allowEditing: false },
      { dataField: "remitente_cargo", caption: "Remite cargo", allowEditing: false },
      { dataField: "remitente_telefono", caption: "Remite teléfono", allowEditing: false },
      { dataField: "remitente_correo", caption: "Remite correo", allowEditing: false },
      { dataField: "poblacion", caption: "Población", allowEditing: false },
      { dataField: "departamento", caption: "Departamento", allowEditing: false },
      { dataField: "programa", caption: "Programa", allowEditing: false },
      { dataField: "nombre_completo", caption: "Nombre completo", editorOptions: { maxLength: 180 }, validationRules: requerido("El nombre completo es obligatorio.") },
      { dataField: "tipo_identificacion_id", caption: "Tipo de identificación", lookup: lookup(tiposIdentificacion) },
      { dataField: "numero_identificacion", caption: "Cédula", editorOptions: { maxLength: 40 } },
      { dataField: "telefono", caption: "Teléfono", editorOptions: { maxLength: 30, mode: "tel" } },
      { dataField: "correo", caption: "Correo electrónico", editorOptions: { maxLength: 160, mode: "email" }, validationRules: [{ type: "email", message: "Ingrese un correo electrónico válido." }] },
      { type: "buttons", visible: false },
    ],
  }).dxDataGrid("instance");

  addGridAction("#solicitudes-actions", "refresh", "Actualizar", async function () {
    try {
      limpiarCacheCatalogos();
      await grid.refresh();
    } catch (error) {
      notifications.report(error);
    }
  });
  if (tienePermiso("solicitudes", "modificar")) editButton = addGridAction("#solicitudes-actions", "edit", "Modificar", function () {
    const index = grid.getRowIndexByKey(grid.getSelectedRowKeys()[0]);
    if (index >= 0) grid.editRow(index);
    else notify("Seleccione una solicitud visible para modificarla.", "warning");
  }, true);
  if (tienePermiso("solicitudes", "consultar")) detailButton = addGridAction("#solicitudes-actions", "search", "Consultar", showDetail, true);
  if (tienePermiso("solicitudes-documentos", "ver")) documentosButton = addGridAction("#solicitudes-actions", "attach", "Documentos", function () {
    const id = grid.getSelectedRowKeys()[0];
    if (id !== undefined) void abrirDocumentosSolicitud(id);
  }, true);
  if (tienePermiso("solicitudes", "exportar")) addGridAction("#solicitudes-actions", "exportxlsx", "Exportar a Excel", async function () {
    try {
      await exportDataGridToExcel(grid, "solicitudes-asesoria", "Solicitudes");
    } catch (error) {
      notifications.error("No fue posible exportar las solicitudes: " + error.message);
    }
  });
}
