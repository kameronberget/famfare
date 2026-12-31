import "server-only";
import { sendNotification, setVapidDetails, type PushSubscription } from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";

export type PushPayload = {
  title: string;
  body: string;
  // Page to open when the notification is tapped
  url?: string;
  // Notifications with the same tag replace each other on the device
  tag?: string;
};

export type StoredSubscription = { id: string; endpoint: string; p256dh: string; auth: string };

type Sender = (subscription: PushSubscription, payload: string) => Promise<unknown>;

export function isPushConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.SUPABASE_SECRET_KEY,
  );
}

let configured = false;
function defaultSender(): Sender {
  if (!configured) {
    setVapidDetails(
      process.env.VAPID_SUBJECT ?? "mailto:push@famfare.local",
      process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
      process.env.VAPID_PRIVATE_KEY!,
    );
    configured = true;
  }
  return (subscription, payload) => sendNotification(subscription, payload, { TTL: 60 * 60 * 12 });
}

// Sends to each subscription. 404/410 mean the device unsubscribed or the
// subscription expired; those ids come back as `gone` for cleanup.
export async function deliver(
  subscriptions: StoredSubscription[],
  payload: PushPayload,
  send: Sender = defaultSender(),
): Promise<{ sent: string[]; gone: string[]; failed: string[] }> {
  const body = JSON.stringify(payload);
  const result = { sent: [] as string[], gone: [] as string[], failed: [] as string[] };

  await Promise.all(
    subscriptions.map(async (s) => {
      try {
        await send({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body);
        result.sent.push(s.id);
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) result.gone.push(s.id);
        else result.failed.push(s.id);
      }
    }),
  );
  return result;
}

// Notify every device in a family. Safe to call when push isn't configured.
// parentsOnly: skip devices signed in as a kid (e.g. security alerts)
export async function sendToFamily(familyId: string, payload: PushPayload, options: { parentsOnly?: boolean } = {}) {
  if (!isPushConfigured()) return { sent: 0 };
  const admin = createAdminClient();

  let query = admin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth, family_members!inner(role)")
    .eq("family_id", familyId);
  if (options.parentsOnly) query = query.eq("family_members.role", "parent");
  const { data: subscriptions } = await query;
  if (!subscriptions?.length) return { sent: 0 };

  const { sent, gone } = await deliver(subscriptions, payload);
  if (gone.length) await admin.from("push_subscriptions").delete().eq("family_id", familyId).in("id", gone);
  if (sent.length) {
    await admin
      .from("push_subscriptions")
      .update({ last_used_at: new Date().toISOString() })
      .eq("family_id", familyId)
      .in("id", sent);
  }
  return { sent: sent.length };
}
