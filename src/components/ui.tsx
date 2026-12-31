import type { ComponentProps, ReactNode } from "react";

export type ButtonVariant = "primary" | "accent" | "secondary" | "ghost" | "danger";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-table text-white hover:bg-table-dark",
  accent: "bg-sun text-ink hover:brightness-95",
  secondary: "bg-white text-ink shadow-[inset_0_0_0_1.5px_rgb(18_53_43/0.12)] hover:bg-field",
  ghost: "text-ink hover:bg-ink/5",
  danger: "bg-[#c8324e] text-white hover:bg-[#a92840]",
};

// Shared by <button>s and <Link>s so actions look the same either way
export function buttonClass(variant: ButtonVariant = "primary", size: "sm" | "md" | "lg" = "md") {
  const sizes = {
    sm: "px-4 py-2 text-sm",
    md: "px-6 py-3 text-base",
    lg: "px-8 py-4 text-lg",
  };
  return `inline-flex items-center justify-center gap-2 rounded-full font-bold transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 ${VARIANTS[variant]} ${sizes[size]}`;
}

// "none" leaves the background to className (e.g. a dish color)
type Tone = "none" | "white" | "blush" | "pink" | "lavender" | "pistachio" | "butter" | "sky" | "table" | "sun-soft";

const TONES: Record<Tone, string> = {
  none: "",
  white: "bg-white",
  blush: "bg-blush",
  pink: "bg-pink",
  lavender: "bg-lavender",
  pistachio: "bg-pistachio",
  butter: "bg-butter",
  sky: "bg-sky-soft",
  table: "bg-table text-white",
  "sun-soft": "bg-sun-soft",
};

export function Card({
  tone = "white",
  className = "",
  children,
  ...props
}: ComponentProps<"section"> & { tone?: Tone; children: ReactNode }) {
  return (
    <section className={`rounded-[1.75rem] p-5 lg:p-7 ${TONES[tone]} ${className}`} {...props}>
      {children}
    </section>
  );
}

// Filter chips: dark when active, white otherwise
export function chipClass(active: boolean) {
  return `inline-flex shrink-0 items-center rounded-full px-5 py-2.5 text-sm font-semibold transition ${
    active ? "bg-ink text-white" : "bg-white text-ink hover:bg-field"
  }`;
}
