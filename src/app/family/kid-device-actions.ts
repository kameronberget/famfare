"use server";

import { headers } from "next/headers";
import { refresh } from "next/cache";
import QRCode from "qrcode";
import { requireParentMode } from "@/lib/dal";
import { formatKidCode, removeKidDevice } from "@/lib/kid-devices";
import { createClient } from "@/lib/supabase/server";

export type KidCodeState = { error?: string; code?: string; url?: string; qrSvg?: string; expiresAt?: string } | undefined;

// A one-time code (and QR code) a kid uses to sign in on their own device.
// Valid for 10 minutes; making a new one cancels the last.
export async function createKidCode(_prev: KidCodeState, formData: FormData): Promise<KidCodeState> {
  await requireParentMode();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_kid_device_code", {
    p_member_id: String(formData.get("memberId") ?? ""),
  });
  const made = data?.[0];
  if (error || !made) return { error: "Couldn't make a code." };
  const code = made.code;

  // The QR code carries the long, unguessable token; the short code is for typing
  const origin = (await headers()).get("origin") ?? "";
  const url = `${origin}/kid-login?t=${made.token}`;
  const qrSvg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
  return { code: formatKidCode(code), url, qrSvg, expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString() };
}

// Signs one of a kid's devices out; it needs a new code to get back in
export async function signOutKidDevice(formData: FormData) {
  const ctx = await requireParentMode();
  const supabase = await createClient();
  // RLS: parents see only their own family's kid devices
  const { data: device } = await supabase
    .from("kid_devices")
    .select("user_id")
    .eq("id", String(formData.get("id") ?? ""))
    .eq("family_id", ctx.family.id)
    .maybeSingle();
  if (!device) return;
  await removeKidDevice(device.user_id);
  refresh();
}
