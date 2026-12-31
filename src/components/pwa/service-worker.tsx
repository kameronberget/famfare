"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Registers the service worker (production builds, or dev with
// NEXT_PUBLIC_ENABLE_SW=1) and replays queued offline check-offs when the
// connection returns. Browsers without Background Sync (Safari) rely on this.
export function ServiceWorker() {
  const router = useRouter();

  useEffect(() => {
    const enabled = process.env.NODE_ENV === "production" || process.env.NEXT_PUBLIC_ENABLE_SW === "1";
    if (!enabled || !("serviceWorker" in navigator)) return;

    // In dev the worker leaves build files alone (their names don't change with their contents)
    const url = process.env.NODE_ENV === "production" ? "/sw.js" : "/sw.js?dev=1";
    navigator.serviceWorker.register(url, { scope: "/", updateViaCache: "none" }).catch(() => {
      // Registration fails on plain-http hosts other than localhost; the app still works online
    });

    const replay = () => navigator.serviceWorker.controller?.postMessage({ type: "replay" });
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === "checkoffs-synced") router.refresh();
    };

    window.addEventListener("online", replay);
    navigator.serviceWorker.addEventListener("message", onMessage);
    replay();
    return () => {
      window.removeEventListener("online", replay);
      navigator.serviceWorker.removeEventListener("message", onMessage);
    };
  }, [router]);

  return null;
}

function postToWorker(message: unknown) {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.ready.then((registration) => registration.active?.postMessage(message)).catch(() => {});
}

// Save the core family pages for offline use, once per app session
export function OfflineWarmup({ paths }: { paths: string[] }) {
  const key = paths.join(",");
  useEffect(() => {
    const flag = `famfare-warmed:${key}`;
    if (sessionStorage.getItem(flag)) return;
    sessionStorage.setItem(flag, "1");
    postToWorker({ type: "warm", paths: key.split(",") });
  }, [key]);
  return null;
}

// Forget cached family pages on this device (sign-out, profile switch)
export function ClearOfflinePages() {
  useEffect(() => {
    postToWorker({ type: "clear-pages" });
    for (const k of Object.keys(sessionStorage)) {
      if (k.startsWith("famfare-warmed:")) sessionStorage.removeItem(k);
    }
  }, []);
  return null;
}
