import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG, conCargaNormal, createGridNotifications, withButtonLoading } from "./devextreme-config.js";
import { fechaLocal, finDeCita } from "./citas-fechas.js";

const notifications = createGridNotifications();
const mensajesGestion = [
  "Tipo es obligatorio.",
  "Tipo de contacto es obligatorio.",
  "Resultado es obligatorio.",
  "La gestión es obligatoria.",
];

function opcionesConActual(opciones, id, descripcion) {
  return opciones.some(item => item.id === id) ? opciones : [...opciones, { id, descripcion }];
}

export async function abrirGestionCita(id, alGuardar, rutaCitas = "/admin/profesional/citas") {
  const ruta = `${rutaCitas}/${id}/gestion`;
  let detalle;
  try {
    detalle = await conCargaNormal(() => apiRequest(ruta));
    if (!detalle?.cita || !Array.isArray(detalle.seguimientos) ||
        !Array.isArray(detalle.opciones?.prioridades) || !Array.isArray(detalle.opciones?.estados) ||
        !Array.isArray(detalle.opciones?.profesionales) || !Array.isArray(detalle.opcionesGestion?.tipos) ||
        !Array.isArray(detalle.opcionesGestion?.contactos) || !Array.isArray(detalle.opcionesGestion?.resultados) ||
        !("periodo" in detalle) || (detalle.periodo !== null && typeof detalle.periodo?.descripcion !== "string")) {
      throw new Error("La respuesta de gestión de la cita no es válida.");
    }
  } catch (error) {
    notifications.report(error);
    return;
  }

  const host = $("<div>").appendTo("body");
  let formCita;
  let formSeguimiento;
  let lista;
  let guardar;
  let limpiar;
  let seleccion = null;
  let ocupada = false;
  const cita = detalle.cita;
  const nuevaGestion = () => ({ fecha: new Date(), periodo: detalle.periodo?.descripcion ?? "Sin período actual activo" });
  const catalogos = {
    prioridades: opcionesConActual(detalle.opciones.prioridades, cita.prioridad_id, cita.prioridad),
    estados: opcionesConActual(detalle.opciones.estados, cita.id_estado, cita.estado),
    profesionales: opcionesConActual(detalle.opciones.profesionales, cita.profesional_id, cita.profesional),
  };

  function mostrarSeleccion(registro) {
    seleccion = registro || null;
    formSeguimiento.resetValues();
    formSeguimiento.option("readOnly", !!seleccion);
    formSeguimiento.option("formData", seleccion ? {
      fecha: new Date(seleccion.fecha),
      periodo: seleccion.periodo ?? "No registrado",
      tipo_id: seleccion.tipo_id,
      tipo_contacto_id: seleccion.tipo_contacto_id,
      resultado_id: seleccion.resultado_id,
      medio: seleccion.medio,
      gestion: seleccion.descripcion,
    } : nuevaGestion());
    [
      ["tipo_id", "tipo", detalle.opcionesGestion.tipos],
      ["tipo_contacto_id", "tipo_contacto", detalle.opcionesGestion.contactos],
      ["resultado_id", "resultado", detalle.opcionesGestion.resultados],
    ].forEach(([campo, descripcion, opciones]) => {
      const datos = seleccion?.[campo] != null
        ? opcionesConActual(opciones, seleccion[campo], seleccion[descripcion])
        : opciones;
      formSeguimiento.getEditor(campo).option("dataSource", datos);
    });
    guardar.option("visible", !seleccion);
    limpiar.option("visible", !!seleccion);
  }

  const popup = host.dxPopup({
    ...DEVEXTREME_CONFIG.gridPopup,
    title: `Gestión de cita: ${cita.solicitante}`,
    width: 900,
    maxWidth: "95vw",
    height: "85vh",
    wrapperAttr: { class: "grid-detail-popup gestiones-popup" },
    toolbarItems: [{
      widget: "dxButton", toolbar: "bottom", location: "after",
      options: { ...DEVEXTREME_CONFIG.modalSecondaryButton, text: "Cerrar", onClick: () => popup.hide() },
    }],
    onShown: () => lista.updateDimensions().catch(error => notifications.report(error)),
    onHiding: event => { if (ocupada) event.cancel = true; },
    onHidden: event => { event.component.dispose(); host.remove(); },
    contentTemplate: function (content) {
      const scroll = $("<div>").appendTo(content).dxScrollView({ height: "100%" }).dxScrollView("instance");
      const container = scroll.content();
      const selector = (campo, titulo, datos) => ({
        dataField: campo, label: { text: titulo }, editorType: "dxSelectBox",
        editorOptions: { ...DEVEXTREME_CONFIG.textBox, dataSource: datos, valueExpr: "id", displayExpr: "descripcion", searchEnabled: true },
        validationRules: [{ type: "required", message: `${titulo} es obligatorio.` }],
      });
      const fecha = (campo, titulo) => ({
        dataField: campo, label: { text: titulo }, editorType: "dxDateBox",
        editorOptions: { ...DEVEXTREME_CONFIG.textBox, type: "datetime", displayFormat: "yyyy-MM-dd HH:mm", readOnly: true },
        validationRules: [{ type: "required", message: `${titulo} es obligatorio.` }],
      });
      formCita = $("<div>").appendTo(container).dxForm({
        ...DEVEXTREME_CONFIG.modalForm,
        formData: { ...cita, reprogramar: false, fecha_inicio: new Date(cita.fecha_inicio), fecha_fin: new Date(cita.fecha_fin) },
        onFieldDataChanged: event => {
          if (event.dataField === "fecha_inicio" && event.component.option("formData").reprogramar &&
              event.value instanceof Date && !Number.isNaN(event.value.getTime())) {
            event.component.updateData("fecha_fin", finDeCita(event.value));
          }
          if (event.dataField !== "reprogramar") return;
          event.component.getEditor("fecha_inicio").option("readOnly", !event.value);
          event.component.getEditor("fecha_fin").option("readOnly", !event.value);
          if (!event.value) {
            event.component.updateData("fecha_inicio", new Date(cita.fecha_inicio));
            event.component.updateData("fecha_fin", new Date(cita.fecha_fin));
          }
        },
        items: [{
          itemType: "group", caption: "Datos de la cita", colCount: 10,
          items: [
            { ...selector("prioridad_id", "Prioridad", catalogos.prioridades), colSpan: 5 },
            { ...selector("id_estado", "Estado", catalogos.estados), colSpan: 5 },
            { ...selector("profesional_id", "Profesional", catalogos.profesionales), colSpan: 7 },
            { dataField: "reprogramar", label: { text: "Reprogramar" }, editorType: "dxCheckBox", colSpan: 3 },
            { ...fecha("fecha_inicio", "Inicio"), colSpan: 5 },
            { ...fecha("fecha_fin", "Fin"), colSpan: 5 },
            { dataField: "observaciones", label: { text: "Observaciones" }, editorType: "dxTextArea", colSpan: 10,
              editorOptions: { height: 100, maxLength: 500, readOnly: true }, validationRules: [
                { type: "required", message: "Las observaciones son obligatorias." },
                { type: "custom", message: "Las observaciones son obligatorias.", validationCallback: e => typeof e.value === "string" && !!e.value.trim() },
              ] },
          ],
        }],
      }).dxForm("instance");
      formSeguimiento = $("<div>").css("margin-top", "20px").appendTo(container).dxForm({
        ...DEVEXTREME_CONFIG.modalForm,
        formData: nuevaGestion(),
        items: [{
          itemType: "group", caption: "Gestión", colCount: 2,
          items: [
            { dataField: "fecha", label: { text: "Fecha" }, editorType: "dxDateBox",
              editorOptions: { ...DEVEXTREME_CONFIG.textBox, type: "datetime", displayFormat: "yyyy-MM-dd HH:mm", readOnly: true } },
            { dataField: "periodo", label: { text: "Período" }, editorOptions: { ...DEVEXTREME_CONFIG.textBox, readOnly: true } },
            selector("tipo_id", "Tipo", detalle.opcionesGestion.tipos),
            selector("tipo_contacto_id", "Tipo de contacto", detalle.opcionesGestion.contactos),
            selector("resultado_id", "Resultado", detalle.opcionesGestion.resultados),
            { dataField: "medio", label: { text: "Medio" }, editorOptions: { ...DEVEXTREME_CONFIG.textBox, maxLength: 100 } },
            { dataField: "gestion", label: { text: "Gestión" }, editorType: "dxTextArea", colSpan: 2,
              editorOptions: { height: 100 }, validationRules: [
                { type: "required", message: "La gestión es obligatoria." },
                { type: "custom", message: "La gestión es obligatoria.", validationCallback: e => typeof e.value === "string" && !!e.value.trim() },
              ] },
          ],
        }],
      }).dxForm("instance");
      const acciones = $("<div>", { class: "gestiones-acciones" }).appendTo(container);
      guardar = $("<div>").appendTo(acciones).dxButton({
        ...DEVEXTREME_CONFIG.modalPrimaryButton,
        text: "Adicionar", icon: "add",
        onClick: async function () {
          if (ocupada || seleccion) return;
          const validacionCita = formCita.validate();
          const validacionSeguimiento = formSeguimiento.validate();
          if (!validacionCita.isValid || !validacionSeguimiento.isValid) {
            const mensajeGestion = mensajesGestion.find(mensaje =>
              validacionSeguimiento.brokenRules?.some(regla => regla.message === mensaje));
            notifications.error(validacionCita.brokenRules?.[0]?.message || mensajeGestion ||
              validacionSeguimiento.brokenRules?.[0]?.message || "Complete los campos obligatorios.");
            return;
          }
          const datos = formCita.option("formData");
          const inicio = fechaLocal(datos.fecha_inicio);
          const fin = fechaLocal(datos.fecha_fin);
          if (!inicio || !fin || fin <= inicio) {
            notifications.error("La fecha final debe ser posterior a la fecha inicial.");
            return;
          }
          const cambioProfesional = datos.profesional_id !== cita.profesional_id;
          const gestion = formSeguimiento.option("formData");
          ocupada = true;
          guardar.option("disabled", true);
          formCita.option("disabled", true);
          formSeguimiento.option("disabled", true);
          lista.option("disabled", true);
          let guardado = false;
          let listaActualizada = true;
          let correoCita = null;
          try {
            await withButtonLoading(guardar, async () => {
              const resultado = await apiRequest(ruta, {
                method: "POST",
                body: JSON.stringify({
                  prioridad_id: datos.prioridad_id, id_estado: datos.id_estado,
                  fecha_inicio: inicio, fecha_fin: fin, profesional_id: datos.profesional_id,
                  reprogramar: datos.reprogramar, observaciones: datos.observaciones,
                  tipo_id: gestion.tipo_id, tipo_contacto_id: gestion.tipo_contacto_id,
                  resultado_id: gestion.resultado_id, medio: typeof gestion.medio === "string" ? gestion.medio.trim() || null : null,
                  gestion: gestion.gestion.trim(),
                }),
              });
              guardado = true;
              correoCita = resultado.correo_cita;
              cita.fecha_inicio = inicio;
              cita.fecha_fin = fin;
              formCita.updateData("reprogramar", false);
              if (!cambioProfesional) {
                try {
                  const actualizado = await apiRequest(ruta);
                  if (!Array.isArray(actualizado?.seguimientos) || !("periodo" in actualizado)) throw new Error("La respuesta de gestiones no es válida.");
                  detalle.periodo = actualizado.periodo;
                  lista.option("dataSource", actualizado.seguimientos);
                } catch (error) {
                  listaActualizada = false;
                  notifications.error("La gestión se guardó, pero no se pudo actualizar la lista: " + error.message);
                }
              }
              formSeguimiento.resetValues();
              formSeguimiento.option("formData", nuevaGestion());
              await alGuardar();
            });
            if (correoCita === "error") notifications.warning("La gestión se guardó, pero no se pudo enviar el correo de la cita a todos los destinatarios.");
            else if (listaActualizada) notifications.success("Gestión adicionada correctamente.");
          } catch (error) {
            notifications.error(guardado
              ? "La gestión se guardó, pero no se pudo actualizar la agenda: " + error.message
              : "No fue posible confirmar el guardado. " + error.message);
            if (correoCita === "error") notifications.warning("No se pudo enviar el correo de la cita a todos los destinatarios.");
          } finally {
            ocupada = false;
            guardar.option("disabled", false);
            formCita.option("disabled", false);
            formSeguimiento.option("disabled", false);
            lista.option("disabled", false);
            if (guardado && cambioProfesional) popup.hide();
          }
        },
      }).dxButton("instance");
      limpiar = $("<div>").appendTo(acciones).dxButton({
        ...DEVEXTREME_CONFIG.modalSecondaryButton,
        text: "Limpiar", icon: "clear", visible: false,
        onClick: () => lista.clearSelection(),
      }).dxButton("instance");
      $("<h3>").css({ marginTop: "24px", marginBottom: "8px" }).text("Gestiones").appendTo(container);
      $("<hr>", { class: "inicio-divider dx-theme-accent-as-border-color" }).appendTo(container);
      const panel = $("<div>", { class: "panel documentos-grid-panel dx-card dx-theme-background-color dx-theme-text-color" }).appendTo(container);
      lista = $("<div>").appendTo(panel).dxDataGrid({
        ...DEVEXTREME_CONFIG.dataGrid,
        ...DEVEXTREME_CONFIG.dataGridList,
        dataSource: detalle.seguimientos,
        keyExpr: "id",
        searchPanel: { visible: true, placeholder: "Buscar gestión..." },
        noDataText: "No hay gestiones para esta cita.",
        selection: { mode: "single" },
        onSelectionChanged: event => mostrarSeleccion(event.selectedRowsData[0]),
        masterDetail: {
          enabled: true,
          template: function (element, options) {
            $("<strong>").text("Gestión").appendTo(element);
            $("<div>").css({ whiteSpace: "pre-wrap", overflowWrap: "anywhere" })
              .text(options.data.descripcion).appendTo(element);
          },
        },
        columns: [
          { dataField: "fecha", caption: "Fecha", dataType: "datetime", format: "yyyy-MM-dd HH:mm" },
          { dataField: "periodo", caption: "Período" },
          { dataField: "tipo", caption: "Tipo" },
          { dataField: "tipo_contacto", caption: "Tipo de contacto" },
          { dataField: "resultado", caption: "Resultado" },
          { dataField: "medio", caption: "Medio" },
          { dataField: "agendo_cita", caption: "Agendó cita", dataType: "boolean" },
          {
            dataField: "activo", caption: "Estado",
            calculateCellValue: row => row.activo === null ? "Anterior" : row.activo ? "Activo" : "Eliminado",
            cellTemplate: function (cell, info) {
              const clase = info.data.activo === null ? "" : info.data.activo ? "documento-estado-activo" : "documento-estado-eliminado";
              $("<span>").addClass("documento-estado " + clase).text(info.value).appendTo(cell);
            },
          },
          { dataField: "usuario", caption: "Usuario" },
        ],
      }).dxDataGrid("instance");
    },
  }).dxPopup("instance");
  popup.show();
}
