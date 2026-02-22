export function clampNumber(value, min, max) {
  const num = Number(value);
  if (Number.isNaN(num)) return min;
  return Math.max(min, Math.min(max, num));
}

export function formatDate(isoLike) {
  if (!isoLike) return "-";
  const d = new Date(isoLike);
  return d.toLocaleDateString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

export function formatDateTime(isoLike) {
  if (!isoLike) return "-";
  const d = new Date(isoLike);
  return d.toLocaleString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function firstDayOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

export function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

export function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function escapeAttr(value) {
  return escapeHtml(value).replaceAll("`", "&#96;");
}

export function normalizeIsbn(value) {
  const cleaned = String(value || "")
    .toUpperCase()
    .replace(/[^0-9X]/g, "");

  if (!cleaned) return "";

  if (cleaned.length === 10) return cleaned;
  if (cleaned.length === 13) return cleaned;

  // GTIN-14 sometimes stores book ISBN13 with a leading 0.
  if (cleaned.length === 14 && cleaned.startsWith("0")) {
    return cleaned.slice(1);
  }

  // EAN-13 + addon(5) / noisy barcode payload: pick first ISBN-like chunk.
  for (let i = 0; i <= cleaned.length - 13; i += 1) {
    const chunk13 = cleaned.slice(i, i + 13);
    if (/^(97[89])\d{10}$/.test(chunk13)) return chunk13;
  }

  for (let i = 0; i <= cleaned.length - 10; i += 1) {
    const chunk10 = cleaned.slice(i, i + 10);
    if (/^\d{9}[\dX]$/.test(chunk10)) return chunk10;
  }

  return "";
}
