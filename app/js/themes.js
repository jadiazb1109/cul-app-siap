import { DEVEXTREME_CONFIG, notify, tintModalBackground } from "./devextreme-config.js";
import { apiRequest } from "./api.js";
import { getAuth, setAuth } from "./session.js";

const themes = window.SIAP_THEMES;

let popup;
let selector;

function rememberLoginTheme(themeId) {
  try {
    localStorage.setItem("siap_login_theme", themeId);
  } catch (error) {
    console.warn("No fue posible guardar el estilo del inicio de sesión.", error);
  }
}

export async function applySessionTheme() {
  let auth = getAuth();
  if (!auth) return false;
  if (!Object.prototype.hasOwnProperty.call(auth, "tema_dx")) {
    const result = await apiRequest("/general/auth/tema");
    const currentAuth = getAuth();
    if (!currentAuth || currentAuth.access_token !== auth.access_token) return false;
    auth = { ...currentAuth, tema_dx: result.tema_dx };
    setAuth(auth);
  }
  const theme = themes.find(item => item.id === (auth.tema_dx === null ? "softblue" : auth.tema_dx));
  if (!theme) {
    notify("El estilo guardado no está disponible. Seleccione otro en Estilos.", "warning");
    return false;
  }
  rememberLoginTheme(theme.id);
  if (theme.theme !== DevExpress.ui.themes.current()) {
    window.location.reload();
    return true;
  }
  return false;
}

export function initThemes() {
  const auth = getAuth();
  const saved = auth && auth.tema_dx !== null ? auth.tema_dx : "softblue";
  if (!popup) {
    const element = $("<div>").appendTo("body");
    popup = element.dxPopup({
      title: "Estilos",
      width: 420,
      maxWidth: "95vw",
      height: "auto",
      showCloseButton: true,
      dragEnabled: false,
      hideOnOutsideClick: true,
      wrapperAttr: { class: "estilos-popup" },
      onContentReady: tintModalBackground,
      contentTemplate: function (content) {
        const container = $("<div>", { id: "estilos-popup-content" }).appendTo(content);
        selector = $("<div>").appendTo(container).dxSelectBox({
          ...DEVEXTREME_CONFIG.textBox,
          label: "Estilo",
          items: themes,
          valueExpr: "id",
          displayExpr: "name",
          width: "100%",
        }).dxSelectBox("instance");
      },
      toolbarItems: [{
        widget: "dxButton",
        toolbar: "bottom",
        location: "after",
        options: { ...DEVEXTREME_CONFIG.modalSecondaryButton, text: "Cancelar", onClick: () => popup.hide() },
      }, {
        widget: "dxButton",
        toolbar: "bottom",
        location: "after",
        options: {
          text: "Aplicar",
          ...DEVEXTREME_CONFIG.modalPrimaryButton,
          onClick: async function (event) {
            const theme = themes.find(item => item.id === selector.option("value"));
            if (!theme) {
              notify("Seleccione un estilo.", "warning");
              return;
            }
            const currentAuth = getAuth();
            if (!currentAuth) {
              notify("Debe iniciar sesión para guardar el estilo.", "error");
              return;
            }
            if (theme.theme === DevExpress.ui.themes.current() && currentAuth.tema_dx === theme.id) {
              rememberLoginTheme(theme.id);
              popup.hide();
              return;
            }
            event.component.option("disabled", true);
            let saved = false;
            try {
              const response = await fetch(theme.href, { cache: "force-cache" });
              if (!response.ok) throw new Error("No fue posible cargar el estilo seleccionado.");
              if (getAuth()?.access_token !== currentAuth.access_token) {
                throw new Error("La sesión cambió durante la operación.");
              }
              const result = await apiRequest("/general/auth/tema", {
                method: "PATCH",
                body: JSON.stringify({ tema_dx: theme.id }),
              });
              saved = true;
              const activeAuth = getAuth();
              if (!activeAuth || activeAuth.access_token !== currentAuth.access_token) {
                throw new Error("La sesión cambió durante la operación.");
              }
              setAuth({ ...activeAuth, tema_dx: result.tema_dx });
              rememberLoginTheme(theme.id);
              const currentFamily = DevExpress.ui.themes.current().split(".")[0];
              if (theme.theme.split(".")[0] !== currentFamily) {
                window.location.reload();
                return;
              }
              DevExpress.ui.themes.current(theme.theme);
              if (DevExpress.viz) DevExpress.viz.refreshTheme();
              popup.hide();
            } catch (error) {
              notify((saved ? "El estilo se guardó, pero no fue posible aplicarlo: " : "No fue posible guardar el estilo: ") + error.message, "error");
            } finally {
              event.component.option("disabled", false);
            }
          },
        },
      }],
    }).dxPopup("instance");
  }
  popup.show();
  selector.option("value", themes.some(theme => theme.id === saved) ? saved : "softblue");
}
