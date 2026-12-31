"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { FormMessage, SubmitButton } from "@/components/form";
import { buttonClass } from "@/components/ui";
import { formatCents } from "@/lib/grocers/storefront-parse";
import type { ItemResult } from "@/lib/grocers/results";
import type { BrowserGrocerKey } from "@/lib/grocers/stores";
import {
  applyGrocerCartChanges,
  cancelGrocerConnect,
  chooseGrocerProduct,
  fillGrocerCart,
  finishGrocerConnect,
  skipGrocerItem,
  startGrocerConnect,
} from "./grocer-actions";

// The store this panel is for
export type PanelGrocer = { key: BrowserGrocerKey; name: string; storefrontUrl: string };

export type GrocerRunView = {
  id: string;
  status: string;
  itemsTotal: number | null;
  liveViewUrl: string | null;
  error: string | null;
  results: ItemResult[];
};

// While a run is going, refresh every few seconds to show progress
function Poll() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}

function Connect({ grocer, reconnect }: { grocer: PanelGrocer; reconnect: boolean }) {
  const [start, startAction] = useActionState(startGrocerConnect, undefined);
  const [finish, finishAction] = useActionState(finishGrocerConnect, start);
  const storeField = <input type="hidden" name="grocer" value={grocer.key} />;
  const liveUrl = finish?.liveUrl ?? start?.liveUrl;

  if (liveUrl && !finish?.connected) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm font-semibold">Sign in to your {grocer.name} account below. Famfare never sees your password.</p>
        <iframe
          src={liveUrl}
          title={`${grocer.name} sign-in`}
          sandbox="allow-same-origin allow-scripts"
          allow="clipboard-read; clipboard-write"
          className="h-[28rem] w-full rounded-2xl bg-white"
        />
        <a href={liveUrl} target="_blank" rel="noopener noreferrer" className="text-center text-sm font-bold text-table">
          Open it bigger ↗
        </a>
        <form action={finishAction}>
          {storeField}
          <SubmitButton pendingText="Checking…" className="w-full">
            I&apos;m signed in
          </SubmitButton>
        </form>
        <FormMessage state={finish?.error ? { error: finish.error } : undefined} />
        <form action={cancelGrocerConnect}>
          {storeField}
          <button type="submit" className="w-full text-sm font-bold text-muted">
            Cancel
          </button>
        </form>
      </div>
    );
  }
  return (
    <form action={startAction} className="flex flex-col gap-2">
      {storeField}
      <SubmitButton variant="secondary" pendingText={`Opening ${grocer.name}…`}>
        {reconnect ? `Sign in to ${grocer.name} again` : `Connect ${grocer.name}`}
      </SubmitButton>
      <FormMessage state={start?.error ? { error: start.error } : undefined} />
    </form>
  );
}

// The store's options for one item, as tappable cards with photos
function Options({ runId, item }: { runId: string; item: ItemResult }) {
  const selectedId = item.pending?.productId ?? (item.status === "added" ? item.product?.id : null);
  return (
    <ul className="flex flex-col gap-1.5">
      {item.options.map((o) => {
        const selected = o.id === selectedId;
        return (
          <li key={o.id}>
            <form action={chooseGrocerProduct}>
              <input type="hidden" name="runId" value={runId} />
              <input type="hidden" name="itemId" value={item.itemId} />
              <input type="hidden" name="productId" value={o.id} />
              <button
                type="submit"
                aria-pressed={selected}
                className={`flex w-full items-center gap-3 rounded-2xl p-2 text-left text-sm transition ${
                  selected ? "bg-pistachio ring-2 ring-table" : "bg-field hover:bg-canvas"
                }`}
              >
                {o.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- store product photo
                  <img src={o.imageUrl} alt="" className="size-11 shrink-0 rounded-xl bg-white object-contain" loading="lazy" />
                ) : (
                  <span className="size-11 shrink-0 rounded-xl bg-white" aria-hidden />
                )}
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 font-semibold leading-tight">{o.name}</span>
                  <span className="text-xs text-muted">{[o.size, formatCents(o.priceCents)].filter(Boolean).join(" · ")}</span>
                </span>
                {selected && <span className="shrink-0 text-xs font-bold">✓</span>}
              </button>
            </form>
          </li>
        );
      })}
    </ul>
  );
}

