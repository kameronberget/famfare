import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// Which profile is using this device (the parent's own member id, or a child's).
export const ACTIVE_MEMBER_COOKIE = "ff_member";

export type MemberRole = "parent" | "child" | "guest";

export type Member = {
  id: string;
  user_id: string | null;
  role: MemberRole;
  display_name: string;
  avatar_url: string | null;
};

export type CurrentUser = {
  id: string;
  email: string | undefined;
  displayName: string | undefined;
  // Set when this is a kid's own device (signed in with a parent's code)
  kidMemberId: string | undefined;
};

export type Family = {
  id: string;
  name: string;
  timezone: string;
  week_starts_on: number;
};

export type FamilyContext = {
  user: CurrentUser;
  family: Family;
  // The signed-in parent's own member row (on a kid's device, the kid's)
  me: Member;
  // This is a kid's own device: always that kid, never a parent
  kidDevice: boolean;
  // Active (non-archived) members: parents and children
  members: Member[];
  // The profile currently using the device
  active: Member;
  childHasPin: Record<string, boolean>;
};

export const getUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) return null;

  const displayName = claims.user_metadata?.display_name;
  const kidMemberId = claims.app_metadata?.member_id;
  return {
    id: claims.sub,
    email: claims.email,
    displayName: typeof displayName === "string" ? displayName : undefined,
    kidMemberId: typeof kidMemberId === "string" ? kidMemberId : undefined,
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}

export const getFamilyContext = cache(async (): Promise<FamilyContext | null> => {
  const user = await getUser();
  if (!user) return null;

  const supabase = await createClient();
  // A parent is linked by user id; a kid's device by the member id in its
  // session (the database honors it only while the device is registered)
  const mineQuery = supabase
    .from("family_members")
    .select("family_id, families(id, name, timezone, week_starts_on)")
    .is("archived_at", null);
  const { data: mine } = await (user.kidMemberId
    ? mineQuery.eq("id", user.kidMemberId).eq("role", "child")
    : mineQuery.eq("user_id", user.id)
  ).maybeSingle();
  if (!mine?.families) return null;

  const familyId = mine.family_id;
  const [{ data: rows }, { data: pins }, cookieStore] = await Promise.all([
    supabase
      .from("family_members")
      .select("id, user_id, role, display_name, avatar_url")
      .eq("family_id", familyId)
      .is("archived_at", null)
      .order("role", { ascending: false })
      .order("created_at"),
    supabase.rpc("family_pin_status", { p_family_id: familyId }),
    cookies(),
  ]);

  const members = (rows ?? []) as Member[];
  const me = user.kidMemberId ? members.find((m) => m.id === user.kidMemberId) : members.find((m) => m.user_id === user.id);
  if (!me) return null;

  // A parent's device can act as the parent or as one of the family's children,
  // never as another parent. A kid's own device is only ever that kid.
  const activeId = cookieStore.get(ACTIVE_MEMBER_COOKIE)?.value;
  const active = user.kidMemberId ? me : (members.find((m) => m.id === activeId && m.role === "child") ?? me);

  return {
    user,
    family: mine.families,
    me,
    kidDevice: Boolean(user.kidMemberId),
    members,
    active,
    childHasPin: Object.fromEntries((pins ?? []).map((p) => [p.member_id, p.has_pin])),
  };
});

export async function requireFamily(): Promise<FamilyContext> {
  const user = await requireUser();
  const ctx = await getFamilyContext();
  // A kid device that was signed out (or whose kid was removed) needs a new code,
  // never the new-family setup
  if (!ctx) redirect(user.kidMemberId ? "/kid-login?ended=1" : "/onboarding");
  return ctx;
}

// Settings, the library, ballots and purchases are parent-only. A child profile
// must hand the device back first.
export async function requireParentMode(): Promise<FamilyContext> {
  const ctx = await requireFamily();
  if (ctx.active.role !== "parent") redirect("/who");
  return ctx;
}
