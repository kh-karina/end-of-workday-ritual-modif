import { dom } from "./dom.js";

export function getCurrentScreenNumber() {
  if (!dom.screenCards) {
    return null;
  }
  for (const screen of dom.screenCards) {
    if (!screen.classList.contains("is-hidden")) {
      return Number(screen.getAttribute("data-screen"));
    }
  }
  return null;
}

export function setActiveScreen(screenId) {
  dom.screenCards.forEach((card) => {
    const shouldShow = card.getAttribute("data-screen") === screenId;
    card.classList.toggle("is-hidden", !shouldShow);
  });
}
