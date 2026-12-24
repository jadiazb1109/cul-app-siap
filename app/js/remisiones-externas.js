import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG, addGridAction, columnaEstadoActivo, conCargaNormal, createExpandableGridDetail, createGridNotifications, exportDataGridToExcel } from "./devextreme-config.js";
import { tienePermiso } from "./permisos.js";
import { abrirDocumentosRemision } from "./solicitudes-documentos.js";

const notifications = createGridNotifications();
const fields = ["periodo_id", "eps_id", "eps_contacto", "eps_telefono", "eps_correo",
  "tipo_identificacion_id", "numero_identificacion",
  "lugar_expedicion_identificacion", "nombre_completo", "correo", "telefono", "fecha_nacimiento",
  "genero_id", "acudiente_nombre_completo", "acudiente_telefono", "acudiente_parentesco_id",
  "motivo_id", "motivo_descripcion"];
const expedienteFields = ["tipo_identificacion_id", "numero_identificacion", "lugar_expedicion_identificacion",
  "nombre_completo", "correo", "telefono", "fecha_nacimiento", "genero_id",
  "acudiente_nombre_completo", "acudiente_telefono", "acudiente_parentesco_id"];

export function validarNotificacionesRemision(registros) {
  if (!Array.isArray(registros) || !registros.every(item =>
    Number.isSafeInteger(item?.id) && typeof item.correo === "string" &&
    typeof item.fecha === "string" && !Number.isNaN(new Date(item.fecha).getTime()))) {
    throw new Error("La respuesta de notificaciones no es válida.");
  }
  return registros;
}

export function crearGridNotificacionesRemision(container) {
  const panel = $("<div>", { class: "panel documentos-grid-panel dx-card dx-theme-background-color dx-theme-text-color" })
    .appendTo(container).hide();
  const grid = $("<div>").appendTo(panel).dxDataGrid({
    ...DEVEXTREME_CONFIG.dataGrid, ...DEVEXTREME_CONFIG.dataGridList,
    dataSource: [], searchPanel: { visible: true, placeholder: "Buscar notificación..." },
    noDataText: "No hay notificaciones enviadas.",
    columns: [
      { dataField: "fecha", caption: "Fecha", dataType: "datetime", format: "yyyy-MM-dd HH:mm" },
      { dataField: "correo", caption: "Correo" }, { dataField: "usuario", caption: "Usuario" },
    ],
  }).dxDataGrid("instance");
  return { panel, grid };
}

