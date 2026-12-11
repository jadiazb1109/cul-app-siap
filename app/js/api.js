import { clearAuth, getAuth } from "./session.js";

const configuredApiBaseUrl =
  (window.SIAP_CONFIG && window.SIAP_CONFIG.apiBaseUrl) || "/api";
export const apiBaseUrl = window.location.pathname === "/siap"
  || window.location.pathname.startsWith("/siap/")
  ? "/siap/api"
  : configuredApiBaseUrl;

export async function apiRequest(path, options) {
  const auth = getAuth();
  const headers = Object.assign(
    { "Content-Type": "application/json" },
    (options && options.headers) || {},
    auth ? { Authorization: "Bearer " + auth.access_token } : {}
  );

  let response;
  try {
    response = await fetch(apiBaseUrl + path, Object.assign({}, options, { headers }));
  } catch (error) {
    throw new Error("No fue posible conectar con la API. Compruebe su conexión e inténtelo nuevamente.", { cause: error });
  }
  const body = await response.clone().json().catch(() => ({}));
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
    throw new Error(apiMessage || "No fue posible completar la operación.");
  }

  if (response.status === 204) return null;
  return response.json();
}
