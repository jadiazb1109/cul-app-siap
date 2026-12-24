import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG, addGridAction, conCargaNormal, createExpandableGridDetail, createGridNotifications, createPersistentGridEditing, exportDataGridToExcel, notify, prepareModalGridEditor, styleGridEditPopupButtons } from "./devextreme-config.js";
import { createRolesPermisosAction } from "./roles-permisos.js";
import { tienePermiso } from "./permisos.js";

const configs = {
  roles: {
    singular: "rol",
    plural: "roles",
    sheet: "Roles",
    fileName: "roles",
  },
  "tipos-solicitud": {
    singular: "tipo de solicitud",
    plural: "tipos de solicitud",
    sheet: "Tipos de solicitud",
    fileName: "tipos_solicitud",
    maxLength: 200,
  },
  "tipos-remision": {
    singular: "tipo de remisión",
    plural: "tipos de remisión",
    sheet: "Tipos de remisión",
    fileName: "tipos_remision",
  },
  "tipos-documento": {
    singular: "tipo de documento",
    plural: "tipos de documentos",
    sheet: "Tipos de documentos",
    fileName: "tipos_documentos",
  },
  programas: {
    singular: "programa",
    plural: "programas",
    sheet: "Programas",
    fileName: "programas",
  },
  departamentos: {
    singular: "departamento",
    plural: "departamentos",
    sheet: "Departamentos",
    fileName: "departamentos",
  },
  prioridades: {
    singular: "prioridad",
    plural: "prioridades",
    sheet: "Prioridades",
    fileName: "prioridades",
    feminine: true,
  },
  cargos: {
    singular: "cargo",
    plural: "cargos",
    sheet: "Cargos",
    fileName: "cargos",
  },
  "estados-civil": {
    singular: "estado civil",
    plural: "estados civiles",
    sheet: "Estados civiles",
    fileName: "estados_civil",
  },
  generos: {
    singular: "género",
    plural: "géneros",
    sheet: "Géneros",
    fileName: "generos",
  },
  parentescos: {
    singular: "parentesco",
    plural: "parentescos",
    sheet: "Parentescos",
    fileName: "parentescos",
  },
  "motivos-solicitud": {
    singular: "motivo",
    plural: "motivos",
    sheet: "Motivos",
    fileName: "motivos",
  },
  "estados-solicitud": {
    singular: "estado de solicitud",
    plural: "estados de solicitud",
    sheet: "Estados de solicitud",
    fileName: "estados_solicitud",
  },
  "estados-cita": {
    singular: "estado de cita",
    plural: "estados de cita",
    sheet: "Estados de cita",
    fileName: "estados_cita",
  },
  "estados-sesiones-csp": {
    singular: "estado de sesiones CSP",
    plural: "estados de sesiones CSP",
    sheet: "Estados sesiones CSP",
    fileName: "estados_sesiones_csp",
  },
  "estados-expediente": {
    singular: "estado de expediente",
    plural: "estados de expediente",
    sheet: "Estados de expediente",
    fileName: "estados_expediente",
  },
  "tipos-gestion": {
    singular: "tipo de gestión",
    plural: "tipos de gestión",
    sheet: "Tipos de gestión",
    fileName: "tipos_gestion",
  },
  "tipos-contacto": {
    singular: "tipo de contacto",
    plural: "tipos de contacto",
    sheet: "Tipos de contacto",
    fileName: "tipos_contacto",
  },
  "resultados-gestion": {
    singular: "resultado de gestión",
    plural: "resultados de gestión",
    sheet: "Resultados de gestión",
    fileName: "resultados_gestion",
    gestion: true,
  },
  poblaciones: {
    singular: "población",
    plural: "poblaciones",
    sheet: "Poblaciones",
    fileName: "poblaciones",
    feminine: true,
    categorias: [
      { value: "PROGRAMA", text: "Programa" },
      { value: "DEPARTAMENTO", text: "Departamento" },
    ],
  },
};

const initialized = new Set();

