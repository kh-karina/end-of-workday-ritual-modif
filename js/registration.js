import { dom } from "./dom.js";
import { USER_STORAGE_KEY } from "./constants.js";
import { saveLoginCredentials } from "./login.js";
import { normalizeUserId } from "./user-id.js";

export function initRegistrationScreenInteractions() {
  if (dom.addManualTaskBtnReg) {
    dom.addManualTaskBtnReg.addEventListener("click", () => {
      const taskText = dom.manualTaskRegInput.value.trim();
      const taskDate = dom.taskDateReg.value;
      if (!taskText || !taskDate) {
        return;
      }
      appendPlannedTaskItem(taskText, taskDate);
      dom.manualTaskRegInput.value = "";
      dom.taskDateReg.value = "";
      dom.manualTaskRegInput.focus();
    });
  }

  if (dom.passwordInputReg && dom.passwordInputRegRepeat) {
    dom.passwordInputReg.addEventListener("input", checkPasswordsMatch);
    dom.passwordInputRegRepeat.addEventListener("input", checkPasswordsMatch);
    checkPasswordsMatch();
  }
}

function appendPlannedTaskItem(taskText, taskDate) {
  if (!dom.plannedTaskListReg || !taskText || !taskDate) {
    return;
  }

  const dayTasksList = getOrCreateDayTasksList(taskDate);
  const taskItem = document.createElement("li");
  taskItem.className = "reg-task-item";

  const taskItemText = document.createElement("span");
  taskItemText.className = "reg-task-item__text";
  taskItemText.textContent = taskText;
  taskItemText.id = `p-${Date.now()}`;

  const removeTaskBtn = document.createElement("button");
  removeTaskBtn.type = "button";
  removeTaskBtn.className = "btn btn--ghost reg-task-item__remove";
  removeTaskBtn.textContent = "Удалить";
  removeTaskBtn.addEventListener("click", () => {
    taskItem.remove();
    removeDayGroupIfEmpty(dayTasksList);
  });

  taskItem.appendChild(taskItemText);
  taskItem.appendChild(removeTaskBtn);
  dayTasksList.appendChild(taskItem);
}

function getOrCreateDayTasksList(taskDate) {
  const existingDayGroup = dom.plannedTaskListReg.querySelector(`[data-task-date="${taskDate}"]`);
  if (existingDayGroup) {
    return existingDayGroup.querySelector("ul");
  }

  const dayGroupItem = document.createElement("li");
  dayGroupItem.className = "reg-day-group";
  dayGroupItem.dataset.taskDate = taskDate;

  const dayTitle = document.createElement("p");
  dayTitle.className = "form-label reg-day-group__title";
  dayTitle.textContent = formatDateHeading(taskDate);

  const dayTasksList = document.createElement("ul");
  dayTasksList.className = "checkbox-task-list";

  dayGroupItem.appendChild(dayTitle);
  dayGroupItem.appendChild(dayTasksList);

  insertDayGroupInDateOrder(dayGroupItem, taskDate);

  return dayTasksList;
}

function removeDayGroupIfEmpty(dayTasksList) {
  if (!dayTasksList || dayTasksList.children.length > 0) {
    return;
  }

  const dayGroupItem = dayTasksList.closest(".reg-day-group");
  if (dayGroupItem) {
    dayGroupItem.remove();
  }
}

function insertDayGroupInDateOrder(dayGroupItem, taskDate) {
  const dayGroups = Array.from(dom.plannedTaskListReg.querySelectorAll("[data-task-date]"));
  const nextDayGroup = dayGroups.find((group) => group.dataset.taskDate > taskDate);

  if (nextDayGroup) {
    dom.plannedTaskListReg.insertBefore(dayGroupItem, nextDayGroup);
    return;
  }

  dom.plannedTaskListReg.appendChild(dayGroupItem);
}

function formatDateHeading(taskDate) {
  const parsedDate = new Date(`${taskDate}T00:00:00`);
  const formattedDate = new Intl.DateTimeFormat("ru-RU", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(parsedDate);

  return formattedDate.charAt(0).toUpperCase() + formattedDate.slice(1);
}

export function checkPasswordsMatch() {
  if (!dom.passwordInputReg || !dom.passwordInputRegRepeat) {
    return;
  }

  const passwordsMatch = dom.passwordInputReg.value === dom.passwordInputRegRepeat.value;
 
 
  const validityMessage = passwordsMatch ? "" : "Пароли не совпадают";
  dom.passwordInputReg.setCustomValidity(validityMessage);
  dom.passwordInputRegRepeat.setCustomValidity(validityMessage);

  dom.passwordInputReg.setAttribute("aria-invalid", passwordsMatch ? "false" : "true");
  dom.passwordInputRegRepeat.setAttribute("aria-invalid", passwordsMatch ? "false" : "true");

  const hint = dom.passwordRegMismatchHint;
  if (hint) {
    if (validityMessage) {
      hint.textContent = validityMessage;
      hint.classList.remove("is-hidden");
    } else {
      hint.textContent = "";
      hint.classList.add("is-hidden");
    }
  }
}

export async function registerUser() {
  if (!dom.loginInputReg || !dom.passwordInputReg || !dom.passwordInputRegRepeat) {
    return;
  }
  dom.loginRegHint.classList.add("is-hidden");
  dom.loginInputReg.setCustomValidity("");
  dom.loginInputReg.setAttribute("aria-invalid", "false");
  
  if (dom.passwordInputReg.value !== dom.passwordInputRegRepeat.value) {
    return;
  }
  
  if (dom.loginInputReg.value.trim() === "") {
    dom.loginInputReg.setCustomValidity("Логин не может быть пустым");
    dom.loginInputReg.setAttribute("aria-invalid", "true");
    dom.loginRegHint.textContent = "Логин не может быть пустым";
    dom.loginRegHint.classList.remove("is-hidden");
    return;
  }


  const login = dom.loginInputReg.value.trim();
  const password = dom.passwordInputReg.value.trim();
  const passwordRepeat = dom.passwordInputRegRepeat.value.trim();
  if (!login || !password || !passwordRepeat) {
    return;
  }
  if (password !== passwordRepeat) {
    return;}
    const user = { login, password };
  const response = await fetch('/api/register', {
    method: 'POST',
    body: JSON.stringify(user),
    headers: {
      'Content-Type': 'application/json',
    },
  });
    const data = await response.json();
    if (response.ok) {
        dom.infoRegHint.textContent = "Регистрация прошла успешно";
        dom.backToLoginScreenBtn.classList.add("is-hidden");
        dom.infoRegHint.classList.remove("is-hidden", "info--error");
        dom.infoRegHint.classList.add("info--success");
        dom.nextToTasksBtn.classList.remove("btn--ghost");
        dom.registerBtn.classList.add("btn--ghost");
        dom.nextToTasksBtn.disabled = false;
        dom.registerBtn.disabled = true;
        localStorage.setItem(USER_STORAGE_KEY, normalizeUserId(login));
        dom.ritualUserIdInput.value = normalizeUserId(login);
        saveLoginCredentials(login, password);
    } else {
        dom.infoRegHint.textContent = data.message;
        dom.infoRegHint.classList.remove("is-hidden", "info--success");
        dom.infoRegHint.classList.add("info--error");
      console.error(data.message);
    }
}