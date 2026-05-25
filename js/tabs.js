let started_tabs = false;

const TAB_DONE_PREFIX = "✅ ";

function panelInputsComplete(panel) {
  const inputs = panel.querySelectorAll("input");
  if (!inputs.length) {
    return false;
  }
  return [...inputs].every((el) => String(el.value ?? "").trim() !== "");
}

function syncTabCompletion(tabBtn, panel) {
  const label = tabBtn.dataset.tabLabel ?? "";
  const complete = panelInputsComplete(panel);
  tabBtn.classList.toggle("agenda-messages-tab--complete", complete);
  tabBtn.textContent = complete ? `${TAB_DONE_PREFIX}${label}` : label;
}

function syncTabForInputEvent(root, target) {
  if (!(target instanceof HTMLInputElement)) {
    return;
  }
  const panel = target.closest(".agenda-messages-panel");
  if (!panel || !root.contains(panel)) {
    return;
  }
  const labelledBy = panel.getAttribute("aria-labelledby");
  if (!labelledBy) {
    return;
  }
  const tabBtn = document.getElementById(labelledBy);
  if (!tabBtn || !root.contains(tabBtn)) {
    return;
  }
  syncTabCompletion(tabBtn, panel);
  updateAgendaNextButtonState();
}

function updateAgendaNextButtonState() {
  const root = document.getElementById("agenda-messages-container");
  const btn = document.getElementById("agenda-next-btn");
  if (!btn) {
    return;
  }
  if (!root) {
    btn.disabled = true;
    return;
  }
  const panels = root.querySelectorAll(".agenda-messages-panel");
  if (!panels.length) {
    btn.disabled = true;
    return;
  }
  const allDone = [...panels].every((p) => panelInputsComplete(p));
  btn.disabled = !allDone;
}

export function displayAgendaMessagesTabs() {
  const container = document.getElementById("agenda-messages-container");
  if (!container) {
    return;
  }

  const raw = localStorage.getItem("messagesInserted");
  const messagesInserted = raw ? JSON.parse(raw) : [];
  if (!Array.isArray(messagesInserted) || messagesInserted.length === 0) {
    container.innerHTML =
      "<p class=\"agenda-messages-empty\" role=\"status\">Нет добавленных сообщений</p>";
    updateAgendaNextButtonState();
    return;
  }

  container.innerHTML = "";
  const tabsDiv = document.createElement("div");
  tabsDiv.className = "agenda-messages-tabs";
  tabsDiv.setAttribute("role", "tablist");
  container.appendChild(tabsDiv);

  for (let i = 0; i < messagesInserted.length; i++) {
    const task = messagesInserted[i];
    const tabBtn = document.createElement("button");
    tabBtn.type = "button";
    tabBtn.id = `tab-${i}`;
    tabBtn.setAttribute("role", "tab");
    tabBtn.setAttribute("aria-controls", `messages-panel-${i}`);
    tabBtn.className = "agenda-messages-tab";
    const titleText = task.text ?? "";
    tabBtn.dataset.tabLabel = titleText;
    tabBtn.textContent = titleText;
    tabsDiv.appendChild(tabBtn);

    const panel = document.createElement("div");
    panel.id = `messages-panel-${i}`;
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", `tab-${i}`);
    panel.className = "agenda-messages-panel";

    if (i === 0) {
      panel.hidden = false;
      tabBtn.setAttribute("aria-selected", "true");
    } else {
      panel.hidden = true;
      tabBtn.setAttribute("aria-selected", "false");
    }

    const messageName = document.createElement("h3");
    messageName.className = "agenda-messages-panel__title";
    messageName.textContent = titleText;
    panel.appendChild(messageName);

    const toContainer = document.createElement("div");
    toContainer.className = "agenda-messages-to-container";
    const toInputId = `to-${i}`;
    const toLabel = document.createElement("label");
    toLabel.htmlFor = toInputId;
    toLabel.textContent = "Кому:";
    const toInput = document.createElement("input");
    toInput.type = "text";
    toInput.id = toInputId;
    toInput.name = toInputId;
    toInput.placeholder = "Введите email или Имя";
    toContainer.appendChild(toLabel);
    toContainer.appendChild(toInput);

    const whatToDo = document.createElement("div");
    whatToDo.className = "agenda-messages-what-to-do-container";
    const whatToDoLabel = document.createElement("label");
    whatToDoLabel.htmlFor = `what-to-do-${i}`;
    whatToDoLabel.textContent = "Что сделаю завтра:";
    const whatToDoInput = document.createElement("input");
    whatToDoInput.type = "text";
    whatToDoInput.id = `what-to-do-${i}`;
    whatToDoInput.name = `what-to-do-${i}`;
    whatToDo.appendChild(whatToDoLabel);
    whatToDo.appendChild(whatToDoInput);

    const deadlineContainer = document.createElement("div");
    deadlineContainer.className = "agenda-messages-deadline-container";
    const deadlineLabel = document.createElement("label");
    deadlineLabel.htmlFor = `deadline-${i}`;
    deadlineLabel.textContent = "Общий срок решения вопроса:";
    const deadlineInput = document.createElement("input");
    deadlineInput.type = "date";
    deadlineInput.id = `deadline-${i}`;
    deadlineInput.name = `deadline-${i}`;
    deadlineContainer.appendChild(deadlineLabel);
    deadlineContainer.appendChild(deadlineInput);

    panel.appendChild(toContainer);
    panel.appendChild(whatToDo);
    panel.appendChild(deadlineContainer);
    container.appendChild(panel);

    syncTabCompletion(tabBtn, panel);
  }

  updateAgendaNextButtonState();
}

export function saveAgendaMessagesLocally() {
  const root = document.getElementById("agenda-messages-container");
  if (!root) {
    return;
  }
  const messages = [];
  const panels = root.querySelectorAll(".agenda-messages-panel");
  panels.forEach((p) => {
    const to = p.querySelector(".agenda-messages-to-container input").value;
    const whatToDo = p.querySelector(".agenda-messages-what-to-do-container input").value;
    const deadline = p.querySelector(".agenda-messages-deadline-container input").value;
    messages.push({
      to:to,
      what: whatToDo,
      ded: deadline,
    });
    localStorage.setItem("agenda-messages", JSON.stringify(messages));
  });
}

export function initAgendaMessagesTabs() {
  const root = document.getElementById("agenda-messages-container");
  if (!root || started_tabs) {
    return;
  }

  started_tabs = true;

  root.addEventListener("click", (event) => {
    const btn = event.target.closest('[role="tab"]');
    if (!btn || !root.contains(btn)) {
      return;
    }

    const index = btn.id.replace(/^tab-/, "");
    const panel = root.querySelector(`#messages-panel-${CSS.escape(index)}`);
    if (!panel) {
      return;
    }

    root.querySelectorAll(".agenda-messages-panel").forEach((p) => {
      p.hidden = true;
    });
    root.querySelectorAll('[role="tab"]').forEach((tab) => {
      tab.setAttribute("aria-selected", "false");
    });

    panel.hidden = false;
    btn.setAttribute("aria-selected", "true");
  });

  root.addEventListener("input", (event) => {
    syncTabForInputEvent(root, event.target);
  });

  root.addEventListener("change", (event) => {
    syncTabForInputEvent(root, event.target);
  });
}
