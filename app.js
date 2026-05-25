import { BASE_DATE_STORAGE_KEY, USER_STORAGE_KEY } from "./js/constants.js";
import { dom } from "./js/dom.js";
import { initRitualContextInputs, getRitualUserId, refreshPlannedDueHint } from "./js/ritual-context.js";
import { normalizeUserId } from "./js/user-id.js";
import { appendActivityItem } from "./js/task-list.js";
import { loadTasksFromApi, sendCompletedTasksToApi } from "./js/tasks-api.js";
import { getCurrentScreenNumber, setActiveScreen } from "./js/screens.js";
import { updateCheckedTasks, displayProgressTasks, sendProgressTasksToApi, updateProgressTasks } from "./js/progress.js";
import { localDateInputValue } from "./js/date-utils.js";
import { initSatisfactionScale, sendSatisfactionToApi } from "./js/satisfaction.js";
import { appendMessageItem, saveMessagesLocally } from "./js/messages.js";
import { initAgendaMessagesTabs, displayAgendaMessagesTabs, saveAgendaMessagesLocally } from "./js/tabs.js";
import { loadOpenedTasksFromApi } from "./js/opened-tasks-api.js";
import { appendOpenedTaskItem } from "./js/opened-tasks.js";
import { initOpenedTaskFollowupModal, saveFollowupToApi } from "./js/opened-task-followup-modal.js";
import {
  loadPlannedTasksFromDB,
  loadPlannedTasksFromLocalStorage,
  appendPlannedTaskTomorrowItem,
  showLabelForPlannedTasksNotTomorrow,
  initPlanTomorrowScreenInteractions,
  clearPlanTomorrowScreenOnBack,
  resetPlanTomorrowScreenForNewRitual,
} from "./js/tasks-tommorow.js";
import { renderAgendaColleagueRemindersListFromStorage } from "./js/agenda-colleague-reminders-ui.js";
import { renderFinalTasksList, deleteFinalTasksFromDB } from "./js/final-tasks.js";
import { initPauseScreenInteractions } from "./js/pause.js";
import {
  initHappyActivityScreenInteractions,
  addHappyActivityToApi,
  activateFinishButton,
  logHappyActivityNameToApi,
  resetHappyActivityScreenForNewRitual,
} from "./js/happy-activity.js";
import { logRitualStep } from "./js/logging.js";
import { syncDetachmentScaleButton, logDetachmentToApi } from "./js/question.js";
import { initRegistrationScreenInteractions, registerUser } from "./js/registration.js";
import { activateSaveInitialTasksButton, saveInitialTasksToApi } from "./js/tasks-regist.js";
import { loginUser, restoreSavedLoginAndAutoSignIn } from "./js/login.js";
import { addMotivationToApi } from "./js/motivation.js";

function initScreenCardProgress() {
  const cards = document.querySelectorAll(".screen-card");

  cards.forEach((card) => {
    const stepHint = card.querySelector(".screen-step-hint");
    const cardIndex = card.querySelector(".screen-card__index");
    if (!stepHint || !cardIndex) {
      return;
    }

    const rawHintText = stepHint.textContent?.trim() || "";
    const flowLabel = rawHintText.includes(":")
      ? rawHintText.split(":")[0].trim()
      : "Прогресс";

    const progressMatch = rawHintText.match(/шаг\s+(\d+)\s+из\s+(\d+)/i);
    if (!progressMatch) {
      return;
    }

    const currentStep = Number(progressMatch[1]);
    const totalSteps = Number(progressMatch[2]);
    const pctMatches = [...rawHintText.matchAll(/(\d+)\s*%/g)].map((m) => Number(m[1]));
    const percentFromText = pctMatches.length ? pctMatches[pctMatches.length - 1] : NaN;
    const percentFallback =
      totalSteps > 0 ? Math.round((currentStep / totalSteps) * 100) : 0;
    const percent = Math.max(
      0,
      Math.min(100, Number.isFinite(percentFromText) ? percentFromText : percentFallback)
    );

    const head = document.createElement("div");
    head.className = "screen-card__head";

    const progress = document.createElement("div");
    progress.className = "screen-card__progress";

    const flow = document.createElement("p");
    flow.className = "screen-card__progress-flow";
    flow.textContent = flowLabel;

    const progressLine = document.createElement("div");
    progressLine.className = "screen-card__progress-line";

    const progressStep = document.createElement("span");
    progressStep.className = "screen-card__progress-step";
    progressStep.textContent = `Шаг ${currentStep} из ${totalSteps}`;

    const progressPct = document.createElement("span");
    progressPct.className = "screen-card__progress-pct";
    progressPct.textContent = `${percent}%`;

    const progressBar = document.createElement("div");
    progressBar.className = "screen-card__progress-bar";

    const progressFill = document.createElement("div");
    progressFill.className = "screen-card__progress-fill";
    progressFill.style.width = `${percent}%`;

    progressLine.append(progressStep, progressPct);
    progressBar.append(progressFill);
    progress.append(flow, progressLine, progressBar);

    stepHint.remove();
    head.append(cardIndex, progress);
    card.prepend(head);
  });
}
// Сначала подставляем user id из localStorage в поле — иначе первый запрос к API
// мог бы уйти с пустым значением и сервер подставил бы DEFAULT_USER_ID.
initRegistrationScreenInteractions();
initRitualContextInputs();
initPlanTomorrowScreenInteractions();
initPauseScreenInteractions();
initHappyActivityScreenInteractions();
initScreenCardProgress();
activateFinishButton();
logRitualStep("start");
restoreSavedLoginAndAutoSignIn();
/** Экран 9 открыт после пропуска экрана 8 (7→9) — «Назад» с 9 ведёт на 7, а не на 8. */
let openedTasksScreenAfterSkippedAgenda = false;

