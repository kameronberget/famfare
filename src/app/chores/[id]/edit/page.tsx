import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppPage, FamilyChrome, PageHeader } from "@/components/app-shell";
import { SubmitButton } from "@/components/form";
import { requireParentMode } from "@/lib/dal";
import { createClient } from "@/lib/supabase/server";
import { archiveChore } from "../../actions";
import { ChoreForm } from "../../chore-form";

export const metadata: Metadata = { title: "Edit chore · Famfare" };

export default function EditChorePage({ params }: PageProps<"/chores/[id]/edit">) {
  return (
    <AppPage>
      <EditChore params={params} />
    </AppPage>
  );
}

async function EditChore({ params }: Pick<PageProps<"/chores/[id]/edit">, "params">) {
  const ctx = await requireParentMode();
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: chore }, { data: assignments }] = await Promise.all([
    supabase.from("chores").select("id, title, notes, points, kind, pool_days").eq("id", id).eq("family_id", ctx.family.id).is("archived_at", null).maybeSingle(),
    supabase.from("chore_assignments").select("member_id, days").eq("chore_id", id),
  ]);
  if (!chore) notFound();

  return (
    <>
      <FamilyChrome ctx={ctx} />
      <PageHeader
        back={{ href: "/chores", label: "Chores" }}
        title="Edit chore"
        subtitle={chore.title}
        actions={
          <form action={archiveChore}>
            <input type="hidden" name="id" value={chore.id} />
            <SubmitButton variant="secondary" pendingText="Removing…">
              Remove chore
            </SubmitButton>
          </form>
        }
      />
      <ChoreForm
        kids={ctx.members.filter((m) => m.role === "child")}
        values={{
          id: chore.id,
          title: chore.title,
          notes: chore.notes ?? "",
          points: chore.points,
          kind: chore.kind === "pool" ? "pool" : "assigned",
          poolDays: chore.pool_days,
          schedule: Object.fromEntries((assignments ?? []).map((a) => [a.member_id, a.days])),
        }}
      />
    </>
  );
}
