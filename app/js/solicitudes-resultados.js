import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG, columnaEstadoActivo, conCargaNormal, createGridNotifications, notify } from "./devextreme-config.js";
import { tienePermiso } from "./permisos.js";
import { abrirAdicionarTest } from "./solicitudes-adicionar-test.js";

const resource = "/admin/solicitudes-asesoria";
const colors = ["#12845c", "#e59600", "#ef5900", "#b22126", "#83151b"];
const notifications = createGridNotifications();

export function validarPruebasRealizadas(pruebas) {
  if (!Array.isArray(pruebas) || !pruebas.every(item =>
    Number.isSafeInteger(item.id) && (item.nombre === null || typeof item.nombre === "string") &&
    typeof item.periodo === "string" && typeof item.fecha === "string" &&
    (item.usuario === null || typeof item.usuario === "string") && typeof item.realizada === "boolean" &&
    typeof item.activo === "boolean" &&
    (item.correo_destinatario === null || typeof item.correo_destinatario === "string"))) {
    throw new Error("La respuesta de pruebas realizadas no es válida.");
  }
  return pruebas;
}

export function descripcionPrueba(item) {
  return `${item.nombre || "Sin nombre"} -- ${item.periodo} -- ${item.fecha} -- ${item.realizada ? "REALIZADA" : "PENDIENTE"}`;
}

function validarResultado(resultado) {
  if (!resultado || !Array.isArray(resultado.escalas) || !resultado.escalas.every(escala =>
    typeof escala.nombre === "string" && Number.isInteger(escala.maximo) && escala.maximo > 0 &&
    Number.isInteger(escala.puntaje) && escala.puntaje >= 0 && escala.puntaje <= escala.maximo &&
    typeof escala.nivel === "string" && Array.isArray(escala.rangos) && escala.rangos.length > 0 &&
    escala.rangos.every(rango => typeof rango.nombre === "string" &&
      Number.isInteger(rango.minimo) && Number.isInteger(rango.maximo) &&
      rango.minimo >= 0 && rango.maximo >= rango.minimo && rango.maximo <= escala.maximo) &&
    escala.rangos.some(rango => rango.nombre === escala.nivel &&
      escala.puntaje >= rango.minimo && escala.puntaje <= rango.maximo)
  )) throw new Error("La respuesta de resultados no es válida.");
  return resultado;
}

export async function consultarResultadoPrueba(solicitudId, respuestaId, profesional = false, expediente = false) {
  const base = expediente
    ? profesional ? "/admin/profesional/expedientes" : "/admin/expedientes"
    : profesional ? "/admin/profesional/solicitudes" : resource;
  return validarResultado(await apiRequest(`${base}/${solicitudId}/test/${respuestaId}`));
}

export function mostrarCargaResultados(container) {
  const carga = $("<div>", { class: "solicitud-resultados-carga", role: "status" }).appendTo(container.empty());
  $("<span>", { class: "solicitud-resultados-indicador", "aria-hidden": "true" }).appendTo(carga);
  $("<span>").text("Cargando resultados...").appendTo(carga);
}

