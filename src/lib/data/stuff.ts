import "server-only";
import { createClient } from "@/lib/supabase/server";

export const HOUSEHOLD_BUCKET = "household-photos";

export type HouseholdItem = {
  id: string;
  upc: string | null;
  name: string;
  brand: string | null;
  size: string | null;
  specs_note: string | null;
  category: string | null;
  where_to_buy: string | null;
  photo_url: string | null;
  photoUrl: string | null;
  reorder_cadence_days: number | null;
  last_purchased_at: string | null;
  needed_at: string | null;
  needed_by_member_id: string | null;
};

const COLUMNS =
  "id, upc, name, brand, size, specs_note, category, where_to_buy, photo_url, reorder_cadence_days, last_purchased_at, needed_at, needed_by_member_id";

// photo_url is a path in the private bucket, or a catalog image URL
async function withPhotos<T extends { photo_url: string | null }>(rows: T[]): Promise<(T & { photoUrl: string | null })[]> {
  const paths = rows.map((r) => r.photo_url).filter((p): p is string => Boolean(p) && !/^https?:\/\//.test(p!));
  const signed = new Map<string, string>();
  if (paths.length > 0) {
    const supabase = await createClient();
    const { data } = await supabase.storage.from(HOUSEHOLD_BUCKET).createSignedUrls(paths, 60 * 60);
    for (const item of data ?? []) if (item.path && item.signedUrl) signed.set(item.path, item.signedUrl);
  }
  return rows.map((r) => ({
    ...r,
    photoUrl: !r.photo_url ? null : /^https?:\/\//.test(r.photo_url) ? r.photo_url : (signed.get(r.photo_url) ?? null),
  }));
}

export async function listHouseholdItems(familyId: string): Promise<HouseholdItem[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("household_items")
    .select(COLUMNS)
    .eq("family_id", familyId)
    .is("archived_at", null)
    .order("name");
  return withPhotos(data ?? []);
}

export async function getHouseholdItem(familyId: string, id: string): Promise<HouseholdItem | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("household_items")
    .select(COLUMNS)
    .eq("family_id", familyId)
    .eq("id", id)
    .is("archived_at", null)
    .maybeSingle();
  if (!data) return null;
  const [item] = await withPhotos([data]);
  return item;
}
