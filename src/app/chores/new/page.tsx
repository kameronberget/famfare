import type { Metadata } from "next";
import { AppPage, FamilyChrome, PageHeader } from "@/components/app-shell";
import { ALL_DAYS } from "@/lib/chores";
import { requireParentMode } from "@/lib/dal";
import { ChoreForm } from "../chore-form";

export const metadata: Metadata = { title: "Add a chore · Famfare" };

export default function NewChorePage() {
  return (
    <AppPage>
      <NewChore />
    </AppPage>
  );
}

async function NewChore() {
  const ctx = await requireParentMode();
  return (
    <>
      <FamilyChrome ctx={ctx} />
      <PageHeader back={{ href: "/chores", label: "Chores" }} title="Add a chore" subtitle="Kids earn its points when they mark it done." />
      <ChoreForm
        kids={ctx.members.filter((m) => m.role === "child")}
        values={{ title: "", notes: "", points: 5, kind: "assigned", poolDays: ALL_DAYS, schedule: {} }}
      />
    </>
  );
}
