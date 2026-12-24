export function renderizarHistorial(container, registros, mensaje, mostrarHorario = false) {
  container.empty();
  if (mensaje) {
    $("<div>").text(mensaje).appendTo(container);
    return;
  }
  const lista = $("<ol>", { class: "solicitudes-estados-timeline", tabindex: 0, "aria-label": "Historial de estados" }).appendTo(container);
  // Las API entregan el historial en orden cronológico, incluso cuando la fecha se muestra sin segundos.
  registros.slice().reverse().forEach(registro => {
    const item = $("<li>").appendTo(lista);
    $("<strong>").text(registro.estado ?? "Sin estado").appendTo(item);
    $("<span>").text(registro.fecha).appendTo(item);
    $("<span>").text(registro.usuario).appendTo(item);
    if (mostrarHorario) {
      $("<span>").text("Inicio: " + registro.fecha_inicio).appendTo(item);
      $("<span>").text("Fin: " + registro.fecha_fin).appendTo(item);
    }
  });
}

export function validarHistorial(registros) {
  if (!Array.isArray(registros) || !registros.every(registro =>
    Number.isSafeInteger(registro?.id) && typeof registro.fecha === "string" &&
    (typeof registro.estado === "string" || registro.estado === null) && typeof registro.usuario === "string"
  )) throw new Error("La respuesta del historial de estados no es válida.");
  return registros;
}

export function validarHistorialCita(registros) {
  validarHistorial(registros);
  if (!registros.every(registro => typeof registro.fecha_inicio === "string" && typeof registro.fecha_fin === "string")) {
    throw new Error("La respuesta del historial de citas no es válida.");
  }
  return registros;
}
