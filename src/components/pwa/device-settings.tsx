"use client";

import { useEffect, useState, useTransition } from "react";
import { buttonClass } from "@/components/ui";
import { removePushSubscription, savePushSubscription, sendTestNotification } from "@/app/family/push-actions";

type Status = "loading" | "unsupported" | "needs-install" | "no-worker" | "denied" | "off" | "on";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function isIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || ("standalone" in navigator && navigator.standalone === true);
}

// "This device": notifications and the Home Screen install guide.
export function DeviceSettings() {
  const [status, setStatus] = useState<Status>("loading");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

  useEffect(() => {
    (async () => {
      let next: Status;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !vapidKey) {
        // iPhone Safari only exposes push to apps added to the Home Screen
        next = isIos() && !isStandalone() ? "needs-install" : "unsupported";
      } else if (Notification.permission === "denied") {
        next = "denied";
      } else {
        const registration = await navigator.serviceWorker.getRegistration();
        if (!registration) {
          // The service worker only registers in production (or dev with NEXT_PUBLIC_ENABLE_SW=1)
          next = "no-worker";
        } else {
          const subscription = await registration.pushManager.getSubscription();
          next = subscription ? "on" : "off";
        }
      }
      setStatus(next);
    })();
  }, [vapidKey]);

  function turnOn() {
    setMessage(null);
    startTransition(async () => {
      try {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          setStatus(permission === "denied" ? "denied" : "off");
          return;
        }
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidKey!),
        });
        const result = await savePushSubscription(subscription.toJSON());
        if (result.error) {
          await subscription.unsubscribe();
          setMessage(result.error);
          return;
        }
        setStatus("on");
      } catch {
        setMessage("This browser couldn't turn on notifications.");
      }
    });
  }

  function turnOff() {
    setMessage(null);
    startTransition(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await removePushSubscription(subscription.endpoint);
        await subscription.unsubscribe();
      }
      setStatus("off");
    });
  }

  function test() {
    setMessage(null);
    startTransition(async () => {
      const result = await sendTestNotification();
      setMessage(result.error ?? `Sent to ${result.sent} device${result.sent === 1 ? "" : "s"}.`);
    });
  }

  return (
    <div className="flex flex-col gap-4 rounded-[1.75rem] bg-white p-6">
      <div>
        <h3 className="font-display text-xl">Notifications</h3>
        <p className="text-sm text-muted">
          Get a nudge when the weekly vote opens, a reminder on voting night, and the plan once it&apos;s set.
          Everyone using this device sees them.
        </p>
      </div>

      {status === "loading" && <p className="text-sm text-muted">Checking this device…</p>}
      {status === "unsupported" && (
        <p className="text-sm text-muted">This browser doesn&apos;t support notifications.</p>
      )}
      {status === "needs-install" && (
        <div className="rounded-2xl bg-sun-soft p-4 text-sm">
          <p className="font-semibold">Add Famfare to your Home Screen first</p>
          <ol className="mt-1 list-decimal pl-5 text-ink/80">
            <li>
              Tap the <strong>Share</strong> button in Safari.
            </li>
            <li>
              Choose <strong>Add to Home Screen</strong>.
            </li>
            <li>Open Famfare from your Home Screen and turn notifications on here.</li>
          </ol>
        </div>
      )}
      {status === "no-worker" && (
        <p className="text-sm text-muted">
          {process.env.NODE_ENV === "production"
            ? "Reload the page to finish setting up notifications."
            : "Notifications need the service worker: run a production build, or set NEXT_PUBLIC_ENABLE_SW=1 for the dev server."}
        </p>
      )}
      {status === "denied" && (
        <p className="text-sm text-muted">
          Notifications are blocked for Famfare. Allow them in your browser or phone settings, then come back.
        </p>
      )}
      {status === "off" && (
        <button
          type="button"
          onClick={turnOn}
          disabled={pending}
          className={buttonClass("primary")}
        >
          {pending ? "Turning on…" : "Turn on notifications"}
        </button>
      )}
      {status === "on" && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex-1 text-sm font-medium text-table">On for this device</span>
          <button
            type="button"
            onClick={test}
            disabled={pending}
            className={buttonClass("secondary", "sm")}
          >
            Send a test
          </button>
          <button type="button" onClick={turnOff} disabled={pending} className="px-2 text-sm font-medium text-muted">
            Turn off
          </button>
        </div>
      )}
      {message && <p className="text-sm text-muted">{message}</p>}
    </div>
  );
}
