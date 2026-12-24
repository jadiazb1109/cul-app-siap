import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG, addGridAction, columnaEstadoActivo, conCargaNormal, createGridNotifications, exportDataGridToExcel } from "./devextreme-config.js";
import { tienePermiso } from "./permisos.js";
import { renderizarHistorial, validarHistorial } from "./historial-estados.js";
import { abrirDocumentosCsp } from "./solicitudes-documentos.js";
import { crearSeccionSesionesCsp, filtrarSesionesActivas } from "./sesiones-csp-consulta.js";

const notificaciones = createGridNotifications();
const campos = [
  ["periodo_id", "Período", "periodos"], ["estado_id", "Estado", "estados"],
  ["profesional_id", "Profesional", "profesionales"], ["motivo_id", "Motivo", "motivos"],
  ["motivo_descripcion", "Descripción del motivo", "texto"],
  ["tipo_identificacion_id", "Tipo de identificación", "tiposIdentificacion"],
  ["numero_identificacion", "Número de identificación"], ["nombre_completo", "Nombre completo"],
  ["correo", "Correo", "email"], ["telefono", "Teléfono"], ["direccion", "Dirección"],
  ["fecha_nacimiento", "Fecha de nacimiento", "fecha"], ["estado_civil_id", "Estado civil", "estadosCivil"],
  ["programa_id", "Programa", "programas"], ["semestre", "Semestre"],
  ["acudiente_tipo_identificacion_id", "Tipo de identificación del acudiente", "tiposIdentificacion"],
  ["acudiente_numero_identificacion", "Número de identificación del acudiente"],
  ["acudiente_nombre_completo", "Nombre completo del acudiente"], ["acudiente_telefono", "Teléfono del acudiente"],
  ["acudiente_correo", "Correo del acudiente", "email"], ["acudiente_direccion", "Dirección del acudiente"],
  ["acudiente_parentesco_id", "Parentesco del acudiente", "parentescos"],
];
const camposExpediente = campos.map(([campo]) => campo).filter(campo =>
  !["periodo_id", "estado_id", "profesional_id", "motivo_id", "motivo_descripcion"].includes(campo));

function itemFormulario([campo, etiqueta, tipo], opciones, datos) {
  const item = { dataField: campo, label: { text: etiqueta }, validationRules: [{ type: "required", message: `${etiqueta} es obligatorio.` }] };
  if (tipo && Array.isArray(opciones[tipo])) {
    item.editorType = "dxSelectBox";
    item.editorOptions = {
      dataSource: opciones[tipo].filter(row => row.activo || row.id === datos[campo]),
      valueExpr: "id", displayExpr: "descripcion", searchEnabled: true,
    };
  } else if (tipo === "fecha") {
    item.editorType = "dxDateBox";
    item.editorOptions = { type: "date", displayFormat: "dd/MM/yyyy", dateSerializationFormat: "yyyy-MM-dd" };
  } else if (tipo === "texto") {
    item.editorType = "dxTextArea";
    item.colSpan = 2;
  } else if (tipo === "email") {
    item.validationRules.push({ type: "email", message: `Ingrese un ${etiqueta.toLowerCase()} válido.` });
  }
  if (campo === "numero_identificacion" || campo === "acudiente_numero_identificacion") item.editorOptions = { maxLength: 40 };
  if (campo === "nombre_completo") item.editorOptions = { maxLength: 500 };
  if (campo === "motivo_descripcion") item.editorOptions = { height: 100 };
  return item;
}

