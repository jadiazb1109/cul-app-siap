import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG, addGridAction, conCargaNormal, createExpandableGridDetail, createGridNotifications, exportDataGridToExcel } from "./devextreme-config.js";
import { tienePermiso } from "./permisos.js";

const resource = "/admin/notificaciones";
const notifications = createGridNotifications();
let grid;
let consultarButton;
let asignarButton;
let modificarButton;
let detalle;

function crearVistaPrevia(elemento) {
  return $("<iframe>", {
    title: "Vista previa de la plantilla",
    sandbox: "",
    referrerpolicy: "no-referrer",
  }).css({ height: "300px", width: "100%", border: "1px solid #ccc", background: "#fff" }).appendTo(elemento);
}

function crearEditorPlantilla(elemento, datos, soloLectura, onChange) {
  const variables = datos.variables.map(variable => "{{" + variable + "}}");
  if (variables.length) {
    const ayuda = $("<p>").css({ maxHeight: "96px", overflowY: "auto" }).text("Variables disponibles: ").appendTo(elemento);
    variables.forEach((variable, index) => {
      if (index) ayuda.append(document.createTextNode(", "));
      $("<strong>").text(variable).appendTo(ayuda);
    });
  }
  const selector = $("<div>").css({ marginBottom: "8px" }).appendTo(elemento);
  const area = $("<div>").css({ height: "300px", width: "100%" }).appendTo(elemento);
  const vistaPrevia = crearVistaPrevia(elemento).hide();
  const editor = window.ace.edit(area[0], { mode: "ace/mode/html", useWorker: false, wrap: true, readOnly: soloLectura });
  editor.setValue(datos.plantilla, -1);
  if (onChange) editor.on("change", () => onChange(editor.getValue()));
  selector.dxButtonGroup({
    items: [{ id: "codigo", text: "Código HTML" }, { id: "vista", text: "Vista previa" }],
    keyExpr: "id",
    selectionMode: "single",
    selectedItemKeys: ["codigo"],
    onSelectionChanged: event => {
      const mostrarVista = event.component.option("selectedItemKeys")[0] === "vista";
      area.toggle(!mostrarVista);
      vistaPrevia.toggle(mostrarVista);
      if (mostrarVista) vistaPrevia.prop("srcdoc", editor.getValue());
      else editor.resize();
    },
  });
  return editor;
}

function actualizarBotones(keys = grid.getSelectedRowKeys()) {
  const disabled = keys.length !== 1;
  if (consultarButton) consultarButton.option("disabled", disabled);
  if (asignarButton) asignarButton.option("disabled", disabled);
  if (modificarButton) modificarButton.option("disabled", disabled);
}

