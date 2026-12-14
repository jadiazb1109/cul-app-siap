import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG, conCargaInicial, createGridNotifications, withButtonLoading } from "./devextreme-config.js";
import { tienePermiso } from "./permisos.js";

const notifications = createGridNotifications();
const mensajesValidacion = {
  tipo_id: "Tipo es obligatorio.",
  tipo_contacto_id: "Tipo de contacto es obligatorio.",
  resultado_id: "Resultado es obligatorio.",
  gestion: "Detalle la gestión realizada",
};
const mensajesCita = {
  prioridad_id: "La prioridad de la cita es obligatoria.",
  fecha_inicio: "La fecha de inicio de la cita es obligatoria.",
  fecha_fin: "La fecha final de la cita es obligatoria.",
  profesional_id: "El profesional de la cita es obligatorio.",
  id_estado: "El estado de la cita es obligatorio.",
  observaciones: "Las observaciones de la cita son obligatorias.",
};

function nuevaGestion(periodo) {
  return { fecha: new Date(), periodo: periodo?.descripcion ?? "Sin período actual activo", agendo_cita: false, activo: true };
}

function finDeCita(inicio) {
  return new Date(inicio.getTime() + 30 * 60 * 1000);
}

function nuevaCita() {
  const inicio = new Date();
  return { fecha_inicio: inicio, fecha_fin: finDeCita(inicio) };
}

function fechaLocal(valor) {
  if (!(valor instanceof Date) || Number.isNaN(valor.getTime())) return null;
  const dos = numero => String(numero).padStart(2, "0");
  return `${valor.getFullYear()}-${dos(valor.getMonth() + 1)}-${dos(valor.getDate())}T${dos(valor.getHours())}:${dos(valor.getMinutes())}:${dos(valor.getSeconds())}`;
}

