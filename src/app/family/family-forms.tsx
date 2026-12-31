"use client";

import { useActionState, useState } from "react";
import { AVATAR_ART } from "@/components/art/art-data";
import { Avatar } from "@/components/art";
import { AVATAR_KEYS, AVATAR_LABELS, avatarKeyOf, type AvatarKey } from "@/lib/avatars";
import type { Member } from "@/lib/dal";
import { Field, FormMessage, SubmitButton, TEXTAREA_CLASS } from "@/components/form";
import { buttonClass } from "@/components/ui";
import {
  addChild,
  clearChildPin,
  createInvite,
  deleteFamily,
  leaveFamily,
  removeChild,
  renameFamily,
  revokeInvite,
  saveGrocers,
  setChildPin,
  updateChild,
} from "./actions";
import { KidDevices, type KidDevice } from "./kid-devices";

export function RenameFamilyForm({ name }: { name: string }) {
  const [state, action] = useActionState(renameFamily, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <Field label="Family name" name="name" defaultValue={name} maxLength={80} required />
        </div>
        <SubmitButton variant="secondary" pendingText="Saving…">
          Save
        </SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

function AvatarPicker({ defaultValue }: { defaultValue?: AvatarKey | null }) {
  const [value, setValue] = useState<string>(defaultValue ?? "strawberry");
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-semibold">Avatar</legend>
      <div className="flex flex-wrap gap-2">
        {AVATAR_KEYS.map((key) => (
          <label
            key={key}
            title={AVATAR_LABELS[key]}
            className={`cursor-pointer rounded-full p-1 transition ${value === key ? "ring-[3px] ring-table" : "hover:ring-2 hover:ring-ink/15"}`}
          >
            <input
              type="radio"
              name="avatar"
              value={key}
              checked={value === key}
              onChange={() => setValue(key)}
              className="sr-only"
            />
            <svg
              viewBox={AVATAR_ART[key].viewBox}
              className="size-12 rounded-full"
              role="img"
              aria-label={AVATAR_LABELS[key]}
              // Static, trusted artwork from the design mockup
              dangerouslySetInnerHTML={{ __html: AVATAR_ART[key].body }}
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const PIN_INPUT_PROPS = {
  inputMode: "numeric",
  pattern: "[0-9]{4,6}",
  maxLength: 6,
  autoComplete: "off",
} as const;

export function AddChildForm() {
  const [state, action] = useActionState(addChild, undefined);
  // Remount the form after a successful add so fields clear
  const formKey = state?.message ?? "";
  return (
    <form key={formKey} action={action} className="flex flex-col gap-4">
      <Field label="Name" name="name" maxLength={40} placeholder="First name or nickname" required />
      <AvatarPicker />
      <Field
        label="PIN (optional)"
        name="pin"
        {...PIN_INPUT_PROPS}
        hint="4–6 digits. Leave blank to let them tap their avatar to switch in."
      />
      <FormMessage state={state} />
      <SubmitButton pendingText="Adding…">Add kid</SubmitButton>
    </form>
  );
}

export function ChildCard({ kid, hasPin, devices }: { kid: Member; hasPin: boolean; devices: KidDevice[] }) {
  const [editState, editAction] = useActionState(updateChild, undefined);
  const [pinState, pinAction] = useActionState(setChildPin, undefined);

  return (
    <details className="group rounded-[1.75rem] bg-white">
      <summary className="flex cursor-pointer list-none items-center gap-4 p-4">
        <Avatar member={kid} className="size-12" label={false} />
        <span className="flex-1">
          <span className="block font-semibold">{kid.display_name}</span>
          <span className="block text-sm text-muted">
            {hasPin ? "PIN set" : "No PIN"}
            {devices.length > 0 && ` · ${devices.length} device${devices.length === 1 ? "" : "s"}`}
          </span>
        </span>
        <span className="rounded-full bg-field px-4 py-1.5 text-sm font-bold group-open:hidden">Edit</span>
        <span className="hidden rounded-full bg-field px-4 py-1.5 text-sm font-bold group-open:inline">Close</span>
      </summary>

      <div className="flex flex-col gap-6 border-t border-ink/10 p-5">
        <form action={editAction} className="flex flex-col gap-4">
          <input type="hidden" name="id" value={kid.id} />
          <Field label="Name" name="name" defaultValue={kid.display_name} maxLength={40} required />
          <AvatarPicker defaultValue={avatarKeyOf(kid.avatar_url)} />
          <FormMessage state={editState} />
          <SubmitButton variant="secondary" pendingText="Saving…">
            Save
          </SubmitButton>
        </form>

        <form action={pinAction} className="flex flex-col gap-3">
          <input type="hidden" name="id" value={kid.id} />
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Field label={hasPin ? "Change PIN" : "Set a PIN"} name="pin" {...PIN_INPUT_PROPS} required />
            </div>
            <SubmitButton variant="secondary" pendingText="Saving…">
              Save PIN
            </SubmitButton>
          </div>
          <FormMessage state={pinState} />
        </form>

        <KidDevices kidId={kid.id} kidName={kid.display_name} devices={devices} />

        <div className="flex flex-wrap gap-2">
          {hasPin && (
            <form action={clearChildPin}>
              <input type="hidden" name="id" value={kid.id} />
              <SubmitButton variant="secondary" pendingText="Removing…">
                Remove PIN
              </SubmitButton>
            </form>
          )}
          <form
            action={removeChild}
            onSubmit={(e) => {
              if (!confirm(`Remove ${kid.display_name}'s profile? Their past votes stay in your history.`)) {
                e.preventDefault();
              }
            }}
          >
            <input type="hidden" name="id" value={kid.id} />
            <SubmitButton variant="danger" pendingText="Removing…">
              Remove profile
            </SubmitButton>
          </form>
        </div>
      </div>
    </details>
  );
}

export function CreateInviteButton() {
  const [state, action] = useActionState(createInvite, undefined);
  return (
    <div className="flex flex-col gap-2">
      {state?.inviteUrl && <NewInviteLink url={state.inviteUrl} />}
      <form action={action}>
        <SubmitButton variant="secondary" pendingText="Creating link…" className="w-full">
          {state?.inviteUrl ? "Create another link" : "Create invite link"}
        </SubmitButton>
      </form>
      <FormMessage state={state} />
    </div>
  );
}

// Shown once: only the invite's hash is stored, so the link can't be shown again.
function NewInviteLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: "Join our family on Famfare", url });
        return;
      } catch {
        // Share sheet dismissed; fall through to copy
      }
    }
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-sun-soft p-4">
      <code className="break-all text-xs">{url}</code>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={share}
          className={buttonClass("primary", "sm")}
        >
          {copied ? "Copied!" : "Share or copy"}
        </button>
        <span className="text-sm text-ink/70">
          Send it now. For security, it won&apos;t be shown again.
        </span>
      </div>
    </div>
  );
}