async function modificarNotificacion() {
  const seleccion = grid.getSelectedRowsData()[0];
  if (!seleccion) return;
  modificarButton.option("disabled", true);
  try {
    const datos = await conCargaNormal(() => apiRequest(resource + "/" + seleccion.id + "/configuracion"));
    if (typeof datos.plantilla !== "string" || typeof datos.activo !== "boolean") {
      throw new Error("La configuración de la notificación no es válida.");
    }
    if (!Array.isArray(datos.variables) || !datos.variables.every(variable => typeof variable === "string")) {
      throw new Error("Las variables de la notificación no son válidas.");
    }
    if (!window.ace) throw new Error("No fue posible cargar el editor HTML.");
    let form;
    let editorHtml;
    let ocupado = false;
    const host = $("<div>").appendTo("body");
    const popup = host.dxPopup({
      ...DEVEXTREME_CONFIG.gridPopup,
      title: "Modificar notificación",
      width: 700,
      maxWidth: "95vw",
      height: "auto",
      maxHeight: "90vh",
      dragEnabled: false,
      deferRendering: false,
      wrapperAttr: { class: "grid-detail-popup" },
      onHiding: event => { if (ocupado) event.cancel = true; },
      onHidden: event => { if (editorHtml) editorHtml.destroy(); event.component.dispose(); host.remove(); },
      contentTemplate: function (content) {
        form = $("<div>").appendTo(content).dxForm({
          ...DEVEXTREME_CONFIG.modalForm,
          formData: { ...datos },
          items: [
            { dataField: "pagina", label: { text: "Página" }, editorOptions: { ...DEVEXTREME_CONFIG.textBox, readOnly: true } },
            { dataField: "descripcion", label: { text: "Descripción" }, editorOptions: { ...DEVEXTREME_CONFIG.textBox, readOnly: true } },
            { dataField: "plantilla", label: { text: "Plantilla (HTML)" }, template: function (_, element) {
              editorHtml = crearEditorPlantilla(element, datos, false, value => form.updateData("plantilla", value));
            } },
            { dataField: "activo", label: { text: "Activo" }, editorType: "dxCheckBox" },
          ],
        }).dxForm("instance");
      },
      toolbarItems: [
        { widget: "dxButton", toolbar: "bottom", location: "after", options: {
          ...DEVEXTREME_CONFIG.modalSecondaryButton, text: "Cancelar", onClick: () => popup.hide(),
        } },
        { widget: "dxButton", toolbar: "bottom", location: "after", options: {
          ...DEVEXTREME_CONFIG.modalPrimaryButton, text: "Guardar",
          onClick: async () => {
            if (ocupado) return;
            const { plantilla, activo } = form.option("formData");
            ocupado = true;
            popup.option("disabled", true);
            try {
              await apiRequest(resource + "/" + seleccion.id, {
                method: "PUT", body: JSON.stringify({ plantilla, activo }),
              });
              ocupado = false;
              await popup.hide();
              notifications.success("Notificación actualizada.");
              try { await grid.refresh(); } catch (error) { notifications.report(error); }
            } catch (error) {
              notifications.report(error);
            } finally {
              if (ocupado) {
                ocupado = false;
                popup.option("disabled", false);
              }
            }
          },
        } },
      ],
    }).dxPopup("instance");
    await popup.show();
  } catch (error) {
    notifications.report(error);
  } finally {
    actualizarBotones();
  }
}

