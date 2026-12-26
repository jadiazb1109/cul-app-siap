import { DEVEXTREME_CONFIG, finalizarCargaInicial, iniciarCargaInicial, notify, tintModalBackground } from "./devextreme-config.js";
import { apiRequest } from "./api.js";
import { getAuth, setAuth } from "./session.js";

const themes = window.SIAP_THEMES;

let popup;
let selector;

export function saveLoginTheme(themeId) {
  localStorage.setItem("siap_login_theme", themeId);
}

function rememberLoginTheme(themeId) {
  try {
    saveLoginTheme(themeId);
  } catch (error) {
    console.warn("No fue posible guardar el estilo del inicio de sesión.", error);
  }
}

async function applyTheme(theme) {
  await new Promise(resolve => {
    DevExpress.ui.themes.ready(resolve);
    DevExpress.ui.themes.current(theme.theme);
  });
  if (DevExpress.viz) DevExpress.viz.refreshTheme();
}

export async function applySessionTheme() {
  let auth = getAuth();
  if (!auth) return false;
  if (!Object.prototype.hasOwnProperty.call(auth, "tema_dx")) {
    const result = await apiRequest("/admin/usuarios/me/tema");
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

export function initThemes({ publico = false, onCambiarFamilia } = {}) {
  const auth = getAuth();
  const saved = publico
    ? themes.find(theme => theme.theme === DevExpress.ui.themes.current())?.id
    : auth && auth.tema_dx !== null ? auth.tema_dx : "softblue";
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
          searchEnabled: false,
          inputAttr: { readonly: true },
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
            if (publico) {
              event.component.option("disabled", true);
              iniciarCargaInicial();
              let recargando = false;
              try {
                if (theme.theme === DevExpress.ui.themes.current()) {
                  saveLoginTheme(theme.id);
                  popup.hide();
                  return;
                }
                const response = await fetch(theme.href, { cache: "force-cache" });
                if (!response.ok) throw new Error("No fue posible cargar el estilo seleccionado.");
                if (theme.theme.split(".")[0] !== DevExpress.ui.themes.current().split(".")[0]) {
                  if (typeof onCambiarFamilia !== "function") {
                    throw new Error("No se puede conservar el formulario para cambiar de estilo.");
                  }
                  onCambiarFamilia(theme);
                  recargando = true;
                  return;
                }
                await applyTheme(theme);
                saveLoginTheme(theme.id);
                popup.hide();
              } catch (error) {
                notify("No fue posible guardar o aplicar el estilo: " + error.message, "error");
              } finally {
                if (!recargando) {
                  finalizarCargaInicial();
                  event.component.option("disabled", false);
                }
              }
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
            iniciarCargaInicial();
            let saved = false;
            let recargando = false;
            try {
              const response = await fetch(theme.href, { cache: "force-cache" });
              if (!response.ok) throw new Error("No fue posible cargar el estilo seleccionado.");
              if (getAuth()?.access_token !== currentAuth.access_token) {
                throw new Error("La sesión cambió durante la operación.");
              }
              const result = await apiRequest("/admin/usuarios/me/tema", {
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
                recargando = true;
                return;
              }
              await applyTheme(theme);
              popup.hide();
            } catch (error) {
              notify((saved ? "El estilo se guardó, pero no fue posible aplicarlo: " : "No fue posible guardar el estilo: ") + error.message, "error");
            } finally {
              if (!recargando) {
                finalizarCargaInicial();
                event.component.option("disabled", false);
              }
            }
          },
        },
      }],
    }).dxPopup("instance");
  }
  popup.show();
  selector.option("value", themes.some(theme => theme.id === saved) ? saved : "softblue");
}
