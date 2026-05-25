import { dom } from "./dom.js";

let activityCount = 0;

export function appendActivityItem(
  taskText,
  listKind,
  checked = false,
  stableId = null
) {
  const targetList =
    listKind === "planned" ? dom.plannedActivityList : dom.manualActivityList;

  if (!targetList || !taskText) {
    return;
  }

  let idSuffix;
  if (stableId != null && String(stableId).trim()) {
    idSuffix = String(stableId).trim().replace(/[^a-zA-Z0-9_-]/g, "_");
  } else {
    idSuffix = `p-${Date.now()}`;
  }
  const checkboxId = `${idSuffix}`;

  const listItem = document.createElement("li");
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.id = checkboxId;
  checkbox.name = checkboxId;
  checkbox.checked = checked;

  const label = document.createElement("label");
  label.htmlFor = checkboxId;
  label.textContent = taskText;

  listItem.appendChild(checkbox);
  listItem.appendChild(label);
  targetList.appendChild(listItem);
}
