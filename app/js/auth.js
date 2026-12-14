import { apiRequest } from "./api.js";
import { clearAuth, setAuth } from "./session.js";
import { DEVEXTREME_CONFIG, notify, passwordToggleButton } from "./devextreme-config.js";

let usuarioTextBox;
let claveTextBox;
let loginButton;

function submitOnEnter(event) {
  event.event.preventDefault();
  loginButton.element().trigger("dxclick");
}

export function initLogin(onAuthenticated) {
  usuarioTextBox = $("#usuario").dxTextBox({
    ...DEVEXTREME_CONFIG.textBox,
    label: "Usuario *",
    placeholder: "",
    height: 44,
    inputAttr: { "aria-required": "true" },
    onEnterKey: submitOnEnter,
    onValueChanged: event => {
      if (String(event.value || "").trim()) event.component.option("isValid", true);
    },
  }).dxTextBox("instance");

  claveTextBox = $("#clave").dxTextBox({
    ...DEVEXTREME_CONFIG.textBox,
    mode: "password",
    label: "Contraseña *",
    placeholder: "",
    height: 44,
    inputAttr: { "aria-required": "true" },
    onEnterKey: submitOnEnter,
    onValueChanged: event => {
      if (event.value) event.component.option("isValid", true);
    },
    buttons: [passwordToggleButton(() => claveTextBox)],
  }).dxTextBox("instance");

  loginButton = $("#login-button").dxButton({
    ...DEVEXTREME_CONFIG.button,
    text: "Ingresar",
    type: "default",
    width: "100%",
    height: 46,
    onClick: function () {
      $("#login-form").trigger("submit");
    },
  }).dxButton("instance");

  $("#login-form").off("submit").on("submit", async function (event) {
    event.preventDefault();
    const usuario = String(usuarioTextBox.option("value") || "").trim();
    const clave = claveTextBox.option("value");

    usuarioTextBox.option("isValid", Boolean(usuario));
    claveTextBox.option("isValid", Boolean(clave));
    if (!usuario || !clave) {
      notify("Ingrese usuario y contraseña.", "warning");
      (usuario ? claveTextBox : usuarioTextBox).focus();
      return;
    }

    loginButton.option({ disabled: true, text: "Ingresando..." });
    try {
      const auth = await apiRequest("/general/auth/login", {
        method: "POST",
        body: JSON.stringify({ usuario, clave }),
      });
      setAuth(auth);
      await onAuthenticated(auth);
    } catch (loginError) {
      notify(loginError.message, "error");
    } finally {
      loginButton.option({ disabled: false, text: "Ingresar" });
    }
  });
}

export function showLogin() {
  document.getElementById("login-environment").append(document.querySelector(".environment-banner"));
  $("#app-view").addClass("hidden");
  $("#recovery-view").addClass("hidden");
  $("#login-view").removeClass("hidden");
  $(".login-form-card").removeClass("hidden");
  if (!/^\/siap\/login\/?$/.test(window.location.pathname)) {
    window.history.replaceState({ page: "login" }, "", "/siap/login");
  }
  if (claveTextBox) claveTextBox.reset();
  if (usuarioTextBox) usuarioTextBox.option("isValid", true);
  if (claveTextBox) claveTextBox.option("isValid", true);
}

export function logout() {
  clearAuth();
  showLogin();
}

export function initLogout(onLogout) {
  let dialog;
  $("#logout-button").dxButton({
    text: "Cerrar sesión",
    icon: "runner",
    stylingMode: "text",
    width: "100%",
    onClick: function () {
      if (dialog) return;
      const element = $("<div>").appendTo("body");
      dialog = element.dxPopup({
        ...DEVEXTREME_CONFIG.gridPopup,
        title: "Cerrar sesión",
        width: 320,
        maxWidth: "95vw",
        height: "auto",
        dragEnabled: false,
        wrapperAttr: { class: "grid-detail-popup" },
        contentTemplate: content => $("<span>").text("¿Desea cerrar sesión?").appendTo(content),
        onHidden: event => {
          event.component.dispose();
          element.remove();
          dialog = null;
        },
        toolbarItems: [
          { widget: "dxButton", toolbar: "bottom", location: "after", options: { ...DEVEXTREME_CONFIG.modalSecondaryButton, text: "Cancelar", onClick: () => dialog.hide() } },
          {
            widget: "dxButton", toolbar: "bottom", location: "after",
            options: {
              ...DEVEXTREME_CONFIG.modalPrimaryButton,
              text: "Cerrar sesión",
              onClick: async function () {
                await dialog.hide();
                clearAuth();
                onLogout();
              },
            },
          },
        ],
      }).dxPopup("instance");
      dialog.show();
    },
  });
}
