import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG, addGridAction, conCargaNormal, createGridNotifications, createPersistentGridEditing, exportDataGridToExcel, notify, prepareModalGridEditor, styleGridEditPopupButtons } from "./devextreme-config.js";
import { tienePermiso } from "./permisos.js";

const resource = "/admin/profesionales";
const notifications = createGridNotifications();
let grid;
let editButton;
let detailButton;
let detailPopup;
let detailForm;
let editando = false;

function cargarCatalogo(path) {
  return editando ? conCargaNormal(() => apiRequest(path)) : apiRequest(path);
}

const usuarios = new DevExpress.data.CustomStore({
  key: "id",
  loadMode: "raw",
  load: () => cargarCatalogo("/admin/profesionales-usuarios"),
});
const cargos = new DevExpress.data.CustomStore({
  key: "id",
  loadMode: "raw",
  load: () => cargarCatalogo("/admin/profesionales-cargos"),
});

function actualizarProfesionales(component) {
  usuarios.clearRawDataCache();
  cargos.clearRawDataCache();
  return component.refresh();
}

function usuarioTexto(usuario) {
  return usuario ? usuario.usuario + " - " + usuario.nombre + " - " + usuario.correo + (usuario.activo ? "" : " (inactivo)") : "";
}

function cargoTexto(cargo) {
  return cargo ? cargo.descripcion + (cargo.activo ? "" : " (inactivo)") : "";
}

function isAdding() {
  const key = grid.option("editing.editRowKey");
  return grid.option("editing.changes")
    .some(change => change.type === "insert" && change.key === key);
}

function payload(values) {
  return { usuario_id: values.usuario_id, cargo_id: values.cargo_id, activo: values.activo };
}

async function showDetail() {
  const key = grid.getSelectedRowKeys()[0];
  if (key === undefined) return;

  detailButton.option("disabled", true);
  try {
    const row = await conCargaNormal(() => apiRequest(resource + "/" + key));
    if (!detailPopup) {
      detailPopup = $("<div>").appendTo("body").dxPopup({
        ...DEVEXTREME_CONFIG.gridPopup,
        title: "Consultar profesional",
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
            colCount: 1,
            items: [
              { dataField: "usuario", label: { text: "Usuario" }, editorOptions: { ...DEVEXTREME_CONFIG.textBox } },
              { dataField: "cargo", label: { text: "Cargo" }, editorOptions: { ...DEVEXTREME_CONFIG.textBox } },
              { dataField: "activo", label: { text: "Activo" }, editorType: "dxCheckBox" },
            ],
          }).dxForm("instance");
        },
      }).dxPopup("instance");
    }
    detailPopup.show();
    detailForm.option("formData", {
      usuario: usuarioTexto({ nombre: row.nombre, usuario: row.usuario, correo: row.correo, activo: row.usuario_activo }),
      cargo: cargoTexto({ descripcion: row.cargo, activo: row.cargo_activo }),
      activo: row.activo,
    });
  } catch (error) {
    notifications.report(error);
  } finally {
    detailButton.option("disabled", grid.getSelectedRowKeys().length !== 1);
  }
}

