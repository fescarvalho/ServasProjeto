import { ComponentType, lazy } from "react";

const RETRY_SESSION_KEY = "servas_lazy_chunk_retry_ts";

export function markActiveQuizCrashRecovery(): void {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("quiz_started_lock_")) {
        const quizId = k.slice("quiz_started_lock_".length);
        const raw = localStorage.getItem(k);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.sessionToken) {
            sessionStorage.setItem(`servas_quiz_crash_recovery_${quizId}`, String(parsed.sessionToken));
          }
        }
      }
    }
  } catch {
    // ignore storage errors
  }
}

export async function purgeStaleAssetCachesAndReload(): Promise<void> {
  markActiveQuizCrashRecovery();
  try {
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith("servos-runtime-") || k.startsWith("workbox-precache"))
          .map((k) => caches.delete(k))
      );
    }
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.update().catch(() => {})));
    }
  } catch {
    // ignore
  }
  const url = new URL(window.location.href);
  url.searchParams.set("_v", String(Date.now()));
  window.location.replace(url.toString());
}

/**
 * Wrapper seguro para React.lazy que recupera automaticamente caso um deploy novo
 * na Vercel tenha substituído o hash de um chunk JS antigo no cache do celular.
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    try {
      return await factory();
    } catch (err) {
      try {
        const lastRetry = Number(sessionStorage.getItem(RETRY_SESSION_KEY) || "0");
        // Evita loop infinito: tenta recarregar automaticamente no máximo 1 vez a cada 20s
        if (Date.now() - lastRetry > 20_000) {
          sessionStorage.setItem(RETRY_SESSION_KEY, String(Date.now()));
          await purgeStaleAssetCachesAndReload();
          // Retorna promessa pendente enquanto a página recarrega para não disparar tela de erro
          return await new Promise<{ default: T }>(() => {});
        }
      } catch {
        // ignore
      }
      throw err;
    }
  });
}