export function initCatalogoDescripcion(pageId) {
  const config = configs[pageId];
  if (!config || initialized.has(pageId)) return;

  const resource = "/admin/" + pageId;
  const maxLength = config.maxLength ?? 255;
  const notifications = createGridNotifications();
  let grid;
  let editButton;
  let detailButton;
  let detailPopup;
  let detailForm;
  let rolesPermisos;
  async function actualizar() {
    try {
      await grid.refresh();
    } catch (error) {
      notifications.report(error);
    }
  }
  const roleDetails = pageId === "roles" ? createExpandableGridDetail({
    load: roleId => apiRequest("/admin/roles/" + roleId + "/permisos"),
    itemText: permiso => permiso.codigo + " — " + permiso.descripcion + (permiso.activo ? "" : " (inactivo)"),
    loadingText: "Cargando permisos...",
    emptyText: "Este rol no tiene permisos asignados.",
    title: "Permisos asignados",
    errorText: "No fue posible cargar los permisos asignados.",
    notifications,
  }) : null;

  async function showDetail() {
    const key = grid.getSelectedRowKeys()[0];
    if (key === undefined) return;

    detailButton.option("disabled", true);
    try {
      const row = await conCargaNormal(() => apiRequest(resource + "/" + key));
      if (!detailPopup) {
        detailPopup = $("<div>").appendTo("body").dxPopup({
          ...DEVEXTREME_CONFIG.gridPopup,
          title: "Consultar " + config.singular,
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
              colCount: config.categorias ? 3 : 2,
              items: [
                { dataField: "descripcion", label: { text: "Descripción" }, colSpan: config.categorias ? 3 : 2, editorOptions: { ...DEVEXTREME_CONFIG.textBox } },
                ...(config.categorias ? [{
                  dataField: "categoria",
                  label: { text: "Categoría" },
                  colSpan: 2,
                  editorType: "dxSelectBox",
                  editorOptions: { ...DEVEXTREME_CONFIG.textBox, dataSource: config.categorias, valueExpr: "value", displayExpr: "text" },
                }] : []),
                ...(config.gestion ? [{ dataField: "gestion", label: { text: "Gestión" }, editorType: "dxCheckBox" }] : []),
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

  grid = $("#" + pageId + "-grid").dxDataGrid({
    ...DEVEXTREME_CONFIG.dataGrid,
    ...DEVEXTREME_CONFIG.dataGridList,
    onEditorPreparing: prepareModalGridEditor,
    ...createPersistentGridEditing(notifications, () => ({ activo: true, ...(config.gestion ? { gestion: true } : {}) }), {
      insert: config.singular.charAt(0).toUpperCase() + config.singular.slice(1) + (config.feminine ? " creada" : " creado"),
      update: config.singular.charAt(0).toUpperCase() + config.singular.slice(1) + (config.feminine ? " actualizada" : " actualizado"),
    }, actualizar),
    dataSource: new DevExpress.data.CustomStore({
      key: "id",
      load: () => apiRequest(resource),
      insert: async values => {
        const result = await apiRequest(resource, {
          method: "POST",
          body: JSON.stringify({
            descripcion: values.descripcion,
            ...(config.categorias ? { categoria: values.categoria } : {}),
            ...(config.gestion ? { gestion: values.gestion } : {}),
            activo: true,
          }),
        });
        return result;
      },
      update: async (key, values) => {
        const result = await apiRequest(resource + "/" + key, {
          method: "PUT",
          body: JSON.stringify({
            descripcion: values.descripcion,
            ...(config.categorias ? { categoria: values.categoria } : {}),
            ...(config.gestion ? { gestion: values.gestion } : {}),
            activo: values.activo,
          }),
        });
        return result;
      },
    }),
    ...(roleDetails ? roleDetails.options : {}),
    selection: { mode: "single" },
    editing: {
      allowAdding: tienePermiso(pageId, "adicionar"),
      allowUpdating: tienePermiso(pageId, "modificar"),
      mode: "popup",
      texts: { saveRowChanges: "Guardar", cancelRowChanges: "Cancelar" },
      form: {
        ...DEVEXTREME_CONFIG.modalForm,
        colCount: config.categorias ? 3 : 2,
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
        title: config.singular,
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
          event.component.option("title", (adding ? "Adicionar " : "Modificar ") + config.singular);
        },
      },
    },
    searchPanel: { visible: true, placeholder: "Buscar " + config.singular + "..." },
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
      if (rolesPermisos) rolesPermisos.updateSelection();
    },
    columns: [
      { dataField: "id", visible: false, allowEditing: false, allowGrouping: false, formItem: { visible: false } },
      {
        dataField: "descripcion", caption: "Descripción", formItem: { colSpan: config.categorias ? 3 : 2 },
        validationRules: [
          { type: "required", message: "La descripción es obligatoria." },
          { type: "stringLength", max: maxLength, message: "La descripción no puede superar los " + maxLength + " caracteres." },
        ],
      },
      ...(config.categorias ? [{
        dataField: "categoria",
        caption: "Categoría",
        formItem: { colSpan: 2 },
        lookup: { dataSource: config.categorias, valueExpr: "value", displayExpr: "text" },
        editorOptions: { placeholder: "Seleccione una categoría" },
        validationRules: [{ type: "required", message: "La categoría es obligatoria." }],
      }] : []),
      ...(config.gestion ? [{ dataField: "gestion", caption: "Gestión", dataType: "boolean" }] : []),
      { dataField: "activo", caption: "Activo", dataType: "boolean" },
      { type: "buttons", visible: false, showInColumnChooser: false },
    ],
  }).dxDataGrid("instance");

  const actions = "#" + pageId + "-actions";
  addGridAction(actions, "refresh", "Actualizar", actualizar);
  if (tienePermiso(pageId, "adicionar")) addGridAction(actions, "add", "Adicionar", () => grid.addRow());
  if (tienePermiso(pageId, "modificar")) editButton = addGridAction(actions, "edit", "Modificar", function () {
    const key = grid.getSelectedRowKeys()[0];
    const index = grid.getRowIndexByKey(key);
    if (index >= 0) grid.editRow(index);
    else notify("Seleccione " + (config.feminine ? "una " : "un ") + config.singular + " visible para modificar" + (config.feminine ? "la." : "lo."), "warning");
  }, true);
  if (tienePermiso(pageId, "consultar")) detailButton = addGridAction(actions, "search", "Consultar", showDetail, true);
  if (roleDetails && tienePermiso(pageId, "asignar_permiso")) rolesPermisos = createRolesPermisosAction(grid, actions, notifications, roleDetails.refresh);
  if (tienePermiso(pageId, "exportar")) addGridAction(actions, "exportxlsx", "Exportar a Excel", async function () {
    try {
      await exportDataGridToExcel(grid, config.fileName, config.sheet);
    } catch (error) {
      notifications.error("No fue posible exportar " + (config.feminine ? "las " : "los ") + config.plural + ": " + error.message);
    }
  });
  initialized.add(pageId);
}
