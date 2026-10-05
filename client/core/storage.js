export const LOCAL_STORE_KEY = "mpLocalStoreV1";

// Login/session keys live in sessionStorage so each browser tab is its own
// login (multi-player testable from one window). Everything else (the local
// fallback game store) stays in localStorage.
const SESSION_STORAGE_KEYS = new Set(["mpToken", "mpGameId"]);

export function isStorageQuotaError(error) {
  return error?.name === "QuotaExceededError"
    || error?.name === "NS_ERROR_DOM_QUOTA_REACHED"
    || error?.code === 22
    || error?.code === 1014;
}

export function storageFor(key) {
  return SESSION_STORAGE_KEYS.has(key) ? window.sessionStorage : window.localStorage;
}

export function safeStorageGet(key) {
  try {
    return storageFor(key).getItem(key) || "";
  } catch {
    return "";
  }
}

export function safeStorageRemove(key) {
  try {
    storageFor(key).removeItem(key);
  } catch {
    // Storage may be disabled; keep the in-memory session working.
  }
}

export function safeStorageSet(key, value) {
  try {
    storageFor(key).setItem(key, value);
    return true;
  } catch (error) {
    if (isStorageQuotaError(error) && key !== LOCAL_STORE_KEY) {
      safeStorageRemove(LOCAL_STORE_KEY);
      try {
        storageFor(key).setItem(key, value);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }
}

export function clearLegacySessionStorage() {
  // One-time cleanup: session keys used to live in localStorage.
  try {
    window.localStorage.removeItem("mpToken");
    window.localStorage.removeItem("mpGameId");
  } catch {
    // Storage may be disabled entirely; nothing to clean.
  }
}
