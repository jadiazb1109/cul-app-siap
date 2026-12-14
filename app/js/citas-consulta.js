import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG, createGridNotifications } from "./devextreme-config.js";
import { renderizarHistorial, validarHistorialCita } from "./historial-estados.js";

const notifications = createGridNotifications();
let detalleAbierto = false;

export function abrirConsultaCita(cita, rutaCitas) {
  if (detalleAbierto) return;
  detalleAbierto = true;
  let cerrado = false;
  const host = $("<div>").appendTo("body");
  const campo = (dataField, titulo, colSpan = 1) => ({
    dataField, label: { text: titulo }, colSpan, editorOptions: { ...DEVEXTREME_CONFIG.textBox },
  });
  const fecha = (dataField, titulo) => ({
    dataField, label: { text: titulo }, editorType: "dxDateBox",
    editorOptions: { ...DEVEXTREME_CONFIG.textBox, type: "datetime", displayFormat: "yyyy-MM-dd HH:mm" },
  });
  const popup = host.dxPopup({
    ...DEVEXTREME_CONFIG.gridPopup,
    title: "Consultar cita",
    width: 850,
    maxWidth: "95vw",
    height: "85vh",
    wrapperAttr: { class: "grid-detail-popup" },
    toolbarItems: [{
      widget: "dxButton", toolbar: "bottom", location: "after",
      options: { ...DEVEXTREME_CONFIG.modalSecondaryButton, text: "Cerrar", onClick: () => popup.hide() },
    }],
    onHidden: event => { cerrado = true; event.component.dispose(); host.remove(); detalleAbierto = false; },
    contentTemplate: function (content) {
      const scroll = $("<div>").appendTo(content).dxScrollView({ height: "100%" }).dxScrollView("instance");
      $("<div>").appendTo(scroll.content()).dxForm({
        ...DEVEXTREME_CONFIG.modalForm,
        readOnly: true,
        colCount: 2,
        formData: { ...cita, fecha_inicio: new Date(cita.fecha_inicio), fecha_fin: new Date(cita.fecha_fin) },
        items: [
          campo(cita.origen === "expediente" ? "expediente_id" : "solicitud_id", cita.origen === "expediente" ? "Expediente" : "Solicitud"),
          campo("periodo", "Período"),
          campo("tipo_identificacion", "Tipo de identificación"),
          campo("numero_identificacion", "Número de identificación"),
          campo("solicitante", "Solicitante", 2),
          campo("prioridad", "Prioridad"),
          campo("estado", "Estado"),
          fecha("fecha_inicio", "Inicio"),
          fecha("fecha_fin", "Fin"),
          campo("usuario", "Usuario"),
          { dataField: "reprogramada", label: { text: "Reprogramada" }, editorType: "dxCheckBox" },
          { dataField: "observaciones", label: { text: "Observaciones" }, colSpan: 2,
            editorType: "dxTextArea", editorOptions: { height: 110 } },
        ],
      });
      $("<div>", { class: "solicitudes-consulta-historial" }).appendTo(scroll.content()).dxForm({
        ...DEVEXTREME_CONFIG.modalForm,
        items: [{ itemType: "group", caption: "Estados", items: [{
          itemType: "simple", label: { visible: false },
          template: function (_data, target) {
            const historial = $("<div>", { "aria-live": "polite" }).appendTo(target);
            renderizarHistorial(historial, [], "Cargando estados...");
            apiRequest(`${rutaCitas}/${cita.id}/estados`)
              .then(validarHistorialCita)
              .then(registros => {
                if (cerrado) return;
                historial.closest(".dx-form-group").children(".dx-form-group-caption").text(`Estados - ${registros.length} actualizaciones`);
                renderizarHistorial(historial, registros, registros.length ? "" : "No hay cambios de estado registrados.", true);
                scroll.update().catch(error => notifications.report(error));
              }).catch(error => {
                if (cerrado) return;
                renderizarHistorial(historial, [], "No fue posible cargar el historial de estados.");
                notifications.report(error);
                scroll.update().catch(updateError => notifications.report(updateError));
              });
          },
        }] }],
      });
    },
  }).dxPopup("instance");
  popup.show();
}