let ritualUserIdReloadTimer;
let ritualBaseDateReloadTimer;
// Update user ID when it changes (input + debounce: change срабатывает только при blur)
if (dom.ritualUserIdInput) {
  const persistAndReloadTasks = () => {
    localStorage.setItem(USER_STORAGE_KEY, getRitualUserId());
    loadTasksFromApi();
    loadOpenedTasksFromApi();
    void loadPlannedTasksFromDB().then(() => {
      renderAgendaColleagueRemindersListFromStorage();
    });
  };
  dom.ritualUserIdInput.addEventListener("input", () => {
    clearTimeout(ritualUserIdReloadTimer);
    ritualUserIdReloadTimer = setTimeout(persistAndReloadTasks, 350);
  });
  dom.ritualUserIdInput.addEventListener("change", persistAndReloadTasks);
}

if (dom.ritualBaseDateInput) {
  const persistDateAndReloadTasks = () => {
    if (!dom.ritualBaseDateInput?.value) {
      return;
    }
    localStorage.setItem(BASE_DATE_STORAGE_KEY, dom.ritualBaseDateInput.value);
    refreshPlannedDueHint();
    loadTasksFromApi();
    loadOpenedTasksFromApi();
    void loadPlannedTasksFromDB().then(() => {
      renderAgendaColleagueRemindersListFromStorage();
    });
  };

  dom.ritualBaseDateInput.addEventListener("input", () => {
    clearTimeout(ritualBaseDateReloadTimer);
    ritualBaseDateReloadTimer = setTimeout(persistDateAndReloadTasks, 350);
  });

  dom.ritualBaseDateInput.addEventListener("change", persistDateAndReloadTasks);
}

if (dom.nextToRegistrationBtn) {
  dom.nextToRegistrationBtn.addEventListener("click", () => {
    setActiveScreen("-1");
  });
}

if (dom.loginBtn) {
  dom.loginBtn.addEventListener("click", () => {
    loginUser();
    logRitualStep("login");
  });
}

if (dom.registerBtn) {
  dom.registerBtn.addEventListener("click", () => {
    registerUser();
    logRitualStep("registration");
  });
}

if (dom.backToLoginScreenBtn) {
  dom.backToLoginScreenBtn.addEventListener("click", () => {
    setActiveScreen("0");
  });
}

if (dom.nextToTasksBtn) {
  dom.nextToTasksBtn.addEventListener("click", () => {
    setActiveScreen("-2");
    dom.appHeader.classList.remove("is-hidden");
  });
}

if (dom.addManualTaskBtnReg) {
  dom.addManualTaskBtnReg.addEventListener("click", () => {
    activateSaveInitialTasksButton();
  });
}

if (dom.saveInitialTasksBtn) {
  dom.saveInitialTasksBtn.addEventListener("click", async () => {
    await saveInitialTasksToApi();
    setActiveScreen("-3");
  });
}

