import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG, addGridAction, conCargaNormal, createExpandableGridDetail, createGridNotifications, createPersistentGridEditing, exportDataGridToExcel, notify, prepareModalGridEditor, styleGridEditPopupButtons, withButtonLoading } from "./devextreme-config.js";
import { getAuthUserId } from "./session.js";
import { createUsuariosRolesAction } from "./usuarios-roles.js";
import { tienePermiso } from "./permisos.js";

const resource = "/admin/usuarios";
const notifications = createGridNotifications();
let grid;
let editButton;
let detailButton;
let resetButton;
let resetting = false;
let detailPopup;
let detailForm;
let usuariosRoles;

const cargos = new DevExpress.data.CustomStore({
  key: "id",
  loadMode: "raw",
  load: () => apiRequest("/admin/usuarios-cargos"),
});

function canResetPassword(keys) {
  const userId = getAuthUserId();
  return !resetting && userId !== null && keys.length === 1 && String(keys[0]) !== String(userId);
}

function payload(values) {
  const { usuario, nombre, correo, activo, cargo_id } = values;
  return { usuario, nombre, correo, activo, cargo_id };
}

function createUser(values) {
  const popup = grid.element().find(".dx-datagrid-edit-popup").dxPopup("instance");
  const button = popup.content().parent().find('.dx-popup-bottom .dx-button[aria-label="Guardar"]')
    .dxButton("instance");
  return withButtonLoading(button, () =>
    apiRequest(resource, { method: "POST", body: JSON.stringify(payload(values)) })
  );
}

function isAdding() {
  const key = grid.option("editing.editRowKey");
  return grid.option("editing.changes")
    .some(change => change.type === "insert" && change.key === key);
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
        title: "Consultar usuario",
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
              { dataField: "nombre", label: { text: "Nombre" }, editorOptions: { ...DEVEXTREME_CONFIG.textBox } },
              { dataField: "correo", label: { text: "Correo" }, editorOptions: { ...DEVEXTREME_CONFIG.textBox } },
              { dataField: "cargo", label: { text: "Cargo" }, editorOptions: { ...DEVEXTREME_CONFIG.textBox } },
              { dataField: "activo", label: { text: "Activo" }, editorType: "dxCheckBox" },
            ],
          }).dxForm("instance");
        },
      }).dxPopup("instance");
    }
    detailPopup.show();
    detailForm.option("formData", {
      ...row, cargo: row.cargo ? row.cargo + (row.cargo_activo ? "" : " (inactivo)") : "",
    });
  } catch (error) {
    notifications.report(error);
  } finally {
    detailButton.option("disabled", grid.getSelectedRowKeys().length !== 1);
  }
}

