import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG, conCargaNormal, notify } from "./devextreme-config.js";
import { initAccesibilidadSolicitud, restaurarSolicitud } from "./solicitud-accesibilidad.js";
import { initCatalogosSolicitud } from "./solicitud-catalogos.js";
import { esSolicitudVoluntaria, initValidacionesSolicitud, limpiarValidacionesSolicitud, validarSolicitud } from "./solicitud-validaciones.js";
import { abrirPruebaSolicitud } from "./solicitud-prueba.js";

const PRUEBA_SOLICITUD_VOLUNTARIA_ID = 1;

const campos = [
  ["#solicitud-tipo", "dxSelectBox"],
  ["#solicitud-tipo-remision", "dxSelectBox"],
  ["#solicitud-remite-nombre", "dxTextBox"],
  ["#solicitud-remite-cargo", "dxTextBox"],
  ["#solicitud-remite-telefono", "dxTextBox"],
  ["#solicitud-remite-correo", "dxTextBox"],
  ["#solicitud-poblacion", "dxSelectBox"],
  ["#solicitud-departamento", "dxSelectBox"],
  ["#solicitud-programa", "dxSelectBox"],
  ["#solicitud-nombre", "dxTextBox"],
  ["#solicitud-tipo-identificacion", "dxSelectBox"],
  ["#solicitud-identificacion", "dxTextBox"],
  ["#solicitud-telefono", "dxTextBox"],
  ["#solicitud-correo", "dxTextBox"],
  ["#solicitud-observaciones", "dxTextArea"],
  ["#solicitud-datos", "dxCheckBox"],
  ["#solicitud-consentimiento", "dxCheckBox"],
];

function valor(selector, widget) {
  const value = $(selector)[widget]("instance").option("value");
  return typeof value === "string" ? value.trim() || null : value ?? null;
}

function datosSolicitud() {
  const remision = !$("#solicitud-tipo-remision").hasClass("hidden");
  const departamento = !$("#solicitud-departamento").hasClass("hidden");
  const programa = !$("#solicitud-programa").hasClass("hidden");
  const consentimiento = !$("#solicitud-consentimiento-contenedor").hasClass("hidden");
  return {
    tipo_solicitud_id: valor("#solicitud-tipo", "dxSelectBox"),
    tipo_remision_id: remision ? valor("#solicitud-tipo-remision", "dxSelectBox") : null,
    remitente_nombre: remision ? valor("#solicitud-remite-nombre", "dxTextBox") : null,
    remitente_cargo: remision ? valor("#solicitud-remite-cargo", "dxTextBox") : null,
    remitente_telefono: remision ? valor("#solicitud-remite-telefono", "dxTextBox") : null,
    remitente_correo: remision ? valor("#solicitud-remite-correo", "dxTextBox") : null,
    poblacion_id: valor("#solicitud-poblacion", "dxSelectBox"),
    departamento_id: departamento ? valor("#solicitud-departamento", "dxSelectBox") : null,
    programa_id: programa ? valor("#solicitud-programa", "dxSelectBox") : null,
    nombre_completo: valor("#solicitud-nombre", "dxTextBox"),
    tipo_identificacion_id: valor("#solicitud-tipo-identificacion", "dxSelectBox"),
    numero_identificacion: valor("#solicitud-identificacion", "dxTextBox"),
    telefono: valor("#solicitud-telefono", "dxTextBox"),
    correo: valor("#solicitud-correo", "dxTextBox"),
    observaciones: valor("#solicitud-observaciones", "dxTextArea"),
    acepta_tratamiento_datos: valor("#solicitud-datos", "dxCheckBox") === true,
    acepta_consentimiento: consentimiento && valor("#solicitud-consentimiento", "dxCheckBox") === true,
  };
}