export function mostrarResultado(container, resultado) {
  container.empty();
  if (!resultado.escalas.length) {
    $("<p>").text("Esta prueba aún no tiene escalas de resultados configuradas.").appendTo(container);
  } else {
    resultado.escalas.forEach(escala => {
      const bloque = $("<section>", { class: "solicitud-resultado-escala" }).appendTo(container);
      const titulo = $("<div>", { class: "solicitud-resultado-titulo" }).appendTo(bloque);
      $("<strong>").text(escala.nombre).appendTo(titulo);
      $("<strong>", { class: "solicitud-resultado-puntaje" })
        .text(`Resultado: ${escala.puntaje} / ${escala.maximo}`).appendTo(titulo);
      const barra = $("<div>", {
        class: "solicitud-resultado-barra",
        role: "img",
        "aria-label": `${escala.nombre}: ${escala.puntaje} de ${escala.maximo}, ${escala.nivel}`,
      }).appendTo(bloque);
      escala.rangos.forEach((rango, indice) => {
        const fin = escala.rangos[indice + 1]?.minimo ?? escala.maximo;
        $("<span>", { class: "solicitud-resultado-tramo", title: `${rango.nombre}: ${rango.minimo}–${rango.maximo}` })
          .css({ left: `${rango.minimo / escala.maximo * 100}%`,
            width: `${(fin - rango.minimo) / escala.maximo * 100}%`,
            backgroundColor: colors[indice] || colors[colors.length - 1] }).appendTo(barra);
      });
      const indiceNivel = escala.rangos.findIndex(rango => rango.nombre === escala.nivel &&
        escala.puntaje >= rango.minimo && escala.puntaje <= rango.maximo);
      const colorNivel = colors[indiceNivel] || colors[colors.length - 1];
      $("<span>", { class: "solicitud-resultado-valor" }).css({
        width: `${escala.puntaje / escala.maximo * 100}%`,
        backgroundColor: colorNivel,
      }).appendTo(barra);
      $("<span>", { class: "solicitud-resultado-marcador", "aria-hidden": "true" })
        .css("left", `clamp(2px, ${escala.puntaje / escala.maximo * 100}%, calc(100% - 2px))`)
        .appendTo(barra);
      const marcas = $("<div>", { class: "solicitud-resultado-marcas", "aria-hidden": "true" }).appendTo(bloque);
      [...escala.rangos.map(rango => rango.minimo), escala.maximo].forEach((marca, indice, todas) => {
        $("<span>").toggleClass("primera", indice === 0).toggleClass("ultima", indice === todas.length - 1)
          .css("left", `${marca / escala.maximo * 100}%`).text(marca).appendTo(marcas);
      });
      const nivel = $("<div>", { class: "solicitud-resultado-nivel" }).text("Nivel: ").appendTo(bloque);
      $("<strong>").text(escala.nivel).css("color", colorNivel).appendTo(nivel);
    });
    const leyenda = $("<div>", { class: "solicitud-resultado-leyenda" }).appendTo(container);
    resultado.escalas[0].rangos.forEach((rango, indice) => {
      const item = $("<span>").appendTo(leyenda);
      $("<i>", { "aria-hidden": "true" }).css("background-color", colors[indice] || colors[colors.length - 1]).appendTo(item);
      item.append(document.createTextNode(rango.nombre));
    });
    $("<p>", { class: "solicitud-resultado-aviso" })
      .text("Resultado orientativo; no constituye un diagnóstico.").appendTo(container);
  }
  if (resultado.interpretacion) {
    const detalle = $("<details>", { class: "solicitud-resultado-interpretacion" }).appendTo(container);
    $("<summary>").text("Interpretación de referencia").appendTo(detalle);
    $("<p>").text(resultado.interpretacion).appendTo(detalle);
  }
}

function abrirRespuestas(respuesta) {
  if (!respuesta || (respuesta.nombre !== null && typeof respuesta.nombre !== "string") ||
      !Array.isArray(respuesta.respuestas) || !respuesta.respuestas.every(item =>
        typeof item.pregunta === "string" && typeof item.respuesta === "string")) {
    throw new Error("La respuesta de las preguntas del test no es válida.");
  }
  const host = $("<div>").appendTo("body");
  const popup = host.dxPopup({
    ...DEVEXTREME_CONFIG.gridPopup,
    title: `Respuestas: ${respuesta.nombre || "Test"}`,
    width: 750, maxWidth: "95vw", height: "80vh",
    wrapperAttr: { class: "grid-detail-popup" },
    toolbarItems: [{ widget: "dxButton", toolbar: "bottom", location: "after",
      options: { ...DEVEXTREME_CONFIG.modalSecondaryButton, text: "Cerrar", onClick: () => popup.hide() } }],
    onHidden: event => { event.component.dispose(); host.remove(); },
    contentTemplate: content => {
      const scroll = $("<div>").appendTo(content).dxScrollView({ height: "100%" }).dxScrollView("instance");
      const container = $("<div>", { class: "solicitud-resultados-contenido" }).appendTo(scroll.content());
      if (!respuesta.respuestas.length) $("<p>").text("Este test aún no tiene respuestas.").appendTo(container);
      respuesta.respuestas.forEach((item, index) => {
        const bloque = $("<section>").css("margin-bottom", "16px").appendTo(container);
        $("<strong>").text(`${index + 1}. ${item.pregunta}`).appendTo(bloque);
        $("<div>").text(`Respuesta: ${item.respuesta}`).appendTo(bloque);
      });
    },
  }).dxPopup("instance");
  return popup.show();
}

