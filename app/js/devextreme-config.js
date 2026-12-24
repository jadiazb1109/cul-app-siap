const FORM_LABEL_MODE = "static";

let cargasIniciales = 1;
let cargasNormales = 0;
let panelCargaNormal;
let cargaPagina;

function actualizarCargaNormal() {
  const visible = cargasNormales > 0 && cargasIniciales === 0;
  if (visible && !panelCargaNormal) {
    panelCargaNormal = $("<div>").appendTo("body").dxLoadPanel({
      message: "Procesando...",
      shading: true,
      hideOnOutsideClick: false,
      position: { of: window },
      animation: { show: null, hide: null },
    }).dxLoadPanel("instance");
  }
  if (panelCargaNormal) panelCargaNormal.option("visible", visible);
}

export function iniciarCargaInicial() {
  if (cargasIniciales === 0) window.dispatchEvent(new Event("siap:carga-inicial:iniciar"));
  cargasIniciales++;
  actualizarCargaNormal();
  document.getElementById("carga-inicial").classList.remove("hidden");
}

export function finalizarCargaInicial() {
  if (cargasIniciales > 0 && --cargasIniciales === 0) {
    document.getElementById("carga-inicial").classList.add("hidden");
    window.dispatchEvent(new Event("siap:carga-inicial:finalizar"));
    actualizarCargaNormal();
  }
}

export function iniciarCargaNormal() {
  cargasNormales++;
  actualizarCargaNormal();
}

export function finalizarCargaNormal() {
  if (cargasNormales > 0) cargasNormales--;
  actualizarCargaNormal();
}

export async function conCargaNormal(action) {
  iniciarCargaNormal();
  try {
    return await action();
  } finally {
    finalizarCargaNormal();
  }
}

export function iniciarCargaPagina() {
  iniciarCargaInicial();
  const pagina = { pendientes: 0, lista: false, cerrada: false, temporizador: null };
  cargaPagina = pagina;
  const cerrar = () => {
    if (pagina.cerrada) return;
    pagina.cerrada = true;
    clearTimeout(pagina.temporizador);
    if (cargaPagina === pagina) cargaPagina = null;
    finalizarCargaInicial();
  };
  pagina.comprobar = () => {
    clearTimeout(pagina.temporizador);
    if (!pagina.cerrada && pagina.lista && pagina.pendientes === 0) {
      pagina.temporizador = setTimeout(() => {
        if (pagina.lista && pagina.pendientes === 0) cerrar();
      }, 0);
    }
  };
  return {
    completar() { pagina.lista = true; pagina.comprobar(); },
    cancelar: cerrar,
  };
}

export async function conCargaPeticion(action) {
  const pagina = cargaPagina;
  if (!pagina || pagina.cerrada) return conCargaNormal(action);
  pagina.pendientes++;
  pagina.comprobar();
  try {
    return await action();
  } finally {
    pagina.pendientes--;
    pagina.comprobar();
  }
}

export const DEVEXTREME_CONFIG = Object.freeze({
  locale: "es",
  theme: "light",
  textBox: {
    labelMode: FORM_LABEL_MODE,
    height: 44,
  },
  modalForm: {
    labelMode: FORM_LABEL_MODE,
  },
  modalPrimaryButton: {
    type: "default",
    stylingMode: "contained",
  },
  modalSecondaryButton: {
    type: "normal",
    stylingMode: "outlined",
  },
  button: {
    stylingMode: "contained",
  },
  dataGrid: {
    showBorders: true,
    columnAutoWidth: true,
    showRowLines: true,
    columnChooser: { enabled: true },
    rowAlternationEnabled: true,
    headerFilter: { visible: true },
  },
  dataGridList: {
    toolbar: { items: ["groupPanel", "searchPanel", "columnChooserButton"] },
    filterRow: { visible: true },
    noDataText: "No hay datos",
    allowColumnReordering: true,
    groupPanel: { visible: true, emptyPanelText: "Arrastre una columna aquí para agrupar" },
    paging: { enabled: true, pageSize: 10 },
    pager: {
      visible: true,
      showNavigationButtons: true,
      showPageSizeSelector: true,
      allowedPageSizes: [10, 20, 50],
      showInfo: true,
      infoText: "Página {0} de {1} ({2} registros)",
    },
  },
  gridPopup: {
    showCloseButton: false,
    hideOnOutsideClick: false,
    onContentReady: tintModalBackground,
    onInitialized: function (event) {
      event.component.registerKeyHandler("escape", function (keyEvent) {
        keyEvent.preventDefault();
      });
    },
  },
  notify: {
    displayTime: 3000,
    width: 400,
    position: {
      at: "top right",
      my: "top right",
      offset: "-24 24",
    },
  },
});

