import { NEW_OR_UPDATED_TASKS_KEY } from "./constants.js";
import { tomorrowDateInputValue } from "./date-utils.js";

const EDIT_BTN_CLASS = "opened-task__edit-followup";
const DECOMPOSITION_BLOCK_VISIBLE_CLASS = "task-followup-dialog__decomposition--visible";
const POSTPONE_DATE_HIDDEN_CLASS = "task-followup-dialog__postpone-date--hidden";

/** @typedef {{ title: string; deadline: string }} DecompositionSubtask */

/**
 * @param {string | undefined} raw
 * @returns {DecompositionSubtask[]}
 */
function parseDecompositionTasks(raw) {
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .filter((x) => x && typeof x === "object")
      .map((x) => ({
        title: String(x.title ?? ""),
        deadline: String(x.deadline ?? ""),
      }));
  } catch {
    return [];
  }
}

export function initOpenedTaskFollowupModal() {
  const screen = document.querySelector('[data-screen="9"]');
  const dialog = document.getElementById("opened-task-followup-dialog");
  const form = document.getElementById("opened-task-followup-form");
  const headingEl = document.getElementById("opened-task-followup-heading");
  const taskLabelEl = document.getElementById("opened-task-followup-task-label");
  const reasonSelect = document.getElementById("opened-task-postpone-reason");
  const dateInput = document.getElementById("opened-task-postpone-date");
  const postponeDateGroup = document.getElementById("opened-task-postpone-date-group");
  const decompositionBlock = document.getElementById("opened-task-decomposition-block");
  const subtaskNewTitleInput = document.getElementById("opened-task-decomposition-new-title");
  const addSubtaskBtn = document.getElementById("opened-task-decomposition-add");
  const subtasksListEl = document.getElementById("opened-task-decomposition-ul");
  const saveBtn = document.getElementById("opened-task-followup-save");
  const dismissBtn = document.getElementById("opened-task-followup-dismiss");
  const cancelTaskBtn = document.getElementById("opened-task-followup-cancel-task");

  if (
    !screen ||
    !dialog ||
    !form ||
    !taskLabelEl ||
    !reasonSelect ||
    !dateInput ||
    !postponeDateGroup ||
    !decompositionBlock ||
    !subtaskNewTitleInput ||
    !addSubtaskBtn ||
    !subtasksListEl ||
    !saveBtn ||
    !dismissBtn ||
    !cancelTaskBtn
  ) {
    return;
  }

  /** @type {HTMLInputElement | null} */
  let pendingCheckbox = null;
  /** @type {HTMLLIElement | null} */
  let pendingListItem = null;
  /** @type {'new' | 'edit'} */
  let pendingOpenMode = "new";

  function isDecompositionYes() {
    const yes = form.querySelector('input[name="decomposition"][value="yes"]');
    return yes instanceof HTMLInputElement && yes.checked;
  }

  function syncDecompositionUi() {
    const yes = isDecompositionYes();
    if (yes) {
      decompositionBlock.classList.add(DECOMPOSITION_BLOCK_VISIBLE_CLASS);
      postponeDateGroup.classList.add(POSTPONE_DATE_HIDDEN_CLASS);
      dateInput.removeAttribute("required");
      dateInput.disabled = true;
      dateInput.value = "";
    } else {
      decompositionBlock.classList.remove(DECOMPOSITION_BLOCK_VISIBLE_CLASS);
      postponeDateGroup.classList.remove(POSTPONE_DATE_HIDDEN_CLASS);
      dateInput.disabled = false;
      dateInput.setAttribute("required", "");
      if (!dateInput.value) {
        dateInput.value = tomorrowDateInputValue();
      }
    }
  }

  function clearSubtasksDom() {
    subtasksListEl.innerHTML = "";
    subtaskNewTitleInput.value = "";
  }

  /**
   * @param {string} title
   * @param {string} deadlineValue
   */
  function appendSubtaskRow(title, deadlineValue) {
    const li = document.createElement("li");
    li.className = "task-followup-dialog__decomposition-item";

    const titleIn = document.createElement("input");
    titleIn.type = "text";
    titleIn.className = "task-followup-dialog__decomposition-item-title";
    titleIn.value = title;
    titleIn.placeholder = "Название";
    titleIn.setAttribute("aria-label", "Название подзадачи");

    const dateIn = document.createElement("input");
    dateIn.type = "date";
    dateIn.className = "task-followup-dialog__date task-followup-dialog__decomposition-item-date";
    dateIn.value = deadlineValue || tomorrowDateInputValue();
    dateIn.setAttribute("aria-label", "Дедлайн подзадачи");

    const del = document.createElement("button");
    del.type = "button";
    del.className = "btn btn--ghost task-followup-dialog__decomposition-remove";
    del.textContent = "Удалить";

    del.addEventListener("click", () => {
      li.remove();
    });

    li.append(titleIn, dateIn, del);
    subtasksListEl.appendChild(li);
  }

  /**
   * @returns {DecompositionSubtask[]}
   */
  function collectSubtasksFromDom() {
    const items = subtasksListEl.querySelectorAll(".task-followup-dialog__decomposition-item");
    /** @type {DecompositionSubtask[]} */
    const out = [];
    items.forEach((row) => {
      const titleEl = row.querySelector(".task-followup-dialog__decomposition-item-title");
      const dateEl = row.querySelector(".task-followup-dialog__decomposition-item-date");
      if (!(titleEl instanceof HTMLInputElement) || !(dateEl instanceof HTMLInputElement)) {
        return;
      }
      out.push({
        title: titleEl.value.trim(),
        deadline: dateEl.value,
      });
    });
    return out;
  }

  /**
   * @param {DecompositionSubtask[]} tasks
   */
  function renderSubtasks(tasks) {
    clearSubtasksDom();
    for (const t of tasks) {
      appendSubtaskRow(t.title, t.deadline);
    }
  }

  function resetForm() {
    form.reset();
    clearSubtasksDom();
    dateInput.value = tomorrowDateInputValue();
    syncDecompositionUi();
  }

  /**
   * @param {HTMLLIElement} li
   */
  function applyFormFromListItem(li) {
    reasonSelect.value = li.dataset.followupReason || "";
    const dec = li.dataset.followupDecomposition || "no";
    const radio = form.querySelector(`input[name="decomposition"][value="${dec}"]`);
    if (radio instanceof HTMLInputElement) {
      radio.checked = true;
    }
    syncDecompositionUi();
    if (dec === "yes") {
      renderSubtasks(parseDecompositionTasks(li.dataset.followupDecompositionTasks));
    } else {
      dateInput.value = li.dataset.followupDate || tomorrowDateInputValue();
    }
  }

  /**
   * @param {HTMLLIElement} li
   */
  function clearFollowupFromListItem(li) {
    delete li.dataset.followupSaved;
    delete li.dataset.followupReason;
    delete li.dataset.followupDecomposition;
    delete li.dataset.followupDate;
    delete li.dataset.followupDecompositionTasks;
    li.querySelector(`.${EDIT_BTN_CLASS}`)?.remove();
  }

  /**
   * @param {HTMLLIElement} li
   */
  function ensureEditFollowupControl(li) {
    if (li.querySelector(`.${EDIT_BTN_CLASS}`)) {
      return;
    }
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `btn btn--ghost ${EDIT_BTN_CLASS}`;
    btn.textContent = "Изменить";
    btn.setAttribute("aria-label", "Редактировать параметры переноса задачи");
    li.appendChild(btn);
  }

  /**
   * @param {HTMLLIElement} li
   * @param {{
   *   postponeReason: FormDataEntryValue | null;
   *   decomposition: FormDataEntryValue | null;
   *   postponeDate: FormDataEntryValue | null;
   *   decompositionTasks: DecompositionSubtask[];
   * }} payload
   */
  function persistFollowupToListItem(li, payload) {
    li.dataset.followupReason = String(payload.postponeReason ?? "");
    li.dataset.followupDecomposition = String(payload.decomposition ?? "no");
    if (payload.decomposition === "yes") {
      delete li.dataset.followupDate;
      li.dataset.followupDecompositionTasks = JSON.stringify(payload.decompositionTasks);
    } else {
      li.dataset.followupDate = String(payload.postponeDate ?? "");
      delete li.dataset.followupDecompositionTasks;
    }
    li.dataset.followupSaved = "1";
    ensureEditFollowupControl(li);
  }

  /**
   * @param {HTMLInputElement} checkbox
   * @param {HTMLLIElement} listItem
   * @param {string} taskTitle
   * @param {'new' | 'edit'} mode
   */
  function openForTask(checkbox, listItem, taskTitle, mode) {
    pendingCheckbox = checkbox;
    pendingListItem = listItem;
    pendingOpenMode = mode;
    taskLabelEl.textContent = taskTitle;
    if (headingEl) {
      headingEl.textContent =
        mode === "edit"
          ? "Редактировать параметры переноса"
          : "Работа с незавершённой задачей";
    }
    if (mode === "edit") {
      applyFormFromListItem(listItem);
    } else {
      resetForm();
    }
    if (typeof dialog.showModal === "function") {
      dialog.showModal();
    }
  }

  function closeDialog() {
    if (typeof dialog.close === "function") {
      dialog.close();
    }
  }

  form.addEventListener("change", (e) => {
    const t = e.target;
    if (t instanceof HTMLInputElement && t.name === "decomposition") {
      syncDecompositionUi();
      if (t.value === "no") {
        clearSubtasksDom();
      }
    }
  });

  addSubtaskBtn.addEventListener("click", () => {
    const title = subtaskNewTitleInput.value.trim();
    if (!title) {
      subtaskNewTitleInput.focus();
      return;
    }
    appendSubtaskRow(title, tomorrowDateInputValue());
    subtaskNewTitleInput.value = "";
    subtaskNewTitleInput.focus();
  });

  screen.addEventListener("change", (e) => {
    const t = e.target;
    if (!(t instanceof HTMLInputElement) || t.type !== "checkbox") {
      return;
    }
    const li = t.closest("li");
    if (!li || !screen.contains(li)) {
      return;
    }
    if (!t.checked) {
      clearFollowupFromListItem(li);
      return;
    }
    const label = li.querySelector("label");
    const title = label?.textContent?.trim() ?? "";
    if (!title) {
      return;
    }
    openForTask(t, li, title, "new");
  });

  screen.addEventListener("click", (e) => {
    const btn = e.target instanceof Element ? e.target.closest(`.${EDIT_BTN_CLASS}`) : null;
    if (!btn || !screen.contains(btn)) {
      return;
    }
    const li = btn.closest("li");
    if (!li) {
      return;
    }
    const cb = li.querySelector('input[type="checkbox"]');
    if (!(cb instanceof HTMLInputElement)) {
      return;
    }
    const label = li.querySelector("label");
    const title = label?.textContent?.trim() ?? "";
    if (!title) {
      return;
    }
    openForTask(cb, li, title, "edit");
  });

  dialog.addEventListener("cancel", () => {
    if (pendingOpenMode === "new" && pendingCheckbox) {
      pendingCheckbox.checked = false;
      if (pendingListItem) {
        clearFollowupFromListItem(pendingListItem);
      }
    }
  });

  dialog.addEventListener("close", () => {
    pendingCheckbox = null;
    pendingListItem = null;
    pendingOpenMode = "new";
  });

  dismissBtn.addEventListener("click", () => {
    if (pendingOpenMode === "new" && pendingCheckbox) {
      pendingCheckbox.checked = false;
      if (pendingListItem) {
        clearFollowupFromListItem(pendingListItem);
      }
    }
    closeDialog();
  });

  cancelTaskBtn.addEventListener("click", () => {
    if (pendingListItem) {
      pendingListItem.remove();
    }
    closeDialog();
  });

  saveBtn.addEventListener("click", () => {
    syncDecompositionUi();
    const data = new FormData(form);
    const decomposition = isDecompositionYes() ? "yes" : "no";
    let subtasks = /** @type {DecompositionSubtask[]} */ ([]);

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    if (decomposition === "yes") {
      subtasks = collectSubtasksFromDom();
      if (subtasks.length === 0) {
        subtaskNewTitleInput.focus();
        return;
      }
      for (const row of subtasksListEl.querySelectorAll(".task-followup-dialog__decomposition-item")) {
        const titleEl = row.querySelector(".task-followup-dialog__decomposition-item-title");
        const dateEl = row.querySelector(".task-followup-dialog__decomposition-item-date");
        if (titleEl instanceof HTMLInputElement && !titleEl.value.trim()) {
          titleEl.setCustomValidity("Укажите название подзадачи");
          titleEl.reportValidity();
          titleEl.setCustomValidity("");
          return;
        }
        if (dateEl instanceof HTMLInputElement && !dateEl.value) {
          dateEl.setCustomValidity("Укажите дедлайн");
          dateEl.reportValidity();
          dateEl.setCustomValidity("");
          return;
        }
      }
    }

    if (!pendingListItem) {
      closeDialog();
      return;
    }

    const postponeDate =
      decomposition === "yes" ? null : data.get("postponeDate");

    const payload = {
      task: taskLabelEl.textContent,
      postponeReason: data.get("postponeReason"),
      decomposition,
      postponeDate,
      decompositionTasks: subtasks,
    };
    persistFollowupToListItem(pendingListItem, {
      postponeReason: payload.postponeReason,
      decomposition: payload.decomposition,
      postponeDate: payload.postponeDate,
      decompositionTasks: payload.decompositionTasks,
    });
    closeDialog();
  });

  syncDecompositionUi();
}

export async function saveFollowupToApi() {
  const newOrUpdatedTasks = [];
  const section = document.querySelector('[data-screen="9"]');
  if (!section) {
    return newOrUpdatedTasks;
  }
  const lis = section.querySelectorAll('li[data-followup-saved="1"]');
  for (const li of lis) {
    const taskName = li.querySelector("label").textContent.trim();
    newOrUpdatedTasks.push({
      taskId: li.id,
      task: taskName,
      postponeReason: li.dataset.followupReason,
      decomposition: li.dataset.followupDecomposition,
      postponeDate: li.dataset.followupDate,
      decompositionTasks: parseDecompositionTasks(li.dataset.followupDecompositionTasks),
    });
  }
  localStorage.setItem(NEW_OR_UPDATED_TASKS_KEY, JSON.stringify(newOrUpdatedTasks));
}