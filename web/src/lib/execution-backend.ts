import {
  DEFAULT_ENGINE_BACKEND,
  isEngineBackend,
  type EngineBackend,
} from "@/lib/engine-types";

const EXECUTION_BACKEND_STORAGE_KEY = "holdem-cfr-kuhn.execution-backend";
const EXECUTION_BACKEND_STORAGE_EVENT = "holdem-cfr-kuhn:execution-backend";

export function readStoredExecutionBackend(): EngineBackend {
  if (typeof window === "undefined") {
    return DEFAULT_ENGINE_BACKEND;
  }

  const storedValue = window.localStorage.getItem(EXECUTION_BACKEND_STORAGE_KEY);
  return isEngineBackend(storedValue) ? storedValue : DEFAULT_ENGINE_BACKEND;
}

export function subscribeToStoredExecutionBackend(
  onStoreChange: () => void,
): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const handleStorageChange = () => onStoreChange();
  window.addEventListener("storage", handleStorageChange);
  window.addEventListener(EXECUTION_BACKEND_STORAGE_EVENT, handleStorageChange);

  return () => {
    window.removeEventListener("storage", handleStorageChange);
    window.removeEventListener(EXECUTION_BACKEND_STORAGE_EVENT, handleStorageChange);
  };
}

export function persistExecutionBackend(backend: EngineBackend) {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(EXECUTION_BACKEND_STORAGE_KEY, backend);
  window.dispatchEvent(new Event(EXECUTION_BACKEND_STORAGE_EVENT));
}
