import { apiRequest } from "./api.js";
import { logout } from "./auth.js";
import { DEVEXTREME_CONFIG, notify, passwordToggleButton, withButtonLoading } from "./devextreme-config.js";
import { getAuth } from "./session.js";

let popup;

export function validarClaveNueva(clave) {
  if (Array.from(clave).length < 8
      || !/\p{Lu}/u.test(clave) || !/\p{Ll}/u.test(clave) || !/\p{N}/u.test(clave)) {
    return "La contraseña nueva debe tener al menos 8 caracteres, con mayúscula, minúscula y número.";
  }
  if (new TextEncoder().encode(clave).length > 72) {
    return "La contraseña nueva no puede superar 72 bytes UTF-8.";
  }
  return null;
}

export function showCambiarClave() {
  if (popup) return;

  const fields = {};
  let saving = false;
  let cancelButton;
  const element = $("<div>").appendTo("body");
  popup = element.dxPopup({
    ...DEVEXTREME_CONFIG.gridPopup,
    title: "Cambiar contraseña",
    width: 520,
    maxWidth: "95vw",
    height: "auto",
    dragEnabled: false,
    wrapperAttr: { class: "grid-detail-popup" },
    onHiding: event => { event.cancel = saving; },
    onHidden: event => {
      event.component.dispose();
      element.remove();
      popup = null;
    },
    contentTemplate: function (content) {
      [
        ["actual", "Contraseña actual", "current-password"],
        ["nueva", "Contraseña nueva", "new-password"],
        ["confirmacion", "Confirmar contraseña", "new-password"],
      ].forEach(([key, label, autocomplete]) => {
        fields[key] = $("<div>").css("margin-bottom", "16px").appendTo(content).dxTextBox({
          ...DEVEXTREME_CONFIG.textBox,
          label,
          mode: "password",
          inputAttr: { autocomplete },
          buttons: [passwordToggleButton(() => fields[key])],
        }).dxTextBox("instance");
      });
      const help = $("<div>").css("padding-top", "12px").appendTo(content);
      $("<small>").text("Para la contraseña use al menos 8 caracteres, con mayúscula, minúscula y número.").appendTo($("<p>").css("margin", "0").appendTo(help));
      $("<small>").text("Al guardar se cerrarán todas sus sesiones.").appendTo($("<p>").css("margin", "4px 0 0").appendTo(help));
    },
    toolbarItems: [
      {
        widget: "dxButton", toolbar: "bottom", location: "after",
        options: {
          ...DEVEXTREME_CONFIG.modalSecondaryButton,
          text: "Cancelar",
          onInitialized: event => { cancelButton = event.component; },
          onClick: () => popup.hide(),
        },
      },
      {
        widget: "dxButton", toolbar: "bottom", location: "after",
        options: {
          ...DEVEXTREME_CONFIG.modalPrimaryButton,
          text: "Guardar",
          onClick: async function (event) {
            if (saving) return;
            const actual = fields.actual.option("value") || "";
            const nueva = fields.nueva.option("value") || "";
            const confirmacion = fields.confirmacion.option("value") || "";
            const errorClave = validarClaveNueva(nueva);
            let error;
            if (!actual || !nueva || !confirmacion) error = "Complete todos los campos.";
            else if (errorClave) error = errorClave;
            else if (nueva !== confirmacion) error = "Las contraseñas nuevas no coinciden.";
            else if (actual === nueva) error = "La contraseña nueva debe ser diferente a la actual.";
            if (error) {
              notify(error, "error");
              return;
            }

            const auth = getAuth();
            if (!auth) {
              await popup.hide();
              logout();
              notify("La sesión expiró. Inicie sesión nuevamente.", "error");
              return;
            }
            saving = true;
            Object.values(fields).forEach(field => field.option("disabled", true));
            cancelButton.option("disabled", true);
            event.component.option("disabled", true);
            event.component.option("text", "Guardando...");
            try {
              await withButtonLoading(event.component, () => apiRequest("/admin/usuarios/me/clave", {
                method: "PATCH",
                body: JSON.stringify({ clave_actual: actual, clave_nueva: nueva }),
              }));
              saving = false;
              await popup.hide();
              const currentAuth = getAuth();
              if (!currentAuth || currentAuth.access_token === auth.access_token) logout();
              notify("Contraseña actualizada. Se cerraron todas las sesiones.", "success");
            } catch (cause) {
              saving = false;
              if (!getAuth()) await popup.hide();
              else {
                Object.values(fields).forEach(field => field.option("disabled", false));
                cancelButton.option("disabled", false);
                event.component.option("disabled", false);
                event.component.option("text", "Guardar");
              }
              notify(cause.message, "error");
            }
          },
        },
      },
    ],
  }).dxPopup("instance");
  popup.show();
}