export function initUsuariosGrid() {
  if (grid) return;

  async function actualizar() {
    try {
      await grid.refresh();
    } catch (error) {
      notifications.report(error);
    }
  }

  const userRolesDetail = createExpandableGridDetail({
    load: userId => apiRequest(resource + "/" + userId + "/roles"),
    itemText: rol => rol.descripcion + (rol.activo ? "" : " (inactivo)"),
    loadingText: "Cargando roles...",
    emptyText: "Este usuario no tiene roles asignados.",
    title: "Roles asignados",
    errorText: "No fue posible cargar los roles asignados.",
    notifications,
  });

  grid = $("#usuarios-grid").dxDataGrid({
    ...DEVEXTREME_CONFIG.dataGrid,
    ...DEVEXTREME_CONFIG.dataGridList,
    ...createPersistentGridEditing(notifications, () => ({ activo: true }), {
      insert: "Usuario creado",
      update: "Usuario actualizado",
      warning: (type, result) => type === "insert" && result?.correo_enviado !== true
        ? "El usuario se creó, pero no se pudo enviar el correo. No podrá ingresar hasta que se restablezca su contraseña."
        : null,
    }, actualizar),
    ...userRolesDetail.options,
    onEditorPreparing: function (event) {
      prepareModalGridEditor(event);
      if (event.parentType === "dataRow" && event.dataField === "cargo_id") {
        const row = event.row?.data;
        const cargoInactivo = row?.cargo_id && row.cargo_activo === false
          ? { id: row.cargo_id, descripcion: row.cargo + " (inactivo)", disabled: true }
          : null;
        event.editorOptions.dataSource = new DevExpress.data.CustomStore({
          key: "id",
          loadMode: "raw",
          load: async () => {
            const activos = await apiRequest("/admin/usuarios-cargos");
            return cargoInactivo ? [...activos, cargoInactivo] : activos;
          },
        });
        event.editorOptions.searchEnabled = true;
        event.editorOptions.showClearButton = true;
        event.editorOptions.placeholder = "Seleccione un cargo";
      }
    },
    dataSource: new DevExpress.data.CustomStore({
      key: "id",
      load: () => apiRequest(resource),
      insert: createUser,
      update: (key, values) => apiRequest(resource + "/" + key, {
        method: "PUT",
        body: JSON.stringify(payload(values)),
      }),
    }),
    selection: { mode: "single" },
    editing: {
      allowAdding: tienePermiso("usuarios", "adicionar"),
      allowUpdating: tienePermiso("usuarios", "modificar"),
      mode: "popup",
      texts: { saveRowChanges: "Guardar", cancelRowChanges: "Cancelar" },
      form: {
        ...DEVEXTREME_CONFIG.modalForm,
        colCount: 3,
        customizeItem: function (item) {
          if (item.dataField === "activo") item.visible = !isAdding();
        },
      },
      popup: {
        ...DEVEXTREME_CONFIG.gridPopup,
        title: "Usuario",
        showTitle: true,
        width: 520,
        maxWidth: "95vw",
        height: "auto",
        wrapperAttr: { class: "dx-datagrid-edit-popup grid-edit-popup" },
        onShowing: function (event) {
          styleGridEditPopupButtons(event.component, grid);
          event.component.option("title", isAdding() ? "Adicionar usuario" : "Modificar usuario");
        },
      },
    },
    searchPanel: { visible: true, placeholder: "Buscar usuario..." },
    errorRowEnabled: false,
    onDataErrorOccurred: event => notifications.report(event.error),
    onRowValidating: function (event) {
      const firstError = ["usuario", "nombre", "correo"]
        .map(field => event.brokenRules.find(rule =>
          rule.column?.dataField === field
          || rule.validator?.option("name") === event.component.columnOption(field, "caption")
        ))
        .find(Boolean) || event.brokenRules[0];
      if (firstError) notifications.error(firstError.message);
      else notifications.clear();
    },
    onSelectionChanged: function (event) {
      const disabled = event.selectedRowKeys.length !== 1;
      if (editButton) editButton.option("disabled", disabled);
      if (detailButton) detailButton.option("disabled", disabled);
      if (resetButton) resetButton.option("disabled", !canResetPassword(event.selectedRowKeys));
      if (usuariosRoles) usuariosRoles.updateSelection();
    },
    columns: [
      { dataField: "id", visible: false, allowEditing: false, allowGrouping: false, formItem: { visible: false } },
      {
        dataField: "usuario", caption: "Usuario",
        formItem: { colSpan: 3 },
        validationRules: [
          { type: "required", message: "El usuario es obligatorio." },
          { type: "stringLength", max: 60, message: "El usuario no puede superar los 60 caracteres." },
        ],
      },
      {
        dataField: "nombre", caption: "Nombre",
        formItem: { colSpan: 3 },
        validationRules: [
          { type: "required", message: "El nombre es obligatorio." },
          { type: "stringLength", max: 120, message: "El nombre no puede superar los 120 caracteres." },
        ],
      },
      {
        dataField: "correo", caption: "Correo",
        formItem: { colSpan: 3 },
        validationRules: [
          { type: "required", message: "El correo es obligatorio." },
          { type: "email", message: "Ingrese un correo válido." },
          { type: "stringLength", max: 150, message: "El correo no puede superar los 150 caracteres." },
        ],
      },
      {
        dataField: "cargo_id", caption: "Cargo", visible: false,
        formItem: { visible: true, colSpan: 3 },
        lookup: { dataSource: cargos, valueExpr: "id", displayExpr: "descripcion" },
      },
      { dataField: "activo", caption: "Activo", dataType: "boolean", formItem: { colSpan: 3 } },
      { type: "buttons", visible: false, showInColumnChooser: false },
    ],
  }).dxDataGrid("instance");

  const actions = "#usuarios-actions";
  addGridAction(actions, "refresh", "Actualizar", actualizar);
  if (tienePermiso("usuarios", "adicionar")) addGridAction(actions, "add", "Adicionar", () => grid.addRow());
  if (tienePermiso("usuarios", "modificar")) editButton = addGridAction(actions, "edit", "Modificar", function () {
    const index = grid.getRowIndexByKey(grid.getSelectedRowKeys()[0]);
    if (index >= 0) grid.editRow(index);
    else notify("Seleccione un usuario visible para modificarlo.", "warning");
  }, true);
  if (tienePermiso("usuarios", "consultar")) detailButton = addGridAction(actions, "search", "Consultar", showDetail, true);
  if (tienePermiso("usuarios", "asignar_rol")) usuariosRoles = createUsuariosRolesAction(grid, actions, notifications, userRolesDetail.refresh);
  if (tienePermiso("usuarios", "restablecer_clave")) resetButton = addGridAction(actions, "key", "Restablecer contraseña", async function () {
    const row = grid.getSelectedRowsData()[0];
    if (!row || !canResetPassword(grid.getSelectedRowKeys())) return;

    resetting = true;
    resetButton.option("disabled", true);
    let cancelButton;
    let pending = false;
    const dialogElement = $("<div>").appendTo("body");
    const dialog = dialogElement.dxPopup({
      ...DEVEXTREME_CONFIG.gridPopup,
      title: "Restablecer contraseña",
      width: 420,
      maxWidth: "95vw",
      height: "auto",
      dragEnabled: false,
      contentTemplate: function (content) {
        $("<span>").text("¿Desea restablecer la contraseña del usuario ").appendTo(content);
        $("<strong>").text(row.usuario).appendTo(content);
        $("<span>").text("?").appendTo(content);
      },
      onHiding: event => { event.cancel = pending; },
      onHidden: function (event) {
        event.component.dispose();
        dialogElement.remove();
        resetting = false;
        resetButton.option("disabled", !canResetPassword(grid.getSelectedRowKeys()));
      },
      toolbarItems: [
        {
          widget: "dxButton", toolbar: "bottom", location: "after",
          options: {
            ...DEVEXTREME_CONFIG.modalSecondaryButton,
            text: "Cancelar",
            onInitialized: event => { cancelButton = event.component; },
            onClick: () => dialog.hide(),
          },
        },
        {
          widget: "dxButton", toolbar: "bottom", location: "after",
          options: {
            ...DEVEXTREME_CONFIG.modalPrimaryButton,
            text: "Restablecer",
            onClick: async function (event) {
              if (pending) return;
              pending = true;
              event.component.option("disabled", true);
              cancelButton.option("disabled", true);
              let error;
              try {
                await withButtonLoading(event.component, () =>
                  apiRequest(resource + "/" + row.id + "/restablecer-clave", { method: "POST" })
                );
              } catch (cause) {
                error = cause;
              } finally {
                pending = false;
                await dialog.hide();
              }
              if (error) notifications.report(error);
              else notifications.success("Contraseña restablecida. Las credenciales se enviaron al correo registrado.");
            },
          },
        },
      ],
    }).dxPopup("instance");
    dialog.show();
  }, true);
  if (tienePermiso("usuarios", "exportar")) addGridAction(actions, "exportxlsx", "Exportar a Excel", async function () {
    try {
      await exportDataGridToExcel(grid, "usuarios", "Usuarios");
    } catch (error) {
      notifications.error("No fue posible exportar los usuarios: " + error.message);
    }
  });
}
