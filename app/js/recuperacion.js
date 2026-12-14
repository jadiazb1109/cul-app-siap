import { apiRequest } from "./api.js";
import { validarClaveNueva } from "./cambiar-clave.js";
import { DEVEXTREME_CONFIG, notify, passwordToggleButton, withButtonLoading } from "./devextreme-config.js";

export function initRecuperacion() {
  let correoSolicitado = "";
  let solicitando = false;
  let confirmando = false;
  const correo = $("#recovery-email").dxTextBox({
    ...DEVEXTREME_CONFIG.textBox,
    label: "Correo electrónico",
    mode: "email",
    maxLength: 150,
    inputAttr: { autocomplete: "email" },
    onEnterKey: event => { event.event.preventDefault(); $("#recovery-request-form").trigger("submit"); },
  }).dxTextBox("instance");
  const codigo = $("#recovery-code").dxTextBox({
    ...DEVEXTREME_CONFIG.textBox,
    label: "Código de seguridad",
    maxLength: 6,
    inputAttr: { inputmode: "numeric", autocomplete: "one-time-code" },
    onEnterKey: event => { event.event.preventDefault(); $("#recovery-confirm-form").trigger("submit"); },
  }).dxTextBox("instance");
  let clave;
  let confirmacion;
  const opcionesClave = label => ({
    ...DEVEXTREME_CONFIG.textBox,
    label,
    mode: "password",
    inputAttr: { autocomplete: "new-password" },
    onEnterKey: event => { event.event.preventDefault(); $("#recovery-confirm-form").trigger("submit"); },
  });
  clave = $("#recovery-password").dxTextBox({
    ...opcionesClave("Contraseña nueva"),
    buttons: [passwordToggleButton(() => clave)],
  }).dxTextBox("instance");
  confirmacion = $("#recovery-confirm-password").dxTextBox({
    ...opcionesClave("Confirmar contraseña"),
    buttons: [passwordToggleButton(() => confirmacion)],
  }).dxTextBox("instance");
  const solicitar = $("#recovery-request-button").dxButton({
    ...DEVEXTREME_CONFIG.button,
    type: "default", text: "Enviar código", width: "100%", height: 46,
    onClick: () => $("#recovery-request-form").trigger("submit"),
  }).dxButton("instance");
  const confirmar = $("#recovery-confirm-button").dxButton({
    ...DEVEXTREME_CONFIG.button,
    type: "default", text: "Restablecer contraseña", width: "100%", height: 46,
    onClick: () => $("#recovery-confirm-form").trigger("submit"),
  }).dxButton("instance");

  $("#recovery-request-form").on("submit", async event => {
    event.preventDefault();
    if (solicitando) return;
    const valor = String(correo.option("value") || "").trim();
    correo.option("value", valor);
    const input = correo.element().find("input")[0];
    if (!valor || !input.checkValidity()) {
      notify("Ingrese un correo electrónico válido.", "warning");
      return;
    }
    solicitando = true;
    correo.option("disabled", true);
    solicitar.option({ disabled: true, text: "Enviando..." });
    try {
      await withButtonLoading(solicitar, () => apiRequest("/general/auth/recuperacion", {
        method: "POST", body: JSON.stringify({ correo: valor }),
      }));
      correoSolicitado = valor;
      $("#recovery-request-form").addClass("hidden");
      $("#recovery-confirm-form").removeClass("hidden");
      codigo.focus();
    } catch (error) {
      notify(error.message, "error");
    } finally {
      solicitando = false;
      correo.option("disabled", false);
      solicitar.option({ disabled: false, text: "Enviar código" });
    }
  });

  $("#recovery-confirm-form").on("submit", async event => {
    event.preventDefault();
    if (confirmando) return;
    const valorCodigo = String(codigo.option("value") || "");
    const nueva = String(clave.option("value") || "");
    const repetida = String(confirmacion.option("value") || "");
    const error = !/^[0-9]{6}$/.test(valorCodigo) ? "Ingrese el código de seguridad de 6 dígitos."
      : !nueva || !repetida ? "Complete los campos de contraseña."
        : validarClaveNueva(nueva) || (nueva !== repetida ? "Las contraseñas nuevas no coinciden." : null);
    if (error) {
      notify(error, "error");
      return;
    }
    confirmando = true;
    [codigo, clave, confirmacion].forEach(field => field.option("disabled", true));
    $("#recovery-other-email").prop("disabled", true);
    confirmar.option({ disabled: true, text: "Guardando..." });
    try {
      await withButtonLoading(confirmar, () => apiRequest("/general/auth/recuperacion/confirmar", {
        method: "POST", body: JSON.stringify({ correo: correoSolicitado, codigo_seguridad: valorCodigo, clave_nueva: nueva }),
      }));
      [codigo, clave, confirmacion].forEach(field => field.reset());
      $("#recovery-confirm-form").addClass("hidden");
      $("#recovery-success").removeClass("hidden");
    } catch (error) {
      notify(error.message, "error");
    } finally {
      confirmando = false;
      [codigo, clave, confirmacion].forEach(field => field.option("disabled", false));
      $("#recovery-other-email").prop("disabled", false);
      confirmar.option({ disabled: false, text: "Restablecer contraseña" });
    }
  });

  $("#recovery-other-email").on("click", () => {
    [codigo, clave, confirmacion].forEach(field => field.reset());
    $("#recovery-confirm-form").addClass("hidden");
    $("#recovery-request-form").removeClass("hidden");
    correo.focus();
  });
}

export function showRecuperacion() {
  document.getElementById("recovery-environment").append(document.querySelector(".environment-banner"));
  $("#app-view").addClass("hidden");
  $("#login-view").addClass("hidden");
  $("#recovery-view").removeClass("hidden");
  if (!/^\/siap\/recuperar-clave\/?$/.test(window.location.pathname)) {
    window.history.replaceState({ page: "recuperar-clave" }, "", "/siap/recuperar-clave");
  }
}