async function abrirNotificacion(editable) {
  const seleccion = grid.getSelectedRowsData()[0];
  if (!seleccion) return;
  if (consultarButton) consultarButton.option("disabled", true);
  if (asignarButton) asignarButton.option("disabled", true);
  try {
    const datos = await conCargaNormal(() => apiRequest(
      resource + "/" + seleccion.id + (editable ? "/correos" : ""),
    ));
    if (!Array.isArray(datos.correos) || !datos.correos.every(correo => typeof correo === "string")) {
      throw new Error("La respuesta de destinatarios no es válida.");
    }
    if (!editable && typeof datos.plantilla !== "string") {
      throw new Error("La plantilla de la notificación no es válida.");
    }
    if (!editable && (!Array.isArray(datos.variables) || !datos.variables.every(variable => typeof variable === "string"))) {
      throw new Error("Las variables de la notificación no son válidas.");
    }
    if (!editable && !window.ace) throw new Error("No fue posible cargar el editor HTML.");
    let correos = [...datos.correos];
    let lista;
    let editor;
    let editorHtml;
    let validator;
    let eliminarButton;
    let ocupado = false;
    const host = $("<div>").appendTo("body");

    function actualizarLista() {
      lista.option("dataSource", correos.map(correo => ({ correo })));
      lista.clearSelection();
    }

    function agregarCorreo() {
      editor.option("value", String(editor.option("value") || "").trim());
      const validacion = validator.validate();
      if (!validacion.isValid) {
        notifications.error(validacion.brokenRules?.[0]?.message || "Revise el correo.");
        return false;
      }
      const correo = editor.option("value").trim().toUpperCase();
      if (correos.some(item => item.toUpperCase() === correo)) {
        notifications.error("El correo ya está en la lista.");
        return false;
      }
      correos.push(correo);
      actualizarLista();
      editor.option("value", "");
      validator.reset();
      editor.focus();
      return true;
    }

    const popup = host.dxPopup({
      ...DEVEXTREME_CONFIG.gridPopup,
      title: editable ? "Asignar notificación" : "Consultar notificación",
      width: 700,
      maxWidth: "95vw",
      height: 600,
      maxHeight: "90vh",
      dragEnabled: false,
      deferRendering: false,
      wrapperAttr: { class: "grid-detail-popup" },
      onHiding: event => { if (ocupado) event.cancel = true; },
      onHidden: event => { if (editorHtml) editorHtml.destroy(); event.component.dispose(); host.remove(); },
      onShown: () => lista.updateDimensions().catch(error => notifications.report(error)),
      contentTemplate: function (content) {
        const scroll = $("<div>").appendTo(content).dxScrollView({ height: "100%" }).dxScrollView("instance");
        const container = scroll.content();
        $("<div>").appendTo(container).dxForm({
          ...DEVEXTREME_CONFIG.modalForm,
          readOnly: true,
          formData: editable ? seleccion : datos,
          items: [
            { dataField: "pagina", label: { text: "Página" }, editorOptions: { ...DEVEXTREME_CONFIG.textBox } },
            { dataField: "descripcion", label: { text: "Descripción" }, editorOptions: { ...DEVEXTREME_CONFIG.textBox } },
            ...(!editable ? [{ dataField: "plantilla", label: { text: "Plantilla (HTML)" }, template: function (_, element) {
              editorHtml = crearEditorPlantilla(element, datos, true);
            } }] : []),
            ...(!editable ? [{ dataField: "activo", label: { text: "Activo" }, editorType: "dxCheckBox" }] : []),
          ],
        });
        if (editable) {
          if (seleccion.codigo === "usuario_creado" || seleccion.codigo === "usuario_clave_restablecida") {
            $("<p>").text("Las copias recibirán la contraseña temporal y podrán ingresar a la cuenta.").appendTo(container);
          }
          const fila = $("<div>", { class: "documentos-fila-carga" }).appendTo(container);
          const campo = $("<div>", { class: "documentos-archivo" }).appendTo(fila);
          editor = campo.dxTextBox({
            ...DEVEXTREME_CONFIG.textBox, label: "Correo", maxLength: 150,
            onEnterKey: agregarCorreo,
          }).dxTextBox("instance");
          validator = campo.dxValidator({
            validationRules: [
              { type: "required", message: "Ingrese un correo." },
              { type: "email", message: "Ingrese un correo válido." },
              { type: "stringLength", max: 150, message: "El correo no puede superar los 150 caracteres." },
            ],
          }).dxValidator("instance");
          $("<div>", { class: "documentos-acciones" }).appendTo(fila).append(
            $("<div>").dxButton({ ...DEVEXTREME_CONFIG.modalPrimaryButton, text: "Agregar", icon: "add", onClick: agregarCorreo }),
            $("<div>").dxButton({ ...DEVEXTREME_CONFIG.modalSecondaryButton, text: "Eliminar", icon: "trash", disabled: true,
              onInitialized: event => { eliminarButton = event.component; },
              onClick: () => {
                const seleccionados = lista.getSelectedRowKeys();
                correos = correos.filter(correo => !seleccionados.includes(correo));
                actualizarLista();
              },
            }),
          );
        }
        $("<h3>").text("Correos asignados").css({ marginTop: "24px", marginBottom: "8px" }).appendTo(container);
        $("<hr>", { class: "inicio-divider dx-theme-accent-as-border-color" }).appendTo(container);
        const panel = $("<div>", { class: "panel documentos-grid-panel dx-card dx-theme-background-color dx-theme-text-color" }).appendTo(container);
        lista = $("<div>").appendTo(panel).dxDataGrid({
          ...DEVEXTREME_CONFIG.dataGrid,
          ...DEVEXTREME_CONFIG.dataGridList,
          keyExpr: "correo",
          dataSource: correos.map(correo => ({ correo })),
          noDataText: "No hay correos asignados.",
          searchPanel: { visible: true, placeholder: "Buscar correo..." },
          selection: { mode: editable ? "multiple" : "none" },
          onSelectionChanged: event => { if (eliminarButton) eliminarButton.option("disabled", !event.selectedRowKeys.length); },
          columns: [{ dataField: "correo", caption: "Correo" }],
        }).dxDataGrid("instance");
      },
      toolbarItems: [
        { widget: "dxButton", toolbar: "bottom", location: "after", options: {
          ...DEVEXTREME_CONFIG.modalSecondaryButton, text: editable ? "Cancelar" : "Cerrar", onClick: () => popup.hide(),
        } },
        ...(editable ? [{ widget: "dxButton", toolbar: "bottom", location: "after", options: {
          ...DEVEXTREME_CONFIG.modalPrimaryButton, text: "Guardar",
          onClick: async () => {
            if (ocupado || (String(editor.option("value") || "").trim() && !agregarCorreo())) return;
            ocupado = true;
            try {
              const confirmado = await DevExpress.ui.dialog.confirm("¿Desea guardar los correos asignados?", "Confirmar asignaciones");
              if (!confirmado) return;
              popup.option("disabled", true);
              await apiRequest(resource + "/" + seleccion.id + "/correos", {
                method: "PUT", body: JSON.stringify({ correos }),
              });
              detalle?.refresh(seleccion.id);
              notifications.success("Copias asignadas.");
              ocupado = false;
              await popup.hide();
            } catch (error) {
              notifications.report(error);
            } finally {
              if (ocupado) {
                ocupado = false;
                popup.option("disabled", false);
              }
            }
          },
        } }] : []),
      ],
    }).dxPopup("instance");
    await popup.show();
  } catch (error) {
    notifications.report(error);
  } finally {
    actualizarBotones();
  }
}

