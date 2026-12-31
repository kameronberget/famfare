"use client";

import { useActionState, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Icon } from "@/components/art";
import { ProductArt } from "@/components/art/products";
import { Field, FormMessage, INPUT_CLASS, SubmitButton } from "@/components/form";
import { buttonClass } from "@/components/ui";
import { CADENCES, productKind } from "@/lib/stuff";
import { saveHouseholdItem } from "./actions";
import { BarcodeScanner, CameraCapture, barcodeFromPhoto, canUseLiveCamera } from "./barcode-scanner";

export type ItemFormValues = {
  id?: string;
  upc: string;
  name: string;
  brand: string;
  size: string;
  specs_note: string;
  category: string;
  where_to_buy: string;
  reorder_cadence_days: string;
  photoUrl: string | null;
};

type Lookup = { found: boolean; title?: string | null; brand?: string | null; size_or_specs?: string | null; category?: string | null; image_url?: string | null };

const PANEL = "flex flex-col gap-5 rounded-[1.75rem] bg-white p-5 lg:p-7";

const subscribe = () => () => {};

export function ItemForm({
  values,
  startWith,
  initialUpc,
}: {
  values: ItemFormValues;
  startWith?: "scan" | "photo";
  // Scanned on the Our Stuff page; looked up as soon as the form opens
  initialUpc?: string;
}) {
  const [state, action] = useActionState(saveHouseholdItem, undefined);
  const [fields, setFields] = useState(values);
  // Live video only where the page allows it; otherwise the camera app
  const live = useSyncExternalStore(subscribe, canUseLiveCamera, () => false);
  const [scanRequested, setScanning] = useState(startWith === "scan");
  const scanning = scanRequested && live;
  const [scanError, setScanError] = useState<string | null>(null);
  const [lookup, setLookup] = useState<{ status: "idle" | "loading" | "found" | "missing"; image?: string | null }>({ status: "idle" });
  const [preview, setPreview] = useState<string | null>(values.photoUrl);

  const set = (key: keyof ItemFormValues) => (e: { target: { value: string } }) =>
    setFields((f) => ({ ...f, [key]: e.target.value }));

  // Fill blanks from the barcode database; never overwrite what the parent typed
  const lookUp = useCallback(async (upc: string) => {
    setFields((f) => ({ ...f, upc }));
    setLookup({ status: "loading" });
    try {
      const response = await fetch(`/api/upc/${upc}`);
      const data = (await response.json()) as Lookup;
      if (!response.ok || !data.found) {
        setLookup({ status: "missing" });
        return;
      }
      setFields((f) => ({
        ...f,
        name: f.name || data.title || "",
        brand: f.brand || data.brand || "",
        size: f.size || data.size_or_specs || "",
        category: f.category || data.category || "",
      }));
      setLookup({ status: "found", image: data.image_url });
    } catch {
      setLookup({ status: "missing" });
    }
  }, []);

  // A barcode scanned on the Our Stuff page: look it up once on arrival
  const looked = useRef(false);
  useEffect(() => {
    if (initialUpc && !looked.current) {
      looked.current = true;
      lookUp(initialUpc);
    }
  }, [initialUpc, lookUp]);

  const onDetected = useCallback(
    (upc: string) => {
      setScanning(false);
      lookUp(upc);
    },
    [lookUp],
  );

  const shownImage = preview ?? (lookup.status === "found" ? (lookup.image ?? null) : null);

  return (
    <form action={action} className="flex flex-col gap-5">
      {values.id && <input type="hidden" name="id" value={values.id} />}
      {lookup.status === "found" && lookup.image && <input type="hidden" name="catalog_image_url" value={lookup.image} />}
      <input type="hidden" name="category" value={fields.category} />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_22rem]">
        <div className={PANEL}>
          {scanning ? (
            <BarcodeScanner onDetected={onDetected} onClose={() => setScanning(false)} />
          ) : (
            <div className="flex flex-col gap-2">
              <span className="text-sm font-semibold">Barcode</span>
              <div className="flex gap-2">
                <input
                  name="upc"
                  value={fields.upc}
                  onChange={set("upc")}
                  inputMode="numeric"
                  placeholder="Scan it or type the numbers"
                  aria-label="Barcode"
                  className={`${INPUT_CLASS} min-w-0 flex-1`}
                />
                {live ? (
                  <button type="button" onClick={() => setScanning(true)} className={buttonClass("primary")}>
                    <Icon name="camera" className="size-5" />
                    Scan
                  </button>
                ) : (
                  <CameraCapture
                    className={buttonClass("primary")}
                    onResult={(upc) => {
                      setScanError(upc ? null : "We couldn't read a barcode in that photo. Try again closer, in good light.");
                      if (upc) lookUp(upc);
                    }}
                  >
                    <Icon name="camera" className="size-5" />
                    Scan
                  </CameraCapture>
                )}
              </div>
              {scanError && (
                <p role="alert" className="rounded-2xl bg-blush px-4 py-3 text-sm font-medium">
                  {scanError}
                </p>
              )}
              <div className="flex items-center gap-3 text-sm">
                {fields.upc && lookup.status !== "loading" && (
                  <button type="button" onClick={() => lookUp(fields.upc.replace(/\D/g, ""))} className="font-bold text-table">
                    Look it up
                  </button>
                )}
                <span className="text-muted">
                  {lookup.status === "loading"
                    ? "Looking it up…"
                    : lookup.status === "found"
                      ? "Found it. Check the details below."
                      : lookup.status === "missing"
                        ? "We didn't find that one. Fill in the details yourself."
                        : "Scanning fills in the name and picture when we know the product."}
                </span>
              </div>
            </div>
          )}

          <Field label="What is it?" name="name" value={fields.name} onChange={set("name")} placeholder="Furnace filter" maxLength={80} required />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Brand" name="brand" value={fields.brand} onChange={set("brand")} placeholder="Filtrete" />
            <Field label="Size" name="size" value={fields.size} onChange={set("size")} placeholder="16×25×1" />
          </div>
          <Field
            label="Which one exactly?"
            name="specs_note"
            value={fields.specs_note}
            onChange={set("specs_note")}
            placeholder="Pleated · The purple one · 5W-30"
            hint="Whatever helps someone grab the right one."
          />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Where we buy it" name="where_to_buy" value={fields.where_to_buy} onChange={set("where_to_buy")} placeholder="Target" />
            <label className="flex flex-col gap-2 text-sm font-semibold">
              Restock
              <select name="reorder_cadence_days" value={fields.reorder_cadence_days} onChange={set("reorder_cadence_days")} className={INPUT_CLASS}>
                <option value="">When we run out</option>
                {CADENCES.map((c) => (
                  <option key={c.days} value={c.days}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className={PANEL}>
          <span className="text-sm font-semibold">Photo</span>
          <label className="flex cursor-pointer flex-col items-center gap-3 rounded-[1.5rem] bg-canvas p-5 text-center">
            {shownImage ? (
              // eslint-disable-next-line @next/next/no-img-element -- local preview or catalog image
              <img src={shownImage} alt="" className="max-h-56 w-full rounded-2xl object-contain" />
            ) : (
              <ProductArt kind={productKind({ name: fields.name || "item", category: fields.category })} className="size-28" />
            )}
            <span className="flex items-center gap-2 font-bold">
              <Icon name="camera" className="size-5" />
              {shownImage ? "Change photo" : "Upload a photo"}
            </span>
            <span className="text-xs text-muted">A photo of the label helps everyone buy the right one. We&apos;ll read a barcode in it too.</span>
            <input
              name="photo"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic"
              capture={startWith === "photo" ? "environment" : undefined}
              className="sr-only"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setPreview(URL.createObjectURL(file));
                if (!fields.upc) {
                  const upc = await barcodeFromPhoto(file);
                  if (upc) lookUp(upc);
                }
              }}
            />
          </label>
          {values.photoUrl && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="remove_photo" className="accent-[var(--color-table)]" />
              Remove photo
            </label>
          )}
        </div>
      </div>

      <FormMessage state={state} />
      <div className="sticky bottom-24 z-10 flex gap-3 lg:static lg:justify-end">
        <Link href={values.id ? `/stuff?item=${values.id}` : "/stuff"} className={buttonClass("secondary", "lg")}>
          Cancel
        </Link>
        <SubmitButton size="lg" pendingText="Saving…" className="flex-1 lg:flex-none">
          Save to Our Stuff
        </SubmitButton>
      </div>
    </form>
  );
}
