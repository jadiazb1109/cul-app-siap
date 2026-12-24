import { DEVEXTREME_CONFIG } from "./devextreme-config.js";

export function crearSeccionSesionesCsp(container) {
  const elemento = $("<div>").appendTo(container);
  $("<h3>").text("Sesiones").css({ marginTop: "24px", marginBottom: "8px" }).appendTo(elemento);
  $("<hr>", { class: "inicio-divider dx-theme-accent-as-border-color" }).appendTo(elemento);
  const estado = $("<div>", { "aria-live": "polite" }).appendTo(elemento);
  const panel = $("<div>", { class: "panel documentos-grid-panel dx-card dx-theme-background-color dx-theme-text-color" }).appendTo(elemento).hide();
  const grid = $("<div>").appendTo(panel).dxDataGrid({
    ...DEVEXTREME_CONFIG.dataGrid, ...DEVEXTREME_CONFIG.dataGridList,
    dataSource: [], keyExpr: "id", searchPanel: { visible: true, placeholder: "Buscar sesión..." },
    noDataText: "No hay sesiones activas.",
    columns: [
      { dataField: "fecha", caption: "Fecha", dataType: "datetime", format: "yyyy-MM-dd HH:mm" },
      { dataField: "periodo", caption: "Período" }, { dataField: "asistencia", caption: "Asistencia" },
      { dataField: "temas", caption: "Temas" }, { dataField: "usuario", caption: "Usuario" },
    ],
    masterDetail: {
      enabled: true,
      template: (elementoDetalle, options) => {
        $("<strong>").text("Observaciones").appendTo(elementoDetalle);
        $("<div>").css({ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }).text(options.data.observaciones).appendTo(elementoDetalle);
      },
    },
  }).dxDataGrid("instance");
  return { elemento, estado, panel, grid };
}

export function filtrarSesionesActivas(registros) {
  if (!Array.isArray(registros) || !registros.every(registro =>
    Number.isSafeInteger(registro?.id) && typeof registro.activo === "boolean")) {
    throw new Error("La respuesta de sesiones CSP no es válida.");
  }
  return registros.filter(registro => registro.activo);
}
