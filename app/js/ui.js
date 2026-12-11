import { notify } from "./devextreme-config.js";

export function escapeHtml(value) {
  return $("<div>").text(String(value)).html();
}

export function showToast(message) {
  notify(message, "success");
  const toast = $("#toast");
  toast.text(message).addClass("visible");
  setTimeout(() => toast.removeClass("visible"), 3000);
}
