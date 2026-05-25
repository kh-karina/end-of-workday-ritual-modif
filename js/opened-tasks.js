import { dom } from "./dom.js";

let activityCount = 0;

export function appendOpenedTaskItem(
  taskText,
  listKind,
  checked = false,
  stableId = `t-${Date.now()}`
) {
  const targetList =
    listKind === "planned" ? dom.openedTaskPlannedList : dom.openedTaskManualList;

  if (!targetList || !taskText) {
    return;
  }

  const checkboxId = `opened-task-${listKind}-${stableId}`;

  const listItem = document.createElement("li");
  listItem.id = stableId;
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