export function columnaEstadoActivo() {
  return {
    dataField: "activo", caption: "Estado", dataType: "string",
    calculateCellValue: row => row.activo ? "Activo" : "Eliminado",
    cellTemplate: function (cell, info) {
      $("<span>").addClass("documento-estado " + (info.data.activo ? "documento-estado-activo" : "documento-estado-eliminado"))
        .text(info.value).appendTo(cell);
    },
  };
}

export function tintModalBackground(event) {
  const surface = event.component.content().parent();
  surface.addClass("siap-modal-surface");
  surface.children(".dx-popup-bottom").addClass("dx-theme-accent-as-border-color");
  if (!surface.children(".siap-modal-tint").length) {
    $("<div>", { class: "siap-modal-tint dx-theme-accent-as-text-color", "aria-hidden": "true" }).prependTo(surface);
  }
}

export function passwordToggleButton(getTextBox) {
  return {
    name: "togglePassword",
    location: "after",
    options: {
      text: "Mostrar",
      stylingMode: "outlined",
      width: 112,
      elementAttr: { class: "password-toggle-button" },
      onClick: function (event) {
        const textBox = getTextBox();
        const ocultando = textBox.option("mode") === "password";
        textBox.option("mode", ocultando ? "text" : "password");
        event.component.option("text", ocultando ? "Ocultar" : "Mostrar");
      },
    },
  };
}

export function prepareModalGridEditor(event) {
  if (event.parentType === "dataRow" && ["dxTextBox", "dxDateBox", "dxSelectBox"].includes(event.editorName)) {
    Object.assign(event.editorOptions, DEVEXTREME_CONFIG.textBox);
  }
}

export function styleGridEditPopupButtons(popup, grid) {
  const texts = grid.option("editing.texts");
  const items = popup.option("toolbarItems").map(item => {
    const text = item.options?.text;
    const style = text === texts.saveRowChanges ? DEVEXTREME_CONFIG.modalPrimaryButton
      : text === texts.cancelRowChanges ? DEVEXTREME_CONFIG.modalSecondaryButton : null;
    return style ? { ...item, options: { ...item.options, ...style } } : item;
  });
  const saveIndex = items.findIndex(item => item.options?.text === texts.saveRowChanges);
  const cancelIndex = items.findIndex(item => item.options?.text === texts.cancelRowChanges);
  if (saveIndex >= 0 && cancelIndex > saveIndex) {
    [items[saveIndex], items[cancelIndex]] = [items[cancelIndex], items[saveIndex]];
  }
  popup.option("toolbarItems", items);
}

export async function withButtonLoading(button, action) {
  const element = button.element();
  const indicator = $("<div>").addClass("button-load-indicator")
    .prependTo(element.find(".dx-button-content"))
    .dxLoadIndicator({ width: 18, height: 18 });
  element.attr("aria-busy", "true");
  try {
    return await action();
  } finally {
    indicator.dxLoadIndicator("dispose");
    indicator.remove();
    element.removeAttr("aria-busy");
  }
}

export async function exportDataGridToExcel(grid, fileName, sheetName) {
  if (!window.ExcelJS || typeof window.ExcelJS.Workbook !== "function" ||
      typeof window.saveAs !== "function" ||
      typeof window.DevExpress?.excelExporter?.exportDataGrid !== "function") {
    throw new Error("No se pudieron cargar las bibliotecas de exportación.");
  }

  const workbook = new window.ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet(sheetName);
  await window.DevExpress.excelExporter.exportDataGrid({ component: grid, worksheet });
  const buffer = await workbook.xlsx.writeBuffer();
  const timestamp = new Date(Date.now() - 5 * 60 * 60 * 1000)
    .toISOString().slice(0, 19).replace("T", "_").replaceAll(":", "-");
  window.saveAs(
    new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    fileName + "_" + timestamp + ".xlsx"
  );
}

