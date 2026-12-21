export function esSolicitudRemision(tipo) {
  return (tipo || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase() === "REMISION";
}
