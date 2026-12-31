"use server";

import { after } from "next/server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/form";
import { ACTIVE_MEMBER_COOKIE } from "@/lib/dal";
import { clientKey, KidCodeError, redeemKidCode } from "@/lib/kid-devices";
import { sendToFamily } from "@/lib/push";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// Tell the parents, so a code someone else used gets noticed right away
async function notifyParents(familyId: string, memberId: string, label: string) {
  const { data: kid } = await createAdminClient()
    .from("family_members")
    .select("display_name")
    .eq("id", memberId)
    .eq("family_id", familyId)
    .maybeSingle();
  await sendToFamily(
    familyId,
    {
      title: `${kid?.display_name ?? "Your kid"} signed in on a new device`,
      body: `${label} · Wasn't them? Tap to sign it out.`,
      url: "/family",
      tag: `kid-device-${memberId}`,
    },
    { parentsOnly: true },
  );
}

// A kid signs in on their own device with the code (typed) or token (QR code) from a parent
export async function kidSignIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const h = await headers();
  let tokenHash: string;
  try {
    const redeemed = await redeemKidCode(
      { code: String(formData.get("code") ?? ""), token: String(formData.get("token") ?? "") || undefined },
      { key: clientKey(h.get("x-forwarded-for"), h.get("x-real-ip")), userAgent: h.get("user-agent") },
    );
    tokenHash = redeemed.tokenHash;
    after(() => notifyParents(redeemed.familyId, redeemed.memberId, redeemed.label));
  } catch (error) {
    if (error instanceof KidCodeError) return { error: error.message };
    console.error("Kid sign-in failed", error);
    return { error: "Something went wrong. Ask a parent for a new code." };
  }

  // Replaces whatever session this browser had
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "email" });
  if (error) return { error: "Something went wrong. Ask a parent for a new code." };
  (await cookies()).delete(ACTIVE_MEMBER_COOKIE);
  redirect("/");
}
