import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG, createGridNotifications } from "./devextreme-config.js";
import { tienePermiso } from "./permisos.js";
import { columnasDocumentos, visualizarDocumento } from "./solicitudes-documentos.js";
import { renderizarHistorial, validarHistorial, validarHistorialCita } from "./historial-estados.js";

const notifications = createGridNotifications();

export function renderizarConsultaExpediente(content, id, renderizarExpediente, estaCerrado) {
  const base = `/admin/expedientes/${id}`;
  const grids = new Map();
  const tabs = [
    { title: "Expediente", icon: "detailslayout", tipo: "expediente" },
    { title: "Documentos", icon: "attach", tipo: "documentos" },
    { title: "Gestiones", icon: "comment", tipo: "gestiones" },
    { title: "Citas", icon: "event", tipo: "citas" },
    { title: "Solicitudes", icon: "bulletlist", tipo: "solicitudes" },
  ];
  const field = (dataField, text, colSpan = 1) => ({
    dataField, label: { text }, colSpan, editorOptions: { ...DEVEXTREME_CONFIG.textBox },
  });
  const fecha = (dataField, caption) => ({ dataField, caption, dataType: "datetime", format: "yyyy-MM-dd HH:mm" });
  const campoFecha = (dataField, text) => ({
    dataField, label: { text }, editorType: "dxDateBox",
    editorOptions: { ...DEVEXTREME_CONFIG.textBox, type: "datetime", displayFormat: "yyyy-MM-dd HH:mm" },
  });
  const texto = (dataField, text) => ({
    dataField, label: { text }, colSpan: 2, editorType: "dxTextArea", editorOptions: { height: 100 },
  });

  $("<div>").appendTo(content).dxTabPanel({
    items: tabs, tabsPosition: "top", iconPosition: "start", height: "100%",
    deferRendering: true, animationEnabled: false,
    onSelectionChanged: event => {
      const tipo = event.addedItems[0]?.tipo;
      setTimeout(() => {
        const lista = grids.get(tipo);
        if (!estaCerrado() && lista) lista.updateDimensions().catch(error => notifications.report(error));
      }, 0);
    },
    itemTemplate: function (item, _index, element) {
      if (item.tipo === "expediente") {
        renderizarExpediente(element);
        return;
      }
      const scroll = $("<div>").appendTo(element).dxScrollView({ height: "100%" }).dxScrollView("instance");
      const container = $("<div>", { class: "solicitudes-consulta-tab-content" }).appendTo(scroll.content());
      const permiso = item.tipo === "solicitudes" ? "solicitudes" : `expedientes-${item.tipo}`;
      if (!tienePermiso(permiso, "ver")) {
        $("<div>").text("No tiene permiso para consultar esta información.").appendTo(container);
        return;
      }
      const esDocumento = item.tipo === "documentos";
      const esCita = item.tipo === "citas";
      const esSolicitud = item.tipo === "solicitudes";
      const cargar = async () => {
        const registros = await apiRequest(`${base}/${item.tipo}`);
        if (!Array.isArray(registros)) throw new Error("La respuesta no es válida.");
        return esCita || esSolicitud ? registros : registros.filter(registro => registro.activo === true);
      };
      const columnas = esDocumento ? columnasDocumentos(documento =>
        visualizarDocumento(`${base}/documentos`, documento)
      ) : esSolicitud ? [
        { dataField: "id", caption: "Solicitud" }, fecha("fecha", "Fecha"),
        { dataField: "periodo", caption: "Período" }, { dataField: "estado", caption: "Estado" },
        { dataField: "prioridad", caption: "Prioridad" }, { dataField: "tipo_solicitud", caption: "Tipo" },
        { dataField: "profesional", caption: "Profesional" }, { dataField: "nombre_completo", caption: "Nombre completo" },
        { dataField: "numero_identificacion", caption: "Número de identificación" },
        { dataField: "activo", caption: "Activo", dataType: "boolean" },
      ] : esCita ? [
        { dataField: "periodo", caption: "Período" }, { dataField: "prioridad", caption: "Prioridad" },
        fecha("fecha_inicio", "Inicio"), fecha("fecha_fin", "Fin"),
        { dataField: "profesional", caption: "Profesional" }, { dataField: "estado", caption: "Estado" },
        { dataField: "reprogramada", caption: "Reprogramada", dataType: "boolean" },
        { dataField: "usuario", caption: "Usuario" },
      ] : [
        fecha("fecha", "Fecha"), { dataField: "periodo", caption: "Período" },
        { dataField: "tipo", caption: "Tipo" }, { dataField: "tipo_contacto", caption: "Tipo de contacto" },
        { dataField: "resultado", caption: "Resultado" }, { dataField: "medio", caption: "Medio" },
        { dataField: "agendo_cita", caption: "Agendó cita", dataType: "boolean" }, { dataField: "usuario", caption: "Usuario" },
      ];
      const panel = $("<div>", { class: "panel documentos-grid-panel dx-card dx-theme-background-color dx-theme-text-color" }).appendTo(container);
      const gridElement = $("<div>").appendTo(panel);
      let detalle;
      let detalleElement;
      let mensaje;
      let historial;
      let historialElement;
      let seleccionDetalle;
      let version = 0;
      if (!esDocumento) {
        $("<h3>").text(esSolicitud ? "Datos de la solicitud" : esCita ? "Datos de la cita" : "Datos de la gestión")
          .css({ marginTop: "24px", marginBottom: "8px" }).appendTo(container);
        $("<hr>", { class: "inicio-divider" }).appendTo(container);
        mensaje = $("<div>").text(esSolicitud ? "Seleccione una solicitud para ver sus datos." :
          esCita ? "Seleccione una cita para ver sus datos." : "Seleccione una gestión para ver sus datos.").appendTo(container);
        detalleElement = $("<div>").appendTo(container);
        const camposCita = [
          field("periodo", "Período"), field("prioridad", "Prioridad"),
          campoFecha("fecha_inicio", "Fecha de inicio"), campoFecha("fecha_fin", "Fecha final"),
          field("profesional", "Profesional"), field("estado", "Estado"), field("usuario", "Usuario"),
          { dataField: "reprogramada", label: { text: "Reprogramada" }, editorType: "dxCheckBox" },
          texto("observaciones", "Observaciones"),
        ];
        detalle = detalleElement.dxForm({
          ...DEVEXTREME_CONFIG.modalForm, formData: {}, readOnly: true, colCount: esSolicitud ? 1 : 2,
          customizeItem: campo => {
            if (campo.name === "citaAsociada") campo.visible = !!seleccionDetalle?.agendo_cita;
            if (campo.name === "camposCita") campo.visible = !!seleccionDetalle?.cita_id;
            if (campo.name === "sinCita") campo.visible = !seleccionDetalle?.cita_id;
            if (campo.name === "remitente") {
              const tipo = (seleccionDetalle?.tipo_solicitud || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase();
              campo.visible = tipo === "REMISION";
            }
            if (campo.name === "programa") campo.visible = seleccionDetalle?.poblacion_categoria === "PROGRAMA";
            if (campo.name === "departamento") campo.visible = seleccionDetalle?.poblacion_categoria === "DEPARTAMENTO";
          },
          items: esSolicitud ? [
            { itemType: "group", colCount: 3, items: [
              field("periodo", "Período"), field("prioridad", "Prioridad"), field("estado", "Estado"),
              field("motivo", "Motivo"), field("motivo_descripcion", "Descripción del motivo", 2),
              field("tipo_solicitud", "Tipo"), field("profesional", "Profesional", 2),
            ] },
            { itemType: "group", name: "remitente", caption: "Remitente", colCount: 2, items: [
              field("tipo_remision", "Tipo de remisión"), field("remitente_nombre", "Remite nombre"),
              field("remitente_cargo", "Remite cargo"), field("remitente_telefono", "Remite teléfono"),
              field("remitente_correo", "Remite correo"),
            ] },
            { itemType: "group", caption: "Solicitante", colCount: 6, items: [
              field("poblacion", "Población", 2),
              { ...field("programa", "Programa", 4), name: "programa" },
              { ...field("departamento", "Departamento", 4), name: "departamento" },
              field("nombre_completo", "Nombre completo", 6),
              field("tipo_identificacion", "Tipo de identificación", 3),
              field("numero_identificacion", "Número de identificación", 3),
              field("telefono", "Teléfono", 3), field("correo", "Correo electrónico", 3),
            ] },
            campoFecha("fecha", "Fecha"),
            { dataField: "observaciones", label: { text: "Observaciones" }, editorType: "dxTextArea", editorOptions: { height: 110 } },
          ] : esCita ? camposCita : [
            campoFecha("fecha", "Fecha"), field("periodo", "Período"),
            field("tipo", "Tipo"), field("tipo_contacto", "Tipo de contacto"),
            field("resultado", "Resultado"), field("medio", "Medio"), field("usuario", "Usuario", 2),
            texto("gestion", "Gestión"),
            { dataField: "agendo_cita", label: { text: "Agendó cita" }, editorType: "dxCheckBox", colSpan: 2 },
            { itemType: "group", name: "citaAsociada", caption: "Datos de la cita", colSpan: 2, colCount: 2, items: [
              { itemType: "simple", name: "sinCita", colSpan: 2, label: { visible: false },
                template: (_data, target) => $("<div>").text("Esta gestión no tiene una cita registrada.").appendTo(target) },
              { itemType: "group", name: "camposCita", colSpan: 2, colCount: 2, items: [
                field("periodo", "Período"), field("cita_prioridad", "Prioridad"),
                campoFecha("cita_fecha_inicio", "Fecha de inicio"), campoFecha("cita_fecha_fin", "Fecha final"),
                field("cita_profesional", "Profesional"), field("cita_estado", "Estado"), field("cita_usuario", "Usuario"),
                { dataField: "cita_reprogramada", label: { text: "Reprogramada" }, editorType: "dxCheckBox" },
                texto("cita_observaciones", "Observaciones"),
              ] },
            ] },
          ],
        }).dxForm("instance");
        detalleElement.hide();
        if (esCita || esSolicitud) {
          historialElement = $("<div>", { class: "solicitudes-consulta-historial" }).appendTo(container).dxForm({
            ...DEVEXTREME_CONFIG.modalForm,
            items: [{ itemType: "group", caption: "Estados", items: [{
              itemType: "simple", label: { visible: false },
              template: (_data, target) => { historial = $("<div>", { "aria-live": "polite" }).appendTo(target); },
            }] }],
          }).hide();
        }
      }
      const lista = gridElement.dxDataGrid({
        ...DEVEXTREME_CONFIG.dataGrid, ...DEVEXTREME_CONFIG.dataGridList,
        dataSource: new DevExpress.data.CustomStore({ key: "id", loadMode: "raw", load: cargar }),
        columns: columnas, searchPanel: { visible: true, placeholder: "Buscar..." },
        noDataText: esDocumento ? "No hay documentos activos." : esCita ? "No hay citas activas." :
          esSolicitud ? "No hay solicitudes relacionadas." : "No hay gestiones activas.",
        onDataErrorOccurred: event => {
          if (estaCerrado()) return;
          event.component.option("noDataText", "No fue posible cargar la información.");
          notifications.report(event.error);
        },
        ...(!esDocumento ? {
          selection: { mode: "single" },
          onSelectionChanged: event => {
            const seleccion = event.selectedRowsData[0];
            seleccionDetalle = seleccion;
            detalle.option("formData", seleccion || {});
            mensaje.toggle(!seleccion);
            detalleElement.toggle(!!seleccion);
            if (seleccion) detalle.repaint();
            if (esCita || esSolicitud) {
              const actual = ++version;
              historialElement.toggle(!!seleccion);
              historial.closest(".dx-form-group").children(".dx-form-group-caption").text("Estados");
              const puedeConsultar = esCita
                ? tienePermiso("expedientes-citas", "consultar")
                : tienePermiso("solicitudes", "consultar") || tienePermiso("solicitudes", "modificar");
              if (seleccion && !puedeConsultar) {
                renderizarHistorial(historial, [], "No tiene permiso para consultar el historial.");
              } else if (seleccion) {
                renderizarHistorial(historial, [], "Cargando estados...");
                const ruta = esCita
                  ? `/admin/expedientes/citas/${seleccion.id}/estados`
                  : `/admin/solicitudes-asesoria/${seleccion.id}/estados`;
                apiRequest(ruta).then(esCita ? validarHistorialCita : validarHistorial).then(registros => {
                  if (estaCerrado() || actual !== version) return;
                  historial.closest(".dx-form-group").children(".dx-form-group-caption").text(`Estados - ${registros.length} actualizaciones`);
                  renderizarHistorial(historial, registros, registros.length ? "" : "No hay cambios de estado registrados.", esCita);
                  scroll.update().catch(error => notifications.report(error));
                }).catch(error => {
                  if (estaCerrado() || actual !== version) return;
                  renderizarHistorial(historial, [], "No fue posible cargar el historial de estados.");
                  notifications.report(error);
                });
              }
            }
            scroll.update().catch(error => notifications.report(error));
          },
          ...(!esSolicitud ? { masterDetail: {
            enabled: true,
            template: function (elemento, options) {
              $("<strong>").text(esCita ? "Observaciones" : "Gestión").appendTo(elemento);
              $("<div>").css({ whiteSpace: "pre-wrap", overflowWrap: "anywhere" })
                .text(esCita ? options.data.observaciones : options.data.gestion).appendTo(elemento);
            } } } : {}),
        } : {}),
      }).dxDataGrid("instance");
      grids.set(item.tipo, lista);
    },
  });
}
