import { validarPrueba } from "./solicitud-prueba.js";

const token = window.location.hash.slice(1);
window.history.replaceState(null, "", window.location.pathname);
const estado = document.getElementById("estado");
const formulario = document.getElementById("formulario");
const guardar = document.getElementById("guardar");
let prueba;

function mostrarError(mensaje) {
  estado.textContent = mensaje;
  estado.classList.add("error");
}

async function solicitar(accion, cuerpo) {
  let respuesta;
  try {
    respuesta = await fetch(`/siap/api/general/solicitudes-asesoria/test-invitacion/${accion}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo), cache: "no-store", credentials: "omit",
    });
  } catch {
    throw new Error("No fue posible conectar con la API. Comprueba tu conexión e inténtalo nuevamente.");
  }
  if (!respuesta.ok) {
    const error = await respuesta.json().catch(() => null);
    throw new Error(typeof error?.message === "string" ? error.message : "No fue posible procesar el test.");
  }
  return respuesta.status === 204 ? null : respuesta.json();
}

async function cargar() {
  if (!/^[0-9a-f]{64}$/.test(token)) {
    throw new Error("El enlace no es válido. Abre nuevamente el enlace recibido por correo.");
  }
  const datos = await solicitar("consultar", { token });
  if (!Number.isSafeInteger(datos?.id) || datos.id < 1 ||
      (datos.instrucciones !== null && typeof datos.instrucciones !== "string")) {
    throw new Error("La respuesta del test no es válida.");
  }
  prueba = validarPrueba(datos, datos.id);
  document.getElementById("titulo").textContent = prueba.nombre || "Test pendiente";
  document.getElementById("instrucciones").textContent = prueba.instrucciones || "";
  const preguntas = document.getElementById("preguntas");
  prueba.preguntas.forEach((pregunta, index) => {
    const fieldset = document.createElement("fieldset");
    const legend = document.createElement("legend");
    legend.textContent = `${index + 1}. ${pregunta.pregunta}`;
    fieldset.append(legend);
    pregunta.opciones.forEach(opcion => {
      const label = document.createElement("label");
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = `pregunta-${pregunta.id}`;
      radio.value = opcion.valor;
      radio.required = true;
      label.append(radio, document.createTextNode(opcion.respuesta));
      fieldset.append(label);
    });
    preguntas.append(fieldset);
  });
  estado.textContent = "Responde todas las preguntas para guardar el test.";
  formulario.hidden = false;
}

formulario.addEventListener("submit", async event => {
  event.preventDefault();
  if (!formulario.reportValidity() || !window.confirm("¿Desea guardar el test?")) return;
  const datos = new FormData(formulario);
  const respuestas = prueba.preguntas.map(pregunta => ({
    pregunta_id: pregunta.id, valor: datos.get(`pregunta-${pregunta.id}`),
  }));
  guardar.disabled = true;
  formulario.querySelectorAll("input").forEach(input => { input.disabled = true; });
  estado.classList.remove("error");
  estado.textContent = "Guardando respuestas...";
  document.getElementById("carga-normal").hidden = false;
  try {
    await solicitar("responder", { token, respuestas });
    formulario.remove();
    estado.textContent = "Tus respuestas se guardaron correctamente. Gracias por completar el test.";
  } catch (error) {
    mostrarError(error.message);
    guardar.disabled = false;
    formulario.querySelectorAll("input").forEach(input => { input.disabled = false; });
  } finally {
    document.getElementById("carga-normal").hidden = true;
  }
});

cargar().catch(error => mostrarError(error.message)).finally(() => {
  document.getElementById("carga-inicial").hidden = true;
});
