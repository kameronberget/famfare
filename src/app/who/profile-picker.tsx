"use client";

import { useActionState, useState } from "react";
import { Avatar } from "@/components/art";
import type { Member } from "@/lib/dal";
import { Field, FormMessage, SubmitButton } from "@/components/form";
import { chooseKid, chooseParent } from "./actions";

type Props = {
  me: Member;
  kids: Member[];
  activeId: string;
  childHasPin: Record<string, boolean>;
};

const TILE =
  "flex w-full items-center gap-4 rounded-[1.75rem] p-3 pr-6 text-left transition hover:bg-white/70 lg:gap-5 lg:p-4";

function TileContent({ member, note }: { member: Member; note?: string }) {
  return (
    <>
      <Avatar member={member} className="size-16 lg:size-[6.5rem]" label={false} />
      <span className="flex flex-col">
        <span className="font-display text-2xl lg:text-3xl">{member.display_name}</span>
        {note && <span className="text-sm text-ink/70">{note}</span>}
      </span>
    </>
  );
}

export function ProfilePicker({ me, kids, activeId, childHasPin }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const inKidMode = activeId !== me.id;
  const selected = [me, ...kids].find((m) => m.id === selectedId) ?? null;
  const showGate = selected?.id === me.id && inKidMode;
  const showPin = selected?.role === "child" && childHasPin[selected.id];

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_26rem] lg:items-center lg:gap-16">
      <ul className="grid gap-3 sm:grid-cols-2 lg:gap-4">
        <li>
          {inKidMode ? (
            <button
              type="button"
              onClick={() => setSelectedId(me.id)}
              className={`${TILE} ${selectedId === me.id ? "bg-white" : ""}`}
            >
              <TileContent member={me} note="Parent" />
            </button>
          ) : (
            <ParentContinue me={me} />
          )}
        </li>
        {kids.map((kid) => (
          <li key={kid.id}>
            {childHasPin[kid.id] ? (
              <button
                type="button"
                onClick={() => setSelectedId(kid.id)}
                className={`${TILE} ${selectedId === kid.id ? "bg-white" : ""}`}
              >
                <TileContent member={kid} note={kid.id === activeId ? "Using now" : undefined} />
              </button>
            ) : (
              <OpenKidButton kid={kid} active={kid.id === activeId} />
            )}
          </li>
        ))}
      </ul>

      <div className="rounded-[2rem] bg-white p-6 shadow-[0_10px_40px_rgb(18_53_43/0.08)] lg:p-8">
        {showGate ? (
          <ParentGate key="gate" me={me} onBack={() => setSelectedId(null)} />
        ) : showPin && selected ? (
          <PinPad key={selected.id} kid={selected} onBack={() => setSelectedId(null)} />
        ) : (
          <div className="flex flex-col items-center gap-2 py-6 text-center">
            <p className="font-display text-2xl">Tap your face</p>
            <p className="text-sm text-muted">
              Kids with a PIN enter it here. Parents switch back with their password.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

// Kids without a PIN switch in with one tap
function OpenKidButton({ kid, active }: { kid: Member; active: boolean }) {
  const [state, action, pending] = useActionState(chooseKid, undefined);
  return (
    <form action={action}>
      <input type="hidden" name="memberId" value={kid.id} />
      <button type="submit" disabled={pending} className={`${TILE} ${active ? "bg-white" : ""}`}>
        <TileContent member={kid} note={active ? "Using now" : undefined} />
      </button>
      <FormMessage state={state} />
    </form>
  );
}

function ParentContinue({ me }: { me: Member }) {
  const [, action, pending] = useActionState(chooseParent, undefined);
  return (
    <form action={action}>
      <button type="submit" disabled={pending} className={`${TILE} bg-white`}>
        <TileContent member={me} note="Using now" />
      </button>
    </form>
  );
}

function ParentGate({ me, onBack }: { me: Member; onBack: () => void }) {
  const [state, action] = useActionState(chooseParent, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <p className="text-center font-display text-2xl">Welcome back, {me.display_name}</p>
      <p className="text-center text-sm text-muted">Enter your password to switch back to the parent profile.</p>
      <Field label="Password" name="password" type="password" autoComplete="current-password" autoFocus required />
      <FormMessage state={state} />
      <SubmitButton pendingText="Checking…">Switch to {me.display_name}</SubmitButton>
      <button type="button" onClick={onBack} className="text-sm font-semibold text-muted">
        Cancel
      </button>
    </form>
  );
}

function PinPad({ kid, onBack }: { kid: Member; onBack: () => void }) {
  const [state, action, pending] = useActionState(chooseKid, undefined);
  const [pin, setPin] = useState("");

  return (
    <form
      action={(formData) => {
        action(formData);
        setPin("");
      }}
      className="flex flex-col items-center gap-5"
    >
      <p className="text-center font-display text-2xl">Hi {kid.display_name}! What&apos;s your PIN?</p>
      <input type="hidden" name="memberId" value={kid.id} />
      <input type="hidden" name="pin" value={pin} />
      <div className="flex gap-3" aria-label={`${pin.length} digits entered`}>
        {Array.from({ length: Math.max(4, pin.length) }, (_, i) => (
          <span key={i} className={`size-4 rounded-full border-2 border-ink ${i < pin.length ? "bg-ink" : ""}`} />
        ))}
      </div>
      <FormMessage state={state} />
      <div className="grid w-full grid-cols-3 gap-3">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setPin((p) => (p.length < 6 ? p + key : p))}
            className="rounded-2xl bg-field py-4 font-display text-2xl active:bg-mint"
          >
            {key}
          </button>
        ))}
        <button type="button" onClick={() => setPin("")} className="py-4 text-sm font-bold">
          Clear
        </button>
        <button
          type="button"
          onClick={() => setPin((p) => (p.length < 6 ? `${p}0` : p))}
          className="rounded-2xl bg-field py-4 font-display text-2xl active:bg-mint"
        >
          0
        </button>
        <button type="button" onClick={() => setPin((p) => p.slice(0, -1))} className="py-4 text-sm font-bold">
          Undo
        </button>
      </div>
      <SubmitButton disabled={pin.length < 4 || pending} pendingText="Checking…" className="w-full">
        Go
      </SubmitButton>
      <p className="text-sm text-muted">
        Forgot it? A parent can reset it.{" "}
        <button type="button" onClick={onBack} className="font-semibold text-ink underline">
          Back
        </button>
      </p>
    </form>
  );
}
