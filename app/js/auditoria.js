import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG, addGridAction, conCargaInicial, createGridNotifications, exportDataGridToExcel } from "./devextreme-config.js";
import { tienePermiso } from "./permisos.js";

const resource = "/admin/auditoria";
const notifications = createGridNotifications();
const dateFormat = "yyyy-MM-dd HH:mm:ss";
let grid;
let detailButton;
let detailPopup;
let detailForm;
let loading = false;

async function showDetail() {
  const key = grid.getSelectedRowKeys()[0];
  if (key === undefined || loading) return;

  loading = true;
  detailButton.option("disabled", true);
  try {
    const row = await conCargaInicial(() => apiRequest(resource + "/" + key));
    if (!detailPopup) {
      detailPopup = $("<div>").appendTo("body").dxPopup({
        ...DEVEXTREME_CONFIG.gridPopup,
        title: "Consultar auditoría",
        width: 720,
        maxWidth: "95vw",
        height: "80vh",
        maxHeight: 800,
        dragEnabled: false,
        wrapperAttr: { class: "grid-detail-popup" },
        toolbarItems: [{
          widget: "dxButton",
          toolbar: "bottom",
          location: "after",
          options: { ...DEVEXTREME_CONFIG.modalSecondaryButton, text: "Cancelar", onClick: () => detailPopup.hide() },
        }],
        contentTemplate: function (content) {
          const scroll = $("<div>").appendTo(content).dxScrollView({ height: "100%" }).dxScrollView("instance");
          detailForm = $("<div>").appendTo(scroll.content()).dxForm({
            ...DEVEXTREME_CONFIG.modalForm,
            readOnly: true,
            colCount: 2,
            items: [
              { dataField: "id", label: { text: "ID" }, editorOptions: { ...DEVEXTREME_CONFIG.textBox } },
              { dataField: "created_at", label: { text: "Fecha" }, editorType: "dxDateBox", editorOptions: { ...DEVEXTREME_CONFIG.textBox, type: "datetime", displayFormat: dateFormat } },
              { dataField: "usuario", label: { text: "Usuario" }, editorOptions: { ...DEVEXTREME_CONFIG.textBox } },
              { dataField: "method", label: { text: "Método" }, editorOptions: { ...DEVEXTREME_CONFIG.textBox } },
              { dataField: "status_code", label: { text: "Código de estado" }, editorOptions: { ...DEVEXTREME_CONFIG.textBox } },
              { dataField: "ip_address", label: { text: "Dirección IP" }, editorOptions: { ...DEVEXTREME_CONFIG.textBox } },
              { dataField: "path", label: { text: "Ruta" }, colSpan: 2, editorOptions: { ...DEVEXTREME_CONFIG.textBox } },
              { dataField: "user_id", label: { text: "ID de usuario" }, colSpan: 2, editorOptions: { ...DEVEXTREME_CONFIG.textBox } },
              { dataField: "user_agent", label: { text: "Agente de usuario" }, colSpan: 2, editorOptions: { ...DEVEXTREME_CONFIG.textBox } },
              { dataField: "request_body", label: { text: "Cuerpo de solicitud" }, colSpan: 2, editorType: "dxTextArea", editorOptions: { labelMode: DEVEXTREME_CONFIG.modalForm.labelMode, height: 140 } },
              { dataField: "response_body", label: { text: "Cuerpo de respuesta" }, colSpan: 2, editorType: "dxTextArea", editorOptions: { labelMode: DEVEXTREME_CONFIG.modalForm.labelMode, height: 140 } },
              { dataField: "error_body", label: { text: "Cuerpo de error" }, colSpan: 2, editorType: "dxTextArea", editorOptions: { labelMode: DEVEXTREME_CONFIG.modalForm.labelMode, height: 140 } },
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
    loading = false;
    detailButton.option("disabled", grid.getSelectedRowKeys().length !== 1);
  }
}

export function initAuditoriaGrid() {
  if (grid) return;

  grid = $("#auditoria-grid").dxDataGrid({
    ...DEVEXTREME_CONFIG.dataGrid,
    ...DEVEXTREME_CONFIG.dataGridList,
    dataSource: new DevExpress.data.CustomStore({
      key: "id",
      load: () => apiRequest(resource),
    }),
    selection: { mode: "single" },
    searchPanel: { visible: true, placeholder: "Buscar registro..." },
    toolbar: { items: ["groupPanel", "searchPanel"] },
    errorRowEnabled: false,
    onDataErrorOccurred: event => notifications.report(event.error),
    onSelectionChanged: event => {
      if (detailButton) detailButton.option("disabled", loading || event.selectedRowKeys.length !== 1);
    },
    columns: [
      { dataField: "id", caption: "ID", dataType: "number" },
      { dataField: "created_at", caption: "Fecha", dataType: "datetime", format: dateFormat },
      { dataField: "usuario", caption: "Usuario" },
      { dataField: "method", caption: "Método" },
      { dataField: "status_code", caption: "Código de estado", dataType: "number" },
      { dataField: "ip_address", caption: "Dirección IP" },
      { dataField: "path", caption: "Ruta" },
    ],
  }).dxDataGrid("instance");

  addGridAction("#auditoria-actions", "refresh", "Actualizar", async function () {
    try {
      await grid.refresh();
    } catch (error) {
      notifications.report(error);
    }
  });
  if (tienePermiso("auditoria", "consultar")) detailButton = addGridAction("#auditoria-actions", "search", "Consultar", showDetail, true);
  if (tienePermiso("auditoria", "exportar")) addGridAction("#auditoria-actions", "exportxlsx", "Exportar a Excel", async function () {
    try {
      await exportDataGridToExcel(grid, "auditoria", "Auditoría");
    } catch (error) {
      notifications.error("No fue posible exportar la auditoría: " + error.message);
    }
  });
}
