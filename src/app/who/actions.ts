"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ACTIVE_MEMBER_COOKIE, requireFamily } from "@/lib/dal";
import type { FormState } from "@/components/form";

// Hand the device to a kid. Verifies the kid's PIN when they have one.
export async function chooseKid(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireFamily();
  if (ctx.kidDevice) return { error: "This device is just for " + ctx.me.display_name + "." };
  const memberId = String(formData.get("memberId") ?? "");
  const pin = String(formData.get("pin") ?? "");

  const kid = ctx.members.find((m) => m.id === memberId && m.role === "child");
  if (!kid) return { error: "That profile isn't in your family." };

  if (ctx.childHasPin[kid.id]) {
    const supabase = await createClient();
    const { data: ok } = await supabase.rpc("verify_member_pin", {
      p_member_id: kid.id,
      p_pin: pin,
    });
    if (!ok) return { error: "That PIN isn't right. Try again." };
  }

  (await cookies()).set(ACTIVE_MEMBER_COOKIE, kid.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  redirect("/");
}

// Hand the device back to the signed-in parent. When a kid is using the device,
// the parent re-enters their password so kids can't reach settings.
export async function chooseParent(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireFamily();
  if (ctx.kidDevice) return { error: "This device is just for " + ctx.me.display_name + "." };

  if (ctx.active.role === "child") {
    const password = String(formData.get("password") ?? "");
    if (!ctx.user.email || !password) return { error: "Enter your password." };

    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: ctx.user.email,
      password,
    });
    if (error) return { error: "That password isn't right." };
  }

  (await cookies()).delete(ACTIVE_MEMBER_COOKIE);
  redirect("/");
}