export function createPersistentGridEditing(notifications, newRowData, messages, refreshGrid = grid => grid.refresh()) {
  let savedData;
  let saved = false;
  let saving = false;

  return {
    onInitNewRow: event => { Object.assign(event.data, newRowData()); },
    onEditingStart: event => { savedData = { ...event.data }; },
    onEditCanceling: event => { event.cancel = saving; },
    onEditCanceled: async function (event) {
      savedData = undefined;
      if (!saved) return;
      saved = false;
      try {
        await refreshGrid(event.component);
      } catch (error) {
        notifications.report(error);
      }
    },
    onSaving: function (event) {
      event.cancel = true;
      if (saving) return;

      const grid = event.component;
      const change = event.changes[0] || {
        type: "update",
        key: grid.option("editing.editRowKey"),
        data: {},
      };
      const store = grid.getDataSource().store();
      const popup = grid.element().find(".dx-datagrid-edit-popup").dxPopup("instance");
      saving = true;
      popup.option("disabled", true);
      event.promise = (async function () {
        let failed = false;
        let wasSaved = false;
        let error;
        let result;
        try {
          if (change.type === "insert") {
            result = await store.insert(change.data);
            saved = true;
            wasSaved = true;
            grid.option("editing.changes", [{ type: "insert", key: change.key, data: newRowData() }]);
          } else {
            const values = { ...savedData, ...change.data };
            result = await store.update(change.key, values);
            saved = true;
            wasSaved = true;
            savedData = { ...values, ...result };
            grid.option("editing.changes", [{ type: "update", key: change.key, data: savedData }]);
          }
          await grid.getDataSource().reload();
        } catch (cause) {
          failed = true;
          error = cause;
        } finally {
          saving = false;
          popup.option("disabled", false);
        }
        const warning = wasSaved && messages.warning?.(change.type, result);
        if (failed && wasSaved) {
          const message = "Se guardó, pero no fue posible actualizar la tabla: " + (error?.message || String(error));
          if (warning) notifications.warning(warning + " " + message);
          else notifications.error(message);
        } else if (failed) notifications.report(error);
        else if (warning) notifications.warning(warning);
        else notifications.success(messages[change.type]);
      })();
    },
  };
}

export function createExpandableGridDetail({ load, itemText, loadingText, emptyText, title, errorText, notifications }) {
  const details = new Map();

  async function loadDetail(key, detail) {
    const revision = ++detail.revision;
    detail.element.empty().text(loadingText);
    try {
      const items = await load(key);
      if (details.get(key) !== detail || detail.revision !== revision || !detail.element[0].isConnected) return;
      detail.element.empty();
      if (!items.length) {
        detail.element.text(emptyText);
        return;
      }
      $("<strong>").text(title).appendTo(detail.element);
      const list = $("<ul>").appendTo(detail.element);
      items.forEach(item => $("<li>").text(itemText(item)).appendTo(list));
    } catch (error) {
      if (details.get(key) !== detail || detail.revision !== revision || !detail.element[0].isConnected) return;
      detail.element.text(errorText);
      notifications.report(error);
    }
  }

  return {
    options: {
      masterDetail: {
        enabled: true,
        template: function (container, options) {
          const detail = { element: $("<div>").appendTo(container), revision: 0 };
          details.set(options.key, detail);
          void loadDetail(options.key, detail);
        },
      },
      onRowCollapsed: event => {
        const detail = details.get(event.key);
        if (detail) detail.reload = true;
      },
      onRowExpanded: event => {
        const detail = details.get(event.key);
        if (detail?.reload && detail.element[0].isConnected) {
          detail.reload = false;
          void loadDetail(event.key, detail);
        }
      },
    },
    refresh: key => {
      const detail = details.get(key);
      if (detail && detail.element[0].isConnected) void loadDetail(key, detail);
    },
  };
}

function showNotification(message, type, options = {}) {
  DevExpress.ui.notify({
    message: String(message),
    type,
    displayTime: DEVEXTREME_CONFIG.notify.displayTime,
    position: DEVEXTREME_CONFIG.notify.position,
    ...options,
  });
}

export function createGridNotifications() {
  let toast;
  const reportedErrors = new WeakSet();

  function clear() {
    if (toast) toast.hide();
  }

  function show(message, type) {
    clear();
    showNotification(message, type, {
      animation: null,
      wrapperAttr: { class: "grid-notification" },
      onShowing: event => { toast = event.component; },
      onHidden: event => {
        if (toast === event.component) toast = null;
      },
    });
  }

  function error(message) {
    show(message, "error");
  }

  function report(cause) {
    if (cause && typeof cause === "object") {
      if (reportedErrors.has(cause)) return;
      reportedErrors.add(cause);
    }
    error(cause?.message || String(cause));
  }

  function success(message) {
    show(message, "success");
  }

  function info(message) {
    show(message, "info");
  }

  function warning(message) {
    clear();
    DevExpress.ui.dialog.alert($("<div>").text(message).html(), "Aviso");
  }

  return { clear, error, report, success, info, warning };
}

export function addGridAction(container, icon, hint, onClick, disabled = false) {
  return $("<div>").appendTo(container).dxButton({
    icon,
    hint,
    disabled,
    stylingMode: "outlined",
    elementAttr: { "aria-label": hint },
    onClick,
  }).dxButton("instance");
}

export function initializeDevExtreme() {
  if (window.DevExpress && DevExpress.localization) {
    DevExpress.localization.loadMessages({ es: { Close: "Cerrar" } });
    DevExpress.localization.locale(DEVEXTREME_CONFIG.locale);
  }
}

export function notify(message, type = "info", displayTime = DEVEXTREME_CONFIG.notify.displayTime) {
  if (!window.DevExpress || !DevExpress.ui || typeof DevExpress.ui.notify !== "function") {
    return;
  }

  showNotification(message, type, { displayTime });
}
