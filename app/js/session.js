const STORAGE_KEY = "siap_auth";

function decodePayload(token) {
  const encoded = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(encoded);
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

export function getAuth() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || null;
  } catch (error) {
    return null;
  }
}

export function isAuthValid() {
  const auth = getAuth();
  if (!auth || !auth.access_token) return false;

  try {
    const payload = decodePayload(auth.access_token);
    return !payload.exp || Number(payload.exp) * 1000 > Date.now();
  } catch (error) {
    return false;
  }
}

export function setAuth(auth) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(auth));
}

export function clearAuth() {
  localStorage.removeItem(STORAGE_KEY);
}

export function getAuthUserId() {
  const auth = getAuth();
  if (!auth || !auth.access_token) return null;

  try {
    const id = decodePayload(auth.access_token).sub;
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  } catch (error) {
    return null;
  }
}

export function getAuthUserName() {
  const auth = getAuth();
  if (!auth || !auth.access_token) return "Usuario";

  try {
    const payload = decodePayload(auth.access_token);
    return payload.nombre || payload.usuario || auth.usuario || auth.nombre || "Usuario";
  } catch (error) {
    return auth.usuario || auth.nombre || "Usuario";
  }
}
