import { clearAuth, getAuth } from "./session.js";
import { conCargaPeticion } from "./devextreme-config.js";

const configuredApiBaseUrl =
  (window.SIAP_CONFIG && window.SIAP_CONFIG.apiBaseUrl) || "/api";
export const apiBaseUrl = window.location.pathname === "/siap"
  || window.location.pathname.startsWith("/siap/")
  ? "/siap/api"
  : configuredApiBaseUrl;

export async function apiRequest(path, options) {
  const { mostrarCarga = true, ...resto } = options || {};
  const solicitar = () => realizarPeticion(path, resto);
  return mostrarCarga ? conCargaPeticion(solicitar) : solicitar();
}

async function realizarPeticion(path, options) {
  const auth = getAuth();
  const { responseType, ...requestOptions } = options || {};
  const headers = Object.assign(
    requestOptions.body instanceof FormData ? {} : { "Content-Type": "application/json" },
    requestOptions.headers || {},
    auth ? { Authorization: "Bearer " + auth.access_token } : {}
  );

  let response;
  try {
    response = await fetch(apiBaseUrl + path, Object.assign({}, requestOptions, { headers }));
  } catch (error) {
    throw new Error("No fue posible conectar con la API. Compruebe su conexión e inténtelo nuevamente.", { cause: error });
  }
  const body = response.ok ? null : await response.clone().json().catch(() => ({}));
  const apiMessage = Array.isArray(body?.message)
    ? body.message.join(" ")
    : body?.message;

  if (response.status === 401) {
    if (path.endsWith("/auth/login")) {
      throw new Error(apiMessage || "Usuario o clave inválidos");
    }
    clearAuth();
    window.dispatchEvent(new CustomEvent("siap:unauthorized"));
    throw new Error("La sesión expiró. Inicie sesión nuevamente.");
  }

  if (!response.ok) {
    if (response.status === 413) throw new Error("El archivo supera el límite permitido de 20 MB.");
    throw new Error(apiMessage || "No fue posible completar la operación.");
  }

  if (response.status === 204) return null;
  if (responseType === "blob") return response.blob();
  return response.json();
}
