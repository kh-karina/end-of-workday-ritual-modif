function getHeaderBaseDate() {
  const dateInput = document.getElementById("ritual-base-date");
  const raw = dateInput?.value?.trim();
  if (!raw) {
    return null;
  }
  const parsed = new Date(`${raw}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function localDateInputValue(d = getHeaderBaseDate() || new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function tomorrowDateInputValue() {
  const base = getHeaderBaseDate() || new Date();
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  d.setDate(d.getDate() + 1);
  const w = d.getDay();
  if (w === 6) d.setDate(d.getDate() + 2);
  else if (w === 0) d.setDate(d.getDate() + 1);
  return localDateInputValue(d);
}