export async function abrirGestionesSolicitud(solicitud, expediente = false) {
  const resource = expediente ? "/admin/expedientes" : "/admin/solicitudes-asesoria";
  const permiso = expediente ? "expedientes-gestiones" : "solicitudes-gestiones";
  const entidad = expediente ? "expediente" : "solicitud";
  const mensajeCruceCita = `Ya se tiene una cita agendada para ${expediente ? "este" : "esta"} ${entidad} en ese horario.`;
  const idSolicitud = solicitud.id;
  const puedeAgregar = tienePermiso(permiso, "adicionar");
  const puedeEliminar = tienePermiso(permiso, "eliminar");
  const base = resource + "/" + idSolicitud + "/gestiones";
  let registros;
  let opciones;
  let opcionesCita;
  let periodoActual;
  try {
    let respuestaPeriodo;
    [registros, opciones, respuestaPeriodo, opcionesCita] = await conCargaInicial(() => Promise.all([
      apiRequest(base),
      puedeAgregar ? apiRequest(resource + "/gestiones/opciones") : Promise.resolve(null),
      apiRequest(resource + "/gestiones/periodo-actual"),
      puedeAgregar ? apiRequest(resource + "/gestiones/citas/opciones") : Promise.resolve(null),
    ]));
    if (!Array.isArray(registros) || (puedeAgregar && (!opciones ||
      !Array.isArray(opciones.tipos) || !Array.isArray(opciones.contactos) || !Array.isArray(opciones.resultados))) ||
      !respuestaPeriodo || !("periodo" in respuestaPeriodo) ||
      (respuestaPeriodo.periodo !== null && (typeof respuestaPeriodo.periodo !== "object" ||
        typeof respuestaPeriodo.periodo.descripcion !== "string")) ||
      (puedeAgregar && (!opcionesCita || !Array.isArray(opcionesCita.prioridades) ||
        !Array.isArray(opcionesCita.profesionales) || !Array.isArray(opcionesCita.estados)))) {
      throw new Error("La respuesta de gestiones no es válida.");
    }
    periodoActual = respuestaPeriodo.periodo;
  } catch (error) {
    notifications.report(error);
    return;
  }
  if (!opciones) opciones = { tipos: [], contactos: [], resultados: [] };
  if (!opcionesCita) opcionesCita = { prioridades: [], profesionales: [], estados: [] };

  const host = $("<div>").appendTo("body");
  let form;
  let formGestion;
  let formCita;
  let acordeonCita;
  let mensajeCita;
  let disponibilidad;
  let disponibilidadProfesional;
  let versionDisponibilidad = 0;
  let esperaDisponibilidad;
  let lista;
  let guardar;
  let limpiar;
  let eliminar;
  let seleccion = null;
  let ocupada = false;

  function actualizarAcciones() {
    if (guardar) guardar.option({ visible: !seleccion, disabled: ocupada });
    if (limpiar) limpiar.option({ visible: !!seleccion, disabled: ocupada });
    if (eliminar) eliminar.option("disabled", ocupada || !seleccion || !seleccion.activo);
    if (form) form.option("disabled", ocupada);
    if (formGestion) formGestion.option("disabled", ocupada);
    if (formCita) formCita.option("disabled", ocupada);
    if (lista) lista.option("disabled", ocupada);
  }

  function mostrarCita(agendada) {
    if (!acordeonCita) return;
    acordeonCita.toggle(!!agendada);
    if (agendada) acordeonCita.dxAccordion("instance").option("selectedIndex", 0);
    if (formGestion) formGestion.element().css("margin-top", agendada ? "16px" : "");
    const sinRegistro = !!seleccion && !seleccion.cita_id;
    mensajeCita.toggle(sinRegistro);
    formCita.element().toggle(!sinRegistro);
    if (disponibilidad) disponibilidad.toggle(!seleccion && !!agendada);
    if (disponibilidadProfesional) disponibilidadProfesional.toggle(!seleccion && !!agendada);
  }

  function consultarDisponibilidad() {
    const version = ++versionDisponibilidad;
    clearTimeout(esperaDisponibilidad);
    if (!disponibilidad || !disponibilidadProfesional || !formCita || seleccion || !form.option("formData").agendo_cita) return;
    const datos = formCita.option("formData");
    const inicio = fechaLocal(datos.fecha_inicio);
    const fin = fechaLocal(datos.fecha_fin);
    if (!inicio || !fin || fin <= inicio) {
      disponibilidad.text(`Seleccione un horario válido para consultar las citas ${expediente ? "del" : "de la"} ${entidad}.`);
      disponibilidadProfesional.text("Seleccione un horario válido para consultar la disponibilidad del profesional.");
      return;
    }
    disponibilidad.text("Consultando disponibilidad...");
    disponibilidadProfesional.text(datos.profesional_id
      ? "Consultando disponibilidad del profesional..."
      : "Seleccione un profesional para consultar su disponibilidad.");
    esperaDisponibilidad = setTimeout(async () => {
      if (datos.profesional_id) {
        const consultarProfesional = async () => {
          try {
            const parametros = new URLSearchParams({
              profesional_id: String(datos.profesional_id), fecha_inicio: inicio, fecha_fin: fin,
            });
            const resultado = await apiRequest(resource + "/gestiones/citas/disponibilidad?" + parametros);
            if (version !== versionDisponibilidad) return;
            if (typeof resultado?.disponible !== "boolean" || !Array.isArray(resultado.cruces) ||
                resultado.disponible !== (resultado.cruces.length === 0) ||
                !resultado.cruces.every(cruce => (["solicitud", "expediente"].includes(cruce?.origen) || Number.isSafeInteger(cruce?.solicitud_id)) && typeof cruce?.estado === "string" &&
                  typeof cruce?.fecha_inicio === "string" && typeof cruce?.fecha_fin === "string")) {
              throw new Error("La respuesta de disponibilidad del profesional no es válida.");
            }
            const detalles = resultado.cruces.map(cruce =>
              `${Number.isSafeInteger(cruce.solicitud_id) ? `Solicitud #${cruce.solicitud_id}` : Number.isSafeInteger(cruce.expediente_id) ? `Expediente #${cruce.expediente_id}` : "Otra cita"} | Estado: ${cruce.estado} | Inicio: ${cruce.fecha_inicio.replace("T", " ")} | Fin: ${cruce.fecha_fin.replace("T", " ")}`
            ).join("\n");
            disponibilidadProfesional.text(resultado.disponible
              ? "El profesional no tiene otra cita en este horario."
              : `El profesional tiene otra cita en este horario; puede continuar.\n${detalles}`);
          } catch (error) {
            if (version !== versionDisponibilidad) return;
            disponibilidadProfesional.text("No fue posible consultar la disponibilidad del profesional.");
            notifications.report(error);
          }
        };
        void consultarProfesional();
      }
      try {
        const parametros = new URLSearchParams({ fecha_inicio: inicio, fecha_fin: fin });
        const resultado = await apiRequest(base + "/citas/disponibilidad?" + parametros);
        if (version !== versionDisponibilidad) return;
        if (typeof resultado?.disponible !== "boolean" || !Array.isArray(resultado.cruces) ||
            resultado.disponible !== (resultado.cruces.length === 0) ||
            !resultado.cruces.every(cruce => typeof cruce?.fecha_inicio === "string" && typeof cruce?.fecha_fin === "string")) {
          throw new Error("La respuesta de disponibilidad no es válida.");
        }
        const horarios = resultado.cruces.map(cruce =>
          `Inicio: ${cruce.fecha_inicio.replace("T", " ")}; fin: ${cruce.fecha_fin.replace("T", " ")}`
        ).join(" | ");
        disponibilidad.text(resultado.disponible ? `${expediente ? "El expediente" : "La solicitud"} no tiene otra cita en este horario.` : `${mensajeCruceCita} ${horarios}`);
      } catch (error) {
        if (version !== versionDisponibilidad) return;
        disponibilidad.text("No fue posible consultar la disponibilidad.");
        notifications.report(error);
      }
    }, 300);
  }

  function mostrarSeleccion(registro) {
    seleccion = registro || null;
    form.resetValues();
    form.option("readOnly", !puedeAgregar || !!seleccion);
    form.option("formData", seleccion ? {
      fecha: new Date(seleccion.fecha),
      periodo: seleccion.periodo ?? "No registrado",
      tipo_id: seleccion.tipo_id,
      tipo_contacto_id: seleccion.tipo_contacto_id,
      resultado_id: seleccion.resultado_id,
      medio: seleccion.medio,
      agendo_cita: seleccion.agendo_cita,
    } : nuevaGestion(periodoActual));
    formGestion.resetValues();
    formGestion.option("readOnly", !puedeAgregar || !!seleccion);
    formGestion.option("formData", seleccion ? { gestion: seleccion.gestion } : {});
    [
      ["tipo_id", "tipo", opciones.tipos],
      ["tipo_contacto_id", "tipo_contacto", opciones.contactos],
      ["resultado_id", "resultado", opciones.resultados],
    ].forEach(([campo, descripcion, catalogo]) => {
      const datos = seleccion && !catalogo.some(item => item.id === seleccion[campo])
        ? [...catalogo, { id: seleccion[campo], descripcion: seleccion[descripcion] }]
        : catalogo;
      form.getEditor(campo).option("dataSource", datos);
    });
    formCita.resetValues();
    formCita.option("readOnly", !puedeAgregar || !!seleccion);
    formCita.option("formData", seleccion?.cita_id ? {
      prioridad_id: seleccion.cita_prioridad_id,
      fecha_inicio: new Date(seleccion.cita_fecha_inicio),
      fecha_fin: new Date(seleccion.cita_fecha_fin),
      profesional_id: seleccion.cita_profesional_id,
      id_estado: seleccion.cita_estado_id,
      observaciones: seleccion.cita_observaciones,
    } : nuevaCita());
    [
      ["prioridad_id", "cita_prioridad_id", "cita_prioridad", opcionesCita.prioridades],
      ["profesional_id", "cita_profesional_id", "cita_profesional", opcionesCita.profesionales],
      ["id_estado", "cita_estado_id", "cita_estado", opcionesCita.estados],
    ].forEach(([campo, id, descripcion, catalogo]) => {
      const datos = seleccion?.cita_id && !catalogo.some(item => item.id === seleccion[id])
        ? [...catalogo, { id: seleccion[id], descripcion: seleccion[descripcion] }]
        : catalogo;
      formCita.getEditor(campo).option("dataSource", datos);
    });
    versionDisponibilidad++;
    clearTimeout(esperaDisponibilidad);
    mostrarCita(form.option("formData").agendo_cita);
    consultarDisponibilidad();
    actualizarAcciones();
  }

  async function actualizarLista() {
    lista.option("dataSource", await apiRequest(base));
    await lista.refresh();
    await lista.updateDimensions();
  }

  const popup = host.dxPopup({
    ...DEVEXTREME_CONFIG.gridPopup,
    title: `Gestiones ${expediente ? "del expediente" : "de la solicitud"} # ${idSolicitud}`,
    width: 1000,
    maxWidth: "95vw",
    height: "85vh",
    wrapperAttr: { class: "grid-detail-popup gestiones-popup" },
    toolbarItems: [{
      widget: "dxButton", toolbar: "bottom", location: "after",
      options: { ...DEVEXTREME_CONFIG.modalSecondaryButton, text: "Cerrar", onClick: () => popup.hide() },
    }],
    onShown: () => lista.updateDimensions().catch(error => notifications.report(error)),
    onHiding: event => { if (ocupada) event.cancel = true; },
    onHidden: event => { versionDisponibilidad++; clearTimeout(esperaDisponibilidad); event.component.dispose(); host.remove(); },
    contentTemplate: function (content) {
      const scroll = $("<div>").appendTo(content).dxScrollView({ height: "100%" }).dxScrollView("instance");
      const container = scroll.content();
      const selector = (campo, titulo, datos) => ({
        dataField: campo,
        label: { text: titulo },
        editorType: "dxSelectBox",
        editorOptions: { ...DEVEXTREME_CONFIG.textBox, dataSource: datos, valueExpr: "id", displayExpr: "descripcion", searchEnabled: true },
        validationRules: [{ type: "required", message: mensajesValidacion[campo] }],
      });
      form = $("<div>").appendTo(container).dxForm({
        ...DEVEXTREME_CONFIG.modalForm,
        formData: nuevaGestion(periodoActual),
        readOnly: !puedeAgregar,
        colCount: 2,
        onFieldDataChanged: function (event) {
          if (event.dataField !== "agendo_cita") return;
          if (event.value && !seleccion && formCita) {
            formCita.resetValues();
            formCita.option("formData", nuevaCita());
          }
          mostrarCita(event.value);
          consultarDisponibilidad();
          scroll.update().catch(error => notifications.report(error));
        },
        items: [
          {
            dataField: "fecha", label: { text: "Fecha" }, editorType: "dxDateBox",
            editorOptions: { ...DEVEXTREME_CONFIG.textBox, type: "datetime", displayFormat: "yyyy-MM-dd HH:mm", readOnly: true },
          },
          { dataField: "periodo", label: { text: "Período" }, editorOptions: { ...DEVEXTREME_CONFIG.textBox, readOnly: true } },
          selector("tipo_id", "Tipo", opciones.tipos),
          selector("tipo_contacto_id", "Tipo de contacto", opciones.contactos),
          selector("resultado_id", "Resultado", opciones.resultados),
          { dataField: "medio", label: { text: "Medio" }, editorOptions: { ...DEVEXTREME_CONFIG.textBox, maxLength: 100 } },
          { dataField: "agendo_cita", label: { text: "Agendó cita" }, colSpan: 2, editorType: "dxCheckBox" },
        ],
      }).dxForm("instance");
      acordeonCita = $("<div>").appendTo(container).dxAccordion({
        items: [{ title: "Datos de la cita" }],
        collapsible: true,
        selectedIndex: 0,
        deferRendering: false,
        itemTemplate: function (_item, _index, element) {
          mensajeCita = $("<div>").text("Esta gestión no tiene una cita registrada.").appendTo(element).hide();
          const selectorCita = (campo, titulo, datos) => ({
            dataField: campo, label: { text: titulo }, editorType: "dxSelectBox",
            editorOptions: { ...DEVEXTREME_CONFIG.textBox, dataSource: datos, valueExpr: "id", displayExpr: "descripcion", searchEnabled: true },
            validationRules: [{ type: "required", message: mensajesCita[campo] }],
          });
          const fechaCita = (campo, titulo) => ({
            dataField: campo, label: { text: titulo }, editorType: "dxDateBox",
            editorOptions: { ...DEVEXTREME_CONFIG.textBox, type: "datetime", displayFormat: "yyyy-MM-dd HH:mm" },
            validationRules: [{ type: "required", message: mensajesCita[campo] }],
          });
          formCita = $("<div>").appendTo(element).dxForm({
            ...DEVEXTREME_CONFIG.modalForm,
            formData: nuevaCita(),
            readOnly: !puedeAgregar,
            colCount: 2,
            onFieldDataChanged: event => {
              if (event.dataField === "fecha_inicio" && !seleccion &&
                  event.value instanceof Date && !Number.isNaN(event.value.getTime())) {
                event.component.updateData("fecha_fin", finDeCita(event.value));
              }
              if (["fecha_inicio", "fecha_fin", "profesional_id"].includes(event.dataField)) consultarDisponibilidad();
            },
            items: [
              selectorCita("prioridad_id", "Prioridad", opcionesCita.prioridades),
              selectorCita("id_estado", "Estado", opcionesCita.estados),
              fechaCita("fecha_inicio", "Fecha de inicio"),
              fechaCita("fecha_fin", "Fecha final"),
              { ...selectorCita("profesional_id", "Profesional", opcionesCita.profesionales), colSpan: 2 },
              { dataField: "observaciones", label: { text: "Observaciones" }, colSpan: 2, editorType: "dxTextArea",
                editorOptions: { height: 100, maxLength: 500 }, validationRules: [
                  { type: "required", message: mensajesCita.observaciones },
                  { type: "custom", message: mensajesCita.observaciones, validationCallback: event => typeof event.value === "string" && !!event.value.trim() },
                ] },
            ],
          }).dxForm("instance");
          disponibilidad = $("<div>", { "aria-live": "polite" }).css("margin-top", "8px").appendTo(element);
          disponibilidadProfesional = $("<div>", { "aria-live": "polite" })
            .css({ marginTop: "4px", whiteSpace: "pre-line", overflowWrap: "anywhere" }).appendTo(element);
        },
        onSelectionChanged: () => scroll.update().catch(error => notifications.report(error)),
      }).hide();
      formGestion = $("<div>").appendTo(container).dxForm({
        ...DEVEXTREME_CONFIG.modalForm,
        formData: {},
        readOnly: !puedeAgregar,
        items: [{
          dataField: "gestion", label: { text: "Gestión" }, editorType: "dxTextArea",
          editorOptions: { height: 100 },
          validationRules: [
            { type: "required", message: mensajesValidacion.gestion },
            { type: "custom", message: mensajesValidacion.gestion, validationCallback: event => typeof event.value === "string" && !!event.value.trim() },
          ],
        }],
      }).dxForm("instance");
      const acciones = $("<div>", { class: "gestiones-acciones" }).appendTo(container);
      if (puedeAgregar) guardar = $("<div>").appendTo(acciones).dxButton({
        ...DEVEXTREME_CONFIG.modalPrimaryButton,
        text: "Adicionar", icon: "add",
        onClick: async function () {
          if (ocupada || seleccion) return;
          const validacion = form.validate();
          if (!validacion.isValid) {
            const mensaje = Object.values(mensajesValidacion)
              .find(texto => validacion.brokenRules.some(regla => regla.message === texto));
            notifications.error(mensaje || validacion.brokenRules[0]?.message || "Complete los campos obligatorios.");
            return;
          }
          const validacionGestion = formGestion.validate();
          if (!validacionGestion.isValid) {
            notifications.error(mensajesValidacion.gestion);
            return;
          }
          notifications.clear();
          const datos = form.option("formData");
          const gestion = formGestion.option("formData").gestion;
          let cita;
          if (datos.agendo_cita) {
            const validacionCita = formCita.validate();
            if (!validacionCita.isValid) {
              const mensaje = Object.values(mensajesCita).find(texto => validacionCita.brokenRules.some(regla => regla.message === texto));
              notifications.error(mensaje || validacionCita.brokenRules[0]?.message || "Complete los datos de la cita.");
              return;
            }
            const datosCita = formCita.option("formData");
            const inicio = fechaLocal(datosCita.fecha_inicio);
            const fin = fechaLocal(datosCita.fecha_fin);
            if (!inicio || !fin || fin <= inicio) {
              notifications.error("La fecha final debe ser posterior a la fecha inicial.");
              return;
            }
            cita = {
              prioridad_id: datosCita.prioridad_id, fecha_inicio: inicio, fecha_fin: fin,
              profesional_id: datosCita.profesional_id, id_estado: datosCita.id_estado,
              observaciones: datosCita.observaciones.trim(),
            };
          }
          ocupada = true;
          actualizarAcciones();
          try {
            await withButtonLoading(guardar, async () => {
              const creada = await apiRequest(base, {
                method: "POST",
                body: JSON.stringify({
                  tipo_id: datos.tipo_id,
                  tipo_contacto_id: datos.tipo_contacto_id, resultado_id: datos.resultado_id,
                  medio: typeof datos.medio === "string" ? datos.medio.trim() || null : null,
                  agendo_cita: datos.agendo_cita, gestion: gestion.trim(),
                  ...(cita ? { cita } : {}),
                }),
              });
              periodoActual = creada.periodo;
              form.resetValues();
              form.option("formData", nuevaGestion(periodoActual));
              formGestion.resetValues();
              formGestion.option("formData", {});
              formCita.resetValues();
              formCita.option("formData", nuevaCita());
              versionDisponibilidad++;
              clearTimeout(esperaDisponibilidad);
              mostrarCita(false);
              try {
                await actualizarLista();
                notifications.success("Gestión adicionada correctamente.");
              } catch (error) {
                notifications.error("La gestión se guardó, pero no se pudo actualizar la lista: " + error.message);
              }
            });
          } catch (error) {
            notifications.error(error.message.startsWith(mensajeCruceCita)
              ? error.message
              : "No fue posible confirmar el guardado. Verifique la lista antes de intentar nuevamente: " + error.message);
          } finally {
            ocupada = false;
            actualizarAcciones();
          }
        },
      }).dxButton("instance");
      limpiar = $("<div>").appendTo(acciones).dxButton({
        ...DEVEXTREME_CONFIG.modalSecondaryButton,
        text: "Limpiar", icon: "clear", visible: false,
        onClick: () => lista.clearSelection(),
      }).dxButton("instance");
      if (puedeEliminar) eliminar = $("<div>").appendTo(acciones).dxButton({
        type: "danger", stylingMode: "contained", text: "Eliminar", icon: "trash", disabled: true,
        onClick: async function () {
          if (ocupada || !seleccion || !seleccion.activo) return;
          const registro = seleccion;
          try {
            const mensaje = registro.cita_activa && registro.cita_es_origen
              ? "Esta gestión tiene una cita activa que también se desactivará. ¿Desea continuar?"
              : "¿Desea eliminar esta gestión?";
            const confirmar = await DevExpress.ui.dialog.confirm(mensaje, "Confirmar eliminación");
            if (!confirmar || seleccion !== registro) return;
            ocupada = true;
            actualizarAcciones();
            await withButtonLoading(eliminar, async () => {
              await apiRequest(base + "/" + registro.id, { method: "DELETE" });
              registro.activo = false;
              await lista.clearSelection();
              lista.repaint();
              try {
                await actualizarLista();
                notifications.success("Gestión eliminada correctamente.");
              } catch (error) {
                notifications.error("La gestión se eliminó, pero no se pudo actualizar la lista: " + error.message);
              }
            });
          } catch (error) {
            notifications.error("No fue posible confirmar la eliminación. Verifique la lista antes de intentar nuevamente: " + error.message);
          } finally {
            ocupada = false;
            actualizarAcciones();
          }
        },
      }).dxButton("instance");

      $("<div>", { class: "gestiones-solicitud" }).appendTo(container).dxAccordion({
        items: [{ title: `Información ${expediente ? "del expediente" : "de la solicitud"}` }],
        collapsible: true,
        selectedIndex: -1,
        itemTemplate: function (_item, _index, element) {
          const field = (dataField, text, colSpan = 1) => ({
            dataField, label: { text }, colSpan, editorOptions: { ...DEVEXTREME_CONFIG.textBox },
          });
          $("<div>").appendTo(element).dxForm({
            ...DEVEXTREME_CONFIG.modalForm,
            formData: solicitud,
            readOnly: true,
            colCount: 1,
            items: expediente ? [
              field("nombre_completo", "Nombre completo"),
              field("tipo_identificacion", "Tipo de identificación"),
              field("numero_identificacion", "Número de identificación"),
              field("periodo", "Período"),
              field("estado", "Estado"),
              field("profesional", "Profesional"),
            ] : [
              field("tipo_solicitud", "Tipo de solicitud"),
              { itemType: "group", caption: "Remitente", colCount: 2, items: [
                field("tipo_remision", "Tipo de remisión"),
                field("remitente_nombre", "Nombre"),
                field("remitente_cargo", "Cargo"),
                field("remitente_telefono", "Teléfono"),
                field("remitente_correo", "Correo electrónico"),
              ] },
              { itemType: "group", caption: "Solicitante", colCount: 6, items: [
                field("poblacion", "Población", 2),
                { ...field("programa", "Programa", 4), visible: solicitud.poblacion_categoria === "PROGRAMA" },
                { ...field("departamento", "Departamento", 4), visible: solicitud.poblacion_categoria === "DEPARTAMENTO" },
                field("nombre_completo", "Nombre completo", 6),
                field("tipo_identificacion", "Tipo de identificación", 3),
                field("numero_identificacion", "Cédula", 3),
                field("telefono", "Teléfono", 3),
                field("correo", "Correo electrónico", 3),
              ] },
            ],
          });
        },
        onSelectionChanged: function () {
          scroll.update().catch(error => notifications.report(error));
          if (lista) lista.updateDimensions().catch(error => notifications.report(error));
        },
      });

      $("<h3>").text("Gestiones realizadas").css({ marginTop: "24px", marginBottom: "8px" }).appendTo(container);
      $("<hr>", { class: "inicio-divider" }).appendTo(container);
      const panel = $("<div>", { class: "panel documentos-grid-panel dx-card dx-theme-background-color dx-theme-text-color" }).appendTo(container);
      lista = $("<div>").appendTo(panel).dxDataGrid({
        ...DEVEXTREME_CONFIG.dataGrid,
        ...DEVEXTREME_CONFIG.dataGridList,
        searchPanel: { visible: true, placeholder: "Buscar gestión..." },
        dataSource: registros,
        keyExpr: "id",
        noDataText: "No hay gestiones registradas.",
        selection: { mode: "single" },
        onSelectionChanged: event => mostrarSeleccion(event.selectedRowsData[0]),
        masterDetail: {
          enabled: true,
          template: function (container, options) {
            const item = $("<li>").appendTo($("<ul>").appendTo(container));
            $("<strong>").text("Gestión").appendTo(item);
            $("<div>").css({ whiteSpace: "pre-wrap", overflowWrap: "anywhere" })
              .text(options.data.gestion).appendTo(item);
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
            dataField: "activo", caption: "Estado", dataType: "string",
            calculateCellValue: row => row.activo ? "Activo" : "Eliminado",
            cellTemplate: function (cell, info) {
              $("<span>").addClass("documento-estado " + (info.data.activo ? "documento-estado-activo" : "documento-estado-eliminado"))
                .text(info.value).appendTo(cell);
            },
          },
          { dataField: "usuario", caption: "Usuario" },
        ],
      }).dxDataGrid("instance");
    },
  }).dxPopup("instance");
  popup.show();
}
