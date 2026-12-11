import { apiRequest } from "./api.js";
import { DEVEXTREME_CONFIG, notify } from "./devextreme-config.js";

const catalogos = [
  ["#solicitud-tipo", "Tipo de solicitud", "/general/tipos-solicitud-activos", true],
  ["#solicitud-tipo-remision", "Tipos de remisión", "/general/tipos-remision-activos", true],
  ["#solicitud-poblacion", "Población", "/general/poblaciones-activas", true],
  ["#solicitud-departamento", "Departamento", "/general/departamentos-activos", true],
  ["#solicitud-programa", "Programa", "/general/programas-activos", true],
  ["#solicitud-tipo-identificacion", "Tipo de identificación", "/general/tipos-identificacion-activos"],
];

export async function initCatalogosSolicitud() {
  const resultados = await Promise.all(catalogos.map(async ([selector, label, path, obligatorio]) => {
    const select = $(selector).dxSelectBox({
      ...DEVEXTREME_CONFIG.textBox,
      label: label + (obligatorio ? " *" : ""),
      dataSource: [],
      valueExpr: "id",
      displayExpr: "descripcion",
      searchEnabled: true,
      placeholder: "Cargando...",
      disabled: true,
    }).dxSelectBox("instance");

    try {
      const datos = await apiRequest(path);
      if (!Array.isArray(datos)) throw new Error("La API devolvió un formato de catálogo inválido.");
      select.option({ dataSource: datos, placeholder: "Seleccione", disabled: false });
      return true;
    } catch (error) {
      select.option("placeholder", "No disponible");
      notify("No fue posible cargar " + label.toLowerCase() + ": " + error.message, "error");
      return false;
    }
  }));
  return resultados.every(Boolean);
}
