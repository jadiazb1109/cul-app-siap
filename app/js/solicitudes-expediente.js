import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG, conCargaInicial, createGridNotifications } from "./devextreme-config.js";
import { abrirExpedienteDesdeSolicitud } from "./expedientes.js";
import { tienePermiso } from "./permisos.js";

const notifications = createGridNotifications();

function expedienteValido(item) {
  return Number.isSafeInteger(item?.id) && typeof item.nombre_completo === "string" &&
    typeof item.numero_identificacion === "string" && typeof item.tipo_identificacion === "string";
}

export async function abrirAsignacionExpediente(solicitud, actualizar) {
  const base = `/admin/solicitudes-asesoria/${solicitud.id}`;
  let asignado;
  try {
    const resultado = await conCargaInicial(() => apiRequest(`${base}/expediente`));
    if (!resultado || (resultado.expediente !== null && !expedienteValido(resultado.expediente))) {
      throw new Error("La respuesta del expediente asignado no es válida.");
    }
    asignado = resultado.expediente;
  } catch (error) {
    notifications.report(error);
    return;
  }
  const anterior = asignado?.id ?? null;
  const host = $("<div>").appendTo("body");
  let busqueda;
  let selector;
  let botonAsignar;
  let ocupado = false;
  let version = 0;
  let creando = false;

  async function buscar(inicial = false) {
    const numero = String(busqueda.option("value") || "").trim();
    const actual = ++version;
    if (!inicial) selector.option({ dataSource: [], value: null });
    if (!numero) {
      notifications.warning("Ingrese un número de identificación para buscar.");
      return;
    }
    try {
      const resultados = await apiRequest(`${base}/expedientes?${new URLSearchParams({ numero_identificacion: numero })}`);
      if (actual !== version || !host[0].isConnected) return;
      if (!Array.isArray(resultados) || !resultados.every(expedienteValido)) {
        throw new Error("La respuesta de búsqueda de expedientes no es válida.");
      }
      const opciones = inicial && asignado && !resultados.some(item => item.id === asignado.id)
        ? [asignado, ...resultados] : resultados;
      selector.option("dataSource", opciones);
      if (inicial && asignado) selector.option("value", asignado.id);
      if (!resultados.length) notifications.warning("No se encontraron expedientes con esa identificación.");
      else if (resultados.length === 50) notifications.warning("Se muestran los primeros 50 resultados; refine la búsqueda si es necesario.");
    } catch (error) {
      if (actual === version && host[0].isConnected) notifications.report(error);
    }
  }

  async function confirmarReemplazo(id) {
    return anterior === null || anterior === id ||
      await DevExpress.ui.dialog.confirm(`La solicitud ya tiene asignado el expediente #${anterior}. ¿Desea reemplazarlo?`, "Confirmar reemplazo");
  }

  async function finalizar() {
    if (host[0].isConnected) popup.hide();
    await actualizar();
  }

  const popup = host.dxPopup({
    ...DEVEXTREME_CONFIG.gridPopup,
    title: `Asignar expediente a la solicitud #${solicitud.id}`,
    width: 650, maxWidth: "95vw", height: "auto",
    wrapperAttr: { class: "grid-detail-popup" },
    onShown: () => { if (busqueda.option("value")) void buscar(true); },
    onHiding: event => { if (ocupado) event.cancel = true; },
    onHidden: event => { version++; event.component.dispose(); host.remove(); },
    toolbarItems: [{
      widget: "dxButton", toolbar: "bottom", location: "after",
      options: { ...DEVEXTREME_CONFIG.modalSecondaryButton, text: "Cerrar", onClick: () => popup.hide() },
    }],
    contentTemplate: function (content) {
      if (anterior !== null) $("<p>").text(`Expediente asignado actualmente: #${anterior}`).appendTo(content);
      busqueda = $("<div>").appendTo(content).dxTextBox({
        ...DEVEXTREME_CONFIG.textBox, label: "Número de identificación",
        value: asignado?.numero_identificacion || solicitud.numero_identificacion || "", maxLength: 40,
        onEnterKey: () => void buscar(),
        onValueChanged: () => {
          version++;
          if (selector) selector.option({ dataSource: [], value: null });
        },
        buttons: [{ name: "buscar", location: "after", options: {
          icon: "search", hint: "Buscar", onClick: () => void buscar(),
        } }],
      }).dxTextBox("instance");
      selector = $("<div>").css("margin-top", "16px").appendTo(content).dxSelectBox({
        ...DEVEXTREME_CONFIG.textBox, label: "Expediente", dataSource: asignado ? [asignado] : [],
        value: anterior, valueExpr: "id",
        displayExpr: item => item ? `#${item.id} - ${item.tipo_identificacion} ${item.numero_identificacion} - ${item.nombre_completo}` : "",
        searchEnabled: true, showClearButton: true,
        onValueChanged: event => { if (botonAsignar) botonAsignar.option("disabled", !event.value || ocupado); },
      }).dxSelectBox("instance");
      const acciones = $("<div>", { class: "admin-page-actions" }).css("margin-top", "20px").appendTo(content);
      botonAsignar = $("<div>").appendTo(acciones).dxButton({
        ...DEVEXTREME_CONFIG.modalPrimaryButton, text: "Asignar", disabled: anterior === null,
        onClick: async () => {
          const id = selector.option("value");
          if (ocupado || !Number.isSafeInteger(id) || !await confirmarReemplazo(id)) return;
          ocupado = true;
          botonAsignar.option("disabled", true);
          let guardado = false;
          try {
            await apiRequest(`${base}/expediente`, {
              method: "PUT", body: JSON.stringify({ expediente_id: id, expediente_anterior_id: anterior }),
            });
            guardado = true;
            ocupado = false;
            await finalizar();
            notifications.success("Expediente asignado correctamente.");
          } catch (error) {
            if (guardado) notifications.error("El expediente se asignó, pero no se pudo actualizar la tabla: " + error.message);
            else notifications.report(error);
          } finally {
            ocupado = false;
            if (host[0].isConnected) botonAsignar.option("disabled", !selector.option("value"));
          }
        },
      }).dxButton("instance");
      $("<div>").appendTo(acciones).dxButton({
        ...DEVEXTREME_CONFIG.modalSecondaryButton, text: "Crear",
        disabled: !tienePermiso("expedientes", "ver") || !tienePermiso("expedientes", "adicionar"),
        hint: "Requiere permiso para crear expedientes",
        onClick: async () => {
          if (ocupado || creando || !await confirmarReemplazo(null)) return;
          creando = true;
          try {
            await abrirExpedienteDesdeSolicitud(solicitud, expediente => apiRequest(`${base}/expediente`, {
              method: "POST", body: JSON.stringify({ expediente_anterior_id: anterior, expediente }),
            }), finalizar);
          } finally {
            creando = false;
          }
        },
      });
    },
  }).dxPopup("instance");
  popup.show();
}