function crearModulo(pageId, resource) {
  let grid;
  let botones = [];
  let ocupada = false;
  const permiso = accion => tienePermiso(pageId, "ver") && tienePermiso(pageId, accion);
  const permisoSesion = accion => tienePermiso("sesiones-csp-sesiones", "ver") && tienePermiso("sesiones-csp-sesiones", accion);
  const seleccion = () => grid.getSelectedRowsData()[0];

  async function actualizar() {
    try { await grid.refresh(); } catch (error) { notificaciones.report(error); }
  }

  async function abrir(modo) {
    const fila = modo === "adicionar" ? null : seleccion();
    if (modo !== "adicionar" && !fila) return;
    if (modo === "modificar" && !fila.activo) return;
    let opciones, datos, estados;
    try {
      [opciones, datos, estados] = await conCargaNormal(() => Promise.all([
        apiRequest(`${resource}/opciones`),
        fila ? apiRequest(`${resource}/${fila.id}${modo === "modificar" ? "/edicion" : ""}`) : Promise.resolve({}),
        modo === "consultar" ? apiRequest(`${resource}/${fila.id}/estados`).then(validarHistorial) : Promise.resolve([]),
      ]));
      if (!["periodos", "estados", "profesionales", "tiposIdentificacion", "programas", "estadosCivil", "motivos", "parentescos"].every(nombre => Array.isArray(opciones[nombre]))) {
        throw new Error("La respuesta de opciones CSP no es válida.");
      }
      if (!fila) datos.periodo_id = opciones.periodos.find(item => item.activo && item.es_actual)?.id;
    } catch (error) { notificaciones.report(error); return; }

    const host = $("<div>").appendTo("body");
    let form, busqueda, selector, seccionSesiones, version = 0, guardando = false;
    const lectura = modo === "consultar";

    async function buscarExpediente() {
      const q = String(busqueda.option("value") || "").trim();
      const actual = ++version;
      selector.option({ dataSource: [], value: null });
      form.updateData("expediente_id", null);
      if (q.length < 2) { notificaciones.error("Ingrese al menos dos caracteres."); return; }
      try {
        const resultados = await apiRequest(`${resource}/expedientes?${new URLSearchParams({ q })}`);
        if (!host[0].isConnected || actual !== version) return;
        if (!Array.isArray(resultados)) throw new Error("La respuesta de expedientes no es válida.");
        selector.option("dataSource", resultados);
        if (!resultados.length) notificaciones.info("No se encontraron expedientes.");
        else if (resultados.length === 50) notificaciones.info("Se muestran los primeros 50 resultados; refine la búsqueda.");
      } catch (error) { if (host[0].isConnected && actual === version) notificaciones.report(error); }
    }

    const popup = host.dxPopup({
      ...DEVEXTREME_CONFIG.gridPopup,
      title: `${lectura ? "Consultar" : fila ? "Modificar" : "Adicionar"} CSP`,
      width: 950, maxWidth: "95vw", height: "90vh",
      wrapperAttr: { class: "grid-edit-popup" },
      onShown: () => {
        if (seccionSesiones?.panel.is(":visible")) {
          seccionSesiones.grid.updateDimensions().catch(error => notificaciones.report(error));
        }
      },
      onHiding: event => { if (guardando) event.cancel = true; },
      onHidden: event => { version++; event.component.dispose(); host.remove(); },
      toolbarItems: [
        { widget: "dxButton", toolbar: "bottom", location: "after", options: {
          ...DEVEXTREME_CONFIG.modalSecondaryButton, text: lectura ? "Cerrar" : "Cancelar", onClick: () => popup.hide(),
        } },
        ...(!lectura ? [{ widget: "dxButton", toolbar: "bottom", location: "after", options: {
          ...DEVEXTREME_CONFIG.modalPrimaryButton, text: "Guardar", onClick: async event => {
            if (guardando) return;
            if (!fila && !datos.expediente_id) { notificaciones.error("Seleccione un expediente."); return; }
            const validacion = form.validate();
            if (!validacion.isValid) { notificaciones.error(validacion.brokenRules[0].message); return; }
            const payload = Object.fromEntries(campos.map(([campo]) => [campo, datos[campo]]));
            if (!fila) payload.expediente_id = datos.expediente_id;
            guardando = true;
            event.component.option("disabled", true);
            try {
              await apiRequest(fila ? `${resource}/${fila.id}` : resource, {
                method: fila ? "PUT" : "POST", body: JSON.stringify(payload),
              });
              for (const [campo] of campos) {
                if (typeof payload[campo] === "string" && datos[campo] === payload[campo]) {
                  form.updateData(campo, payload[campo].trim().toUpperCase());
                }
              }
              if (!fila) {
                guardando = false;
                popup.hide();
              }
              await actualizar();
              if (fila) {
                guardando = false;
                event.component.option("disabled", false);
              }
              notificaciones.success("Registro CSP guardado correctamente.");
            } catch (error) {
              guardando = false;
              event.component.option("disabled", false);
              notificaciones.error("No fue posible confirmar el guardado. Verifique la tabla antes de intentar nuevamente. " + error.message);
            }
          },
        } }] : []),
      ],
      contentTemplate: content => {
        const scroll = $("<div>").appendTo(content);
        const contenido = $("<div>").appendTo(scroll);
        if (!fila) {
          busqueda = $("<div>").appendTo(contenido).dxTextBox({
            ...DEVEXTREME_CONFIG.textBox, label: "Buscar expediente por identificación o nombre", maxLength: 180, valueChangeEvent: "input",
            onEnterKey: () => void buscarExpediente(),
            onValueChanged: () => { version++; if (selector) selector.option({ dataSource: [], value: null }); if (form) form.updateData("expediente_id", null); },
            buttons: [{ name: "buscar", location: "after", options: { icon: "search", hint: "Buscar expediente", onClick: () => void buscarExpediente() } }],
          }).dxTextBox("instance");
          selector = $("<div>").css("margin", "12px 0 20px").appendTo(contenido).dxSelectBox({
            ...DEVEXTREME_CONFIG.textBox, label: "Expediente", dataSource: [], valueExpr: "id",
            displayExpr: item => item ? `#${item.id} - ${item.estado} - ${item.tipo_identificacion} - ${item.numero_identificacion} - ${item.nombre_completo}` : "", searchEnabled: true,
            onSelectionChanged: event => {
              if (!form) return;
              const expediente = event.selectedItem;
              form.updateData("expediente_id", expediente?.id ?? null);
              for (const campo of camposExpediente) form.updateData(campo, expediente?.[campo] ?? null);
            },
          }).dxSelectBox("instance");
        } else {
          $("<p>").text(`Expediente #${datos.expediente_id} - ${datos.expediente_estado} - ${datos.expediente_tipo_identificacion} - ${datos.expediente_numero_identificacion} - ${datos.expediente_nombre_completo}`).appendTo(contenido);
        }
        form = $("<div>").appendTo(contenido).dxForm({
          ...DEVEXTREME_CONFIG.modalForm, formData: datos, readOnly: lectura, colCount: 2,
          items: [{ itemType: "group", caption: "Datos CSP", colSpan: 2, colCount: 10,
            items: campos.flatMap(campo => {
              const item = itemFormulario(campo, opciones, datos);
              if (campo[0] === "programa_id") item.colSpan = 7;
              else if (campo[0] === "semestre") item.colSpan = 3;
              else if (item.colSpan === 2 || campo[0] === "profesional_id" || campo[0] === "nombre_completo" || campo[0] === "acudiente_nombre_completo" || campo[0] === "correo") item.colSpan = 10;
              else item.colSpan = 5;
              return campo[0] === "motivo_id" ? [item, { itemType: "empty", colSpan: 5 }] : [item];
            }) },
            ...(lectura ? [{
              itemType: "group", caption: `Estados - ${estados.length} actualizaciones`,
              colSpan: 2, cssClass: "solicitudes-consulta-historial", items: [{
                itemType: "simple", label: { visible: false },
                template: (_data, target) => {
                  const historial = $("<div>", { "aria-live": "polite" }).appendTo(target);
                  const registros = estados.map(estado => ({ ...estado, fecha: estado.fecha.replace("T", " ").slice(0, 16) }));
                  renderizarHistorial(historial, registros, registros.length ? "" : "No hay cambios de estado registrados.");
                },
              }],
            }] : []),
          ],
        }).dxForm("instance");
        const vista = scroll.dxScrollView({ height: "100%", width: "100%" }).dxScrollView("instance");
        if (lectura) {
          seccionSesiones = crearSeccionSesionesCsp(contenido);
          if (!permisoSesion("ver")) {
            seccionSesiones.estado.text("No tiene permiso para consultar las sesiones.");
          } else {
            const actual = version;
            seccionSesiones.estado.text("Cargando sesiones...");
            apiRequest(`${resource}/${fila.id}/sesiones`).then(registros => {
              if (!host[0].isConnected || actual !== version) return;
              const activas = filtrarSesionesActivas(registros);
              seccionSesiones.estado.text("");
              seccionSesiones.grid.option("dataSource", activas);
              seccionSesiones.panel.show();
              return seccionSesiones.grid.updateDimensions();
            }).then(() => {
              if (host[0].isConnected && actual === version) return vista.update();
            }).catch(error => {
              if (!host[0].isConnected || actual !== version) return;
              seccionSesiones.panel.hide();
              seccionSesiones.estado.text("No fue posible cargar las sesiones.");
              notificaciones.report(error);
              vista.update().catch(updateError => notificaciones.report(updateError));
            });
          }
        }
      },
    }).dxPopup("instance");
    popup.show();
  }

  async function eliminar() {
    const fila = seleccion();
    if (!fila?.activo || ocupada) return;
    ocupada = true;
    try {
      if (!await DevExpress.ui.dialog.confirm("¿Desea eliminar este registro CSP?", "Confirmar eliminación")) return;
      await apiRequest(`${resource}/${fila.id}`, { method: "DELETE" });
      await actualizar();
      notificaciones.success("Registro CSP eliminado correctamente.");
    } catch (error) { notificaciones.report(error); } finally { ocupada = false; }
  }

  async function sesiones() {
    const fila = seleccion();
    if (!fila) return;
    let opciones, profesionalCsp;
    try {
      opciones = await conCargaNormal(() => apiRequest(`${resource}/opciones`));
      if (!Array.isArray(opciones?.profesionales)) throw new Error("La respuesta de profesionales no es válida.");
      profesionalCsp = opciones.profesionales.find(profesional => profesional.id === fila.profesional_id)?.descripcion;
      if (typeof profesionalCsp !== "string") throw new Error("No fue posible identificar el cargo y profesional del CSP.");
    }
    catch (error) { notificaciones.report(error); return; }
    const host = $("<div>").appendTo("body");
    let tabla, acciones = [], ocupado = false, sesionesModificadas = false;
    const endpoint = `${resource}/${fila.id}/sesiones`;
    const refrescar = async () => { try { await tabla.refresh(); } catch (error) { notificaciones.report(error); } };
    const botonesEstado = () => {
      if (!tabla) return;
      const registro = tabla.getSelectedRowsData()[0];
      acciones.forEach(({ boton, requiereActivo }) => boton.option("disabled", !registro || (requiereActivo && (!registro.activo || !fila.activo))));
    };
    async function formulario(modo) {
      let registro = modo === "adicionar" ? null : tabla.getSelectedRowsData()[0];
      if (modo !== "adicionar" && !registro) return;
      if (modo === "modificar" && (!fila.activo || !registro.activo)) return;
      if (modo === "consultar") {
        try { registro = await apiRequest(`${endpoint}/${registro.id}`); } catch (error) { notificaciones.report(error); return; }
      }
      const datos = registro ? { ...registro } : { periodo_id: opciones.periodos.find(item => item.activo && item.es_actual)?.id };
      const camposSesion = [["periodo_id", "Período", "periodos"], ["asistencia", "Asistencia"], ["temas", "Temas"], ["observaciones", "Observaciones", "texto"]];
      const lectura = modo === "consultar";
      const contenedor = $("<div>").appendTo("body");
      let form, guardando = false;
      const modal = contenedor.dxPopup({
        ...DEVEXTREME_CONFIG.gridPopup, title: `${lectura ? "Consultar" : registro ? "Modificar" : "Adicionar"} sesión`,
        width: 700, maxWidth: "95vw", height: "auto", maxHeight: "95vh",
        onHiding: event => { if (guardando) event.cancel = true; },
        onHidden: event => { event.component.dispose(); contenedor.remove(); },
        toolbarItems: [
          { widget: "dxButton", toolbar: "bottom", location: "after", options: { text: lectura ? "Cerrar" : "Cancelar", onClick: () => modal.hide() } },
          ...(!lectura ? [{ widget: "dxButton", toolbar: "bottom", location: "after", options: {
            ...DEVEXTREME_CONFIG.modalPrimaryButton, text: "Guardar", onClick: async event => {
              if (guardando) return;
              const validacion = form.validate();
              if (!validacion.isValid) { notificaciones.error(validacion.brokenRules[0].message); return; }
              const payload = Object.fromEntries(camposSesion.map(([campo]) => [campo, datos[campo]]));
              guardando = true;
              event.component.option("disabled", true);
              try {
                await apiRequest(registro ? `${endpoint}/${registro.id}` : endpoint, {
                  method: registro ? "PUT" : "POST", body: JSON.stringify(payload),
                });
                if (!registro) sesionesModificadas = true;
                guardando = false;
                modal.hide();
                await refrescar();
                notificaciones.success("Sesión guardada correctamente.");
              } catch (error) {
                guardando = false;
                event.component.option("disabled", false);
                notificaciones.error("No fue posible confirmar el guardado. Verifique la tabla antes de intentar nuevamente. " + error.message);
              }
            },
          } }] : []),
        ],
        contentTemplate: content => {
          form = $("<div>").appendTo(content).dxForm({
            ...DEVEXTREME_CONFIG.modalForm, formData: datos, readOnly: lectura, colCount: 2,
            items: camposSesion.map(campo => {
              const item = itemFormulario(campo, opciones, datos);
              if (campo[0] === "temas") item.colSpan = 2;
              if (campo[0] === "observaciones") item.editorOptions = { height: 160 };
              return item;
            }),
          }).dxForm("instance");
        },
      }).dxPopup("instance");
      modal.show();
    }
    const popup = host.dxPopup({
      ...DEVEXTREME_CONFIG.gridPopup, title: `Sesiones CSP #${fila.id}`, width: 1100, maxWidth: "95vw", height: "80vh",
      wrapperAttr: { class: "grid-detail-popup" },
      onHidden: event => {
        event.component.dispose(); host.remove();
        if (sesionesModificadas) void actualizar();
      },
      toolbarItems: [{ widget: "dxButton", toolbar: "bottom", location: "after", options: { text: "Cerrar", onClick: () => popup.hide() } }],
      contentTemplate: content => {
        const scroll = $("<div>").appendTo(content).dxScrollView({ height: "100%" }).dxScrollView("instance");
        const container = scroll.content();
        const campoLectura = (dataField, text, colSpan = 1) => ({
          dataField, label: { text }, colSpan, editorOptions: { ...DEVEXTREME_CONFIG.textBox },
        });
        const barra = $("<div>", { class: "admin-page-actions" }).css({ justifyContent: "flex-end", marginBottom: "18px" }).appendTo(container);
        $("<div>").appendTo(container).dxAccordion({
          items: [{ title: "Información del expediente", tipo: "expediente" }, { title: "Información del CSP", tipo: "csp" }],
          collapsible: true, multiple: true, selectedItems: [],
          itemTemplate: (item, _index, element) => {
            const resumen = $("<div>").appendTo(element).dxForm({
              ...DEVEXTREME_CONFIG.modalForm, formData: item.tipo === "csp" ? { ...fila, profesional: profesionalCsp } : fila,
              readOnly: true, colCount: 2,
              items: item.tipo === "expediente" ? [
                campoLectura("expediente_id", "Expediente"), campoLectura("expediente_estado", "Estado"),
                campoLectura("expediente_tipo_identificacion", "Tipo de identificación"),
                campoLectura("expediente_numero_identificacion", "Número de identificación"),
                campoLectura("expediente_nombre_completo", "Nombre completo", 2),
              ] : [
                campoLectura("id", "CSP"),
                { dataField: "fecha", label: { text: "Fecha" }, editorType: "dxDateBox",
                  editorOptions: { ...DEVEXTREME_CONFIG.textBox, type: "datetime", displayFormat: "yyyy-MM-dd HH:mm" } },
                campoLectura("periodo", "Período"),
                campoLectura("estado", "Estado"), campoLectura("profesional", "Profesional"),
                campoLectura("usuario", "Usuario"),
                campoLectura("motivo", "Motivo", 2),
                { dataField: "motivo_descripcion", label: { text: "Descripción del motivo" }, colSpan: 2,
                  editorType: "dxTextArea", editorOptions: { height: 100 } },
              ],
            });
            if (item.tipo === "expediente") {
              const detalle = $("<div>", { "aria-live": "polite" }).appendTo(element);
              if (!tienePermiso("expedientes", "ver") ||
                  !(tienePermiso("expedientes", "consultar") || tienePermiso("expedientes", "modificar"))) {
                detalle.text("No tiene permiso para consultar los datos adicionales del expediente.");
                return;
              }
              detalle.text("Cargando datos del expediente...");
              Promise.all([
                apiRequest(`/admin/expedientes/${fila.expediente_id}`),
                apiRequest("/admin/expedientes-opciones"),
              ]).then(([expediente, catalogos]) => {
                if (!detalle[0].isConnected) return;
                if (!expediente || typeof expediente !== "object" || Array.isArray(expediente)) {
                  throw new Error("La respuesta del expediente no es válida.");
                }
                const datos = { ...expediente };
                for (const [campo, catalogo] of Object.entries({
                  periodo_id: "periodos", estado_id: "estados", profesional_id: "profesionales",
                  tipo_identificacion_id: "tiposIdentificacion", estado_civil_id: "estadosCivil",
                  genero_id: "generos", programa_id: "programas",
                  acudiente_tipo_identificacion_id: "tiposIdentificacion", acudiente_parentesco_id: "parentescos",
                })) {
                  if (!Array.isArray(catalogos?.[catalogo])) throw new Error("La respuesta de catálogos de expedientes no es válida.");
                  if (datos[campo] == null) continue;
                  const referencia = catalogos[catalogo].find(valor => valor.id === datos[campo]);
                  if (!referencia || typeof referencia.descripcion !== "string") throw new Error(`No fue posible identificar ${campo} del expediente.`);
                  datos[campo] = referencia.descripcion;
                }
                const fecha = (dataField, text, type = "date") => ({
                  dataField, label: { text }, editorType: "dxDateBox",
                  editorOptions: { ...DEVEXTREME_CONFIG.textBox, type, displayFormat: type === "date" ? "yyyy-MM-dd" : "yyyy-MM-dd HH:mm" },
                });
                detalle.empty();
                $("<div>").appendTo(detalle).dxForm({
                  ...DEVEXTREME_CONFIG.modalForm, formData: datos, readOnly: true, colCount: 1,
                  items: [
                    { itemType: "group", colCount: 2, items: [
                      campoLectura("id", "Expediente"), campoLectura("estado_id", "Estado"),
                      campoLectura("periodo_id", "Período"), campoLectura("profesional_id", "Profesional"),
                      fecha("fecha", "Fecha", "datetime"),
                    ] },
                    { itemType: "group", caption: "Datos personales", colCount: 6, items: [
                      campoLectura("tipo_identificacion_id", "Tipo de identificación", 3),
                      campoLectura("numero_identificacion", "Número de identificación", 3),
                      campoLectura("lugar_expedicion_identificacion", "Lugar de expedición", 6),
                      campoLectura("nombre_completo", "Nombre completo", 6),
                      { ...fecha("fecha_nacimiento", "Fecha de nacimiento"), colSpan: 2 },
                      campoLectura("estado_civil_id", "Estado civil", 2),
                      campoLectura("genero_id", "Género", 2),
                    ] },
                    { itemType: "group", caption: "Datos académicos y de contacto", colCount: 6, items: [
                      campoLectura("programa_id", "Programa", 4), campoLectura("semestre", "Semestre", 2),
                      campoLectura("correo", "Correo electrónico", 3), campoLectura("telefono", "Teléfono", 3),
                      campoLectura("direccion", "Dirección", 6),
                    ] },
                    { itemType: "group", caption: "Datos del acudiente", colCount: 2, items: [
                      campoLectura("acudiente_tipo_identificacion_id", "Tipo de identificación del acudiente"),
                      campoLectura("acudiente_numero_identificacion", "Número de identificación del acudiente"),
                      campoLectura("acudiente_nombre_completo", "Nombre completo del acudiente", 2),
                      campoLectura("acudiente_telefono", "Teléfono del acudiente"),
                      campoLectura("acudiente_correo", "Correo del acudiente"),
                      campoLectura("acudiente_direccion", "Dirección del acudiente", 2),
                      campoLectura("acudiente_parentesco_id", "Parentesco del acudiente"),
                    ] },
                  ],
                });
                resumen.hide();
                scroll.update().catch(error => notificaciones.report(error));
              }).catch(error => {
                if (!detalle[0].isConnected) return;
                detalle.text("No fue posible cargar los datos adicionales del expediente.");
                notificaciones.report(error);
                scroll.update().catch(updateError => notificaciones.report(updateError));
              });
            }
          },
          onSelectionChanged: () => {
            scroll.update().catch(error => notificaciones.report(error));
            if (tabla) tabla.updateDimensions().catch(error => notificaciones.report(error));
          },
        });
        const panel = $("<div>", { class: "panel documentos-grid-panel dx-card dx-theme-background-color dx-theme-text-color" }).appendTo(container);
        tabla = $("<div>").appendTo(panel).dxDataGrid({
          ...DEVEXTREME_CONFIG.dataGrid, ...DEVEXTREME_CONFIG.dataGridList,
          dataSource: new DevExpress.data.CustomStore({ key: "id", load: () => apiRequest(endpoint) }),
          selection: { mode: "single" }, searchPanel: { visible: true }, errorRowEnabled: false,
          onDataErrorOccurred: event => notificaciones.report(event.error),
          onSelectionChanged: botonesEstado, onContentReady: botonesEstado,
          masterDetail: {
            enabled: true,
            template: (container, options) => {
              const item = $("<li>").appendTo($("<ul>").appendTo(container));
              $("<strong>").text("Observaciones").appendTo(item);
              $("<div>").css({ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }).text(options.data.observaciones).appendTo(item);
            },
          },
          columns: [
            { dataField: "fecha", caption: "Fecha", dataType: "datetime" }, { dataField: "periodo", caption: "Período" },
            { dataField: "asistencia", caption: "Asistencia" }, { dataField: "temas", caption: "Temas" },
            { dataField: "observaciones", caption: "Observaciones", visible: false },
            { dataField: "usuario", caption: "Usuario" }, columnaEstadoActivo(),
          ],
        }).dxDataGrid("instance");
        addGridAction(barra, "refresh", "Actualizar", refrescar);
        if (permisoSesion("adicionar") && fila.activo) addGridAction(barra, "add", "Adicionar", () => void formulario("adicionar"));
        if (permisoSesion("modificar")) acciones.push({ boton: addGridAction(barra, "edit", "Modificar", () => void formulario("modificar"), true), requiereActivo: true });
        if (permisoSesion("consultar")) acciones.push({ boton: addGridAction(barra, "search", "Consultar", () => void formulario("consultar"), true), requiereActivo: false });
        if (permisoSesion("eliminar")) acciones.push({ boton: addGridAction(barra, "trash", "Eliminar", async () => {
          const registro = tabla.getSelectedRowsData()[0];
          if (!registro?.activo || !fila.activo || ocupado) return;
          ocupado = true;
          try {
            if (!await DevExpress.ui.dialog.confirm("¿Desea eliminar esta sesión?", "Confirmar eliminación")) return;
            await apiRequest(`${endpoint}/${registro.id}`, { method: "DELETE" });
            sesionesModificadas = true;
            await refrescar();
            notificaciones.success("Sesión eliminada correctamente.");
          } catch (error) { notificaciones.report(error); } finally { ocupado = false; }
        }, true), requiereActivo: true });
        if (permisoSesion("exportar")) addGridAction(barra, "exportxlsx", "Exportar", async () => {
          try { await exportDataGridToExcel(tabla, "sesiones_csp", "Sesiones CSP"); } catch (error) { notificaciones.report(error); }
        });
      },
    }).dxPopup("instance");
    popup.show();
  }

  return function iniciar() {
    if (grid) return;
    grid = $(`#${pageId}-grid`).dxDataGrid({
      ...DEVEXTREME_CONFIG.dataGrid, ...DEVEXTREME_CONFIG.dataGridList,
      dataSource: new DevExpress.data.CustomStore({ key: "id", load: () => apiRequest(resource) }),
      selection: { mode: "single" }, searchPanel: { visible: true, placeholder: "Buscar CSP..." }, errorRowEnabled: false,
      onDataErrorOccurred: event => notificaciones.report(event.error),
      onSelectionChanged: event => botones.forEach(({ boton, requiereActivo }) => boton.option("disabled", event.selectedRowKeys.length !== 1 || (requiereActivo && !event.selectedRowsData[0]?.activo))),
      masterDetail: {
        enabled: true,
        template: (container, options) => {
          const list = $("<ul>").appendTo(container);
          [["Motivo", options.data.motivo], ["Descripción del motivo", options.data.motivo_descripcion]].forEach(([etiqueta, valor]) => {
            const item = $("<li>").appendTo(list);
            $("<strong>").text(etiqueta).appendTo(item);
            $("<div>").css({ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }).text(valor).appendTo(item);
          });
        },
      },
      columns: [
        { dataField: "expediente_id", caption: "Expediente" }, { dataField: "fecha", caption: "Fecha", dataType: "datetime" },
        { dataField: "periodo", caption: "Período" }, { dataField: "estado", caption: "Estado" },
        { dataField: "cantidad_sesiones", caption: "Sesiones", dataType: "number" },
        { dataField: "profesional", caption: "Profesional" }, { dataField: "numero_identificacion", caption: "Identificación" },
        { dataField: "nombre_completo", caption: "Nombre completo" },
        { dataField: "usuario", caption: "Usuario" }, columnaEstadoActivo(),
      ],
    }).dxDataGrid("instance");
    const barra = `#${pageId}-actions`;
    addGridAction(barra, "refresh", "Actualizar", actualizar);
    if (permiso("adicionar")) addGridAction(barra, "add", "Adicionar", () => void abrir("adicionar"));
    if (permiso("modificar")) botones.push({ boton: addGridAction(barra, "edit", "Modificar", () => void abrir("modificar"), true), requiereActivo: true });
    if (permiso("consultar")) botones.push({ boton: addGridAction(barra, "search", "Consultar", () => void abrir("consultar"), true), requiereActivo: false });
    if (permiso("eliminar")) botones.push({ boton: addGridAction(barra, "trash", "Eliminar", () => void eliminar(), true), requiereActivo: true });
    if (permisoSesion("ver")) botones.push({ boton: addGridAction(barra, "comment", "Sesiones", () => void sesiones(), true), requiereActivo: false });
    if (tienePermiso("sesiones-csp-documentos", "ver")) botones.push({
      boton: addGridAction(barra, "attach", "Documentos", () => {
        const fila = seleccion();
        if (fila) void abrirDocumentosCsp(fila.id, resource, fila.activo);
      }, true), requiereActivo: false,
    });
    if (permiso("exportar")) addGridAction(barra, "exportxlsx", "Exportar", async () => {
      try { await exportDataGridToExcel(grid, "csp", "CSP"); } catch (error) { notificaciones.report(error); }
    });
  };
}

export const initSesionesCspGrid = crearModulo("sesiones-csp", "/admin/sesiones-csp");
export const initProfesionalSesionesCspGrid = crearModulo("profesional-sesiones-csp", "/admin/profesional/sesiones-csp");
