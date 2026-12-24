import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG, addGridAction, conCargaNormal, createGridNotifications, exportDataGridToExcel } from "./devextreme-config.js";
import { tienePermiso } from "./permisos.js";
import { abrirDocumentosSolicitud } from "./solicitudes-documentos.js";
import { abrirGestionesSolicitud } from "./solicitudes-gestiones.js";
import { renderizarHistorial, validarHistorial } from "./historial-estados.js";
import { renderizarConsultaExpediente } from "./consulta-expediente.js";
import { abrirResultadosSolicitud } from "./solicitudes-resultados.js";

const resource = "/admin/expedientes";
const notifications = createGridNotifications();
let gridGeneral;
let opciones;
let popupAbierto = false;

const campos = [
  "periodo_id", "estado_id", "profesional_id", "tipo_identificacion_id", "numero_identificacion",
  "lugar_expedicion_identificacion", "nombre_completo", "fecha_nacimiento", "estado_civil_id",
  "genero_id", "programa_id", "semestre", "correo", "telefono", "direccion", "info_conquien_vive",
  "info_cuantos_hijos", "info_familia_cambios_factor", "info_familia_dinamica", "info_seguridad_medica",
  "info_sisben", "info_eps", "info_diagnostico", "info_tratamiento",
  "acudiente_nombre_completo", "acudiente_telefono", "acudiente_parentesco_id",
  "acudiente_tipo_identificacion_id", "acudiente_numero_identificacion", "acudiente_correo", "acudiente_direccion",
];