function Results({ run, grocer }: { run: GrocerRunView; grocer: PanelGrocer }) {
  const added = run.results.filter((r) => r.status === "added");
  const picks = run.results.filter((r) => r.status === "needs_pick");
  const missed = run.results.filter((r) => r.status === "not_found" || r.status === "failed");
  const changes = run.results.filter((r) => r.pending).length;
  const total = added.reduce((sum, r) => sum + (r.product?.priceCents ?? 0) * r.quantity, 0);

  return (
    <div className="flex flex-col gap-3">
      <p className="font-semibold">
        Added {added.length} of {run.results.length} to your cart
        {total > 0 && <span className="font-normal text-muted"> · about {formatCents(total)}</span>}
      </p>
      {run.error && <p className="rounded-2xl bg-blush px-4 py-3 text-sm font-medium text-[#9b1c35]">{run.error}</p>}

      {changes > 0 && (
        <form action={applyGrocerCartChanges} className="flex flex-col gap-1 rounded-2xl bg-sun-soft p-3">
          <input type="hidden" name="runId" value={run.id} />
          <SubmitButton pendingText="Starting…" className="w-full">
            Update my cart ({changes} {changes === 1 ? "change" : "changes"})
          </SubmitButton>
          <span className="text-center text-xs text-muted">Your picks are saved as your usual for next time.</span>
        </form>
      )}

      {picks.length > 0 && (
        <div className="flex flex-col gap-3 rounded-2xl bg-butter/60 p-3">
          <span className="font-semibold">Needs your pick</span>
          {picks.map((r) => (
            <div key={r.itemId} className="flex flex-col gap-2">
              <span className="text-sm">
                <strong>{r.want}</strong>
                {r.note && <span className="text-muted"> · {r.note}</span>}
              </span>
              <Options runId={run.id} item={r} />
              <form action={skipGrocerItem}>
                <input type="hidden" name="runId" value={run.id} />
                <input type="hidden" name="itemId" value={r.itemId} />
                <button type="submit" className="text-xs font-bold text-muted">
                  Skip this one
                </button>
              </form>
            </div>
          ))}
        </div>
      )}

      <a href={grocer.storefrontUrl} target="_blank" rel="noopener noreferrer" className={buttonClass(changes > 0 ? "secondary" : "primary")}>
        Check out at {grocer.name} ↗
      </a>

      {missed.length > 0 && (
        <div className="flex flex-col gap-1 rounded-2xl bg-field p-3 text-sm">
          <span className="font-semibold">Add these yourself:</span>
          {missed.map((r) => (
            <span key={r.itemId}>
              {r.want}
              {r.note && <span className="text-muted"> · {r.note}</span>}
            </span>
          ))}
        </div>
      )}

      {added.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer font-bold">What we picked</summary>
          <ul className="mt-2 flex flex-col gap-2">
            {added.map((r) => (
              <li key={r.itemId} className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2">
                  {r.product?.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- store product photo
                    <img src={r.product.imageUrl} alt="" className="size-9 shrink-0 rounded-lg bg-white object-contain" loading="lazy" />
                  ) : null}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{r.product!.name}</span>
                    <span className="block text-xs text-muted">
                      {r.quantity}× {formatCents(r.product!.priceCents) ?? ""} · for {r.want}
                    </span>
                  </span>
                </div>
                {r.options.length > 1 && (
                  <details>
                    <summary className="cursor-pointer text-xs font-bold text-table">
                      {r.pending ? "Changing…" : "Change"}
                    </summary>
                    <div className="mt-1.5">
                      <Options runId={run.id} item={r} />
                    </div>
                  </details>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

export function GrocerPanel({
  grocer,
  listId,
  connection,
  run,
  toBuy,
}: {
  grocer: PanelGrocer;
  listId: string;
  connection: "none" | "connected" | "needs_reauth";
  run: GrocerRunView | null;
  toBuy: number;
}) {
  const active = run && (run.status === "queued" || run.status === "running");
  const applying = active && run.results.some((r) => r.pending);
  const done = run?.results.filter((r) => r.status !== "pending").length ?? 0;
  const addedCount = run?.results.filter((r) => r.status === "added").length ?? 0;

  return (
    <section className="flex flex-col gap-4 rounded-[2rem] bg-white p-6 lg:p-7">
      <div>
        <h2 className="font-display text-2xl leading-tight">Fill my {grocer.name} cart</h2>
        <p className="text-sm text-ink/70">
          Famfare adds the list to your {grocer.name} cart. You review it and check out in the {grocer.name} app or website.
        </p>
      </div>

      {connection !== "connected" ? (
        <Connect grocer={grocer} reconnect={connection === "needs_reauth"} />
      ) : active ? (
        <div className="flex flex-col gap-2">
          <Poll />
          <p className="font-semibold">
            {applying
              ? "Updating your cart…"
              : run.status === "queued"
                ? "Starting…"
                : done === 0
                  ? `Finding your items at ${grocer.name}…`
                  : `Added ${addedCount} of ${run.itemsTotal ?? run.results.length}…`}
          </p>
          {!applying && (
            <div className="h-2.5 overflow-hidden rounded-full bg-field">
              <div
                className="h-full rounded-full bg-table transition-all"
                style={{ width: `${Math.max(4, Math.round((done / Math.max(1, run.itemsTotal ?? run.results.length)) * 100))}%` }}
              />
            </div>
          )}
          <p className="text-xs text-muted">This takes a few minutes. You can leave this page.</p>
          {run.liveViewUrl && !applying && (
            <a href={run.liveViewUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-bold text-table">
              Watch it work ↗
            </a>
          )}
        </div>
      ) : (
        <>
          {run?.status === "failed" && (
            <p role="alert" className="rounded-2xl bg-blush px-4 py-3 text-sm font-medium text-[#9b1c35]">
              {run.error ?? "That didn't work. Try again."}
            </p>
          )}
          {run?.status === "awaiting_parent_checkout" && <Results run={run} grocer={grocer} />}
          <form action={fillGrocerCart}>
            <input type="hidden" name="grocer" value={grocer.key} />
            <input type="hidden" name="listId" value={listId} />
            <SubmitButton variant={run ? "ghost" : "primary"} pendingText="Starting…" disabled={toBuy === 0} className="w-full">
              {run ? "Start over with the latest list" : `Add ${toBuy} item${toBuy === 1 ? "" : "s"} to ${grocer.name}`}
            </SubmitButton>
          </form>
        </>
      )}
    </section>
  );
}
