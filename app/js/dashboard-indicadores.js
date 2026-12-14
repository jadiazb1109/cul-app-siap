import { DEVEXTREME_CONFIG } from "./devextreme-config.js";

const motivos = [
  "Ansiedad", "Estrés académico", "Estado de ánimo", "Relaciones familiares",
  "Relaciones interpersonales", "Adaptación universitaria", "Orientación personal",
];
const distribucionMotivos = [0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 4, 4, 5, 6];
const formato = new Intl.NumberFormat("es-CO");
const semilla = Math.floor(Math.random() * 0x7fffffff) + 1;
const datosPorPeriodo = new Map();
const profesionales = [
  { id: 1, descripcion: "Andrea Ejemplo" },
  { id: 2, descripcion: "Carlos Ejemplo" },
  { id: 3, descripcion: "Laura Ejemplo" },
  { id: 4, descripcion: "Daniel Ejemplo" },
  { id: 5, descripcion: "Sofía Ejemplo" },
];

let periodo;
let profesional;
let grafica;
let tabla;

function generarDatos(idPeriodo) {
  if (datosPorPeriodo.has(idPeriodo)) return datosPorPeriodo.get(idPeriodo);
  let estado = (semilla ^ idPeriodo) >>> 0;
  const aleatorio = () => {
    estado = (Math.imul(1664525, estado) + 1013904223) >>> 0;
    return estado / 0x100000000;
  };
  const cantidad = 8000 + Math.floor(aleatorio() * 1501);
  const datos = Array.from({ length: cantidad }, () => ({
    profesionalId: profesionales[Math.floor(aleatorio() * profesionales.length)].id,
    sesiones: 2 + Math.floor(aleatorio() * 11),
    motivo: motivos[distribucionMotivos[Math.floor(aleatorio() * distribucionMotivos.length)]],
    eps: aleatorio() < 0.24,
    institucional: aleatorio() < 0.42,
    ruta: aleatorio() < 0.12,
    congelamiento: aleatorio() < 0.08,
  }));
  datosPorPeriodo.set(idPeriodo, datos);
  return datos;
}

function actualizar() {
  if (!grafica || !tabla || !periodo || !profesional) return;
  const datos = generarDatos(periodo.option("value"));
  const id = profesional.option("value");
  const filtrados = id === null ? datos : datos.filter(item => item.profesionalId === id);
  const totales = { sesiones: 0, personas: filtrados.length, eps: 0, institucional: 0, voluntaria: 0, ruta: 0, congelamiento: 0 };
  const conteo = new Map();
  filtrados.forEach(item => {
    totales.sesiones += item.sesiones;
    totales.eps += Number(item.eps);
    totales.institucional += Number(item.institucional);
    totales.voluntaria += Number(!item.institucional);
    totales.ruta += Number(item.ruta);
    totales.congelamiento += Number(item.congelamiento);
    conteo.set(item.motivo, (conteo.get(item.motivo) || 0) + 1);
  });
  Object.entries(totales).forEach(([nombre, valor]) => {
    $(`#indicador-${nombre}`).text(formato.format(valor));
  });
  const consolidado = Array.from(conteo, ([motivo, cantidad]) => ({
    motivo,
    cantidad,
    porcentaje: cantidad * 100 / filtrados.length,
  })).sort((a, b) => b.cantidad - a.cantidad);
  grafica.option("dataSource", consolidado);
  tabla.option("dataSource", consolidado);
}

export function initDashboardIndicadores() {
  if (grafica) {
    grafica.render();
    tabla.updateDimensions();
    return;
  }
  const fecha = new Date();
  const semestreActual = fecha.getMonth() < 6 ? 1 : 2;
  const actual = fecha.getFullYear() * 10 + semestreActual;
  const periodos = Array.from({ length: 6 }, (_, indice) => {
    const semestre = fecha.getFullYear() * 2 + semestreActual - 1 - indice;
    const anio = Math.floor(semestre / 2);
    const numero = semestre % 2 + 1;
    return { id: anio * 10 + numero, descripcion: `${anio} - ${numero}` };
  });
  periodo = $("#indicadores-periodo").dxSelectBox({
    ...DEVEXTREME_CONFIG.textBox, label: "Período de prueba", dataSource: periodos,
    valueExpr: "id", displayExpr: "descripcion", value: actual,
    onValueChanged: actualizar,
  }).dxSelectBox("instance");
  profesional = $("#indicadores-profesional").dxSelectBox({
    ...DEVEXTREME_CONFIG.textBox, label: "Profesional de prueba", dataSource: profesionales,
    valueExpr: "id", displayExpr: "descripcion", value: null, searchEnabled: true,
    showClearButton: true, placeholder: "Todos los profesionales",
    onValueChanged: actualizar,
  }).dxSelectBox("instance");
  grafica = $("#indicadores-grafica").dxChart({
    dataSource: [], rotated: true,
    series: { argumentField: "motivo", valueField: "cantidad", type: "bar", name: "Personas" },
    legend: { visible: false },
    valueAxis: { allowDecimals: false, title: { text: "Personas atendidas" } },
    tooltip: { enabled: true },
  }).dxChart("instance");
  tabla = $("#indicadores-motivos-grid").dxDataGrid({
    ...DEVEXTREME_CONFIG.dataGrid,
    dataSource: [],
    noDataText: "No hay datos de prueba para el profesional en este período.",
    columns: [
      { dataField: "motivo", caption: "Motivo de consulta" },
      { dataField: "cantidad", caption: "Personas", dataType: "number", sortOrder: "desc" },
      { dataField: "porcentaje", caption: "Porcentaje", dataType: "number",
        format: { type: "fixedPoint", precision: 1 }, customizeText: item => `${item.valueText} %` },
    ],
    paging: { enabled: false },
  }).dxDataGrid("instance");
  actualizar();
}
