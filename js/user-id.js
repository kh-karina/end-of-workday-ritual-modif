/**
 * Одинаковый user id в поле ввода, в URL и в YDB (иногда в консоли видны лишние кавычки).
 */
export function normalizeUserId(raw) {
  if (raw == null) {
    return "";
  }
  let s = String(raw).trim();
  if (s.length >= 2) {
    const q = s[0];
    if ((q === '"' || q === "'") && s[s.length - 1] === q) {
      s = s.slice(1, -1).trim();
    }
  }
  return s;
}
