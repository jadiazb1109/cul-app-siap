import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG, notify } from "./devextreme-config.js";

const PREGUNTAS_POR_SECCION = 5;

export function validarPrueba(prueba, pruebaId) {
  if (!prueba || prueba.id !== pruebaId || !Array.isArray(prueba.preguntas) || !prueba.preguntas.length ||
      !prueba.preguntas.every(pregunta =>
        Number.isSafeInteger(pregunta.id) && typeof pregunta.pregunta === "string" && pregunta.pregunta.trim() &&
        Array.isArray(pregunta.opciones) && pregunta.opciones.length &&
        pregunta.opciones.every(opcion => typeof opcion.respuesta === "string" && opcion.respuesta.trim() &&
          typeof opcion.valor === "string" && opcion.valor.trim()) &&
        new Set(pregunta.opciones.map(opcion => opcion.valor)).size === pregunta.opciones.length
      ) || new Set(prueba.preguntas.map(pregunta => pregunta.id)).size !== prueba.preguntas.length) {
    throw new Error("La respuesta de la prueba no es válida.");
  }
  return prueba;
}

export async function abrirPruebaSolicitud(confirmar, estado, pruebaId) {
  const carga = $("<div>").appendTo("body");
  const panelCarga = carga.dxLoadPanel({
    message: "Cargando prueba...",
    shading: true,
    hideOnOutsideClick: false,
    position: { of: window },
  }).dxLoadPanel("instance");
  let cargaCerrada = false;
  function cerrarCarga() {
    if (cargaCerrada) return;
    cargaCerrada = true;
    panelCarga.dispose();
    carga.remove();
  }
  let prueba;
  try {
    panelCarga.show();
    prueba = validarPrueba(await apiRequest(`/general/solicitudes-asesoria/test/${pruebaId}`, { mostrarCarga: false }), pruebaId);
  } catch (error) {
    cerrarCarga();
    throw error;
  }
  return new Promise((resolve, reject) => {
    const host = $("<div>").appendTo("body");
    const respuestas = estado.respuestas;
    const total = Math.ceil(prueba.preguntas.length / PREGUNTAS_POR_SECCION);
    let seccion = estado.seccion === null ? 0 : Math.min(estado.seccion, total - 1);
    let ocupada = false;
    let cerrado = false;
    let lista;
    let indicador;
    let progreso;
    let anterior;
    let siguiente;
    let cancelar;
    let enviar;
    let scroll;
    let introduccion;
    let contenidoPrueba;

    function respondida(pregunta) {
      return respuestas.has(pregunta.id) &&
        pregunta.opciones.some(opcion => opcion.valor === respuestas.get(pregunta.id));
    }

    function actualizarProgreso() {
      let completas = 0;
      for (let inicio = 0; inicio < prueba.preguntas.length; inicio += PREGUNTAS_POR_SECCION) {
        if (prueba.preguntas.slice(inicio, inicio + PREGUNTAS_POR_SECCION).every(respondida)) completas++;
      }
      indicador.text(`Sección ${seccion + 1} de ${total}`);
      progreso.option("value", completas);
    }

    function mostrarSeccion() {
      estado.seccion = seccion;
      lista.find(".dx-radiogroup").each((_index, elemento) => $(elemento).dxRadioGroup("instance").dispose());
      lista.empty();
      const inicio = seccion * PREGUNTAS_POR_SECCION;
      prueba.preguntas.slice(inicio, inicio + PREGUNTAS_POR_SECCION).forEach((pregunta, indice) => {
        const grupo = $("<fieldset>", { class: "solicitud-prueba-pregunta" }).appendTo(lista);
        $("<legend>").text(`${inicio + indice + 1}. ${pregunta.pregunta}`).appendTo(grupo);
        $("<div>").appendTo(grupo).dxRadioGroup({
          items: pregunta.opciones, valueExpr: "valor", displayExpr: "respuesta",
          value: respondida(pregunta) ? respuestas.get(pregunta.id) : null,
          layout: "vertical",
          onValueChanged: event => {
            if (event.value !== null && event.value !== undefined) respuestas.set(pregunta.id, event.value);
            actualizarProgreso();
          },
        });
      });
      anterior.option("disabled", seccion === 0 || ocupada);
      siguiente.option("visible", seccion < total - 1);
      enviar.option("visible", seccion === total - 1);
      actualizarProgreso();
      scroll.scrollTo(0);
      scroll.update().catch(error => notify("No fue posible actualizar la vista de la prueba: " + error.message, "error"));
    }

    function iniciar() {
      introduccion.hide();
      contenidoPrueba.show();
      anterior.option("visible", true);
      mostrarSeccion();
    }

    function seccionCompleta() {
      const inicio = seccion * PREGUNTAS_POR_SECCION;
      const preguntas = prueba.preguntas.slice(inicio, inicio + PREGUNTAS_POR_SECCION);
      const faltante = preguntas.findIndex(pregunta => !respondida(pregunta));
      if (faltante < 0) return true;
      notify("Responda todas las preguntas de esta sección para continuar.", "error");
      lista.find(".dx-radiogroup").eq(faltante).dxRadioGroup("instance").focus();
      return false;
    }

    const popup = host.dxPopup({
      ...DEVEXTREME_CONFIG.gridPopup,
      title: prueba.nombre || "Prueba",
      width: 850, maxWidth: "95vw", height: "85vh",
      wrapperAttr: { class: "grid-detail-popup solicitud-prueba-popup" },
      onHiding: event => { if (ocupada) event.cancel = true; },
      onHidden: event => { cerrado = true; event.component.dispose(); host.remove(); resolve(); },
      toolbarItems: [
        { widget: "dxButton", toolbar: "bottom", location: "before", options: {
          ...DEVEXTREME_CONFIG.modalSecondaryButton, text: "Anterior", visible: false,
          onInitialized: event => { anterior = event.component; },
          onClick: () => { if (seccion > 0) { seccion--; mostrarSeccion(); } },
        } },
        { widget: "dxButton", toolbar: "bottom", location: "before", options: {
          ...DEVEXTREME_CONFIG.modalPrimaryButton, text: "Siguiente", visible: false,
          onInitialized: event => { siguiente = event.component; },
          onClick: () => { if (seccionCompleta()) { seccion++; mostrarSeccion(); } },
        } },
        { widget: "dxButton", toolbar: "bottom", location: "after", options: {
          ...DEVEXTREME_CONFIG.modalSecondaryButton, text: "Revisar solicitud",
          onInitialized: event => { cancelar = event.component; },
          onClick: () => popup.hide(),
        } },
        { widget: "dxButton", toolbar: "bottom", location: "after", options: {
          ...DEVEXTREME_CONFIG.modalPrimaryButton, text: "Confirmar envío", visible: false,
          onInitialized: event => { enviar = event.component; },
          onClick: async () => {
            if (ocupada || !seccionCompleta()) return;
            if (!prueba.preguntas.every(respondida)) {
              notify("Debe responder todas las preguntas de la prueba.", "error");
              return;
            }
            ocupada = true;
            [anterior, siguiente, cancelar, enviar].forEach(boton => boton.option("disabled", true));
            try {
              const datos = prueba.preguntas.map(pregunta => ({ pregunta_id: pregunta.id, valor: respuestas.get(pregunta.id) }));
              if (await confirmar(datos)) {
                ocupada = false;
                await popup.hide();
              }
            } finally {
              ocupada = false;
              if (!cerrado) {
                [siguiente, cancelar, enviar].forEach(boton => boton.option("disabled", false));
                anterior.option("disabled", seccion === 0);
              }
            }
          },
        } },
      ],
      contentTemplate: content => {
        scroll = $("<div>").appendTo(content).dxScrollView({ height: "100%" }).dxScrollView("instance");
        const container = $("<div>", { class: "solicitud-prueba-contenido" }).appendTo(scroll.content());
        introduccion = $("<div>", { class: "solicitud-prueba-introduccion" })
          .toggle(estado.seccion === null).appendTo(container);
        $("<h3>").text("Recomendaciones para realizar el test:").appendTo(introduccion);
        const mensaje = $("<p>").text("Estamos para escucharte. 💙").appendTo(introduccion);
        $("<br>").appendTo(mensaje);
        $("<br>").appendTo(mensaje);
        mensaje.append("Completa este cuestionario y uno de nuestros profesionales en psicología se pondrá en contacto contigo lo antes posible. La información que compartas será tratada con absoluta confidencialidad.");
        $("<br>").appendTo(mensaje);
        $("<br>").appendTo(mensaje);
        mensaje.append("Tu bienestar importa. Estamos aquí para ti.");
        $("<br>").appendTo(mensaje);
        $("<br>").appendTo(mensaje);
        contenidoPrueba = $("<div>").appendTo(container).hide();
        $("<div>").appendTo(introduccion).dxButton({
          ...DEVEXTREME_CONFIG.modalPrimaryButton, text: "Iniciar",
          onClick: iniciar,
        });
        if (prueba.instrucciones) $("<p>", { class: "solicitud-prueba-instrucciones" }).text(prueba.instrucciones).appendTo(contenidoPrueba);
        indicador = $("<div>", { "aria-live": "polite", class: "solicitud-prueba-indicador" }).appendTo(contenidoPrueba);
        progreso = $("<div>").appendTo(contenidoPrueba).dxProgressBar({
          min: 0, max: total, value: 0, showStatus: false,
          elementAttr: { "aria-label": "Secciones completadas" },
        }).dxProgressBar("instance");
        lista = $("<div>").appendTo(contenidoPrueba);
      },
      onShown: () => {
        try {
          if (estado.seccion !== null) {
            if (estado.seccion >= total) notify("La prueba cambió; se muestra la última sección disponible.", "warning");
            iniciar();
          }
        } catch (error) {
          popup.dispose();
          host.remove();
          reject(error);
        } finally {
          cerrarCarga();
        }
      },
    }).dxPopup("instance");
    popup.show().catch(error => {
      popup.dispose();
      host.remove();
      reject(error);
    });
  }).finally(cerrarCarga);
}