if (dom.startBtn) {
  dom.startBtn.addEventListener("click", () => {
    resetPlanTomorrowScreenForNewRitual();
    resetHappyActivityScreenForNewRitual();
    setActiveScreen("3");
  });
}

if (dom.finishTimeInput && dom.confirmTimeBtn) {
  dom.confirmTimeBtn.addEventListener("click", () => {
    const selectedTime = dom.finishTimeInput.value || "19:00";
    alert(`Отлично! Напомню за 30 минут до ${selectedTime}.`);
  });
}

if (dom.remindLaterBtn) {
  dom.remindLaterBtn.addEventListener("click", () => {
    setActiveScreen("2");
  });
}

if (dom.backBtn) {
  dom.backBtn.forEach((btn) => {
    btn.addEventListener("click", () => {
      const n = getCurrentScreenNumber();
      if (String(n) === "3") {
        setActiveScreen("1");
      } else if (n === 10) {
        void clearPlanTomorrowScreenOnBack();
        setActiveScreen("9");
      } else if (n === 9) {
        if (openedTasksScreenAfterSkippedAgenda) {
          openedTasksScreenAfterSkippedAgenda = false;
          setActiveScreen("7");
        } else {
          setActiveScreen("8");
        }
      } else if (n != null && n > 1) {
        setActiveScreen(String(n - 1));
      }
    });
  });
}

if (dom.manualActivityInput && dom.addManualActivityBtn && dom.manualActivityList) {
  dom.addManualActivityBtn.addEventListener("click", () => {
    const taskText = dom.manualActivityInput.value.trim();

    if (!taskText) {
      return;
    }

    appendActivityItem(taskText, "manual", true);

    dom.manualActivityInput.value = "";
    dom.manualActivityInput.focus();
  });
}

if (dom.progressBarBtn) {
  dom.progressBarBtn.addEventListener("click", () => {
    updateCheckedTasks();
    setActiveScreen("4");
    displayProgressTasks();
  });
}

loadTasksFromApi();

if (dom.confirmProgressBtn) {
  dom.confirmProgressBtn.addEventListener("click", () => {
    setActiveScreen("5");
  });
}

initSatisfactionScale();
updateProgressTasks();



if (dom.confirmSatisfactionBtn) {
  dom.confirmSatisfactionBtn.addEventListener("click", () => {
    sendSatisfactionToApi();
    sendProgressTasksToApi();
    sendCompletedTasksToApi();
    logRitualStep("progress");
    setActiveScreen("6");
    resetEmergencyScreen();
  });
}

const emergencyAckCheckbox = document.getElementById("emergency-responses-ack");
const emergencyForwardBtn = document.getElementById("emergency-forward-btn");

function syncEmergencyForwardButton() {
  if (!emergencyForwardBtn || !emergencyAckCheckbox) {
    return;
  }
  emergencyForwardBtn.disabled = !emergencyAckCheckbox.checked;
}

function resetEmergencyScreen() {
  if (emergencyAckCheckbox) {
    emergencyAckCheckbox.checked = false;
  }
  syncEmergencyForwardButton();
}

if (emergencyAckCheckbox) {
  emergencyAckCheckbox.addEventListener("change", syncEmergencyForwardButton);
}

if (emergencyForwardBtn) {
  emergencyForwardBtn.addEventListener("click", () => {
    if (emergencyForwardBtn.disabled) {
      return;
    }
    setActiveScreen("7");
  });
}

if (dom.manualMessageInput && dom.addManualMessageBtn && dom.manualMessageList) {
  dom.addManualMessageBtn.addEventListener("click", () => {
    const messageText = dom.manualMessageInput.value.trim();
    if (!messageText) {
      return;
    }
    appendMessageItem(messageText);
    dom.manualMessageInput.value = "";
    dom.manualMessageInput.focus();
  });
}

const MANUAL_MESSAGES_NEXT_HINT =
  "Добавьте хотя бы одно сообщение в список или отметьте «Нет сообщений для списка»";

function syncManualMessagesScreenActions() {
  if (!dom.manualMessageList) {
    return;
  }
  const hasItems = dom.manualMessageList.querySelectorAll("li").length > 0;
  const skipAck = document.getElementById("skip-manual-messages-ack");
  const nextBtn = dom.toAgendaMessagesBtn;
  if (skipAck) {
    if (hasItems) {
      skipAck.checked = false;
      skipAck.disabled = true;
    } else {
      skipAck.disabled = false;
    }
  }
  if (nextBtn) {
    const skipChecked = Boolean(skipAck?.checked);
    const canProceed = hasItems || (!hasItems && skipChecked);
    nextBtn.disabled = !canProceed;
    nextBtn.title = canProceed ? "" : MANUAL_MESSAGES_NEXT_HINT;
  }
}