function crearModuloRemisiones(pageId, resource) {
const permisoRemision = accion => tienePermiso("remisiones-externas", "ver") && tienePermiso("remisiones-externas", accion);
let grid;
let editButton;
let detailButton;
let notifyButton;
let deleteButton;
let documentsButton;
let detalle;
let deleting = false;
let notifying = false;

function descripcionExpediente(item) {
  return item ? `#${item.id} - ${item.estado} - ${item.tipo_identificacion} - ${item.numero_identificacion} - ${item.nombre_completo}` : "";
}

async function abrir(mode) {
  const key = mode === "adicionar" ? null : grid.getSelectedRowKeys()[0];
  if (mode !== "adicionar" && key === undefined) return;
  if (mode === "modificar" && !grid.getSelectedRowsData()[0]?.activo) {
    notifications.error("No se puede modificar una remisión inactiva.");
    return;
  }
  const readOnly = mode === "consultar";
  const puedeNotificar = key === null && permisoRemision("notificar");
  let opciones;
  let data;
  try {
    [opciones, data] = await conCargaNormal(() => Promise.all([
      apiRequest(`${resource}/opciones`),
      key === null ? Promise.resolve({}) : readOnly
        ? apiRequest(`${resource}/${key}`) : Promise.resolve({ ...grid.getSelectedRowsData()[0] }),
    ]));
    if (!["periodos", "eps", "tiposIdentificacion", "generos", "motivos", "parentescos"].every(name => Array.isArray(opciones[name]))) {
      throw new Error("La respuesta de opciones de remisiones no es válida.");
    }
    if (key === null) data.periodo_id = opciones.periodos.find(item => item.es_actual && item.activo)?.id;
  } catch (error) {
    notifications.report(error);
    return;
  }
  const host = $("<div>").appendTo("body");
  let form;
  let selector;
  let busqueda;
  let cancelarButton;
  let guardarButton;
  let limpiarButton;
  let notificarButton;
  let saving = false;
  let guardada = false;
  let remisionGuardada;
  let version = 0;
  const catalog = (name, field) => opciones[name].filter(item => item.activo || item.id === data[field]);
  const select = (name, field) => ({ dataSource: catalog(name, field), valueExpr: "id", displayExpr: "descripcion", searchEnabled: true });
  const required = message => [{ type: "required", message }];

  async function buscarExpediente() {
    const q = String(busqueda.option("value") || "").trim();
    const actual = ++version;
    selector.option({ dataSource: [], value: null });
    form.updateData("expediente_id", null);
    if (q.length < 2) { notifications.error("Ingrese al menos dos caracteres para buscar un expediente."); return; }
    try {
      const resultados = await apiRequest(`${resource}/expedientes?${new URLSearchParams({ q })}`);
      if (actual !== version || !host[0].isConnected) return;
      if (!Array.isArray(resultados)) throw new Error("La respuesta de expedientes no es válida.");
      selector.option("dataSource", resultados);
      if (!resultados.length) notifications.info("No se encontraron expedientes.");
      else if (resultados.length === 50) notifications.info("Se muestran los primeros 50 resultados; refine la búsqueda.");
    } catch (error) { if (actual === version && host[0].isConnected) notifications.report(error); }
  }

  const popup = host.dxPopup({
    ...DEVEXTREME_CONFIG.gridPopup,
    title: `${key === null ? "Adicionar" : readOnly ? "Consultar" : "Modificar"} remisión externa`,
    width: 900, maxWidth: "95vw", height: "85vh", maxHeight: "95vh",
    wrapperAttr: { class: "grid-edit-popup" },
    onHiding: event => { if (saving) event.cancel = true; },
    onHidden: event => { version++; event.component.dispose(); host.remove(); },
    toolbarItems: [
      { widget: "dxButton", toolbar: "bottom", location: "after", options: {
        ...DEVEXTREME_CONFIG.modalSecondaryButton, text: readOnly ? "Cerrar" : "Cancelar", onClick: () => popup.hide(),
        onInitialized: event => { cancelarButton = event.component; },
      } },
      ...(!readOnly ? [{ widget: "dxButton", toolbar: "bottom", location: "after", options: {
        ...DEVEXTREME_CONFIG.modalPrimaryButton, text: "Guardar", onClick: async () => {
          if (saving || guardada) return;
          if (key === null && !data.expediente_id) { notifications.error("Seleccione un expediente."); return; }
          const validation = form.validate();
          if (!validation.isValid) { notifications.error(validation.brokenRules[0].message); return; }
          const values = form.option("formData");
          const payload = Object.fromEntries(fields.map(field => [field, values[field] ?? null]));
          if (key === null) payload.expediente_id = values.expediente_id;
          saving = true;
          guardarButton.option("disabled", true);
          form.option("disabled", true);
          if (key === null) {
            busqueda.option("disabled", true);
            selector.option("disabled", true);
          }
          let result;
          try {
            result = await apiRequest(key === null ? resource : `${resource}/${key}`, {
              method: key === null ? "POST" : "PUT", body: JSON.stringify(payload),
            });
          } catch (error) {
            notifications.error("No fue posible confirmar el guardado. Verifique la tabla antes de intentar nuevamente. " + error.message);
            saving = false;
            guardarButton.option("disabled", false);
            form.option("disabled", false);
            if (key === null) {
              busqueda.option("disabled", false);
              selector.option("disabled", false);
            }
            return;
          }
          if (key === null) guardada = true;
          if (puedeNotificar) {
            version++;
            form.option("readOnly", true);
            cancelarButton.option("text", "Cerrar");
            guardarButton.option("visible", false);
            limpiarButton.option("visible", true);
            if (Number.isSafeInteger(result?.id) && result.id > 0 && result.activo === true) {
              remisionGuardada = { ...result, eps: opciones.eps.find(item => item.id === result.eps_id)?.descripcion };
              form.updateData(Object.fromEntries(fields.filter(field => Object.hasOwn(result, field)).map(field => [field, result[field]])));
              if (notificarButton) notificarButton.option("visible", true);
            }
          } else {
            saving = false;
            popup.hide();
          }
          try {
            await grid.refresh();
            if (puedeNotificar && !remisionGuardada) {
              notifications.error("La remisión se guardó, pero la respuesta no permite identificarla para notificar. Consulte la tabla.");
            } else {
              notifications.success(puedeNotificar
                ? "Remisión externa guardada correctamente. Los datos se conservan en solo lectura."
                : "Remisión externa guardada correctamente.");
            }
          } catch (error) {
            notifications.error("La remisión se guardó, pero no fue posible actualizar la tabla: " + error.message +
              (puedeNotificar && !remisionGuardada ? " La respuesta tampoco permite identificarla para notificar." : ""));
          } finally {
            saving = false;
            if (puedeNotificar) form.option("disabled", false);
          }
        },
        onInitialized: event => { guardarButton = event.component; },
      } }] : []),
      ...(key === null ? [{ widget: "dxButton", toolbar: "bottom", location: "after", options: {
        ...DEVEXTREME_CONFIG.modalSecondaryButton, text: "Limpiar", visible: false,
        onInitialized: event => { limpiarButton = event.component; },
        onClick: () => {
          if (saving || !guardada) return;
          version++;
          busqueda.option("value", "");
          selector.option({ dataSource: [], value: null });
          form.option("readOnly", false);
          form.resetValues();
          data = { periodo_id: opciones.periodos.find(item => item.es_actual && item.activo)?.id };
          form.option("formData", data);
          [["eps_id", "eps"], ["tipo_identificacion_id", "tiposIdentificacion"],
            ["genero_id", "generos"], ["acudiente_parentesco_id", "parentescos"]].forEach(([field, name]) => {
            form.getEditor(field).option("dataSource", opciones[name].filter(item => item.activo));
          });
          busqueda.option("disabled", false);
          selector.option("disabled", false);
          guardada = false;
          remisionGuardada = null;
          cancelarButton.option("text", "Cancelar");
          limpiarButton.option("visible", false);
          if (notificarButton) notificarButton.option("visible", false);
          guardarButton.option({ visible: true, disabled: false });
        },
      } }] : []),
      ...(puedeNotificar ? [{ widget: "dxButton", toolbar: "bottom", location: "after", options: {
        ...DEVEXTREME_CONFIG.modalPrimaryButton, text: "Notificar", visible: false,
        onInitialized: event => { notificarButton = event.component; },
        onClick: () => { if (!saving && guardada) abrirNotificacion(remisionGuardada, detalle, () => { if (host[0].isConnected) popup.hide(); }); },
      } }] : []),
    ],
    contentTemplate: content => {
      const scroll = $("<div>").appendTo(content).dxScrollView({ height: "100%", showScrollbar: "onHover" }).dxScrollView("instance");
      const body = scroll.content();
      if (key === null) {
        busqueda = $("<div>").appendTo(body).dxTextBox({
          ...DEVEXTREME_CONFIG.textBox, label: "Buscar expediente por identificación o nombre", maxLength: 180,
          onEnterKey: () => void buscarExpediente(),
          onValueChanged: () => { version++; if (selector) selector.option({ dataSource: [], value: null }); if (form) form.updateData("expediente_id", null); },
          buttons: [{ name: "buscar", location: "after", options: { icon: "search", hint: "Buscar expediente", onClick: () => void buscarExpediente() } }],
        }).dxTextBox("instance");
        selector = $("<div>").css("margin", "12px 0 20px").appendTo(body).dxSelectBox({
          ...DEVEXTREME_CONFIG.textBox, label: "Expediente", dataSource: [], valueExpr: "id", searchEnabled: true,
          displayExpr: descripcionExpediente,
          onValueChanged: event => {
            if (!form) return;
            const selected = event.component.option("selectedItem");
            form.updateData("expediente_id", selected?.id ?? null);
            form.getEditor("eps_id").option("dataSource", opciones.eps.filter(item => item.activo || item.id === selected?.info_eps));
            form.updateData("eps_id", selected?.info_eps ?? null);
            if (selected) {
              [["tipo_identificacion_id", "tiposIdentificacion"], ["genero_id", "generos"], ["acudiente_parentesco_id", "parentescos"]].forEach(([field, name]) => {
                form.getEditor(field).option("dataSource", opciones[name].filter(item => item.activo || item.id === selected[field]));
              });
              expedienteFields.forEach(field => form.updateData(field, selected[field] ?? null));
            }
          },
        }).dxSelectBox("instance");
      } else {
        $("<p>").text(`Expediente ${descripcionExpediente({
          id: data.expediente_id, estado: data.expediente_estado,
          tipo_identificacion: data.expediente_tipo_identificacion,
          numero_identificacion: data.expediente_numero_identificacion,
          nombre_completo: data.expediente_nombre_completo,
        })}`).appendTo(body);
      }
      form = $("<div>").appendTo(body).dxForm({
        ...DEVEXTREME_CONFIG.modalForm, formData: data, readOnly, colCount: 2,
        items: [{ itemType: "group", caption: "Datos remisión", colSpan: 2, colCount: 2, items: [
          { dataField: "periodo_id", label: { text: "Período" }, editorType: "dxSelectBox", editorOptions: select("periodos", "periodo_id"), validationRules: required("El período es obligatorio.") },
          { dataField: "eps_id", label: { text: "EPS" }, editorType: "dxSelectBox", editorOptions: {
            ...select("eps", "eps_id"),
            onValueChanged: event => {
              if (!form) return;
              const eps = event.component.option("selectedItem");
              form.updateData({
                eps_contacto: eps?.contacto ?? null,
                eps_telefono: eps?.telefono ?? null,
                eps_correo: eps?.correo ?? null,
              });
            },
          }, validationRules: required("La EPS es obligatoria.") },
          { dataField: "eps_contacto", label: { text: "Contacto EPS" }, colSpan: 2, editorOptions: { maxLength: 255 }, validationRules: required("El contacto de la EPS es obligatorio.") },
          { dataField: "eps_telefono", label: { text: "Teléfono EPS" }, editorOptions: { maxLength: 255 }, validationRules: required("El teléfono de la EPS es obligatorio.") },
          { dataField: "eps_correo", label: { text: "Correo EPS" }, editorOptions: { maxLength: 255 }, validationRules: [...required("El correo de la EPS es obligatorio."), { type: "email", message: "Ingrese un correo de EPS válido." }] },
          { dataField: "tipo_identificacion_id", label: { text: "Tipo de identificación" }, editorType: "dxSelectBox", editorOptions: select("tiposIdentificacion", "tipo_identificacion_id"), validationRules: required("El tipo de identificación es obligatorio.") },
          { dataField: "numero_identificacion", label: { text: "Número de identificación" }, editorOptions: { maxLength: 40 }, validationRules: required("El número de identificación es obligatorio.") },
          { dataField: "lugar_expedicion_identificacion", label: { text: "Lugar de expedición" }, editorOptions: { maxLength: 180 }, validationRules: required("El lugar de expedición es obligatorio.") },
          { dataField: "fecha_nacimiento", label: { text: "Fecha de nacimiento" }, editorType: "dxDateBox", editorOptions: { type: "date", dateSerializationFormat: "yyyy-MM-dd" }, validationRules: required("La fecha de nacimiento es obligatoria.") },
          { dataField: "nombre_completo", label: { text: "Nombre completo" }, colSpan: 2, editorOptions: { maxLength: 500 }, validationRules: required("El nombre es obligatorio.") },
          { dataField: "correo", label: { text: "Correo" }, editorOptions: { maxLength: 160 }, validationRules: [...required("El correo es obligatorio."), { type: "email", message: "Ingrese un correo válido." }] },
          { dataField: "telefono", label: { text: "Teléfono" }, editorOptions: { maxLength: 30 }, validationRules: required("El teléfono es obligatorio.") },
          { dataField: "acudiente_nombre_completo", label: { text: "Nombre del acudiente" }, colSpan: 2, editorOptions: { maxLength: 500 }, validationRules: required("El nombre del acudiente es obligatorio.") },
          { dataField: "acudiente_telefono", label: { text: "Teléfono del acudiente" }, editorOptions: { maxLength: 500 }, validationRules: required("El teléfono del acudiente es obligatorio.") },
          { dataField: "acudiente_parentesco_id", label: { text: "Parentesco del acudiente" }, editorType: "dxSelectBox", editorOptions: select("parentescos", "acudiente_parentesco_id"), validationRules: required("El parentesco del acudiente es obligatorio.") },
          { dataField: "genero_id", label: { text: "Género" }, editorType: "dxSelectBox", editorOptions: { ...select("generos", "genero_id"), showClearButton: true }, validationRules: required("El género es obligatorio.") },
          { dataField: "motivo_id", label: { text: "Motivo" }, editorType: "dxSelectBox", editorOptions: { ...select("motivos", "motivo_id"), showClearButton: true }, validationRules: required("El motivo es obligatorio.") },
          { dataField: "motivo_descripcion", label: { text: "Descripción del motivo" }, editorType: "dxTextArea", colSpan: 2, editorOptions: { height: 160 }, validationRules: required("La descripción del motivo es obligatoria.") },
        ] }],
      }).dxForm("instance");
      if (readOnly) {
        $("<h3>").text("Notificaciones enviadas").css({ marginTop: "24px", marginBottom: "8px" }).appendTo(body);
        $("<hr>", { class: "inicio-divider dx-theme-accent-as-border-color" }).appendTo(body);
        const estado = $("<div>", { "aria-live": "polite" }).text("Cargando notificaciones...").appendTo(body);
        const { panel, grid: lista } = crearGridNotificacionesRemision(body);
        const actual = version;
        apiRequest(`${resource}/${key}/notificaciones`)
          .then(validarNotificacionesRemision)
          .then(registros => {
            if (!host[0].isConnected || actual !== version) return;
            estado.text("");
            lista.option("dataSource", registros);
            panel.show();
            return lista.updateDimensions();
          })
          .then(() => { if (host[0].isConnected && actual === version) return scroll.update(); })
          .catch(error => {
            if (!host[0].isConnected || actual !== version) return;
            estado.text("No fue posible cargar las notificaciones.");
            notifications.report(error);
          });
      }
    },
  }).dxPopup("instance");
  popup.show();
}

async function eliminar() {
  const selected = grid.getSelectedRowsData()[0];
  if (!selected?.activo || deleting) return;
  deleting = true;
  deleteButton.option("disabled", true);
  try {
    const confirmed = await DevExpress.ui.dialog.confirm("¿Desea eliminar esta remisión externa?", "Confirmar eliminación");
    if (!confirmed || grid.getSelectedRowKeys()[0] !== selected.id) return;
    await apiRequest(`${resource}/${selected.id}`, { method: "DELETE" });
    try {
      await grid.refresh();
      notifications.success("Remisión externa eliminada correctamente.");
    } catch (error) {
      notifications.error("La remisión se eliminó, pero no fue posible actualizar la tabla: " + error.message);
    }
  } catch (error) {
    notifications.report(error);
  } finally {
    deleting = false;
    deleteButton.option("disabled", !grid.getSelectedRowsData()[0]?.activo);
  }
}

function abrirNotificacion(selected, detalle, alNotificar) {
  if (!selected?.activo || notifying) return;
  notifying = true;
  let confirming = false;
  let sending = false;
  let attempted = false;
  let notificada = false;
  let form;
  const data = { correo: selected.eps_correo || "" };
  const host = $("<div>").appendTo("body");
  const popup = host.dxPopup({
    ...DEVEXTREME_CONFIG.gridPopup,
    title: "Notificar remisión externa", width: 600, maxWidth: "95vw", height: "auto",
    wrapperAttr: { class: "grid-edit-popup" },
    onHiding: event => { if (confirming || sending) event.cancel = true; },
    onHidden: event => {
      notifying = false;
      event.component.dispose();
      host.remove();
      if (notificada && alNotificar) alNotificar();
    },
    toolbarItems: [
      { widget: "dxButton", toolbar: "bottom", location: "after", options: {
        ...DEVEXTREME_CONFIG.modalSecondaryButton, text: "Cancelar", onClick: () => popup.hide(),
      } },
      { widget: "dxButton", toolbar: "bottom", location: "after", options: {
        ...DEVEXTREME_CONFIG.modalPrimaryButton, text: "Notificar", onClick: async event => {
          if (confirming || sending || attempted) return;
          const validation = form.validate();
          if (!validation.isValid) { notifications.error(validation.brokenRules[0].message); return; }
          confirming = true;
          event.component.option("disabled", true);
          let confirmed;
          try {
            confirmed = await DevExpress.ui.dialog.confirm(
              `¿Confirma el envío de la notificación a ${String(data.correo).trim()}?`,
              "Confirmar envío",
            );
          } catch (error) {
            confirming = false;
            event.component.option("disabled", false);
            notifications.report(error);
            return;
          }
          confirming = false;
          if (!confirmed) { event.component.option("disabled", false); return; }
          sending = true;
          attempted = true;
          try {
            await apiRequest(`${resource}/${selected.id}/notificaciones`, {
              method: "POST", body: JSON.stringify({ correo: String(data.correo).trim() }),
            });
            notificada = true;
            sending = false;
            popup.hide();
            detalle.refresh(selected.id);
            notifications.success("Notificación aceptada por el servidor de correo.");
          } catch (error) {
            notifications.error(`${error.message} Si no puede confirmar el resultado, verifique con el destinatario antes de reintentar.`);
          } finally { sending = false; }
        },
      } },
    ],
    contentTemplate: content => {
      $("<p>").text(`EPS: ${selected.eps || ""}`).appendTo(content);
      $("<p>").text(`Contacto: ${selected.eps_contacto || "No registrado"}`).appendTo(content);
      $("<p>").text(`Teléfono: ${selected.eps_telefono || "No registrado"}`).appendTo(content);
      form = $("<div>").appendTo(content).dxForm({
        ...DEVEXTREME_CONFIG.modalForm, formData: data,
        items: [{ dataField: "correo", label: { text: "Correo destinatario" },
          editorOptions: { maxLength: 255 },
          validationRules: [
            { type: "required", message: "El correo es obligatorio." },
            { type: "email", message: "Ingrese un correo válido." },
          ],
        }],
      }).dxForm("instance");
    },
  }).dxPopup("instance");
  popup.show();
}

function initGrid() {
  if (grid) return;
  const actualizar = async () => { try { await grid.refresh(); } catch (error) { notifications.report(error); } };
  const actualizarAcciones = (keys, rows) => {
    const disabled = keys.length !== 1;
    const inactivo = disabled || !rows[0]?.activo;
    if (editButton) editButton.option("disabled", inactivo);
    if (detailButton) detailButton.option("disabled", disabled);
    if (notifyButton) notifyButton.option("disabled", inactivo);
    if (deleteButton) deleteButton.option("disabled", deleting || inactivo);
    if (documentsButton) documentsButton.option("disabled", inactivo);
  };
  detalle = createExpandableGridDetail({
    load: async key => {
      return validarNotificacionesRemision(await apiRequest(`${resource}/${key}/notificaciones`));
    },
    itemText: item => `${DevExpress.localization.formatDate(new Date(item.fecha), "dd/MM/yyyy HH:mm")} - ${item.correo} - ${item.usuario || "Usuario no registrado"}`,
    loadingText: "Cargando notificaciones...",
    emptyText: "No hay notificaciones realizadas.",
    title: "Notificaciones realizadas",
    errorText: "No fue posible cargar las notificaciones.",
    notifications,
  });
  grid = $("#" + pageId + "-grid").dxDataGrid({
    ...DEVEXTREME_CONFIG.dataGrid, ...DEVEXTREME_CONFIG.dataGridList,
    ...detalle.options,
    masterDetail: {
      enabled: true,
      template: (container, options) => {
        $("<strong>").text("Descripción del motivo").appendTo(container);
        $("<div>").css({ whiteSpace: "pre-wrap", overflowWrap: "anywhere" })
          .text(options.data.motivo_descripcion || "Sin descripción.").appendTo(container);
        if (permisoRemision("ver")) {
          const notificaciones = $("<div>").css("margin-top", "12px").appendTo(container);
          detalle.options.masterDetail.template(notificaciones, options);
        }
      },
    },
    dataSource: new DevExpress.data.CustomStore({ key: "id", load: () => apiRequest(resource) }),
    selection: { mode: "single" }, searchPanel: { visible: true, placeholder: "Buscar remisión..." },
    errorRowEnabled: false, onDataErrorOccurred: event => notifications.report(event.error),
    onSelectionChanged: event => actualizarAcciones(event.selectedRowKeys, event.selectedRowsData),
    onContentReady: event => actualizarAcciones(event.component.getSelectedRowKeys(), event.component.getSelectedRowsData()),
    columns: [
      { dataField: "expediente_id", caption: "Expediente" }, { dataField: "fecha", caption: "Fecha", dataType: "datetime" },
      { dataField: "periodo", caption: "Período" }, { dataField: "eps", caption: "EPS" },
      { dataField: "tipo_identificacion", caption: "Tipo de identificación" },
      { dataField: "numero_identificacion", caption: "Número de identificación" },
      { dataField: "nombre_completo", caption: "Nombre completo" }, { dataField: "correo", caption: "Correo" },
      { dataField: "telefono", caption: "Teléfono" }, { dataField: "motivo", caption: "Motivo" },
      { dataField: "usuario", caption: "Usuario" },
      columnaEstadoActivo(),
    ],
  }).dxDataGrid("instance");
  const acciones = "#" + pageId + "-actions";
  addGridAction(acciones, "refresh", "Actualizar", actualizar);
  if (permisoRemision("adicionar")) addGridAction(acciones, "add", "Adicionar", () => void abrir("adicionar"));
  if (permisoRemision("modificar")) editButton = addGridAction(acciones, "edit", "Modificar", () => void abrir("modificar"), true);
  if (permisoRemision("consultar")) detailButton = addGridAction(acciones, "search", "Consultar", () => void abrir("consultar"), true);
  if (permisoRemision("eliminar")) deleteButton = addGridAction(acciones, "trash", "Eliminar", () => void eliminar(), true);
  if (permisoRemision("notificar")) notifyButton = addGridAction(acciones, "email", "Notificar", () => abrirNotificacion(grid.getSelectedRowsData()[0], detalle), true);
  if (tienePermiso("remisiones-externas-documentos", "ver")) documentsButton = addGridAction(acciones, "attach", "Documentos", () => {
    const selected = grid.getSelectedRowsData()[0];
    if (selected?.activo) void abrirDocumentosRemision(selected.id, resource);
  }, true);
  if (permisoRemision("exportar")) addGridAction(acciones, "exportxlsx", "Exportar", async () => {
    try { await exportDataGridToExcel(grid, "remisiones_externas", "Remisiones externas"); } catch (error) { notifications.report(error); }
  });
}
return initGrid;
}

export const initRemisionesExternasGrid = crearModuloRemisiones("remisiones-externas", "/admin/remisiones-externas");
export const initProfesionalRemisionesExternasGrid = crearModuloRemisiones("profesional-remisiones-externas", "/admin/profesional/remisiones-externas");