function fechaLocal(valor) {
  if (!valor) return null;
  if (typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor)) return valor;
  const fecha = valor instanceof Date ? valor : new Date(valor);
  if (Number.isNaN(fecha.getTime())) throw new Error("La fecha de nacimiento no es válida.");
  const dos = numero => String(numero).padStart(2, "0");
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`;
}

function selector(campo, texto, lista, datos, obligatorio = false) {
  const valores = lista.filter(item => item.activo || item.id === datos[campo]);
  return {
    dataField: campo,
    label: { text: texto },
    editorType: "dxSelectBox",
    editorOptions: {
      ...DEVEXTREME_CONFIG.textBox, dataSource: valores, valueExpr: "id",
      displayExpr: item => item ? `${item.descripcion}${item.activo ? "" : " (Inactivo)"}` : "",
      placeholder: "Seleccione", noDataText: "No hay datos disponibles",
      searchEnabled: true, showClearButton: !obligatorio,
    },
    validationRules: obligatorio ? [{ type: "required", message: `${texto} es obligatorio.` }] : [],
  };
}

function texto(campo, nombre, maxLength, obligatorio = false) {
  return {
    dataField: campo, label: { text: nombre },
    editorOptions: { ...DEVEXTREME_CONFIG.textBox, maxLength },
    validationRules: obligatorio ? [{ type: "required", message: `${nombre} es obligatorio.` }] : [],
  };
}

async function cargarOpcionesExpedientes() {
  const resultado = await apiRequest(`${resource}-opciones`);
  for (const nombre of ["periodos", "estados", "profesionales", "tiposIdentificacion", "estadosCivil", "generos", "programas", "parentescos", "eps"]) {
    if (!Array.isArray(resultado?.[nombre]) ||
        !resultado[nombre].every(item => Number.isSafeInteger(item.id) && typeof item.descripcion === "string" && typeof item.activo === "boolean")) {
      throw new Error("La respuesta de catálogos de expedientes no es válida.");
    }
  }
  return resultado;
}

export async function abrirExpedienteDesdeSolicitud(solicitud, guardar, alGuardar) {
  await abrirFormulario("adicionar", solicitud, { guardar, alGuardar });
}

async function abrirFormulario(modo, registro, desdeSolicitud = null, gridOrigen = gridGeneral, profesional = false) {
  if (popupAbierto) return;
  popupAbierto = true;
  let datos;
  let estados;
  try {
    opciones = await conCargaNormal(cargarOpcionesExpedientes);
    if (modo === "adicionar") {
      const actual = opciones.periodos.find(item => item.es_actual && item.activo);
      const activo = (lista, id) => lista.some(item => item.id === id && item.activo) ? id : null;
      datos = desdeSolicitud ? {
        periodo_id: activo(opciones.periodos, registro.periodo_id) ?? actual?.id ?? null,
        profesional_id: activo(opciones.profesionales, registro.profesional_id),
        tipo_identificacion_id: activo(opciones.tiposIdentificacion, registro.tipo_identificacion_id),
        numero_identificacion: registro.numero_identificacion,
        nombre_completo: registro.nombre_completo,
        programa_id: activo(opciones.programas, registro.programa_id),
        correo: registro.correo, telefono: registro.telefono,
      } : { periodo_id: actual?.id ?? null };
    } else {
      [datos, estados] = await conCargaNormal(() => Promise.all([
        apiRequest(`${resource}/${registro.id}`),
        modo === "consultar" ? apiRequest(`${resource}/${registro.id}/estados`).then(validarHistorial) : Promise.resolve([]),
      ]));
    }
  } catch (error) {
    popupAbierto = false;
    notifications.report(error);
    return;
  }
  const host = $("<div>").appendTo("body");
  let form;
  let guardando = false;
  let cerrado = false;
  const soloLectura = modo === "consultar";
  const titulo = modo === "adicionar" ? "Adicionar expediente" : modo === "modificar" ? "Modificar expediente" : "Consultar expediente";
  const popup = host.dxPopup({
    ...DEVEXTREME_CONFIG.gridPopup,
    title: soloLectura ? `Consultar expediente #${registro.id}` : titulo,
    width: soloLectura ? 850 : 950, maxWidth: "95vw", height: soloLectura ? "85vh" : "90vh",
    wrapperAttr: { class: "grid-detail-popup" },
    onHiding: event => { if (guardando) event.cancel = true; },
    onHidden: event => { cerrado = true; popupAbierto = false; event.component.dispose(); host.remove(); },
    toolbarItems: [{
      widget: "dxButton", toolbar: "bottom", location: "after",
      options: { ...DEVEXTREME_CONFIG.modalSecondaryButton, text: soloLectura ? "Cerrar" : "Cancelar", onClick: () => popup.hide() },
    }, ...(!soloLectura ? [{
      widget: "dxButton", toolbar: "bottom", location: "after",
      options: { ...DEVEXTREME_CONFIG.modalPrimaryButton, text: "Guardar", onClick: async event => {
        const validacion = form.validate();
        if (!validacion.isValid) {
          notifications.error(validacion.brokenRules?.[0]?.message || "Revise los campos del expediente.");
          return;
        }
        guardando = true;
        event.component.option("disabled", true);
        let guardado = false;
        try {
          const valores = form.option("formData");
          const body = Object.fromEntries(campos.map(campo => [campo, valores[campo] ?? null]));
          body.fecha_nacimiento = fechaLocal(body.fecha_nacimiento);
          if (desdeSolicitud) await desdeSolicitud.guardar(body);
          else await apiRequest(modo === "adicionar" ? resource : `${resource}/${registro.id}`, {
            method: modo === "adicionar" ? "POST" : "PUT", body: JSON.stringify(body),
          });
          guardado = true;
          if (modo === "modificar") {
            for (const [campo, valor] of Object.entries(body)) {
              if (campo !== "fecha_nacimiento" && typeof valor === "string" && valores[campo] === valor) {
                form.updateData(campo, valor.trim().toUpperCase() || null);
              }
            }
          }
          if (modo === "adicionar") {
            guardando = false;
            popup.hide();
          }
          if (desdeSolicitud) await desdeSolicitud.alGuardar();
          if (gridOrigen) await gridOrigen.refresh();
          notifications.success(desdeSolicitud ? "Expediente creado y asignado" : modo === "adicionar" ? "Expediente creado" : "Expediente actualizado");
        } catch (error) {
          if (guardado) notifications.error("El expediente se guardó, pero no fue posible actualizar la tabla: " + error.message);
          else notifications.report(error);
        } finally {
          guardando = false;
          if (host[0].isConnected) event.component.option("disabled", false);
        }
      } },
    }] : [])],
    contentTemplate: function (content) {
      const renderizarFormulario = target => {
      const scroll = $("<div>").appendTo(target).dxScrollView({ height: "100%" }).dxScrollView("instance");
      const container = soloLectura
        ? $("<div>", { class: "solicitudes-consulta-tab-content" }).appendTo(scroll.content())
        : scroll.content();
      const grupos = [
        { itemType: "group", colCount: 2, items: [
          selector("periodo_id", "Período", opciones.periodos, datos, !soloLectura),
          selector("estado_id", "Estado", opciones.estados, datos, !soloLectura),
          selector("profesional_id", "Profesional", opciones.profesionales, datos, !soloLectura),
          ...(soloLectura ? [{ dataField: "fecha", label: { text: "Fecha" }, editorType: "dxDateBox",
            editorOptions: { ...DEVEXTREME_CONFIG.textBox, type: "datetime", displayFormat: "yyyy-MM-dd HH:mm" } }] : []),
        ] },
        { itemType: "group", caption: "Datos personales", colCount: 2, items: [
          selector("tipo_identificacion_id", "Tipo de identificación", opciones.tiposIdentificacion, datos, !soloLectura),
          texto("numero_identificacion", "Número de identificación", 40, !soloLectura),
          { ...texto("lugar_expedicion_identificacion", "Lugar de expedición", 180), colSpan: 2 },
          { ...texto("nombre_completo", "Nombre completo", 180, !soloLectura), colSpan: 2 },
          { itemType: "group", colSpan: 2, colCount: 3, items: [
            { dataField: "fecha_nacimiento", label: { text: "Fecha de nacimiento" }, editorType: "dxDateBox",
              editorOptions: { ...DEVEXTREME_CONFIG.textBox, type: "date", displayFormat: "yyyy-MM-dd", showClearButton: true } },
            selector("estado_civil_id", "Estado civil", opciones.estadosCivil, datos),
            selector("genero_id", "Género", opciones.generos, datos),
          ] },
        ] },
        { itemType: "group", caption: "Datos académicos y de contacto", colCount: 2, items: [
          { itemType: "group", colSpan: 2, colCount: 3, items: [
            { ...selector("programa_id", "Programa", opciones.programas, datos), colSpan: 2 },
            texto("semestre", "Semestre", 40),
          ] },
          { ...texto("correo", "Correo electrónico", 160), validationRules: [{ type: "email", message: "Ingrese un correo electrónico válido." }] },
          texto("telefono", "Teléfono", 30),
          texto("direccion", "Dirección", 250),
        ] },
        { itemType: "group", caption: "Datos del acudiente y familiar", colCount: 2, items: [
          selector("acudiente_tipo_identificacion_id", "Tipo de identificación del acudiente", opciones.tiposIdentificacion, datos),
          texto("acudiente_numero_identificacion", "Número de identificación del acudiente", 40),
          { ...texto("acudiente_nombre_completo", "Nombre completo del acudiente", 500), colSpan: 2 },
          texto("acudiente_telefono", "Teléfono del acudiente", 500),
          { ...texto("acudiente_correo", "Correo del acudiente", 500), validationRules: [{ type: "email", message: "Ingrese un correo válido." }] },
          { ...texto("acudiente_direccion", "Dirección del acudiente", 500), colSpan: 2 },
          selector("acudiente_parentesco_id", "Parentesco del acudiente", opciones.parentescos, datos),
          texto("info_conquien_vive", "Con quién vive", 255),
          texto("info_cuantos_hijos", "Cuántos hijos", 10),
          texto("info_familia_cambios_factor", "Cambios o factores familiares", 255),
          texto("info_familia_dinamica", "Dinámica familiar", 255),
          texto("info_seguridad_medica", "Seguridad médica", 255),
          { dataField: "info_sisben", label: { text: "Sisbén" }, editorType: "dxSelectBox",
            editorOptions: { ...DEVEXTREME_CONFIG.textBox, dataSource: [
              { id: true, descripcion: "Sí" }, { id: false, descripcion: "No" },
            ], valueExpr: "id", displayExpr: "descripcion", placeholder: "Seleccione",
            noDataText: "No hay datos disponibles", showClearButton: true } },
          selector("info_eps", "EPS", opciones.eps, datos),
          texto("info_diagnostico", "Diagnóstico", 255),
          texto("info_tratamiento", "Tratamiento", 255),
        ] },
      ];
      const datosFormulario = { ...datos };
      if (soloLectura) {
        grupos.push({
          itemType: "group", caption: `Estados - ${estados.length} actualizaciones`,
          cssClass: "solicitudes-consulta-historial", items: [{
            itemType: "simple", label: { visible: false },
            template: (_data, target) => {
              const historial = $("<div>", { "aria-live": "polite" }).appendTo(target);
              const registros = estados.map(estado => ({ ...estado, fecha: estado.fecha.replace("T", " ").slice(0, 16) }));
              renderizarHistorial(historial, registros, registros.length ? "" : "No hay cambios de estado registrados.");
            },
          }],
        });
        for (const [campo, lista] of Object.entries({
          periodo_id: opciones.periodos, estado_id: opciones.estados, profesional_id: opciones.profesionales,
          tipo_identificacion_id: opciones.tiposIdentificacion, estado_civil_id: opciones.estadosCivil,
          acudiente_tipo_identificacion_id: opciones.tiposIdentificacion,
          genero_id: opciones.generos, programa_id: opciones.programas, acudiente_parentesco_id: opciones.parentescos,
          info_eps: opciones.eps,
        })) {
          datosFormulario[campo] = lista.find(item => item.id === datos[campo])?.descripcion ?? null;
        }
        datosFormulario.info_sisben = datos.info_sisben == null ? null : datos.info_sisben ? "Sí" : "No";
        const prepararLectura = item => {
          if (item.items) item.items.forEach(prepararLectura);
          if (item.editorType === "dxSelectBox") {
            item.editorType = "dxTextBox";
            item.editorOptions = { ...DEVEXTREME_CONFIG.textBox };
          }
        };
        grupos.forEach(prepararLectura);
      }
      form = $("<div>").appendTo(container).dxForm({
        ...DEVEXTREME_CONFIG.modalForm, formData: datosFormulario, readOnly: soloLectura, items: grupos,
      }).dxForm("instance");
      };
      if (soloLectura) renderizarConsultaExpediente(content, registro.id, renderizarFormulario, () => cerrado, profesional);
      else renderizarFormulario(content);
    },
  }).dxPopup("instance");
  popup.show();
}

