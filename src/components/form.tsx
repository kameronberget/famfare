"use client";

import { useFormStatus } from "react-dom";
import type { ComponentProps, ReactNode } from "react";
import { buttonClass, type ButtonVariant } from "./ui";

export type FormState = { error?: string; message?: string } | undefined;

export function SubmitButton({
  children,
  pendingText,
  variant = "primary",
  size = "md",
  className = "",
  disabled,
  ...props
}: ComponentProps<"button"> & { pendingText?: string; variant?: ButtonVariant; size?: "md" | "lg" }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className={`${buttonClass(variant, size)} ${className}`}
      {...props}
    >
      {pending && pendingText ? pendingText : children}
    </button>
  );
}

export const INPUT_CLASS =
  "w-full rounded-full border-0 bg-white px-5 py-3 text-base text-ink shadow-[inset_0_0_0_1.5px_rgb(18_53_43/0.12)] outline-none placeholder:text-muted/70 focus:shadow-[inset_0_0_0_2px_var(--color-table)]";

export const TEXTAREA_CLASS =
  "w-full rounded-3xl border-0 bg-white px-5 py-3.5 text-base text-ink shadow-[inset_0_0_0_1.5px_rgb(18_53_43/0.12)] outline-none placeholder:text-muted/70 focus:shadow-[inset_0_0_0_2px_var(--color-table)]";

export function Field({
  label,
  hint,
  ...props
}: ComponentProps<"input"> & { label: string; hint?: ReactNode }) {
  return (
    <label className="flex flex-col gap-2 text-sm font-semibold">
      {label}
      <input className={INPUT_CLASS} {...props} />
      {hint && <span className="text-xs font-normal text-muted">{hint}</span>}
    </label>
  );
}

export function FormMessage({ state }: { state: FormState }) {
  if (state?.error) {
    return (
      <p role="alert" className="rounded-2xl bg-blush px-4 py-3 text-sm font-medium text-[#9b1c35]">
        {state.error}
      </p>
    );
  }
  if (state?.message) {
    return (
      <p role="status" className="rounded-2xl bg-pistachio px-4 py-3 text-sm font-medium text-table-dark">
        {state.message}
      </p>
    );
  }
  return null;
}
