"use client";

import { useActionState, useState } from "react";
import { FormMessage, SubmitButton } from "@/components/form";
import { buttonClass } from "@/components/ui";
import { createKidCode, signOutKidDevice } from "./kid-device-actions";

export type KidDevice = { id: string; label: string | null; created_at: string; last_seen_at: string | null };

function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// A kid's own devices: show a QR code to sign one in, or sign one out
export function KidDevices({ kidId, kidName, devices }: { kidId: string; kidName: string; devices: KidDevice[] }) {
  const [state, action] = useActionState(createKidCode, undefined);
  const [copied, setCopied] = useState(false);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <span className="text-sm font-semibold">{kidName}&apos;s own devices</span>
        <span className="text-xs text-muted">
          Sign {kidName} in on their tablet or phone. It stays {kidName} only: no parent settings, no switching profiles.
        </span>
      </div>

      {devices.length > 0 && (
        <ul className="flex flex-col gap-2">
          {devices.map((d) => (
            <li key={d.id} className="flex items-center gap-2 rounded-full bg-field px-4 py-2 text-sm">
              <span className="flex-1">
                {d.label ?? "A device"} · signed in {shortDate(d.created_at)}
              </span>
              <form action={signOutKidDevice}>
                <input type="hidden" name="id" value={d.id} />
                <button type="submit" className="font-bold text-[#9b1c35]">
                  Sign out
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}

      {state?.code && state.qrSvg ? (
        <div className="flex flex-col items-center gap-3 rounded-[1.5rem] bg-canvas p-4 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- generated QR code */}
          <img
            src={`data:image/svg+xml;utf8,${encodeURIComponent(state.qrSvg)}`}
            alt={`QR code to sign ${kidName} in`}
            className="size-48 rounded-2xl bg-white p-2"
          />
          <p className="text-sm">
            Scan with {kidName}&apos;s camera, or open <strong>/kid-login</strong> in the app and type:
          </p>
          <p className="font-display text-4xl tracking-[0.15em]">{state.code}</p>
          <p className="text-xs text-muted">
            Works once, until {new Date(state.expiresAt!).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}.
            On an iPhone or iPad with Famfare on the Home Screen, type the code in the app; the camera opens Safari instead.
          </p>
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(state.url!);
              setCopied(true);
            }}
            className={buttonClass("ghost", "sm")}
          >
            {copied ? "Link copied" : "Copy link"}
          </button>
        </div>
      ) : null}

      <form action={action}>
        <input type="hidden" name="memberId" value={kidId} />
        <SubmitButton variant="secondary" pendingText="Making a code…" className="w-full">
          {state?.code ? "Make a new code" : "Sign in a device"}
        </SubmitButton>
      </form>
      <FormMessage state={state?.error ? { error: state.error } : undefined} />
    </div>
  );
}
