import { apiRequest } from "./api.js";
import { getAuth } from "./session.js";

const paginas = {
  "estados-sesiones-csp": [31, "estados_sesiones_csp", true],
  "sesiones-csp": [32, "sesiones_csp", true],
  "profesional-sesiones-csp": [32, "sesiones_csp", true],
  "sesiones-csp-sesiones": [32, "sesiones_csp_sesiones", true],
  "sesiones-csp-documentos": [32, "sesiones_csp_documentos", true],
  "dashboard-indicadores": [23, "dashboard", true],
  "estados-civil": [24, "estados_civil", true],
  generos: [25, "generos", true],
  "estados-expediente": [26, "estados_expediente", true],
  notificaciones: [27, "notificaciones", true],
  eps: [30, "eps", true],
  "remisiones-externas": [28, "remisiones_externas", true],
  "profesional-remisiones-externas": [28, "remisiones_externas", true],
  "remisiones-externas-documentos": [28, "remisiones_externas_documentos", true],
  parentescos: [29, "parentescos", true],
  usuarios: [1, "usuarios"],
  roles: [2, "roles"],
  auditoria: [3, "auditoria"],
  periodos: [4, "periodos"],
  "tipos-identificacion": [5, "tipos_identificacion"],
  "tipos-solicitud": [6, "tipos_solicitud"],
  "tipos-remision": [7, "tipos_remision"],
  poblaciones: [8, "poblaciones"],
  programas: [9, "programas"],
  departamentos: [10, "departamentos"],
  solicitudes: [11, "solicitudes_asesoria"],
  "solicitudes-documentos": [11, "solicitudes_documentos", true],
  "solicitudes-gestiones": [11, "solicitudes_gestiones", true],
  "solicitudes-test": [11, "solicitudes_test", true],
  "solicitudes-citas": [11, "solicitudes_citas", true],
  agenda: [11, "solicitudes_citas", true],
  expedientes: [12, "expedientes", true],
  "profesional-expedientes": [12, "expedientes", true],
  "expedientes-citas": [12, "expedientes_citas", true],
  "expedientes-documentos": [12, "expedientes_documentos", true],
  "expedientes-gestiones": [12, "expedientes_gestiones", true],
  "expedientes-test": [12, "expedientes_test", true],
  prioridades: [13, "prioridades"],
  cargos: [14, "cargos"],
  profesionales: [15, "profesionales", true],
  "tipos-documento": [16, "tipos_documentos"],
  "motivos-solicitud": [17, "motivos_solicitud"],
  "estados-solicitud": [18, "estados_solicitud", true],
  "tipos-gestion": [19, "tipos_gestion", true],
  "tipos-contacto": [20, "tipos_contacto", true],
  "resultados-gestion": [21, "resultados_gestion", true],
  "estados-cita": [22, "estados_citas", true],
};

let contexto;

export async function cargarPermisos() {
  contexto = undefined;
  const token = getAuth()?.access_token;
  if (!token) throw new Error("Debe iniciar sesión para cargar los permisos.");
  const resultado = await apiRequest("/admin/usuarios/me/permisos");
  if (getAuth()?.access_token !== token) throw new Error("La sesión cambió al cargar los permisos.");
  if (!resultado || !Array.isArray(resultado.paginas_configuradas) ||
      !resultado.paginas_configuradas.every(Number.isSafeInteger) ||
      !Array.isArray(resultado.permisos) ||
      !resultado.permisos.every(item => Number.isSafeInteger(item?.pagina_id) && typeof item.codigo === "string")) {
    throw new Error("La respuesta de permisos no es válida.");
  }
  contexto = {
    paginas: new Set(resultado.paginas_configuradas),
    permisos: new Set(resultado.permisos.map(item => item.pagina_id + ":" + item.codigo)),
  };
}

export function tienePermiso(pageId, accion) {
  if (pageId === "agenda" && accion === "ver") {
    return tienePermiso("solicitudes-citas", "ver") || tienePermiso("expedientes-citas", "ver");
  }
  const pagina = paginas[pageId];
  if (!pagina) return true;
  if (!contexto) throw new Error("Los permisos aún no se han cargado.");
  const [id, prefijo, requiereConfiguracion] = pagina;
  if (requiereConfiguracion && !contexto.paginas.has(id)) return false;
  return !contexto.paginas.has(id) || contexto.permisos.has(id + ":" + prefijo + ":" + accion);
}
