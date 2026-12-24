import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG, columnaEstadoActivo, conCargaNormal, createGridNotifications, withButtonLoading } from "./devextreme-config.js";
import { tienePermiso } from "./permisos.js";

const limite = 20 * 1024 * 1024;
const notifications = createGridNotifications();

export async function visualizarDocumento(base, documento) {
  const carga = $("<div>").appendTo("body");
  const indicador = carga.dxLoadPanel({
    message: "Cargando documento...",
    shading: true,
    hideOnOutsideClick: false,
    position: { of: window },
  }).dxLoadPanel("instance");
  try {
    indicador.show();
    const blob = await apiRequest(base + "/" + documento.id + "/contenido", { responseType: "blob", mostrarCarga: false });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement("a");
    enlace.href = url;
    if (blob.type.startsWith("image/") || blob.type === "application/pdf") {
      enlace.target = "_blank";
      enlace.rel = "noopener noreferrer";
    } else {
      enlace.download = documento.nombre_cargado;
    }
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (error) {
    notifications.error("No fue posible visualizar el documento: " + error.message);
  } finally {
    indicador.dispose();
    carga.remove();
  }
}

export function columnasDocumentos(onVisualizar) {
  return [
    { dataField: "fecha", caption: "Fecha", dataType: "datetime", format: "yyyy-MM-dd HH:mm" },
    { dataField: "tipo", caption: "Tipo" },
    {
      caption: "Descargar", allowFiltering: false, allowSorting: false, allowGrouping: false,
      cellTemplate: function (cell, info) {
        $("<a>", { href: "#", text: "Visualizar" }).appendTo(cell).on("click", function (event) {
          event.preventDefault();
          void onVisualizar(info.data).catch(error => notifications.report(error));
        });
      },
    },
    { dataField: "usuario", caption: "Usuario", calculateCellValue: row => row.usuario || "Sin registrar" },
    columnaEstadoActivo(),
    { dataField: "nombre_cargado", caption: "Archivo" },
    { dataField: "descripcion", caption: "Descripción" },
    { type: "buttons", visible: false, showInColumnChooser: false },
  ];
}

export async function abrirDocumentosSolicitud(idSolicitud, expediente = false) {
  const resource = expediente ? "/admin/expedientes" : "/admin/solicitudes-asesoria";
  const permiso = expediente ? "expedientes-documentos" : "solicitudes-documentos";
  return abrirDocumentos(idSolicitud, resource, permiso, expediente ? "del expediente" : "de la solicitud");
}

export async function abrirDocumentosRemision(idRemision, resource = "/admin/remisiones-externas") {
  return abrirDocumentos(idRemision, resource, "remisiones-externas-documentos", "de la remisión");
}

export async function abrirDocumentosCsp(idCsp, resource, activo) {
  return abrirDocumentos(idCsp, resource, "sesiones-csp-documentos", "del CSP", activo);
}

async function abrirDocumentos(idSolicitud, resource, permiso, entidad, editable = true) {
  const puedeAgregar = editable && tienePermiso(permiso, "adicionar");
  const puedeEliminar = editable && tienePermiso(permiso, "eliminar");
  const base = resource + "/" + idSolicitud + "/documentos";
  let documentos;
  let tipos;
  try {
    [documentos, tipos] = await conCargaNormal(() => Promise.all([
      apiRequest(base),
      puedeAgregar ? apiRequest(resource + "/documentos/tipos") : Promise.resolve([]),
    ]));
  } catch (error) {
    notifications.report(error);
    return;
  }

  const host = $("<div>").appendTo("body");
  let lista;
  let tipo;
  let descripcion;
  let archivo;
  let guardar;
  let eliminar;
  let ocupada = false;
  let finalizarCargaEliminacion;
  function marcarArchivoInvalido(componente, invalido) {
    componente.element().toggleClass("documentos-archivo-invalido", invalido)
      .find('input[type="file"]').attr("aria-invalid", String(invalido));
  }
  function actualizarAcciones() {
    if (guardar) guardar.option("disabled", ocupada);
    if (eliminar) {
      const seleccion = lista ? lista.getSelectedRowsData() : [];
      eliminar.option("disabled", ocupada || seleccion.length !== 1 || !seleccion[0].activo);
    }
  }
  const popup = host.dxPopup({
    ...DEVEXTREME_CONFIG.gridPopup,
    title: `Documentos ${entidad} # ${idSolicitud}`,
    width: 900,
    maxWidth: "95vw",
    height: "85vh",
    wrapperAttr: { class: "grid-detail-popup" },
    toolbarItems: [{
      widget: "dxButton", toolbar: "bottom", location: "after",
      options: { ...DEVEXTREME_CONFIG.modalSecondaryButton, text: "Cerrar", onClick: () => popup.hide() },
    }],
    onShown: () => lista.updateDimensions().catch(error => notifications.report(error)),
    onHiding: event => { if (ocupada) event.cancel = true; },
    onHidden: event => { event.component.dispose(); host.remove(); },
    contentTemplate: function (content) {
      const scroll = $("<div>").appendTo(content).dxScrollView({ height: "100%" }).dxScrollView("instance");
      const container = scroll.content();
      if (puedeAgregar) {
        const campos = $("<div>", { class: "documentos-campos" }).appendTo(container);
        tipo = $("<div>").appendTo(campos).dxSelectBox({
          ...DEVEXTREME_CONFIG.textBox, label: "Tipo *", dataSource: tipos,
          valueExpr: "id", displayExpr: "descripcion", searchEnabled: true,
          inputAttr: { "aria-required": "true" },
          onValueChanged: event => { if (event.value) event.component.option("isValid", true); },
        }).dxSelectBox("instance");
        descripcion = $("<div>").appendTo(campos).dxTextBox({
          ...DEVEXTREME_CONFIG.textBox, label: "Descripción", maxLength: 500,
        }).dxTextBox("instance");
      }
      const filaCarga = $("<div>", { class: "documentos-fila-carga" }).appendTo(container);
      if (puedeAgregar) {
        const campoArchivo = $("<div>", { class: "documentos-archivo" }).appendTo(filaCarga);
        $("<label>").css({ display: "block" }).text("Archivo * (máximo 20 MB)").appendTo(campoArchivo);
        archivo = $("<div>").appendTo(campoArchivo).dxFileUploader({
          accept: ".pdf,.jpg,.jpeg,.png,.gif,.webp,.doc,.docx",
          inputAttr: { "aria-label": "Seleccionar documento", "aria-required": "true" },
          selectButtonText: "Seleccionar archivo",
          labelText: "",
          multiple: false,
          uploadMode: "useForm",
          onValueChanged: event => marcarArchivoInvalido(event.component, false),
        }).dxFileUploader("instance");
      }
      const acciones = $("<div>", { class: "documentos-acciones" }).appendTo(filaCarga);
      if (puedeAgregar) {
        guardar = $("<div>").appendTo(acciones).dxButton({
          ...DEVEXTREME_CONFIG.modalPrimaryButton, text: "Cargar", icon: "upload",
          onClick: async function () {
            const file = archivo.option("value")[0];
            const texto = String(descripcion.option("value") || "").trim();
            if (!tipo.option("value")) {
              tipo.option("isValid", false);
              notifications.error("Seleccione el tipo de documento.");
              tipo.focus();
              return;
            }
            if (!file) {
              marcarArchivoInvalido(archivo, true);
              notifications.error("Seleccione un archivo.");
              archivo.element().find(".dx-fileuploader-button").first().trigger("focus");
              return;
            }
            if (file.size > limite) {
              marcarArchivoInvalido(archivo, true);
              notifications.error("El archivo supera el límite permitido de 20 MB.");
              archivo.element().find(".dx-fileuploader-button").first().trigger("focus");
              return;
            }
            const body = new FormData();
            body.append("tipo_id", String(tipo.option("value")));
            body.append("descripcion", texto);
            body.append("archivo", file);
            ocupada = true;
            actualizarAcciones();
            try {
              await withButtonLoading(guardar, async () => {
                await apiRequest(base, { method: "POST", body });
                tipo.option("value", null);
                descripcion.option("value", "");
                archivo.reset();
                try {
                  const actualizados = await apiRequest(base);
                  lista.clearSelection();
                  lista.option("dataSource", actualizados);
                  notifications.success("Documento cargado correctamente.");
                } catch (error) {
                  notifications.error("El documento se guardó, pero no se pudo actualizar la lista: " + error.message);
                }
              });
            } catch (error) {
              notifications.error("No fue posible confirmar la carga. Verifique la lista antes de intentar nuevamente: " + error.message);
            } finally {
              ocupada = false;
              actualizarAcciones();
            }
          },
        }).dxButton("instance");
      }
      if (puedeEliminar) {
        eliminar = $("<div>").appendTo(acciones).dxButton({
          type: "danger", stylingMode: "contained", text: "Eliminar", icon: "trash", disabled: true,
          onClick: function () {
            const seleccion = lista.getSelectedRowsData();
            if (ocupada || seleccion.length !== 1 || !seleccion[0].activo) return;
            const index = lista.getRowIndexByKey(seleccion[0].id);
            if (index >= 0) lista.deleteRow(index);
            else notifications.error("Seleccione un documento visible para eliminarlo.");
          },
        }).dxButton("instance");
      }

      $("<h3>").text("Documentos").css({ marginTop: "24px", marginBottom: "8px" }).appendTo(container);
      $("<hr>", { class: "inicio-divider dx-theme-accent-as-border-color" }).appendTo(container);
      const panel = $("<div>", { class: "panel documentos-grid-panel dx-card dx-theme-background-color dx-theme-text-color" }).appendTo(container);
      lista = $("<div>").appendTo(panel).dxDataGrid({
        ...DEVEXTREME_CONFIG.dataGrid,
        ...DEVEXTREME_CONFIG.dataGridList,
        searchPanel: { visible: true, placeholder: "Buscar documento..." },
        dataSource: documentos,
        keyExpr: "id",
        noDataText: "No hay documentos cargados.",
        selection: { mode: "single" },
        onSelectionChanged: function (event) {
          if (eliminar) eliminar.option("disabled", ocupada || event.selectedRowsData.length !== 1 || !event.selectedRowsData[0].activo);
        },
        editing: {
          allowDeleting: event => puedeEliminar && event.row.data.activo,
          useIcons: true,
          confirmDelete: true,
          texts: {
            confirmDeleteTitle: "Confirmar eliminación",
            confirmDeleteMessage: "¿Desea eliminar este documento?",
          },
        },
        onRowRemoving: function (event) {
          ocupada = true;
          actualizarAcciones();
          void withButtonLoading(eliminar, () => new Promise(resolve => { finalizarCargaEliminacion = resolve; }));
          event.cancel = apiRequest(base + "/" + event.key, { method: "DELETE" })
            .then(() => false)
            .catch(error => {
              notifications.error("No fue posible eliminar el documento: " + error.message);
              finalizarCargaEliminacion();
              ocupada = false;
              actualizarAcciones();
              return true;
            });
        },
        onRowRemoved: async function (event) {
          try {
            if (event.error) {
              notifications.error("El documento se eliminó, pero no se pudo actualizar la lista: " + event.error.message);
              return;
            }
            const actualizados = await apiRequest(base);
            lista.clearSelection();
            lista.option("dataSource", actualizados);
            notifications.success("Documento eliminado.");
          } catch (error) {
            notifications.error("El documento se eliminó, pero no se pudo actualizar la lista: " + error.message);
          } finally {
            finalizarCargaEliminacion();
            ocupada = false;
            actualizarAcciones();
          }
        },
        columns: columnasDocumentos(async documento => {
          if (ocupada) return;
          ocupada = true;
          actualizarAcciones();
          try {
            await visualizarDocumento(base, documento);
          } finally {
            ocupada = false;
            actualizarAcciones();
          }
        }),
      }).dxDataGrid("instance");
    },
  }).dxPopup("instance");
  popup.show();
}
