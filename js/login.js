import {
    USER_STORAGE_KEY,
    SAVED_LOGIN_KEY,
    SAVED_PASSWORD_KEY,
} from "./constants.js";
import { dom } from "./dom.js";
import { normalizeUserId } from "./user-id.js";
import { setActiveScreen } from "./screens.js";

export function saveLoginCredentials(login, password) {
    localStorage.setItem(SAVED_LOGIN_KEY, login);
    localStorage.setItem(SAVED_PASSWORD_KEY, password);
}

export function clearLoginCredentials() {
    localStorage.removeItem(SAVED_LOGIN_KEY);
    localStorage.removeItem(SAVED_PASSWORD_KEY);
}

function loadLoginCredentialsIntoForm() {
    const login = localStorage.getItem(SAVED_LOGIN_KEY);
    const password = localStorage.getItem(SAVED_PASSWORD_KEY);
    if (!login || !password) {
        return false;
    }
    if (dom.loginInput) {
        dom.loginInput.value = login;
    }
    if (dom.passwordInput) {
        dom.passwordInput.value = password;
    }
    return true;
}

/** При открытии приложения: подставить сохранённые данные и войти без экрана логина. */
export function restoreSavedLoginAndAutoSignIn() {
    if (!loadLoginCredentialsIntoForm()) {
        return;
    }
    void loginUser();
}

export async function loginUser() {
    dom.loginHint.classList.add("is-hidden");
    const login = dom.loginInput.value.trim();
    const password = dom.passwordInput.value;
    if (!login || !password || login.length < 1 || password.length < 1) {
        dom.loginHint.classList.remove("is-hidden");
        dom.loginHint.textContent = "Пожалуйста, введите логин и пароль";
        return;
    }
    const response = await fetch('/api/login', {
        method: 'POST',
        body: JSON.stringify({ login, password }),
        headers: {
            'Content-Type': 'application/json',
        },
    });
    if (response.status === 401) {
        clearLoginCredentials();
        dom.loginHint.classList.remove("is-hidden");
        dom.loginHint.textContent = "Неверный логин или пароль";
        return;
    }
    if (!response.ok) {
        dom.loginHint.classList.remove("is-hidden");
        dom.loginHint.textContent = "Ошибка при входе";
        return;
    }
    await response.json();
    const userId = normalizeUserId(login);
    localStorage.setItem(USER_STORAGE_KEY, userId);
    saveLoginCredentials(login, password);
    if (dom.ritualUserIdInput) {
        dom.ritualUserIdInput.value = userId;
        dom.ritualUserIdInput.dispatchEvent(new Event("change", { bubbles: true }));
    }
    setActiveScreen("1");
    dom.appHeader.classList.remove("is-hidden");

}