if (dom.manualMessageList) {
  const skipManualMessagesObserver = new MutationObserver(() => {
    syncManualMessagesScreenActions();
  });
  skipManualMessagesObserver.observe(dom.manualMessageList, { childList: true });
  syncManualMessagesScreenActions();
}

const skipManualMessagesAck = document.getElementById("skip-manual-messages-ack");
if (skipManualMessagesAck) {
  skipManualMessagesAck.addEventListener("change", () => {
    syncManualMessagesScreenActions();
  });
}

if (dom.toAgendaMessagesBtn) {
  dom.toAgendaMessagesBtn.addEventListener("click", () => {
    if (dom.toAgendaMessagesBtn.disabled) {
      return;
    }
    saveMessagesLocally();
    const hasItems = Boolean(dom.manualMessageList?.querySelectorAll("li").length);
    const skipAck = document.getElementById("skip-manual-messages-ack");
    const skipChosen = !hasItems && Boolean(skipAck?.checked);
    if (skipChosen) {
      localStorage.removeItem("agenda-messages");
      openedTasksScreenAfterSkippedAgenda = true;
      setActiveScreen("9");
      loadOpenedTasksFromApi();
      return;
    }
    openedTasksScreenAfterSkippedAgenda = false;
    setActiveScreen("8");
    displayAgendaMessagesTabs();
  });
}

const agendaNextBtn = document.getElementById("agenda-next-btn");
if (agendaNextBtn) {
  agendaNextBtn.addEventListener("click", () => {
    if (agendaNextBtn.disabled) {
      return;
    }
    saveAgendaMessagesLocally();
    openedTasksScreenAfterSkippedAgenda = false;
    setActiveScreen("9");
    loadOpenedTasksFromApi();
  });
}

function addOpenedTaskFromInput() {
  if (!dom.openedTaskInput) {
    return;
  }
  const taskText = dom.openedTaskInput.value.trim();
  if (!taskText) {
    return;
  }
  appendOpenedTaskItem(taskText, "manual", false);
  dom.openedTaskInput.value = "";
  dom.openedTaskInput.focus();
}

if (dom.addOpenedTaskBtn && dom.openedTaskInput) {
  dom.addOpenedTaskBtn.addEventListener("click", addOpenedTaskFromInput);
  dom.openedTaskInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addOpenedTaskFromInput();
    }
  });
}

initAgendaMessagesTabs();
initOpenedTaskFollowupModal();
loadOpenedTasksFromApi();
/** Списки плана на экране 10 не грузим при открытии страницы — только при входе на 10 или смене user id. */
renderAgendaColleagueRemindersListFromStorage();

/** Кнопка «Дальше» на экране 9 (явный селектор — не перепутать с другими экранами). */
const openedTasksNextFromScreen9 = document.querySelector(
  'section.screen-card[data-screen="9"] #opened-tasks-next-btn'
);

const handleOpenedTasksNextToPlan = () => {
  void (async () => {
    await saveFollowupToApi();
    try {
      await loadPlannedTasksFromDB();
      loadPlannedTasksFromLocalStorage();
    } catch (err) {
      console.error("План на завтра (API + localStorage):", err);
    }
    renderAgendaColleagueRemindersListFromStorage();
    setActiveScreen("10");
  })();
};

if (openedTasksNextFromScreen9) {
  openedTasksNextFromScreen9.addEventListener("click", () => {
    handleOpenedTasksNextToPlan();});
} else if (dom.openedTasksNextBtn) {
  dom.openedTasksNextBtn.addEventListener("click", () => {
    handleOpenedTasksNextToPlan();
  });
}



if (dom.addPlannedTaskTomorrowBtn && dom.addPlannedTaskTomorrowInput) {
  dom.addPlannedTaskTomorrowBtn.addEventListener("click", () => {
    const taskText = dom.addPlannedTaskTomorrowInput.value.trim();
    if (!taskText) {
      return;
    }
    appendPlannedTaskTomorrowItem(taskText, `manual-${Date.now()}`, undefined, { source: "manual" });
    dom.addPlannedTaskTomorrowInput.value = "";
    dom.addPlannedTaskTomorrowInput.focus();
  });
}

