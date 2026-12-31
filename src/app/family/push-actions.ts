"use server";

import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { requireParentMode } from "@/lib/dal";
import { isPushConfigured, sendToFamily } from "@/lib/push";

type SubscriptionJson = { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };

export async function savePushSubscription(subscription: SubscriptionJson): Promise<{ error?: string }> {
  const ctx = await requireParentMode();
  const { endpoint, keys } = subscription;
  if (typeof endpoint !== "string" || !endpoint.startsWith("https://")) return { error: "Invalid subscription." };
  if (typeof keys?.p256dh !== "string" || typeof keys?.auth !== "string") return { error: "Invalid subscription." };

  const supabase = await createClient();
  // Re-subscribing (or a new parent signing in on this device) takes over the row
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  const { error } = await supabase.from("push_subscriptions").insert({
    family_id: ctx.family.id,
    member_id: ctx.me.id,
    endpoint,
    p256dh: keys.p256dh,
    auth: keys.auth,
    user_agent: (await headers()).get("user-agent")?.slice(0, 300) ?? null,
  });
  return error ? { error: "Couldn't turn on notifications." } : {};
}

export async function removePushSubscription(endpoint: string) {
  await requireParentMode();
  const supabase = await createClient();
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
}

export async function sendTestNotification(): Promise<{ error?: string; sent?: number }> {
  const ctx = await requireParentMode();
  if (!isPushConfigured()) return { error: "Push isn't configured on the server." };
  const { sent } = await sendToFamily(ctx.family.id, {
    title: "Famfare notifications are on 🎉",
    body: `You'll hear about votes and meal plans for ${ctx.family.name}.`,
    url: "/",
    tag: "test",
  });
  return { sent };
}
