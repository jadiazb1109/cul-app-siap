import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG, conCargaNormal, createGridNotifications, notify } from "./devextreme-config.js";
import { validarPrueba } from "./solicitud-prueba.js";

const notifications = createGridNotifications();

function validarOpciones(opciones) {
  if (!Array.isArray(opciones) || !opciones.every(item =>
    Number.isSafeInteger(item.id) && item.id > 0 &&
    (item.nombre === null || typeof item.nombre === "string") && typeof item.aplicada === "boolean")) {
    throw new Error("La respuesta de test disponibles no es válida.");
  }
  return opciones;
}

function realizarTest(base, prueba) {
  return new Promise((resolve, reject) => {
    const host = $("<div>").appendTo("body");
    const respuestas = new Map();
    const grupos = [];
    let ocupada = false;
    let guardado = false;
    let cerrar;
    let guardar;
    let cerrado = false;

    function bloquear(valor) {
      ocupada = valor;
      cerrar.option("disabled", valor);
      guardar.option("disabled", valor);
      grupos.forEach(grupo => grupo.option("disabled", valor));
    }

    async function confirmar() {
      if (ocupada) return;
      const faltante = prueba.preguntas.findIndex(pregunta =>
        !pregunta.opciones.some(opcion => opcion.valor === respuestas.get(pregunta.id)));
      if (faltante !== -1) {
        notify("Debe responder todas las preguntas del test.", "error");
        grupos[faltante].focus();
        return;
      }
      bloquear(true);
      try {
        const confirmado = await DevExpress.ui.dialog.confirm(
          "¿Desea guardar el test?",
          "Confirmar respuestas"
        );
        if (!confirmado) return;
        const datos = {
          prueba_id: prueba.id,
          respuestas: prueba.preguntas.map(pregunta => ({ pregunta_id: pregunta.id, valor: respuestas.get(pregunta.id) })),
        };
        const resultado = await conCargaNormal(() => apiRequest(base, { method: "POST", body: JSON.stringify(datos) }));
        guardado = true;
        if (!Number.isSafeInteger(resultado?.id) || resultado.id < 1) {
          notify("La API confirmó el guardado, pero devolvió una respuesta inválida. Verifique la lista de test.", "warning");
        } else {
          notify("Test guardado correctamente.", "success");
        }
        bloquear(false);
        await popup.hide();
      } catch (error) {
        notifications.report(error);
      } finally {
        if (!cerrado) bloquear(false);
      }
    }

    const popup = host.dxPopup({
      ...DEVEXTREME_CONFIG.gridPopup,
      title: prueba.nombre || "Realizar test",
      width: 850, maxWidth: "95vw", height: "85vh",
      wrapperAttr: { class: "grid-detail-popup solicitud-prueba-popup" },
      onHiding: event => { if (ocupada) event.cancel = true; },
      onHidden: event => { cerrado = true; event.component.dispose(); host.remove(); resolve(guardado); },
      toolbarItems: [
        { widget: "dxButton", toolbar: "bottom", location: "after", options: {
          ...DEVEXTREME_CONFIG.modalSecondaryButton, text: "Cerrar",
          onInitialized: event => { cerrar = event.component; },
          onClick: () => popup.hide(),
        } },
        { widget: "dxButton", toolbar: "bottom", location: "after", options: {
          ...DEVEXTREME_CONFIG.modalPrimaryButton, text: "Guardar",
          onInitialized: event => { guardar = event.component; },
          onClick: confirmar,
        } },
      ],
      contentTemplate: content => {
        const scroll = $("<div>").appendTo(content).dxScrollView({ height: "100%" }).dxScrollView("instance");
        const container = $("<div>", { class: "solicitud-prueba-contenido" }).appendTo(scroll.content());
        if (prueba.instrucciones) {
          $("<p>", { class: "solicitud-prueba-instrucciones" }).text(prueba.instrucciones).appendTo(container);
        }
        prueba.preguntas.forEach((pregunta, index) => {
          const grupo = $("<fieldset>", { class: "solicitud-prueba-pregunta" }).appendTo(container);
          $("<legend>").text(`${index + 1}. ${pregunta.pregunta}`).appendTo(grupo);
          grupos.push($("<div>").appendTo(grupo).dxRadioGroup({
            items: pregunta.opciones, valueExpr: "valor", displayExpr: "respuesta", layout: "vertical",
            onValueChanged: event => {
              if (event.value !== null && event.value !== undefined) respuestas.set(pregunta.id, event.value);
            },
          }).dxRadioGroup("instance"));
        });
      },
    }).dxPopup("instance");
    popup.show().catch(error => { popup.dispose(); host.remove(); reject(error); });
  });
}

