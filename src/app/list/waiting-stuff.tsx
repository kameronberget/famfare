import Link from "next/link";
import { Card } from "@/components/ui";
import type { FamilyContext } from "@/lib/dal";
import { createClient } from "@/lib/supabase/server";

// "We're out" items from Our Stuff that are waiting for a list to exist. They
// join the list automatically when it's built.
export async function WaitingStuff({ ctx }: { ctx: FamilyContext }) {
  const supabase = await createClient();
  const { data: items } = await supabase
    .from("household_items")
    .select("id, name, brand, size, needed_by_member_id")
    .eq("family_id", ctx.family.id)
    .is("archived_at", null)
    .not("needed_at", "is", null)
    .order("needed_at");
  if (!items || items.length === 0) return null;

  const names = new Map(ctx.members.map((m) => [m.id, m.display_name]));
  return (
    <Card tone="sun-soft" className="flex flex-col gap-3">
      <div>
        <h2 className="font-display text-2xl">Waiting for the next list</h2>
        <p className="text-sm text-ink/70">Marked &ldquo;we&apos;re out&rdquo; in Our Stuff. They&apos;ll be on the list as soon as it&apos;s made.</p>
      </div>
      <ul className="flex flex-col gap-1.5">
        {items.map((item) => (
          <li key={item.id} className="flex items-baseline justify-between gap-3 rounded-2xl bg-white/70 px-4 py-2.5">
            <Link href={`/stuff/${item.id}`} className="min-w-0 truncate font-semibold">
              {[item.brand, item.name].filter(Boolean).join(" ")}
            </Link>
            <span className="shrink-0 text-xs text-muted">
              {item.needed_by_member_id && names.get(item.needed_by_member_id) ? `${names.get(item.needed_by_member_id)} said` : ""}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
