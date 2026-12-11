import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG } from "./devextreme-config.js";

export function initCatalogTabs() {
  if ($("#catalog-tabs").dxTabPanel("instance")) return;

  const catalogs = [
    { title: "Tipos de solicitud", path: "/general/tipos-solicitud-activos" },
    { title: "Períodos", path: "/general/periodos-activos" },
    { title: "Tipos de remisión", path: "/general/tipos-remision-activos" },
    { title: "Poblaciones", path: "/general/poblaciones-activas" },
    { title: "Programas", path: "/general/programas-activos" },
    { title: "Departamentos", path: "/general/departamentos-activos" },
    { title: "Tipos de identificación", path: "/general/tipos-identificacion-activos" },
  ];

  $("#catalog-tabs").dxTabPanel({
    items: catalogs,
    itemTitleTemplate: item => item.title,
    itemTemplate: function (item) {
      const host = $("<div>").append($("<div>", { class: "catalog-loading" }).text("Cargando..."));

      apiRequest(item.path).then(function (data) {
        host.empty();
        $("<div>").appendTo(host).dxDataGrid({
          ...DEVEXTREME_CONFIG.dataGrid,
          dataSource: data,
          searchPanel: { visible: true },
          columns: [
            { dataField: "id", caption: "ID" },
            { dataField: "descripcion", caption: "Descripción" },
            { dataField: "abreviatura", caption: "Abreviatura" },
            { dataField: "categoria", caption: "Categoría" },
            { dataField: "fecha_inicio", caption: "Inicio", dataType: "date" },
            { dataField: "fecha_fin", caption: "Fin", dataType: "date" },
            { dataField: "activo", caption: "Activo", dataType: "boolean" },
          ],
        });
      }).catch(error => host.empty().text(error.message));

      return host;
    },
    height: 460,
  });
}
