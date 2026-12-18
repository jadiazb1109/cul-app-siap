import { createGridNotifications, notify } from "./devextreme-config.js";

const remisionFields = [
  ["#solicitud-tipo-remision", "dxSelectBox", "El tipo de remisión es obligatorio."],
  ["#solicitud-remite-nombre", "dxTextBox", "El nombre de quien remite es obligatorio."],
  ["#solicitud-remite-cargo", "dxTextBox", "El cargo de quien remite es obligatorio."],
  ["#solicitud-remite-telefono", "dxTextBox", "El teléfono de quien remite es obligatorio."],
  ["#solicitud-remite-correo", "dxTextBox", "El correo de quien remite es obligatorio."],
];
const departamento = ["#solicitud-departamento", "dxSelectBox", "El departamento es obligatorio."];
const programa = ["#solicitud-programa", "dxSelectBox", "El programa es obligatorio."];
const datosPersonales = [
  ["#solicitud-tipo-identificacion", "dxSelectBox", "El tipo de identificación es obligatorio.", "Tipo de identificación"],
  ["#solicitud-identificacion", "dxTextBox", "El número de identificación es obligatorio.", "Número de identificación"],
  ["#solicitud-telefono", "dxTextBox", "El teléfono es obligatorio.", "Teléfono"],
  ["#solicitud-correo", "dxTextBox", "El correo electrónico es obligatorio.", "Correo electrónico"],
];
const observaciones = ["#solicitud-observaciones", "dxTextArea", "Las observaciones son obligatorias."];
const consentimiento = ["#solicitud-consentimiento", "dxCheckBox", "Debe aceptar el acuerdo de consentimiento."];
const voluntariaFields = [consentimiento];
const fields = [
  ["#solicitud-tipo", "dxSelectBox", "El tipo de solicitud es obligatorio."],
  ...remisionFields,
  ["#solicitud-poblacion", "dxSelectBox", "La población es obligatoria."],
  departamento,
  programa,
  ["#solicitud-nombre", "dxTextBox", "El nombre completo es obligatorio."],
  ...datosPersonales,
  observaciones,
  ["#solicitud-datos", "dxCheckBox", "Debe aceptar el tratamiento de datos."],
  consentimiento,
];

const notifications = createGridNotifications();
const emailMessages = {
  "#solicitud-remite-correo": "Ingrese un correo válido de quien remite.",
  "#solicitud-correo": "Ingrese un correo electrónico válido.",
};
let esVoluntaria = false;
let esRemision = false;

export function esSolicitudVoluntaria() {
  return esVoluntaria;
}

function setInvalid(selector, widget, invalid) {
  const editor = $(selector)[widget]("instance");
  $(selector).toggleClass("solicitud-campo-invalido", invalid);
  editor.option("isValid", !invalid);
  if (widget === "dxCheckBox") {
    editor.element().attr("aria-invalid", String(invalid));
  } else {
    editor.option("inputAttr", { ...editor.option("inputAttr"), "aria-invalid": String(invalid) });
  }
}

function hasValue(editor, widget) {
  const value = editor.option("value");
  return widget === "dxCheckBox" ? value === true : Boolean(String(value ?? "").trim());
}

export function validarSolicitud() {
  let firstError;
  fields.forEach(field => {
    const [selector, widget, message] = field;
    const element = $(selector);
    const editor = element[widget]("instance");
    const obligatorio = !datosPersonales.includes(field) || esVoluntaria
      || (selector === "#solicitud-correo" && !esRemision);
    const visible = selector === "#solicitud-consentimiento"
      ? !$("#solicitud-consentimiento-contenedor").hasClass("hidden")
      : !element.hasClass("hidden");
    const filled = hasValue(editor, widget);
    let error = obligatorio && visible && !filled ? message : "";
    if (!error && visible && filled && emailMessages[selector]) {
      const input = editor.element().find("input")[0];
      if (!input) error = "No fue posible validar el correo electrónico.";
      else if (!input.checkValidity()) error = emailMessages[selector];
    }
    setInvalid(selector, widget, Boolean(error));
    if (error && !firstError) firstError = { editor, message: error };
  });

  if (firstError) {
    notifications.error(firstError.message);
    firstError.editor.focus();
    return false;
  }
  return true;
}

export function limpiarValidacionesSolicitud() {
  fields.forEach(([selector, widget]) => setInvalid(selector, widget, false));
  notifications.clear();
}

export function initValidacionesSolicitud() {
  const tipo = $("#solicitud-tipo").dxSelectBox("instance");
  const poblacion = $("#solicitud-poblacion").dxSelectBox("instance");

  fields.forEach(([selector, widget]) => {
    const editor = $(selector)[widget]("instance");
    if (widget === "dxCheckBox") {
      editor.element().attr("aria-required", "true");
    } else {
      editor.option("inputAttr", { ...editor.option("inputAttr"), "aria-required": "true" });
    }
    editor.on("valueChanged", () => {
      if (hasValue(editor, widget)) setInvalid(selector, widget, false);
    });
  });

  function setVisible([selector, widget], visible) {
    const container = selector === "#solicitud-consentimiento" ? "#solicitud-consentimiento-contenedor" : selector;
    $(container).toggleClass("hidden", !visible);
    if (!visible) setInvalid(selector, widget, false);
  }

  function actualizarTipo() {
    const descripcion = tipo.option("selectedItem")?.descripcion || "";
    const normalizada = descripcion.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase();
    esVoluntaria = normalizada === "VOLUNTARIA";
    esRemision = normalizada === "REMISION";
    $("#solicitud-remitente-titulo, #solicitud-remitido-titulo").toggleClass("hidden", !esRemision);
    remisionFields.forEach(field => setVisible(field, esRemision));
    voluntariaFields.forEach(field => setVisible(field, esVoluntaria));
    datosPersonales.forEach(([selector, widget, , label]) => {
      const editor = $(selector)[widget]("instance");
      const obligatorio = esVoluntaria || (selector === "#solicitud-correo" && !esRemision);
      editor.option({
        label: label + (obligatorio ? " *" : ""),
        inputAttr: { ...editor.option("inputAttr"), "aria-required": String(obligatorio) },
      });
      if (!obligatorio) setInvalid(selector, widget, false);
    });
  }

  function actualizarPoblacion() {
    const seleccion = poblacion.option("selectedItem");
    const categoria = seleccion?.categoria;
    setVisible(departamento, categoria === "DEPARTAMENTO");
    setVisible(programa, categoria === "PROGRAMA");
    if (seleccion && categoria !== "DEPARTAMENTO" && categoria !== "PROGRAMA") {
      notify("La población seleccionada tiene una categoría no válida.", "error");
    }
  }

  tipo.on("valueChanged", event => {
    if (event.previousValue !== event.value) {
      remisionFields.forEach(([selector, widget]) => {
        $(selector)[widget]("instance").option("value", null);
      });
    }
    actualizarTipo();
  });
  poblacion.on("valueChanged", actualizarPoblacion);
  actualizarTipo();
  actualizarPoblacion();
}
