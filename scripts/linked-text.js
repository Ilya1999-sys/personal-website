export const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, ch =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);

export function safeUrl(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch { return ""; }
}

export function linkedText(value = "") {
  const runs = Array.isArray(value) ? value : [{ text: value }];
  return runs.map(run => {
    const text = escapeHtml(run.text);
    const href = safeUrl(run.href);
    return href ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${text}</a>` : text;
  }).join("");
}
