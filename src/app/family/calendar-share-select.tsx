"use client";

import { useFormStatus } from "react-dom";
import { SHARE_MODE_LABELS, type ShareMode } from "@/lib/calendar-sync/rows";
import { setCalendarShareMode } from "./connection-actions";

function ModeSelect({ value, label }: { value: ShareMode; label: string }) {
  const { pending } = useFormStatus();
  return (
    <select
      name="share_mode"
      defaultValue={value}
      aria-label={`How ${label} shows on the family calendar`}
      disabled={pending}
      // Saves on change; no button needed
      onChange={(e) => e.currentTarget.form?.requestSubmit()}
      className="rounded-full bg-white px-3 py-1.5 text-sm font-semibold shadow-[inset_0_0_0_1.5px_rgb(18_53_43/0.12)] disabled:opacity-60"
    >
      {(Object.keys(SHARE_MODE_LABELS) as ShareMode[]).map((mode) => (
        <option key={mode} value={mode}>
          {SHARE_MODE_LABELS[mode]}
        </option>
      ))}
    </select>
  );
}

export function CalendarShareSelect({ id, name, mode, color }: { id: string; name: string; mode: ShareMode; color: string | null }) {
  return (
    <form action={setCalendarShareMode} className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <span className="size-3 shrink-0 rounded-full" style={{ background: color ?? "var(--color-table)" }} aria-hidden />
      <span className="min-w-0 flex-1 truncate text-sm">{name}</span>
      <ModeSelect value={mode} label={name} />
    </form>
  );
}