function crearInicializadorExpedientes(prefijo, profesional) {
  let grid;
  let iniciando;
  return function initGrid() {
  const cargarOpciones = !profesional || tienePermiso("expedientes", "ver");
  if (grid) {
    return Promise.all([cargarOpciones ? cargarOpcionesExpedientes() : Promise.resolve(null), grid.refresh()]).then(([actualizadas]) => {
      if (actualizadas) opciones = actualizadas;
    });
  }
  if (iniciando) return iniciando;
  iniciando = (async () => {
    if (cargarOpciones) opciones = await cargarOpcionesExpedientes();
    let modificar;
    let consultar;
    let documentos;
    let gestiones;
    let test;
    grid = $("#" + prefijo + "-grid").dxDataGrid({
      ...DEVEXTREME_CONFIG.dataGrid, ...DEVEXTREME_CONFIG.dataGridList,
      dataSource: new DevExpress.data.CustomStore({
        key: "id", load: () => apiRequest(profesional ? "/admin/profesional/expedientes" : resource),
      }),
      selection: { mode: "single" }, searchPanel: { visible: true, placeholder: "Buscar expediente..." },
      errorRowEnabled: false, onDataErrorOccurred: event => notifications.report(event.error),
      onSelectionChanged: event => {
        const deshabilitado = event.selectedRowKeys.length !== 1;
        [modificar, consultar, documentos, gestiones, test].forEach(boton => boton?.option("disabled", deshabilitado));
      },
      columns: [
        { dataField: "id", caption: "ID" },
        { dataField: "fecha", caption: "Fecha", dataType: "datetime", format: "yyyy-MM-dd HH:mm" },
        { dataField: "periodo", caption: "Período" }, { dataField: "estado", caption: "Estado" },
        { dataField: "profesional_nombre", caption: "Profesional" }, { dataField: "tipo_identificacion", caption: "Tipo de identificación" },
        { dataField: "numero_identificacion", caption: "Número de identificación" },
        { dataField: "nombre_completo", caption: "Nombre completo" }, { dataField: "programa", caption: "Programa" },
        { dataField: "usuario", caption: "Usuario" },
      ],
    }).dxDataGrid("instance");
    if (!profesional) gridGeneral = grid;
    const seleccionado = () => grid.getSelectedRowsData()[0];
    const acciones = "#" + prefijo + "-actions";
    addGridAction(acciones, "refresh", "Actualizar", async () => {
      try { await grid.refresh(); } catch (error) { notifications.report(error); }
    });
    const permisoExpediente = accion => tienePermiso("expedientes", "ver") && tienePermiso("expedientes", accion);
    if (permisoExpediente("adicionar")) addGridAction(acciones, "add", "Adicionar", () => void abrirFormulario("adicionar", undefined, null, grid));
    if (permisoExpediente("modificar")) modificar = addGridAction(acciones, "edit", "Modificar", () => {
      const item = seleccionado(); if (item) void abrirFormulario("modificar", item, null, grid);
    }, true);
    if (permisoExpediente("consultar")) consultar = addGridAction(acciones, "search", "Consultar", () => {
      const item = seleccionado(); if (item) void abrirFormulario("consultar", item, null, grid, profesional);
    }, true);
    if (tienePermiso("expedientes-documentos", "ver")) documentos = addGridAction(acciones, "attach", "Documentos", () => {
      const item = seleccionado(); if (item) void abrirDocumentosSolicitud(item.id, true);
    }, true);
    if (tienePermiso("expedientes-gestiones", "ver")) gestiones = addGridAction(acciones, "comment", "Gestiones", () => {
      const item = seleccionado(); if (item) void abrirGestionesSolicitud(item, true);
    }, true);
    if (tienePermiso("expedientes-test", "ver")) test = addGridAction(acciones, "bulletlist", "Test", async () => {
      const item = seleccionado();
      if (!item) return;
      test.option("disabled", true);
      try { await abrirResultadosSolicitud(item.id, profesional, async () => {}, null, true); }
      catch (error) { notifications.report(error); }
      finally { test.option("disabled", grid.getSelectedRowKeys().length !== 1); }
    }, true);
    if (permisoExpediente("exportar")) addGridAction(acciones, "exportxlsx", "Exportar a Excel", async () => {
      try { await exportDataGridToExcel(grid, "expedientes", "Expedientes"); } catch (error) { notifications.report(error); }
    });
  })().catch(error => notifications.report(error)).finally(() => { iniciando = null; });
  return iniciando;
  };
}

export const initExpedientesGrid = crearInicializadorExpedientes("expedientes", false);
export const initExpedientesProfesionalGrid = crearInicializadorExpedientes("profesional-expedientes", true);