export async function abrirAdicionarTest(solicitudId, profesional = false, correoSolicitante = null, expediente = false) {
  const resource = expediente
    ? profesional ? "/admin/profesional/expedientes" : "/admin/expedientes"
    : profesional ? "/admin/profesional/solicitudes" : "/admin/solicitudes-asesoria";
  const base = `${resource}/${solicitudId}/test`;
  const opciones = validarOpciones(await conCargaNormal(() => apiRequest(`${base}/opciones`)));
  return new Promise((resolve, reject) => {
    const host = $("<div>").appendTo("body");
    let cerrado = false;
    let ocupada = false;
    let guardado = false;
    let selector;
    let realizar;
    let correo;
    let formularioCorreo;
    let confirmarCorreo;
    let panelCorreo;

    function actualizar() {
      const opcion = opciones.find(item => item.id === selector.option("value"));
      selector.option("disabled", ocupada || !opciones.length);
      realizar.option("disabled", ocupada || !opcion || opcion.aplicada);
      correo.option("disabled", ocupada || !opcion || opcion.aplicada);
      if (formularioCorreo) formularioCorreo.option("disabled", ocupada);
      if (confirmarCorreo) confirmarCorreo.option("disabled", ocupada || !opcion || opcion.aplicada);
    }

    async function enviarCorreo() {
      const opcion = opciones.find(item => item.id === selector.option("value"));
      if (!opcion || opcion.aplicada || ocupada) return;
      const editor = formularioCorreo.getEditor("correo");
      const destinatario = String(editor.option("value") || "").trim();
      editor.option("value", destinatario);
      const validacion = DevExpress.validationEngine.validate(destinatario, [
        { type: "required", message: "Ingrese el correo del solicitante." },
        { type: "email", message: "Ingrese un correo electrónico válido." },
      ]);
      if (!validacion.isValid) {
        notifications.error(validacion.brokenRule.message);
        editor.focus();
        return;
      }
      ocupada = true;
      actualizar();
      try {
        await conCargaNormal(() => apiRequest(`${base}/enviar-correo`, {
          method: "POST", body: JSON.stringify({ prueba_id: opcion.id, correo: destinatario }),
        }));
        guardado = true;
        notify("Test pendiente creado y correo enviado.", "success");
        ocupada = false;
        await popup.hide();
      } catch (error) {
        notifications.report(error);
      } finally {
        ocupada = false;
        if (!cerrado) actualizar();
      }
    }

    async function iniciar() {
      const opcion = opciones.find(item => item.id === selector.option("value"));
      if (!opcion || opcion.aplicada || ocupada) return;
      ocupada = true;
      actualizar();
      try {
        const prueba = validarPrueba(await conCargaNormal(() => apiRequest(`${base}/opciones/${opcion.id}`)), opcion.id);
        if (prueba.instrucciones !== null && typeof prueba.instrucciones !== "string") {
          throw new Error("Las instrucciones del test no son válidas.");
        }
        guardado = await realizarTest(base, prueba);
        if (guardado) {
          ocupada = false;
          await popup.hide();
        }
      } catch (error) {
        notifications.report(error);
      } finally {
        ocupada = false;
        if (!cerrado) actualizar();
      }
    }

    const popup = host.dxPopup({
      ...DEVEXTREME_CONFIG.gridPopup,
      title: `Adicionar test ${expediente ? "al expediente" : "a la solicitud"} #${solicitudId}`,
      width: 650, maxWidth: "95vw", height: "auto",
      wrapperAttr: { class: "grid-detail-popup" },
      onHiding: event => { if (ocupada) event.cancel = true; },
      onHidden: event => { cerrado = true; event.component.dispose(); host.remove(); resolve(guardado); },
      toolbarItems: [{ widget: "dxButton", toolbar: "bottom", location: "after",
        options: { ...DEVEXTREME_CONFIG.modalSecondaryButton, text: "Cerrar", onClick: () => popup.hide() } }],
      contentTemplate: content => {
        const container = $("<div>", { class: "solicitud-resultados-contenido" }).appendTo(content);
        selector = $("<div>").appendTo(container).dxSelectBox({
          ...DEVEXTREME_CONFIG.textBox, label: "Test", dataSource: opciones, valueExpr: "id",
          displayExpr: item => item ? item.nombre || "Sin nombre" : "",
          placeholder: opciones.length ? "Seleccione un test" : "No hay test activos disponibles",
          searchEnabled: true, disabled: !opciones.length,
          onValueChanged: () => { if (selector && realizar && correo) actualizar(); },
        }).dxSelectBox("instance");
        const acciones = $("<div>", { class: "documentos-acciones solicitud-test-opciones-acciones" }).appendTo(container);
        realizar = $("<div>").appendTo(acciones).dxButton({
          ...DEVEXTREME_CONFIG.modalPrimaryButton, text: "Realizar", disabled: true, onClick: iniciar,
        }).dxButton("instance");
        correo = $("<div>").appendTo(acciones).dxButton({
          ...DEVEXTREME_CONFIG.modalSecondaryButton, text: "Enviar por correo", disabled: true,
          onClick: () => { panelCorreo.show(); formularioCorreo.getEditor("correo").focus(); },
        }).dxButton("instance");
        panelCorreo = $("<div>", { class: "solicitud-test-correo" }).appendTo(container).hide();
        formularioCorreo = $("<div>").appendTo(panelCorreo).dxForm({
          formData: { correo: correoSolicitante || "" },
          items: [{
            dataField: "correo", label: { visible: false, text: "Correo del solicitante *" }, editorType: "dxTextBox",
            editorOptions: { ...DEVEXTREME_CONFIG.textBox, mode: "email", maxLength: 160, inputAttr: { "aria-required": "true" } },
          }],
        }).dxForm("instance");
        confirmarCorreo = $("<div>").appendTo(panelCorreo).dxButton({
          ...DEVEXTREME_CONFIG.modalPrimaryButton, text: "Confirmar", onClick: enviarCorreo,
        }).dxButton("instance");
      },
    }).dxPopup("instance");
    popup.show().catch(error => { popup.dispose(); host.remove(); reject(error); });
  });
}
