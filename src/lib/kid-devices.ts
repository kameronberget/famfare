import "server-only";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

// Kid device sign-in. A parent makes a one-time code (public.create_kid_device_code);
// redeeming it creates an auth user for that one device, whose app_metadata
// names the kid. The database treats that session as the kid (and only while
// the device is registered in kid_devices).

// "abcd-2345", "ABCD 2345" -> "ABCD2345"
export function normalizeKidCode(raw: string) {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

// "ABCD2345" -> "ABCD-2345", easier to read aloud and type
export function formatKidCode(code: string) {
  return code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}

// A friendly name for the device list, from the browser's user agent
export function deviceLabel(userAgent: string | null) {
  const ua = userAgent ?? "";
  if (/iPad/.test(ua)) return "iPad";
  if (/iPhone/.test(ua)) return "iPhone";
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? "Android phone" : "Android tablet";
  if (/CrOS/.test(ua)) return "Chromebook";
  if (/Macintosh/.test(ua)) return "Mac";
  if (/Windows/.test(ua)) return "Windows computer";
  return "A device";
}

export class KidCodeError extends Error {}

// The QR code carries a long random token instead of the short code
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32}$/;

// Rate limiting is per network. Store a keyed hash, never the IP itself.
export function clientKey(forwardedFor: string | null, realIp: string | null) {
  const ip = forwardedFor?.split(",")[0]?.trim() || realIp?.trim() || "unknown";
  return createHmac("sha256", process.env.SUPABASE_SECRET_KEY ?? "famfare").update(ip).digest("hex");
}

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

// Uses the code or QR token (once) and sets up the device. Returns a one-time
// token the caller exchanges for a session on this browser, and who signed in.
export async function redeemKidCode(
  input: { code?: string; token?: string },
  client: { key: string; userAgent: string | null },
): Promise<{ tokenHash: string; familyId: string; memberId: string; label: string }> {
  const admin = createAdminClient();
  const { data: allowed, error: limitError } = await admin.rpc("allow_kid_login_attempt", { p_client_key: client.key });
  // A failed check is a server problem (e.g. a wrong SUPABASE_SECRET_KEY or a
  // missing migration), not the kid's fault: say so instead of "too many tries"
  if (limitError) throw new Error(`Kid sign-in rate check failed: ${limitError.message}`);
  if (allowed !== true) throw new KidCodeError("Too many tries. Wait a few minutes, then try again.");

  let column: "code_hash" | "token_hash";
  let hash: string;
  if (input.token) {
    if (!TOKEN_PATTERN.test(input.token)) throw new KidCodeError("That sign-in link isn't right. Ask a parent for a new code.");
    [column, hash] = ["token_hash", sha256(input.token)];
  } else {
    const code = normalizeKidCode(input.code ?? "");
    if (code.length !== 8) throw new KidCodeError("Codes are 8 letters and numbers.");
    [column, hash] = ["code_hash", sha256(code)];
  }

  // Claim the code atomically, so it can't be used twice
  const { data: claimed } = await admin
    .from("kid_device_codes")
    .update({ used_at: new Date().toISOString() })
    .eq(column, hash)
    .is("used_at", null)
    .gt("expires_at", new Date().toISOString())
    .select("family_id, member_id")
    .maybeSingle();
  if (!claimed) throw new KidCodeError("That code didn't work. It may have expired; ask a parent for a new one.");

  const { data: kid } = await admin
    .from("family_members")
    .select("id, role, archived_at")
    .eq("id", claimed.member_id)
    .eq("family_id", claimed.family_id)
    .maybeSingle();
  if (!kid || kid.role !== "child" || kid.archived_at) throw new KidCodeError("That profile isn't available anymore.");

  // The address is never emailed; it just gives the device's account a unique name
  const email = `kid-${randomUUID()}@devices.famfare.invalid`;
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    app_metadata: { member_id: kid.id, family_id: claimed.family_id, kind: "kid_device" },
  });
  if (createError || !created.user) throw new Error(`Couldn't create the device account: ${createError?.message}`);

  const label = deviceLabel(client.userAgent);
  const { error: deviceError } = await admin.from("kid_devices").insert({
    family_id: claimed.family_id,
    member_id: kid.id,
    user_id: created.user.id,
    label,
    last_seen_at: new Date().toISOString(),
  });
  if (deviceError) {
    await admin.auth.admin.deleteUser(created.user.id);
    throw new Error(`Couldn't register the device: ${deviceError.message}`);
  }

  const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (linkError || !link.properties?.hashed_token) {
    await admin.auth.admin.deleteUser(created.user.id);
    throw new Error(`Couldn't start the session: ${linkError?.message}`);
  }
  return { tokenHash: link.properties.hashed_token, familyId: claimed.family_id, memberId: kid.id, label };
}

// Signs a kid device out everywhere: deleting its auth user ends its sessions
// and (by cascade) its kid_devices row, which the database checks on every request
export async function removeKidDevice(userId: string) {
  await createAdminClient().auth.admin.deleteUser(userId);
}
