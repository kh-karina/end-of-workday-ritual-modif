import { dom } from "./dom.js";

export function initPauseScreenInteractions() {
  if (!dom.thingsAroundInput || !dom.soundsAroundInput || !dom.feelingsMeInput || !dom.nextAfterPauseBtn) {
    return;
  }
  dom.thingsAroundInput.addEventListener("change", () => {
    const completed = Boolean(ckeckForCompletedMentalTasks());
    if (completed) {
      dom.nextAfterPauseBtn.disabled = false;
    } else {
      dom.nextAfterPauseBtn.disabled = true;
    }
  });
  dom.soundsAroundInput.addEventListener("change", () => {
    const completed = Boolean(ckeckForCompletedMentalTasks());
    if (completed) {
      dom.nextAfterPauseBtn.disabled = false;
    } else {
      dom.nextAfterPauseBtn.disabled = true;
    }
  });
  dom.feelingsMeInput.addEventListener("change", () => {
    const completed = Boolean(ckeckForCompletedMentalTasks());
    if (completed) {
      dom.nextAfterPauseBtn.disabled = false;
    } else {
      dom.nextAfterPauseBtn.disabled = true;
    }
  });
}

export function ckeckForCompletedMentalTasks() {
  if (!dom.thingsAroundInput || !dom.soundsAroundInput || !dom.feelingsMeInput) {
    return;
  }
  if (!dom.thingsAroundInput.checked || !dom.soundsAroundInput.checked || !dom.feelingsMeInput.checked) {
    return false;
  }
  return true;
}