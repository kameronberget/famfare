import type { ReactNode } from "react";
import type { Metadata } from "next";
import { AppPage, FamilyChrome, PageHeader } from "@/components/app-shell";
import { Avatar } from "@/components/art";
import { SubmitButton } from "@/components/form";
import { DeviceSettings } from "@/components/pwa/device-settings";
import { Card } from "@/components/ui";
import { requireParentMode } from "@/lib/dal";
import { availableGrocers, chosenGrocers } from "@/lib/grocers/registry";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../(auth)/actions";
import { ConnectedAccounts } from "./connected-accounts";
import {
  AddChildForm,
  ChildCard,
  CreateInviteButton,
  DeleteFamilyForm,
  GrocerForm,
  LeaveFamilyForm,
  PendingInvite,
  RenameFamilyForm,
} from "./family-forms";

export const metadata: Metadata = { title: "Family settings · Famfare" };

export default function FamilyPage({ searchParams }: PageProps<"/family">) {
  return (
    <AppPage fallback="Loading your family…">
      <FamilySettings searchParams={searchParams} />
    </AppPage>
  );
}

function shortDate(iso: string | null) {
  return iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "never";
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-display text-2xl">{title}</h2>
      {children}
    </section>
  );
}

async function FamilySettings({ searchParams }: Pick<PageProps<"/family">, "searchParams">) {
  const ctx = await requireParentMode();
  const { welcome, connected, connect_error } = await searchParams;
  const supabase = await createClient();
  const { data: familySettings } = await supabase.from("families").select("settings").eq("id", ctx.family.id).single();
  const grocers = availableGrocers();
  const { data: kidDevices } = await supabase
    .from("kid_devices")
    .select("id, member_id, label, created_at, last_seen_at")
    .eq("family_id", ctx.family.id)
    .order("created_at");
  const { data: invites } = await supabase
    .from("family_invites")
    .select("id, created_at, expires_at")
    .eq("family_id", ctx.family.id)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });

  const parents = ctx.members.filter((m) => m.role === "parent");
  const kids = ctx.members.filter((m) => m.role === "child");

  return (
    <>
      <FamilyChrome ctx={ctx} />
      <PageHeader
        title="Family settings"
        subtitle={ctx.family.name}
        actions={
          <form action={signOut}>
            <SubmitButton variant="secondary" pendingText="Signing out…">
              Sign out
            </SubmitButton>
          </form>
        }
      />

      {welcome && (
        <Card tone="sun-soft">
          <strong>Your family is set up.</strong> Add a profile for each kid so they can vote, then invite your co-parent.
        </Card>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2 lg:gap-6">
        <div className="flex flex-col gap-8">
          <Section title="Kids">
            {kids.length > 0 && (
              <ul className="flex flex-col gap-2">
                {kids.map((kid) => (
                  <li key={kid.id}>
                    <ChildCard
                      kid={kid}
                      hasPin={ctx.childHasPin[kid.id] ?? false}
                      devices={(kidDevices ?? []).filter((d) => d.member_id === kid.id)}
                    />
                  </li>
                ))}
              </ul>
            )}
            <Card className="flex flex-col gap-4">
              <h3 className="font-display text-xl">Add a kid</h3>
              <AddChildForm />
              <p className="text-sm text-muted">
                Kids get a profile, not an account: just a name and avatar. No email, no ads, no purchases.
              </p>
            </Card>
          </Section>
        </div>

        <div className="flex flex-col gap-8">
          <Section title="Parents">
            <Card className="flex flex-col gap-4">
              <ul className="flex flex-col gap-3">
                {parents.map((p) => (
                  <li key={p.id} className="flex items-center gap-3">
                    <Avatar member={p} className="size-12" label={false} />
                    <span className="font-semibold">{p.display_name}</span>
                    {p.id === ctx.me.id && <span className="rounded-full bg-field px-3 py-0.5 text-xs font-bold">You</span>}
                  </li>
                ))}
              </ul>
              <p className="text-sm text-muted">Invite a co-parent with a link. It works once and expires after 7 days.</p>
              {invites && invites.length > 0 && (
                <ul className="flex flex-col gap-2">
                  {invites.map((invite) => (
                    <PendingInvite
                      key={invite.id}
                      id={invite.id}
                      label={`Link created ${shortDate(invite.created_at)}, expires ${shortDate(invite.expires_at)}`}
                    />
                  ))}
                </ul>
              )}
              <CreateInviteButton />
            </Card>
          </Section>

          {grocers.length > 0 && (
            <Section title="Where we shop">
              <Card className="flex flex-col gap-3">
                <p className="text-sm text-muted">Pick the stores your family uses. Only these show on the shopping list.</p>
                <GrocerForm
                  grocers={grocers}
                  chosen={chosenGrocers(familySettings?.settings)}
                  preferences={(familySettings?.settings as { shopping_preferences?: string } | null)?.shopping_preferences ?? ""}
                />
              </Card>
            </Section>
          )}

          <Section title="Email & calendar">
            <ConnectedAccounts
              connected={typeof connected === "string" ? connected : undefined}
              error={typeof connect_error === "string" ? connect_error : undefined}
            />
          </Section>

          <Section title="This device">
            <DeviceSettings />
          </Section>

          <Section title="Family">
            <Card className="flex flex-col gap-5">
              <RenameFamilyForm name={ctx.family.name} />
              {parents.length > 1 && <LeaveFamilyForm />}
              <details className="rounded-2xl bg-blush p-4">
                <summary className="cursor-pointer font-bold text-[#9b1c35]">Delete family</summary>
                <div className="mt-4">
                  <DeleteFamilyForm name={ctx.family.name} />
                </div>
              </details>
            </Card>
          </Section>
        </div>
      </div>
    </>
  );
}