export function initNotificacionesGrid() {
  if (grid) return;
  const puedeConsultar = tienePermiso("notificaciones", "consultar");
  const puedeAsignar = tienePermiso("notificaciones", "asignar");
  if (puedeConsultar || puedeAsignar) {
    detalle = createExpandableGridDetail({
      load: async id => (await apiRequest(resource + "/" + id + (puedeAsignar ? "/correos" : ""))).correos,
      itemText: correo => correo,
      loadingText: "Cargando correos...",
      emptyText: "No hay correos asignados.",
      title: "Correos asignados",
      errorText: "No fue posible cargar los correos.",
      notifications,
    });
  }
  grid = $("#notificaciones-grid").dxDataGrid({
    ...DEVEXTREME_CONFIG.dataGrid,
    ...DEVEXTREME_CONFIG.dataGridList,
    ...(detalle ? detalle.options : {}),
    dataSource: new DevExpress.data.CustomStore({ key: "id", load: () => apiRequest(resource) }),
    selection: { mode: "single" },
    searchPanel: { visible: true, placeholder: "Buscar notificación..." },
    errorRowEnabled: false,
    onDataErrorOccurred: event => notifications.report(event.error),
    onSelectionChanged: event => {
      actualizarBotones(event.selectedRowKeys);
    },
    columns: [
      { dataField: "id", visible: false },
      { dataField: "pagina", caption: "Página" },
      { dataField: "descripcion", caption: "Descripción" },
      { dataField: "activo", caption: "Activo", dataType: "boolean" },
    ],
  }).dxDataGrid("instance");

  const actions = "#notificaciones-actions";
  addGridAction(actions, "refresh", "Actualizar", async () => {
    try { await grid.refresh(); } catch (error) { notifications.report(error); }
  });
  if (tienePermiso("notificaciones", "modificar")) {
    modificarButton = addGridAction(actions, "edit", "Modificar", modificarNotificacion, true);
  }
  if (puedeAsignar) {
    asignarButton = addGridAction(actions, "email", "Asignar copias", () => abrirNotificacion(true), true);
  }
  if (puedeConsultar) {
    consultarButton = addGridAction(actions, "search", "Consultar", () => abrirNotificacion(false), true);
  }
  if (tienePermiso("notificaciones", "exportar")) {
    addGridAction(actions, "exportxlsx", "Exportar a Excel", async () => {
      try { await exportDataGridToExcel(grid, "notificaciones", "Notificaciones"); }
      catch (error) { notifications.report(error); }
    });
  }
}
