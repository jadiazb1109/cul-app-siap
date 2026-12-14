import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG, addGridAction, conCargaInicial, createGridNotifications, createPersistentGridEditing, exportDataGridToExcel, notify, prepareModalGridEditor, styleGridEditPopupButtons } from "./devextreme-config.js";
import { tienePermiso } from "./permisos.js";

const resource = "/admin/tipos-identificacion";
const notifications = createGridNotifications();
let grid;
let detailPopup;
let detailForm;
let editButton;
let detailButton;

function payload(values) {
  return {
    abreviatura: values.abreviatura,
    descripcion: values.descripcion,
    activo: values.activo,
  };
}

async function showDetail() {
  const key = grid.getSelectedRowKeys()[0];
  if (key === undefined) return;

  detailButton.option("disabled", true);
  try {
    const row = await conCargaInicial(() => apiRequest(resource + "/" + key));
    if (!detailPopup) {
      detailPopup = $("<div>").appendTo("body").dxPopup({
        ...DEVEXTREME_CONFIG.gridPopup,
        title: "Consultar tipo de identificación",
        width: 520,
        maxWidth: "95vw",
        height: "auto",
        dragEnabled: false,
        wrapperAttr: { class: "grid-detail-popup" },
        toolbarItems: [{
          widget: "dxButton",
          toolbar: "bottom",
          location: "after",
          options: { ...DEVEXTREME_CONFIG.modalSecondaryButton, text: "Cancelar", onClick: () => detailPopup.hide() },
        }],
        contentTemplate: function (content) {
          detailForm = $("<div>").appendTo(content).dxForm({
            ...DEVEXTREME_CONFIG.modalForm,
            readOnly: true,
            colCount: 2,
            items: [
              { dataField: "descripcion", label: { text: "Descripción" }, colSpan: 2, editorOptions: { ...DEVEXTREME_CONFIG.textBox } },
              { dataField: "abreviatura", label: { text: "Abreviatura" }, editorOptions: { ...DEVEXTREME_CONFIG.textBox } },
              { dataField: "activo", label: { text: "Activo" }, editorType: "dxCheckBox" },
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

export function initTiposIdentificacionGrid() {
  if (grid) return;

  async function actualizar() {
    try {
      await grid.refresh();
    } catch (error) {
      notifications.report(error);
    }
  }

  grid = $("#tipos-identificacion-grid").dxDataGrid({
    ...DEVEXTREME_CONFIG.dataGrid,
    ...DEVEXTREME_CONFIG.dataGridList,
    onEditorPreparing: prepareModalGridEditor,
    ...createPersistentGridEditing(notifications, () => ({ activo: true }), {
      insert: "Tipo de identificación creado",
      update: "Tipo de identificación actualizado",
    }, actualizar),
    dataSource: new DevExpress.data.CustomStore({
      key: "id",
      load: () => apiRequest(resource),
      insert: async values => {
        const result = await apiRequest(resource, {
          method: "POST",
          body: JSON.stringify(payload({ ...values, activo: true })),
        });
        return result;
      },
      update: async (key, values) => {
        const result = await apiRequest(resource + "/" + key, {
          method: "PUT",
          body: JSON.stringify(payload(values)),
        });
        return result;
      },
    }),
    selection: { mode: "single" },
    editing: {
      allowAdding: tienePermiso("tipos-identificacion", "adicionar"),
      allowUpdating: tienePermiso("tipos-identificacion", "modificar"),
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
        title: "Tipo de identificación",
        showTitle: true,
        width: 520,
        maxWidth: "95vw",
        height: "auto",
        wrapperAttr: { class: "dx-datagrid-edit-popup grid-edit-popup" },
        onShowing: function (event) {
          styleGridEditPopupButtons(event.component, grid);
          const key = grid.option("editing.editRowKey");
          const adding = grid.option("editing.changes")
            .some(change => change.type === "insert" && change.key === key);
          event.component.option("title",
            adding ? "Adicionar tipo de identificación" : "Modificar tipo de identificación");
        },
      },
    },
    searchPanel: { visible: true, placeholder: "Buscar tipo de identificación..." },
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
      {
        dataField: "descripcion", caption: "Descripción", formItem: { colSpan: 2 },
        validationRules: [
          { type: "required", message: "La descripción es obligatoria." },
          { type: "stringLength", max: 255, message: "La descripción no puede superar los 255 caracteres." },
        ],
      },
      {
        dataField: "abreviatura", caption: "Abreviatura",
        validationRules: [
          { type: "required", message: "La abreviatura es obligatoria." },
          { type: "stringLength", max: 10, message: "La abreviatura no puede superar los 10 caracteres." },
        ],
      },
      { dataField: "activo", caption: "Activo", dataType: "boolean" },
      { type: "buttons", visible: false, showInColumnChooser: false },
    ],
  }).dxDataGrid("instance");

  const actions = "#tipos-identificacion-actions";
  addGridAction(actions, "refresh", "Actualizar", actualizar);
  if (tienePermiso("tipos-identificacion", "adicionar")) addGridAction(actions, "add", "Adicionar", () => grid.addRow());
  if (tienePermiso("tipos-identificacion", "modificar")) editButton = addGridAction(actions, "edit", "Modificar", function () {
    const key = grid.getSelectedRowKeys()[0];
    const index = grid.getRowIndexByKey(key);
    if (index >= 0) grid.editRow(index);
    else notify("Seleccione un tipo de identificación visible para modificarlo.", "warning");
  }, true);
  if (tienePermiso("tipos-identificacion", "consultar")) detailButton = addGridAction(actions, "search", "Consultar", showDetail, true);
  if (tienePermiso("tipos-identificacion", "exportar")) addGridAction(actions, "exportxlsx", "Exportar a Excel", async function () {
    try {
      await exportDataGridToExcel(grid, "tipos_identificacion", "Tipos de identificación");
    } catch (error) {
      notifications.error("No fue posible exportar los tipos de identificación: " + error.message);
    }
  });
}
