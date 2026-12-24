import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG, addGridAction, conCargaNormal, createGridNotifications, exportDataGridToExcel } from "./devextreme-config.js";
import { tienePermiso } from "./permisos.js";

const resource = "/admin/remisiones-externas-eps";
const notifications = createGridNotifications();
let grid;
let editButton;
let detailButton;

async function abrir(mode) {
  const key = mode === "adicionar" ? null : grid.getSelectedRowKeys()[0];
  if (mode !== "adicionar" && key === undefined) return;
  let data;
  try {
    data = mode === "adicionar" ? { activo: true } : mode === "consultar"
      ? await conCargaNormal(() => apiRequest(`${resource}/${key}`))
      : { ...grid.getSelectedRowsData()[0] };
  } catch (error) {
    notifications.report(error);
    return;
  }
  const readOnly = mode === "consultar";
  const host = $("<div>").appendTo("body");
  let form;
  let saving = false;
  const popup = host.dxPopup({
    ...DEVEXTREME_CONFIG.gridPopup,
    title: `${mode === "adicionar" ? "Adicionar" : readOnly ? "Consultar" : "Modificar"} EPS`,
    width: 550, maxWidth: "95vw", height: "auto",
    wrapperAttr: { class: "grid-edit-popup" },
    onHiding: event => { if (saving) event.cancel = true; },
    onHidden: event => { event.component.dispose(); host.remove(); },
    toolbarItems: [
      ...(!readOnly ? [{ widget: "dxButton", toolbar: "bottom", location: "after", options: {
        ...DEVEXTREME_CONFIG.modalPrimaryButton, text: "Guardar", onClick: async () => {
          if (saving) return;
          const current = form.option("formData");
          ["eps", "contacto", "telefono", "correo"].forEach(field => {
            if (typeof current[field] === "string") form.updateData(field, current[field].trim());
          });
          const validation = form.validate();
          if (!validation.isValid) { notifications.error(validation.brokenRules[0].message); return; }
          const values = form.option("formData");
          const payload = { eps: values.eps.trim().toUpperCase(), contacto: values.contacto.trim().toUpperCase(),
            telefono: values.telefono.trim().toUpperCase(), correo: values.correo.trim().toUpperCase(),
            ...(key === null ? {} : { activo: values.activo }) };
          saving = true;
          try {
            await apiRequest(key === null ? resource : `${resource}/${key}`, {
              method: key === null ? "POST" : "PUT", body: JSON.stringify(payload),
            });
            saving = false;
            popup.hide();
            notifications.success("EPS guardada correctamente.");
            await grid.refresh();
          } catch (error) { notifications.report(error); }
          finally { saving = false; }
        },
      } }] : []),
      { widget: "dxButton", toolbar: "bottom", location: "after", options: {
        ...DEVEXTREME_CONFIG.modalSecondaryButton, text: readOnly ? "Cerrar" : "Cancelar", onClick: () => popup.hide(),
      } },
    ],
    contentTemplate: content => {
      form = $("<div>").appendTo(content).dxForm({
        ...DEVEXTREME_CONFIG.modalForm, formData: data, readOnly, colCount: 1,
        items: [
          { dataField: "eps", label: { text: "EPS" }, editorOptions: { maxLength: 255, inputAttr: { style: "text-transform: uppercase" } },
            validationRules: [{ type: "required", message: "La EPS es obligatoria." }] },
          { dataField: "contacto", label: { text: "Contacto" }, editorOptions: { maxLength: 255, inputAttr: { style: "text-transform: uppercase" } },
            validationRules: [{ type: "required", message: "El contacto es obligatorio." }] },
          { dataField: "telefono", label: { text: "Teléfono" }, editorOptions: { maxLength: 255, inputAttr: { style: "text-transform: uppercase" } },
            validationRules: [{ type: "required", message: "El teléfono es obligatorio." }] },
          { dataField: "correo", label: { text: "Correo" }, editorOptions: { maxLength: 255, inputAttr: { style: "text-transform: uppercase" } },
            validationRules: [{ type: "required", message: "El correo es obligatorio." }, { type: "email", message: "Ingrese un correo válido." }] },
          ...(key === null ? [] : [{ dataField: "activo", label: { text: "Activo" }, editorType: "dxCheckBox" }]),
        ],
      }).dxForm("instance");
    },
  }).dxPopup("instance");
  popup.show();
}

export function initEpsGrid() {
  if (grid) return;
  const actualizar = async () => { try { await grid.refresh(); } catch (error) { notifications.report(error); } };
  grid = $("#eps-grid").dxDataGrid({
    ...DEVEXTREME_CONFIG.dataGrid, ...DEVEXTREME_CONFIG.dataGridList,
    dataSource: new DevExpress.data.CustomStore({ key: "id", load: () => apiRequest(resource) }),
    selection: { mode: "single" }, searchPanel: { visible: true, placeholder: "Buscar EPS..." },
    errorRowEnabled: false, onDataErrorOccurred: event => notifications.report(event.error),
    onSelectionChanged: event => {
      const disabled = event.selectedRowKeys.length !== 1;
      if (editButton) editButton.option("disabled", disabled);
      if (detailButton) detailButton.option("disabled", disabled);
    },
    columns: [
      { dataField: "id", caption: "ID" }, { dataField: "eps", caption: "EPS" },
      { dataField: "contacto", caption: "Contacto" }, { dataField: "telefono", caption: "Teléfono" },
      { dataField: "correo", caption: "Correo" }, { dataField: "activo", caption: "Activo", dataType: "boolean" },
    ],
  }).dxDataGrid("instance");
  addGridAction("#eps-actions", "refresh", "Actualizar", actualizar);
  if (tienePermiso("eps", "adicionar")) addGridAction("#eps-actions", "add", "Adicionar", () => void abrir("adicionar"));
  if (tienePermiso("eps", "modificar")) editButton = addGridAction("#eps-actions", "edit", "Modificar", () => void abrir("modificar"), true);
  if (tienePermiso("eps", "consultar")) detailButton = addGridAction("#eps-actions", "search", "Consultar", () => void abrir("consultar"), true);
  if (tienePermiso("eps", "exportar")) addGridAction("#eps-actions", "exportxlsx", "Exportar", async () => {
    try { await exportDataGridToExcel(grid, "eps", "EPS"); } catch (error) { notifications.report(error); }
  });
}