export function initProfesionalesGrid() {
  if (grid) return actualizarProfesionales(grid);

  async function actualizar() {
    try {
      await actualizarProfesionales(grid);
    } catch (error) {
      notifications.report(error);
    }
  }

  const edicion = createPersistentGridEditing(notifications, () => ({ activo: true }), {
    insert: "Profesional creado",
    update: "Profesional actualizado",
  }, actualizar);
  grid = $("#profesionales-grid").dxDataGrid({
    ...DEVEXTREME_CONFIG.dataGrid,
    ...DEVEXTREME_CONFIG.dataGridList,
    ...edicion,
    onInitNewRow: function (event) {
      editando = true;
      edicion.onInitNewRow(event);
    },
    onEditingStart: function (event) {
      editando = true;
      edicion.onEditingStart(event);
    },
    onEditorPreparing: function (event) {
      prepareModalGridEditor(event);
      if (event.parentType === "dataRow" && event.editorName === "dxSelectBox") {
        event.editorOptions.searchEnabled = true;
        if (event.dataField === "usuario_id") {
          event.editorOptions.displayExpr = usuarioTexto;
          event.editorOptions.searchExpr = ["usuario", "nombre", "correo"];
          event.editorOptions.readOnly = !isAdding();
          if (isAdding()) event.editorOptions.dataSource = { store: usuarios, filter: ["activo", "=", true] };
        } else if (event.dataField === "cargo_id") {
          event.editorOptions.dataSource = { store: cargos, filter: ["activo", "=", true] };
        }
      }
    },
    dataSource: new DevExpress.data.CustomStore({
      key: "id",
      load: () => apiRequest(resource),
      insert: values => apiRequest(resource, { method: "POST", body: JSON.stringify(payload(values)) }),
      update: (key, values) => apiRequest(resource + "/" + key, {
        method: "PUT",
        body: JSON.stringify(payload(values)),
      }),
    }),
    selection: { mode: "single" },
    editing: {
      allowAdding: tienePermiso("profesionales", "adicionar"),
      allowUpdating: tienePermiso("profesionales", "modificar"),
      mode: "popup",
      texts: { saveRowChanges: "Guardar", cancelRowChanges: "Cancelar" },
      form: {
        ...DEVEXTREME_CONFIG.modalForm,
        colCount: 1,
        customizeItem: function (item) {
          if (item.dataField === "activo") item.visible = !isAdding();
        },
      },
      popup: {
        ...DEVEXTREME_CONFIG.gridPopup,
        title: "Profesional",
        showTitle: true,
        width: 520,
        maxWidth: "95vw",
        height: "auto",
        wrapperAttr: { class: "dx-datagrid-edit-popup grid-edit-popup" },
        onShowing: function (event) {
          styleGridEditPopupButtons(event.component, grid);
          event.component.option("title", isAdding() ? "Adicionar profesional" : "Modificar profesional");
        },
        onHidden: function () { editando = false; },
      },
    },
    searchPanel: { visible: true, placeholder: "Buscar profesional..." },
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
        dataField: "usuario_id",
        caption: "Usuario",
        calculateDisplayValue: "usuario",
        lookup: { dataSource: usuarios, valueExpr: "id", displayExpr: "usuario" },
        validationRules: [{ type: "required", message: "El usuario es obligatorio." }],
      },
      { dataField: "nombre", caption: "Nombre", allowEditing: false, formItem: { visible: false } },
      { dataField: "correo", caption: "Correo", allowEditing: false, formItem: { visible: false } },
      {
        dataField: "cargo_id",
        caption: "Cargo",
        lookup: { dataSource: cargos, valueExpr: "id", displayExpr: cargoTexto },
        validationRules: [{ type: "required", message: "El cargo es obligatorio." }],
      },
      { dataField: "activo", caption: "Activo", dataType: "boolean" },
      { type: "buttons", visible: false, showInColumnChooser: false },
    ],
  }).dxDataGrid("instance");

  const actions = "#profesionales-actions";
  addGridAction(actions, "refresh", "Actualizar", actualizar);
  if (tienePermiso("profesionales", "adicionar")) addGridAction(actions, "add", "Adicionar", () => grid.addRow());
  if (tienePermiso("profesionales", "modificar")) editButton = addGridAction(actions, "edit", "Modificar", function () {
    const index = grid.getRowIndexByKey(grid.getSelectedRowKeys()[0]);
    if (index >= 0) grid.editRow(index);
    else notify("Seleccione un profesional visible para modificarlo.", "warning");
  }, true);
  if (tienePermiso("profesionales", "consultar")) detailButton = addGridAction(actions, "search", "Consultar", showDetail, true);
  if (tienePermiso("profesionales", "exportar")) addGridAction(actions, "exportxlsx", "Exportar a Excel", async function () {
    try {
      await exportDataGridToExcel(grid, "profesionales", "Profesionales");
    } catch (error) {
      notifications.error("No fue posible exportar los profesionales: " + error.message);
    }
  });
}
