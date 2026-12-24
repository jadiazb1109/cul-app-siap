export function finDeCita(inicio) {
  return new Date(inicio.getTime() + 30 * 60 * 1000);
}

export function fechaLocal(valor) {
  if (!(valor instanceof Date) || Number.isNaN(valor.getTime())) return null;
  const dos = numero => String(numero).padStart(2, "0");
  return `${valor.getFullYear()}-${dos(valor.getMonth() + 1)}-${dos(valor.getDate())}T${dos(valor.getHours())}:${dos(valor.getMinutes())}:${dos(valor.getSeconds())}`;
}