export function PendingInvite({ id, label }: { id: string; label: string }) {
  return (
    <li className="flex items-center gap-2 rounded-full bg-field px-4 py-2 text-sm">
      <span className="flex-1">{label}</span>
      <form action={revokeInvite}>
        <input type="hidden" name="id" value={id} />
        <button type="submit" className="font-bold text-[#9b1c35]">
          Revoke
        </button>
      </form>
    </li>
  );
}

export function LeaveFamilyForm() {
  const [state, action] = useActionState(leaveFamily, undefined);
  return (
    <form action={action} className="flex flex-col gap-2">
      <SubmitButton variant="secondary" pendingText="Leaving…">
        Leave family
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function DeleteFamilyForm({ name }: { name: string }) {
  const [state, action] = useActionState(deleteFamily, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <Field
        label={`Type "${name}" to delete your family, meals and votes`}
        name="confirm"
        autoComplete="off"
        required
      />
      <FormMessage state={state} />
      <SubmitButton variant="danger" pendingText="Deleting…">
        Delete family
      </SubmitButton>
    </form>
  );
}

// Which stores show on the shopping list
export function GrocerForm({
  grocers,
  chosen,
  preferences,
}: {
  grocers: { key: string; name: string; detail: string }[];
  chosen: string[];
  preferences: string;
}) {
  const [state, action] = useActionState(saveGrocers, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2">
        {grocers.map((g) => (
          <li key={g.key}>
            <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-field px-4 py-3">
              <input
                type="checkbox"
                name="grocer"
                value={g.key}
                defaultChecked={chosen.includes(g.key)}
                className="mt-1 size-4 accent-[var(--color-table)]"
              />
              <span className="flex flex-col">
                <span className="font-semibold">{g.name}</span>
                <span className="text-sm text-muted">{g.detail}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <label className="flex flex-col gap-2 text-sm font-semibold">
        Shopping preferences
        <textarea
          name="shopping_preferences"
          rows={3}
          maxLength={600}
          defaultValue={preferences}
          placeholder="Kemps milk. Organic produce if it's under $1 more. Gluten-free bread. No store-brand peanut butter."
          className={TEXTAREA_CLASS}
        />
        <span className="text-xs font-normal text-muted">
          Used when Famfare fills a store cart. Allergies and diets always win over price.
        </span>
      </label>
      <FormMessage state={state} />
      <SubmitButton variant="secondary" pendingText="Saving…" className="self-start">
        Save
      </SubmitButton>
    </form>
  );
}