if (dom.confirmPlanBtn) {
  dom.confirmPlanBtn.addEventListener("click", () => {
    void (async () => {
      try {
        await deleteFinalTasksFromDB();
        await renderFinalTasksList();
        setActiveScreen("11");
        logRitualStep("plan");
      } catch (err) {
        // console.error("Подтверждение плана:", err);
      }
    })();
  });
}

if (dom.nextAfterPauseBtn) {
  dom.nextAfterPauseBtn.addEventListener("click", () => {
    if (dom.nextAfterPauseBtn.disabled) {
      return;
    }
    setActiveScreen("12");
  });
}

if (dom.addHappyActivityBtn) {
  dom.addHappyActivityBtn.addEventListener("click", () => {
    addHappyActivityToApi();
  });
}

if (dom.nextAfterHappyActivityBtn) {
  dom.nextAfterHappyActivityBtn.addEventListener("click", () => {
    if (dom.nextAfterHappyActivityBtn.disabled) {
      return;
    }
    setActiveScreen("13");
    logHappyActivityNameToApi();
    logRitualStep("happy-activity");
  });
}

function syncWorkNotificationsNextButton() {
  if (!dom.nextAfterSoundOffBtn) {
    return;
  }
  const selected = document.querySelector('input[name="work-notifications-choice"]:checked');
  dom.nextAfterSoundOffBtn.disabled = !selected;
}

if (dom.nextAfterSoundOffBtn) {
  document.querySelectorAll('input[name="work-notifications-choice"]').forEach((input) => {
    input.addEventListener("change", syncWorkNotificationsNextButton);
  });
  syncWorkNotificationsNextButton();
  dom.nextAfterSoundOffBtn.addEventListener("click", () => {
    if (dom.nextAfterSoundOffBtn.disabled) {
      return;
    }
    setActiveScreen("14");
  });
}

if (dom.detachmentScaleInputs?.length) {
  dom.detachmentScaleInputs.forEach((input) => {
    input.addEventListener("change", syncDetachmentScaleButton);
  });
  syncDetachmentScaleButton();
}

if (dom.completeDetachmentScaleBtn) {
  dom.completeDetachmentScaleBtn.addEventListener("click", () => {
    if (dom.completeDetachmentScaleBtn.disabled) {
      return;
    }
    setActiveScreen("15");
    logDetachmentToApi();
    addMotivationToApi();
  });
}

function syncRegistrationDetachmentScaleButton() {
  if (!dom.completeRegistrationDetachmentScaleBtn || !dom.registrationDetachmentScaleInputs?.length) {
    return;
  }

  const requiredGroups = [
    "registration-detachment-1",
    "registration-detachment-2",
    "registration-detachment-3",
    "registration-detachment-4",
  ];

  const allGroupsAnswered = requiredGroups.every((groupName) =>
    document.querySelector(`input[name="${groupName}"]:checked`)
  );

  dom.completeRegistrationDetachmentScaleBtn.disabled = !allGroupsAnswered;
}

if (dom.registrationDetachmentScaleInputs?.length) {
  dom.registrationDetachmentScaleInputs.forEach((input) => {
    input.addEventListener("change", syncRegistrationDetachmentScaleButton);
  });
  syncRegistrationDetachmentScaleButton();
}

if (dom.completeRegistrationDetachmentScaleBtn) {
  dom.completeRegistrationDetachmentScaleBtn.addEventListener("click", async () => {
    if (dom.completeRegistrationDetachmentScaleBtn.disabled) {
      return;
    }
    try {
      const userId = normalizeUserId(getRitualUserId());
      const ques1 = document.querySelector('input[name="registration-detachment-1"]:checked')?.value;
      const ques2 = document.querySelector('input[name="registration-detachment-2"]:checked')?.value;
      const ques3 = document.querySelector('input[name="registration-detachment-3"]:checked')?.value;
      const ques4 = document.querySelector('input[name="registration-detachment-4"]:checked')?.value;
      await fetch("/api/detachment", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ userId, ques1, ques2, ques3, ques4 }),
      });
    } catch (error) {
      console.error("Ошибка сохранения ответов после регистрации:", error);
    }
    setActiveScreen("-4");
  });
}