export async function initSolicitudAsesoria() {
  const estadoPrueba = { respuestas: new Map(), seccion: null };
  $("#solicitud-iniciar-sesion").dxButton({
    ...DEVEXTREME_CONFIG.button,
    text: "Inicio de sesión",
    type: "default",
    onClick: () => { window.location.href = "/siap/login"; },
  });

  [
    ["#solicitud-remite-nombre", "Remite nombre *", "text", 150],
    ["#solicitud-remite-cargo", "Remite cargo *", "text", 150],
    ["#solicitud-remite-telefono", "Remite teléfono *", "tel", 30],
    ["#solicitud-remite-correo", "Remite correo *", "email", 160],
    ["#solicitud-nombre", "Nombre completo *", "text", 180],
    ["#solicitud-identificacion", "Número de identificación", "text", 40],
    ["#solicitud-telefono", "Teléfono", "tel", 30],
    ["#solicitud-correo", "Correo electrónico", "email", 160],
  ].forEach(([selector, label, mode, maxLength]) => {
    $(selector).dxTextBox({ ...DEVEXTREME_CONFIG.textBox, label, mode, maxLength });
  });

  $("#solicitud-observaciones").dxTextArea({
    ...DEVEXTREME_CONFIG.textBox,
    label: "Observaciones *",
    height: 110,
  });
  $("#solicitud-datos").dxCheckBox({ text: "Acepto el tratamiento de datos *" });
  $("#solicitud-consentimiento").dxCheckBox({ text: "Acepto el acuerdo de consentimiento *" });
  $("#solicitud-enviar").dxButton({
    ...DEVEXTREME_CONFIG.button,
    text: "Enviar solicitud",
    type: "default",
    disabled: true,
    onClick: () => $("#solicitud-asesoria-form").trigger("submit"),
  });
  let enviando = false;
  $("#solicitud-asesoria-form").on("submit", async event => {
    event.preventDefault();
    if (enviando || !validarSolicitud()) return;
    enviando = true;
    const form = document.getElementById("solicitud-asesoria-form");
    const toolbar = document.querySelector(".solicitud-accesibilidad");
    const button = $("#solicitud-enviar").dxButton("instance");
    const datos = datosSolicitud();
    form.inert = true;
    toolbar.inert = true;
    form.setAttribute("aria-busy", "true");
    button.option("disabled", true);
    async function enviar(respuestas) {
      let guardada = false;
      try {
        const confirmado = await DevExpress.ui.dialog.confirm(
          "¿Está seguro de enviar la solicitud?", "Confirmar envío",
        );
        if (!confirmado) return false;
        const cuerpo = respuestas ? { ...datos, prueba_respuestas: respuestas } : datos;
        const resultado = await conCargaNormal(() =>
          apiRequest("/general/solicitudes-asesoria", { method: "POST", body: JSON.stringify(cuerpo) }),
        );
        guardada = true;
        campos.forEach(([selector, widget]) => {
          $(selector)[widget]("instance").option("value", widget === "dxCheckBox" ? false : null);
        });
        limpiarValidacionesSolicitud();
        if (resultado.correo_enviado === true) {
          notify("Solicitud #" + resultado.id + " enviada correctamente. Se envió el correo de confirmación.", "success");
        } else if (resultado.correo_desactivado === true) {
          notify("Solicitud #" + resultado.id + " registrada. La notificación de confirmación está desactivada.", "warning", 20000);
        } else {
          notify("Solicitud #" + resultado.id + " registrada, pero no fue posible enviar el correo de confirmación. No vuelva a enviarla; contacte a Bienestar Universitario.", "warning", 20000);
        }
        return true;
      } catch (error) {
        notify(guardada
          ? "La solicitud se guardó, pero no fue posible limpiar el formulario: " + error.message
          : "No fue posible confirmar el envío. Verifique antes de volver a enviarlo: " + error.message, "error");
        return guardada;
      }
    }
    try {
      if (esSolicitudVoluntaria()) await abrirPruebaSolicitud(enviar, estadoPrueba, PRUEBA_SOLICITUD_VOLUNTARIA_ID);
      else await enviar();
    } catch (error) {
      notify("No fue posible abrir la prueba: " + error.message, "error");
    } finally {
      enviando = false;
      form.inert = false;
      toolbar.inert = false;
      form.removeAttribute("aria-busy");
      button.option("disabled", false);
    }
  });
  initAccesibilidadSolicitud();
  const form = document.getElementById("solicitud-asesoria-form");
  const toolbar = document.querySelector(".solicitud-accesibilidad");
  form.inert = true;
  toolbar.inert = true;
  form.setAttribute("aria-busy", "true");
  try {
    const catalogosCargados = await initCatalogosSolicitud();
    initValidacionesSolicitud();
    $("#solicitud-tipo").dxSelectBox("instance").on("valueChanged", event => {
      if (event.previousValue !== event.value) {
        estadoPrueba.respuestas.clear();
        estadoPrueba.seccion = null;
      }
    });
    restaurarSolicitud({ conservarBorrador: !catalogosCargados });
    $("#solicitud-enviar").dxButton("instance").option("disabled", !catalogosCargados);
  } finally {
    form.inert = false;
    toolbar.inert = false;
    form.removeAttribute("aria-busy");
  }
}
