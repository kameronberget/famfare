// Family member avatars: the Famfare fruit characters. family_members.avatar_url
// holds "emoji:<key>" (kept from the first avatar set) or an image URL.

export const AVATAR_KEYS = ["blueberry", "avocado", "strawberry", "lemon", "grape", "orange", "lime"] as const;

export type AvatarKey = (typeof AVATAR_KEYS)[number];

export const AVATAR_LABELS: Record<AvatarKey, string> = {
  blueberry: "Blueberry",
  avocado: "Avocado",
  strawberry: "Strawberry",
  lemon: "Lemon",
  grape: "Grape",
  orange: "Orange",
  lime: "Lime",
};

// The first avatar set was emoji; map those keys onto the fruit characters
const LEGACY: Record<string, AvatarKey> = {
  fox: "orange", dino: "lime", cat: "lemon", dog: "avocado", panda: "blueberry", unicorn: "strawberry",
  frog: "lime", owl: "grape", octopus: "grape", bear: "orange", rocket: "blueberry", chef: "avocado",
};

const PREFIX = "emoji:";

export function isAvatarKey(value: unknown): value is AvatarKey {
  return typeof value === "string" && (AVATAR_KEYS as readonly string[]).includes(value);
}

export function avatarUrlFor(key: unknown): string | null {
  return isAvatarKey(key) ? `${PREFIX}${key}` : null;
}

export function avatarKeyOf(avatarUrl: string | null | undefined): AvatarKey | null {
  const key = avatarUrl?.startsWith(PREFIX) ? avatarUrl.slice(PREFIX.length) : null;
  if (isAvatarKey(key)) return key;
  return key ? (LEGACY[key] ?? null) : null;
}

// Members without a chosen avatar still get a stable, distinct fruit
export function avatarFor(member: { id: string; avatar_url: string | null }): AvatarKey {
  const chosen = avatarKeyOf(member.avatar_url);
  if (chosen) return chosen;
  let hash = 0;
  for (const c of member.id) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_KEYS[hash % AVATAR_KEYS.length];
}
