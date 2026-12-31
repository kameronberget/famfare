"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireFamily, requireParentMode } from "@/lib/dal";
import { HOUSEHOLD_BUCKET } from "@/lib/data/stuff";
import { CADENCES, normalizeBarcode } from "@/lib/stuff";
import type { FormState } from "@/components/form";

const PHOTO_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic" };

function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

export async function saveHouseholdItem(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireParentMode();
  const id = text(formData, "id") || null;
  const name = text(formData, "name");
  const rawUpc = text(formData, "upc");
  const cadence = Number(text(formData, "reorder_cadence_days")) || null;
  const photo = formData.get("photo");
  const catalogImage = text(formData, "catalog_image_url");

  if (!name) return { error: "Give it a name, like “Furnace filter”." };
  const upc = rawUpc ? normalizeBarcode(rawUpc) : null;
  if (rawUpc && !upc) return { error: "That barcode doesn't look right. Check the numbers." };
  if (cadence !== null && !CADENCES.some((c) => c.days === cadence)) return { error: "Pick how often you restock it." };
  const hasPhoto = photo instanceof File && photo.size > 0;
  if (hasPhoto && !PHOTO_TYPES[photo.type]) return { error: "Photos must be JPEG, PNG, WebP or HEIC." };
  if (hasPhoto && photo.size > 5 * 1024 * 1024) return { error: "Photos must be 5 MB or smaller." };

  const fields = {
    name,
    upc,
    brand: text(formData, "brand") || null,
    size: text(formData, "size") || null,
    specs_note: text(formData, "specs_note") || null,
    where_to_buy: text(formData, "where_to_buy") || null,
    category: text(formData, "category") || null,
    reorder_cadence_days: cadence,
  };

  const supabase = await createClient();
  let itemId = id;
  let previousPhoto: string | null = null;
  if (itemId) {
    const { data: existing } = await supabase
      .from("household_items")
      .select("photo_url")
      .eq("id", itemId)
      .eq("family_id", ctx.family.id)
      .maybeSingle();
    if (!existing) return { error: "That item no longer exists." };
    previousPhoto = existing.photo_url;
    const { error } = await supabase.from("household_items").update(fields).eq("id", itemId);
    if (error) return { error: "Couldn't save that item." };
  } else {
    const { data, error } = await supabase
      .from("household_items")
      .insert({
        ...fields,
        family_id: ctx.family.id,
        created_by_member_id: ctx.me.id,
        // Counting from today makes the first restock reminder sensible
        last_purchased_at: cadence ? new Date().toISOString() : null,
      })
      .select("id")
      .single();
    if (error || !data) return { error: "Couldn't save that item." };
    itemId = data.id;
  }

  // The family's own photo wins; otherwise use the catalog's product image
  let photoUrl = previousPhoto;
  if (hasPhoto) {
    const path = `${ctx.family.id}/${itemId}/${crypto.randomUUID()}.${PHOTO_TYPES[photo.type]}`;
    const { error } = await supabase.storage.from(HOUSEHOLD_BUCKET).upload(path, photo, { contentType: photo.type });
    if (error) return { error: "Saved, but the photo didn't upload." };
    photoUrl = path;
  } else if (formData.get("remove_photo") === "on") {
    photoUrl = null;
  } else if (!previousPhoto && /^https:\/\//.test(catalogImage)) {
    photoUrl = catalogImage;
  }
  if (photoUrl !== previousPhoto) {
    await supabase.from("household_items").update({ photo_url: photoUrl }).eq("id", itemId);
    if (previousPhoto && !/^https?:\/\//.test(previousPhoto)) {
      await supabase.storage.from(HOUSEHOLD_BUCKET).remove([previousPhoto]);
    }
  }

  redirect(`/stuff?item=${itemId}`);
}

// "We're out" (or take it back). Anyone in the family can say it.
export async function setNeeded(itemId: string, needed: boolean) {
  const ctx = await requireFamily();
  const supabase = await createClient();
  // Credit whoever is using the device (a child on the family tablet, say)
  await supabase.rpc("set_household_item_needed", { p_item_id: itemId, p_needed: needed, p_as_member: ctx.active.id });
  refresh();
}

export async function markBought(formData: FormData) {
  const ctx = await requireParentMode();
  const supabase = await createClient();
  await supabase
    .from("household_items")
    .update({ last_purchased_at: new Date().toISOString(), needed_at: null, needed_by_member_id: null })
    .eq("id", text(formData, "id"))
    .eq("family_id", ctx.family.id);
  refresh();
}

export async function archiveHouseholdItem(formData: FormData) {
  const ctx = await requireParentMode();
  const supabase = await createClient();
  await supabase
    .from("household_items")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", text(formData, "id"))
    .eq("family_id", ctx.family.id);
  redirect("/stuff");
}