export async function abrirResultadosSolicitud(solicitudId, profesional = false, onActualizada = async () => {}, correoSolicitante = null, expediente = false) {
  const base = expediente
    ? profesional ? "/admin/profesional/expedientes" : "/admin/expedientes"
    : profesional ? "/admin/profesional/solicitudes" : resource;
  const permiso = expediente ? "expedientes-test" : "solicitudes-test";
  let pruebas = validarPruebasRealizadas(await conCargaNormal(() => apiRequest(`${base}/${solicitudId}/test`)));
  if (!pruebas.every(item => typeof item.eliminable === "boolean")) {
    throw new Error("La respuesta de test de la solicitud no es válida.");
  }
  const puedeConsultar = tienePermiso(permiso, "consultar");
  const puedeResultados = tienePermiso(permiso, "consultar_resultados");
  const puedeAdicionar = tienePermiso(permiso, "adicionar");
  const puedeEliminar = tienePermiso(permiso, "eliminar");
  const host = $("<div>").appendTo("body");
  let cerrado = false;
  let ocupada = false;
  let version = 0;
  let lista;
  let consultarRespuestas;
  let consultarResultados;
  let adicionar;
  let eliminar;
  let resultados;
  let seccionResultado;
  let scroll;
  function seleccion() {
    return lista.getSelectedRowsData()[0];
  }
  function actualizarAcciones() {
    const prueba = seleccion();
    lista.option("disabled", ocupada);
    if (adicionar) adicionar.option("disabled", ocupada);
    if (consultarRespuestas) consultarRespuestas.option("disabled", ocupada || !prueba);
    if (consultarResultados) consultarResultados.option("disabled", ocupada || !prueba?.realizada);
    if (eliminar) eliminar.option("disabled", ocupada || !prueba?.eliminable);
  }
  async function consultarResultado() {
    const prueba = seleccion();
    if (!puedeResultados || !prueba?.realizada || ocupada || cerrado) return;
    const consulta = ++version;
    ocupada = true;
    actualizarAcciones();
    seccionResultado.show();
    mostrarCargaResultados(resultados);
    try {
      const resultado = await consultarResultadoPrueba(solicitudId, prueba.id, profesional, expediente);
      if (cerrado || consulta !== version) return;
      mostrarResultado(resultados, resultado);
      await scroll.update();
    } catch (error) {
      if (cerrado || consulta !== version) return;
      resultados.empty().text("No fue posible consultar los resultados.");
      notifications.report(error);
    } finally {
      ocupada = false;
      if (!cerrado) actualizarAcciones();
    }
  }
  async function consultar() {
    const prueba = seleccion();
    if (!puedeConsultar || !prueba || ocupada) return;
    ocupada = true;
    actualizarAcciones();
    try {
      const respuesta = await conCargaNormal(() => apiRequest(`${base}/${solicitudId}/test/${prueba.id}/respuestas`));
      if (!cerrado) await abrirRespuestas(respuesta);
    } catch (error) {
      notifications.report(error);
    } finally {
      ocupada = false;
      if (!cerrado) actualizarAcciones();
    }
  }
  async function desactivar() {
    const prueba = seleccion();
    if (!puedeEliminar || !prueba?.eliminable || ocupada) return;
    ocupada = true;
    actualizarAcciones();
    try {
      const confirmado = await DevExpress.ui.dialog.confirm(
        "¿Desea eliminar test?",
        "Eliminar test"
      );
      if (!confirmado) return;
      await conCargaNormal(() => apiRequest(`${base}/${solicitudId}/test/${prueba.id}`, { method: "DELETE" }));
      pruebas = pruebas.map(item => item.id === prueba.id ? { ...item, activo: false, eliminable: false } : item);
      lista.clearSelection();
      lista.option("dataSource", pruebas);
      notify("Test desactivado correctamente.", "success");
      try {
        await onActualizada();
      } catch (error) {
        notifications.report(error);
      }
    } catch (error) {
      notifications.report(error);
    } finally {
      ocupada = false;
      if (!cerrado) actualizarAcciones();
    }
  }
  async function adicionarPrueba() {
    if (!puedeAdicionar || ocupada || cerrado) return;
    ocupada = true;
    actualizarAcciones();
    try {
      if (!await abrirAdicionarTest(solicitudId, profesional, correoSolicitante, expediente)) return;
      try {
        const actualizadas = validarPruebasRealizadas(
          await conCargaNormal(() => apiRequest(`${base}/${solicitudId}/test`))
        );
        if (!actualizadas.every(item => typeof item.eliminable === "boolean")) {
          throw new Error("La respuesta de test de la solicitud no es válida.");
        }
        pruebas = actualizadas;
        lista.clearSelection();
        lista.option("dataSource", pruebas);
      } catch (error) {
        notify("El test se guardó, pero no fue posible actualizar la lista. Cierre y vuelva a abrir Test.", "warning");
        notifications.report(error);
      }
      try {
        await onActualizada();
      } catch (error) {
        notifications.report(error);
      }
    } catch (error) {
      notifications.report(error);
    } finally {
      ocupada = false;
      if (!cerrado) actualizarAcciones();
    }
  }
  const popup = host.dxPopup({
    ...DEVEXTREME_CONFIG.gridPopup,
    title: `Test ${expediente ? "del expediente" : "de la solicitud"} #${solicitudId}`,
    width: 1200, maxWidth: "95vw", height: "85vh",
    wrapperAttr: { class: "grid-detail-popup" },
    toolbarItems: [{ widget: "dxButton", toolbar: "bottom", location: "after",
      options: { ...DEVEXTREME_CONFIG.modalSecondaryButton, text: "Cerrar", onClick: () => popup.hide() } }],
    onHiding: event => { if (ocupada) event.cancel = true; },
    onHidden: event => { cerrado = true; version++; event.component.dispose(); host.remove(); },
    contentTemplate: content => {
      scroll = $("<div>").appendTo(content).dxScrollView({ height: "100%" }).dxScrollView("instance");
      const container = $("<div>", { class: "solicitud-resultados-contenido" }).appendTo(scroll.content());
      if (puedeAdicionar || puedeEliminar || puedeConsultar) {
        const acciones = $("<div>", { class: "documentos-acciones solicitud-test-acciones" }).appendTo(container);
        if (puedeAdicionar) adicionar = $("<div>").appendTo(acciones).dxButton({
          ...DEVEXTREME_CONFIG.modalPrimaryButton, text: "Adicionar", icon: "add",
          onClick: adicionarPrueba,
        }).dxButton("instance");
        if (puedeEliminar) eliminar = $("<div>").appendTo(acciones).dxButton({
          ...DEVEXTREME_CONFIG.modalSecondaryButton, text: "Eliminar", icon: "trash",
          disabled: true, onClick: desactivar,
        }).dxButton("instance");
        if (puedeConsultar) consultarRespuestas = $("<div>").appendTo(acciones).dxButton({
          ...DEVEXTREME_CONFIG.modalSecondaryButton, text: "Consultar", icon: "search",
          disabled: true, onClick: consultar,
        }).dxButton("instance");
      }
      const panel = $("<div>", { class: "panel documentos-grid-panel dx-card dx-theme-background-color dx-theme-text-color" }).appendTo(container);
      lista = $("<div>").appendTo(panel).dxDataGrid({
        ...DEVEXTREME_CONFIG.dataGrid, ...DEVEXTREME_CONFIG.dataGridList,
        dataSource: pruebas, keyExpr: "id", height: 300,
        scrolling: { showScrollbar: "always" },
        selection: { mode: "single" },
        searchPanel: { visible: true, placeholder: "Buscar test..." },
        columns: [
          { dataField: "nombre", caption: "Test" },
          { dataField: "periodo", caption: "Período" },
          { dataField: "fecha", caption: "Fecha" },
          { dataField: "usuario", caption: "Usuario", calculateCellValue: item => item.usuario || "Sin registrar" },
          { dataField: "realizada", caption: "Realizada", calculateCellValue: item => item.realizada ? "REALIZADA" : "PENDIENTE" },
          columnaEstadoActivo(),
          { dataField: "correo_destinatario", caption: "Correo enviado", calculateCellValue: item => item.correo_destinatario || "No registrado" },
        ],
        noDataText: "No hay test registrados.",
        onSelectionChanged: () => {
          version++;
          if (resultados) resultados.empty();
          if (seccionResultado) seccionResultado.hide();
          if (lista) actualizarAcciones();
        },
      }).dxDataGrid("instance");
      if (puedeResultados) consultarResultados = $("<div>").appendTo(container).dxButton({
        ...DEVEXTREME_CONFIG.modalPrimaryButton,
        text: "Consultar resultados", disabled: true,
        onClick: consultarResultado,
      }).dxButton("instance");
      if (puedeResultados) {
        seccionResultado = $("<div>").appendTo(container).hide();
        $("<h2>", { class: "solicitud-resultados-separador dx-theme-accent-as-border-color" }).text("Resultado test").appendTo(seccionResultado);
        resultados = $("<div>", { class: "solicitud-resultados-lista", "aria-live": "polite" }).appendTo(seccionResultado);
      }
    },
  }).dxPopup("instance");
  await popup.show();
  if (!cerrado) await lista.updateDimensions();
}
