import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG, addGridAction, createGridNotifications, createPersistentGridEditing, exportDataGridToExcel, notify, prepareModalGridEditor, styleGridEditPopupButtons } from "./devextreme-config.js";
import { tienePermiso } from "./permisos.js";

let grid;
let detailPopup;
let detailForm;
let editButton;
let detailButton;
const notifications = createGridNotifications();
const dateFormat = "yyyy-MM-dd";

function dateForApi(value) {
  if (!(value instanceof Date)) return value;
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

export function periodoPayload(values) {
  return {
    descripcion: values.descripcion,
    fecha_inicio: dateForApi(values.fecha_inicio),
    fecha_fin: dateForApi(values.fecha_fin),
    is_actual: values.is_actual,
    activo: values.activo,
  };
}

function showDetail() {
  const row = grid.getSelectedRowsData()[0];
  if (!row) return;
  if (!detailPopup) {
    detailPopup = $("<div>").appendTo("body").dxPopup({
      ...DEVEXTREME_CONFIG.gridPopup,
      title: "Consultar período",
      width: 520,
      maxWidth: "95vw",
      height: "auto",
      dragEnabled: false,
      wrapperAttr: { class: "grid-detail-popup" },
      toolbarItems: [{
        widget: "dxButton",
        toolbar: "bottom",
        location: "after",
        options: {
          ...DEVEXTREME_CONFIG.modalSecondaryButton,
          text: "Cancelar",
          onClick: () => detailPopup.hide(),
        },
      }],
      contentTemplate: function (content) {
        detailForm = $("<div>").appendTo(content).dxForm({
          ...DEVEXTREME_CONFIG.modalForm,
          readOnly: true,
          colCount: 2,
          items: [
            { dataField: "descripcion", label: { text: "Descripción" }, colSpan: 2, editorOptions: { ...DEVEXTREME_CONFIG.textBox } },
            { dataField: "fecha_inicio", label: { text: "Inicio" }, editorType: "dxDateBox", editorOptions: { ...DEVEXTREME_CONFIG.textBox, type: "date", displayFormat: dateFormat } },
            { dataField: "fecha_fin", label: { text: "Fin" }, editorType: "dxDateBox", editorOptions: { ...DEVEXTREME_CONFIG.textBox, type: "date", displayFormat: dateFormat } },
            { dataField: "is_actual", label: { text: "Actual" }, editorType: "dxCheckBox" },
            { dataField: "activo", label: { text: "Activo" }, editorType: "dxCheckBox" },
          ],
        }).dxForm("instance");
      },
    }).dxPopup("instance");
  }
  detailPopup.show();
  detailForm.option("formData", row);
}

async function exportPeriodos() {
  try {
    await exportDataGridToExcel(grid, "periodos", "Períodos");
  } catch (error) {
    notifications.error("No fue posible exportar los períodos: " + error.message);
  }
}

export function initPeriodosGrid() {
  if (grid) return;

  async function actualizar() {
    try {
      await grid.refresh();
    } catch (error) {
      notifications.report(error);
    }
  }

  grid = $("#periodos-grid").dxDataGrid({
    ...DEVEXTREME_CONFIG.dataGrid,
    ...DEVEXTREME_CONFIG.dataGridList,
    onEditorPreparing: prepareModalGridEditor,
    ...createPersistentGridEditing(notifications, () => {
      const today = new Date();
      return { fecha_inicio: today, fecha_fin: new Date(today), is_actual: false, activo: true };
    }, { insert: "Período creado", update: "Período actualizado" }, actualizar),
    dataSource: new DevExpress.data.CustomStore({
      key: "id",
      load: () => apiRequest("/admin/periodos"),
      insert: async values => {
        const result = await apiRequest("/admin/periodos", {
          method: "POST",
          body: JSON.stringify(periodoPayload({ ...values, activo: true })),
        });
        return result;
      },
      update: async (key, values) => {
        const result = await apiRequest("/admin/periodos/" + key, {
          method: "PUT",
          body: JSON.stringify(periodoPayload(values)),
        });
        return result;
      },
    }),
    selection: { mode: "single" },
    editing: {
      allowAdding: tienePermiso("periodos", "adicionar"),
      allowUpdating: tienePermiso("periodos", "modificar"),
      mode: "popup",
      texts: { saveRowChanges: "Guardar", cancelRowChanges: "Cancelar" },
      form: {
        ...DEVEXTREME_CONFIG.modalForm,
        colCount: 2,
        customizeItem: function (item) {
          if (item.dataField === "activo") {
            const key = grid.option("editing.editRowKey");
            item.visible = !grid.option("editing.changes")
              .some(change => change.type === "insert" && change.key === key);
          }
        },
      },
      popup: {
        ...DEVEXTREME_CONFIG.gridPopup,
        title: "Período",
        showTitle: true,
        width: 520,
        maxWidth: "95vw",
        height: "auto",
        wrapperAttr: { class: "dx-datagrid-edit-popup grid-edit-popup periodos-edit-popup" },
        onShowing: function (event) {
          styleGridEditPopupButtons(event.component, grid);
          const key = grid.option("editing.editRowKey");
          const adding = grid.option("editing.changes")
            .some(change => change.type === "insert" && change.key === key);
          event.component.option("title", adding ? "Adicionar período" : "Modificar período");
        },
      },
    },
    searchPanel: { visible: true, placeholder: "Buscar período..." },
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
    },
    columns: [
      { dataField: "id", visible: false, allowEditing: false, allowGrouping: false, formItem: { visible: false } },
      { dataField: "descripcion", caption: "Descripción", formItem: { colSpan: 2 }, validationRules: [{ type: "required", message: "La descripción es obligatoria." }, { type: "stringLength", max: 200, message: "La descripción no puede superar los 200 caracteres." }] },
      { dataField: "fecha_inicio", caption: "Inicio", dataType: "date", format: dateFormat, editorOptions: { displayFormat: dateFormat, useMaskBehavior: true, invalidDateMessage: "Ingrese una fecha de inicio válida." }, validationRules: [{ type: "required", message: "La fecha de inicio es obligatoria." }] },
      { dataField: "fecha_fin", caption: "Fin", dataType: "date", format: dateFormat, editorOptions: { displayFormat: dateFormat, useMaskBehavior: true, invalidDateMessage: "Ingrese una fecha de fin válida." }, validationRules: [{ type: "required", message: "La fecha de fin es obligatoria." }] },
      { dataField: "is_actual", caption: "Actual", dataType: "boolean" },
      { dataField: "activo", caption: "Activo", dataType: "boolean" },
      { type: "buttons", visible: false, showInColumnChooser: false },
    ],
  }).dxDataGrid("instance");

  addGridAction("#periodos-actions", "refresh", "Actualizar", actualizar);
  if (tienePermiso("periodos", "adicionar")) addGridAction("#periodos-actions", "add", "Adicionar", () => grid.addRow());
  if (tienePermiso("periodos", "modificar")) editButton = addGridAction("#periodos-actions", "edit", "Modificar", function () {
    const key = grid.getSelectedRowKeys()[0];
    const index = grid.getRowIndexByKey(key);
    if (index >= 0) grid.editRow(index);
    else notify("Seleccione un período visible para modificarlo.", "warning");
  }, true);
  if (tienePermiso("periodos", "consultar")) detailButton = addGridAction("#periodos-actions", "search", "Consultar", showDetail, true);
  if (tienePermiso("periodos", "exportar")) addGridAction("#periodos-actions", "exportxlsx", "Exportar a Excel", exportPeriodos);
}
