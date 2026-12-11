import { initThemes, saveLoginTheme } from "./themes.js";
import { notify } from "./devextreme-config.js";

const STORAGE_KEY = "siap_solicitud_escala";
const CONTRAST_KEY = "siap_solicitud_contraste";
const DRAFT_KEY = "siap_solicitud_borrador";
const MIN = 70;
const MAX = 150;
const INITIAL = 100;
const STEP = 5;
const fields = [
  ["solicitud-tipo", "dxSelectBox"],
  ["solicitud-tipo-remision", "dxSelectBox"],
  ["solicitud-remite-nombre", "dxTextBox"],
  ["solicitud-remite-cargo", "dxTextBox"],
  ["solicitud-remite-telefono", "dxTextBox"],
  ["solicitud-remite-correo", "dxTextBox"],
  ["solicitud-poblacion", "dxSelectBox"],
  ["solicitud-departamento", "dxSelectBox"],
  ["solicitud-programa", "dxSelectBox"],
  ["solicitud-tipo-identificacion", "dxSelectBox"],
  ["solicitud-nombre", "dxTextBox"],
  ["solicitud-identificacion", "dxTextBox"],
  ["solicitud-telefono", "dxTextBox"],
  ["solicitud-correo", "dxTextBox"],
  ["solicitud-observaciones", "dxTextArea"],
  ["solicitud-datos", "dxCheckBox"],
  ["solicitud-consentimiento", "dxCheckBox"],
];

function cambiarFamilia(theme) {
  const valores = Object.fromEntries(fields.map(([id, widget]) => [id, $("#" + id)[widget]("instance").option("value")]));
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ tema: theme.id, valores }));
  } catch (error) {
    throw new Error("No fue posible conservar el formulario para cambiar de estilo.", { cause: error });
  }
  try {
    saveLoginTheme(theme.id);
  } catch (error) {
    sessionStorage.removeItem(DRAFT_KEY);
    throw new Error("No fue posible guardar el estilo del inicio de sesión.", { cause: error });
  }
  window.location.reload();
}

export function restaurarSolicitud({ conservarBorrador = false } = {}) {
  try {
    const stored = sessionStorage.getItem(DRAFT_KEY);
    if (!stored) return;
    const draft = JSON.parse(stored);
    if (!draft || !draft.valores || typeof draft.valores !== "object") {
      throw new Error("El borrador no tiene un formato válido.");
    }
    fields.forEach(([id, widget]) => {
      if (Object.hasOwn(draft.valores, id)) {
        $("#" + id)[widget]("instance").option("value", draft.valores[id]);
      }
    });
    if (conservarBorrador) {
      notify("No se pudieron cargar todos los catálogos; el borrador se conserva en esta pestaña.", "warning");
    } else {
      sessionStorage.removeItem(DRAFT_KEY);
    }
  } catch (error) {
    notify("No fue posible restaurar los datos del formulario: " + error.message, "error");
  }
}

export function initAccesibilidadSolicitud() {
  const view = document.getElementById("solicitud-asesoria-view");
  const reset = document.getElementById("solicitud-restablecer-tamano");
  const decrease = document.getElementById("solicitud-reducir-tamano");
  const increase = document.getElementById("solicitud-aumentar-tamano");
  const contrastButton = document.getElementById("solicitud-contraste");
  let scale = INITIAL;
  let contrast = false;

  try {
    const saved = Number(localStorage.getItem(STORAGE_KEY));
    if (Number.isInteger(saved) && saved >= MIN && saved <= MAX) scale = saved;
    contrast = localStorage.getItem(CONTRAST_KEY) === "alto";
  } catch (error) {
    console.warn("No fue posible leer la configuración de accesibilidad.", error);
  }

  function applyScale(value) {
    scale = Math.max(MIN, Math.min(MAX, value));
    view.style.setProperty("--solicitud-escala", String(scale / 100));
    reset.classList.toggle("hidden", scale === INITIAL && !contrast);
    decrease.disabled = scale === MIN;
    increase.disabled = scale === MAX;
  }

  function changeScale(value) {
    applyScale(value);
    try {
      if (scale === INITIAL) localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, String(scale));
    } catch (error) {
      console.warn("No fue posible guardar el tamaño seleccionado.", error);
    }
  }

  function applyContrast(value) {
    contrast = value;
    document.body.classList.toggle("solicitud-alto-contraste", contrast);
    contrastButton.setAttribute("aria-pressed", String(contrast));
    reset.classList.toggle("hidden", scale === INITIAL && !contrast);
  }

  function changeContrast(value) {
    applyContrast(value);
    try {
      if (contrast) localStorage.setItem(CONTRAST_KEY, "alto");
      else localStorage.removeItem(CONTRAST_KEY);
    } catch (error) {
      console.warn("No fue posible guardar la configuración de contraste.", error);
    }
  }

  decrease.addEventListener("click", () => changeScale(scale - STEP));
  increase.addEventListener("click", () => changeScale(scale + STEP));
  reset.addEventListener("click", () => {
    changeScale(INITIAL);
    changeContrast(false);
  });
  contrastButton.addEventListener("click", () => changeContrast(!contrast));
  document.getElementById("solicitud-estilos").addEventListener("click", () => initThemes({
    publico: true,
    onCambiarFamilia: cambiarFamilia,
  }));
  applyScale(scale);
  applyContrast(contrast);
}
