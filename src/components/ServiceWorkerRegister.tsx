"use client";

import { useEffect } from "react";

declare global {
  interface Window {
    serwist?: {
      register: (options?: { immediate?: boolean }) => Promise<unknown>;
    };
  }
}

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (
      process.env.NODE_ENV === "production" &&
      typeof window !== "undefined" &&
      window.isSecureContext &&
      "serviceWorker" in navigator
    ) {
      if (window.serwist !== undefined) {
        window.serwist.register().catch(() => {
          // Ignore registration error in offline/restricted contexts
        });
      } else {
        navigator.serviceWorker
          .register("/sw.js", { scope: "/" })
          .catch(() => {
            // Ignore registration error in offline/restricted contexts
          });
      }
    }

    if (typeof navigator !== "undefined" && navigator.storage?.persist) {
      navigator.storage.persist().catch(() => {
        // Storage persistence request is best-effort
      });
    }
  }, []);

  return null;
}
