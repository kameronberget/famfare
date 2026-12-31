import type { ReactNode } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { AppPage, FamilyChrome, PageHeader } from "@/components/app-shell";
import { Avatar, Icon } from "@/components/art";
import { SubmitButton } from "@/components/form";
import { buttonClass, Card, chipClass } from "@/components/ui";
import { choresDueOn, daysLabel, type DueChore } from "@/lib/chores";
import { requireFamily, type Member } from "@/lib/dal";
import { createClient } from "@/lib/supabase/server";
import { addDays, formatDay, todayIn } from "@/lib/weeks";
import { setChoreDone } from "./actions";

export const metadata: Metadata = { title: "Chores · Famfare" };

// How far back parents can mark chores (matches the database)
const OVERRIDE_DAYS = 7;

export default function ChoresPage({ searchParams }: PageProps<"/chores">) {
  return (
    <AppPage fallback="Finding today's chores…">
      <Chores searchParams={searchParams} />
    </AppPage>
  );
}

// One chore's done / not done control, as a form posting to setChoreDone
function DoneButton({ item, date, memberId, kid }: { item: DueChore; date: string; memberId: string; kid?: boolean }) {
  const done = Boolean(item.completion);
  return (
    <form action={setChoreDone}>
      <input type="hidden" name="choreId" value={item.chore.id} />
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="memberId" value={memberId} />
      <input type="hidden" name="done" value={done ? "0" : "1"} />
      {done ? (
        <SubmitButton variant="ghost" pendingText="…" className="!px-3 !py-2 text-sm">
          Undo
        </SubmitButton>
      ) : (
        <SubmitButton pendingText="…" className={kid ? "" : "!px-4 !py-2 text-sm"}>
          {kid ? `Done! +${item.chore.points}` : "Mark done"}
        </SubmitButton>
      )}
    </form>
  );
}

function ChoreRow({ item, children, doneBy }: { item: DueChore; children: ReactNode; doneBy?: Member }) {
  const done = Boolean(item.completion);
  return (
    <li className={`flex items-center gap-3 rounded-[1.5rem] p-4 ${done ? "bg-pistachio" : "bg-white"}`}>
      <span className={`flex size-9 shrink-0 items-center justify-center rounded-full text-lg ${done ? "bg-white" : "bg-canvas"}`} aria-hidden>
        {done ? "✓" : "🧹"}
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className={`font-semibold ${done ? "line-through decoration-2" : ""}`}>{item.chore.title}</span>
        <span className="text-sm text-ink/70">
          {done ? (doneBy ? `Done by ${doneBy.display_name} · +${item.chore.points}` : `Done · +${item.chore.points}`) : `${item.chore.points} points`}
          {!done && item.chore.notes ? ` · ${item.chore.notes}` : ""}
        </span>
      </div>
      {children}
    </li>
  );
}

async function Chores({ searchParams }: Pick<PageProps<"/chores">, "searchParams">) {
  const ctx = await requireFamily();
  const isParent = ctx.active.role === "parent";
  const kids = ctx.members.filter((m) => m.role === "child");
  const today = todayIn(ctx.family.timezone);
  const { day } = await searchParams;
  // Parents can look back to override; kids always see today
  const date = isParent && typeof day === "string" && day <= today && day >= addDays(today, -OVERRIDE_DAYS) ? day : today;

  const supabase = await createClient();
  const [{ data: chores }, { data: assignments }, { data: completions }] = await Promise.all([
    supabase.from("chores").select("id, title, notes, points, kind, pool_days").eq("family_id", ctx.family.id).is("archived_at", null).order("title"),
    supabase.from("chore_assignments").select("chore_id, member_id, days").eq("family_id", ctx.family.id),
    supabase.from("chore_completions").select("id, chore_id, member_id, due_date").eq("family_id", ctx.family.id).eq("due_date", date),
  ]);
  const data = { chores: chores ?? [], assignments: assignments ?? [], completions: completions ?? [] };
  const due = choresDueOn(date, data);
  const byId = new Map(ctx.members.map((m) => [m.id, m]));
  const pool = due.filter((d) => d.memberId === null);

  if (!isParent) {
    const me = ctx.active;
    const mine = due.filter((d) => d.memberId === me.id);
    const left = mine.filter((d) => !d.completion).length;
    return (
      <>
        <FamilyChrome ctx={ctx} />
        <PageHeader
          title={`${me.display_name}'s chores`}
          subtitle={mine.length === 0 ? "No chores for you today." : left === 0 ? "All done today. Great job! 🎉" : `${left} left today`}
        />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="flex flex-col gap-3">
            <h2 className="font-display text-2xl">Today</h2>
            {mine.length === 0 ? (
              <Card className="text-muted">Nothing assigned today. Check the extra chores to earn points!</Card>
            ) : (
              <ul className="flex flex-col gap-2">
                {mine.map((item) => (
                  <ChoreRow key={item.chore.id} item={item}>
                    <DoneButton item={item} date={date} memberId={me.id} kid />
                  </ChoreRow>
                ))}
              </ul>
            )}
          </section>
          <section className="flex flex-col gap-3">
            <h2 className="font-display text-2xl">Extra chores</h2>
            <p className="text-sm text-muted">Anyone can do these. First one to finish gets the points!</p>
            {pool.length === 0 ? (
              <Card className="text-muted">No extra chores today.</Card>
            ) : (
              <ul className="flex flex-col gap-2">
                {pool.map((item) => {
                  const doer = item.completion ? byId.get(item.completion.member_id) : undefined;
                  return (
                    <ChoreRow key={item.chore.id} item={item} doneBy={doer}>
                      {(!item.completion || item.completion.member_id === me.id) && (
                        <DoneButton item={item} date={date} memberId={me.id} kid />
                      )}
                    </ChoreRow>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </>
    );
  }

  // Parent: the day's board, with overrides, and every chore's schedule
  const days = Array.from({ length: OVERRIDE_DAYS + 1 }, (_, i) => addDays(today, -i));
  const dayLabel = (d: string) => (d === today ? "Today" : d === addDays(today, -1) ? "Yesterday" : formatDay(d));
  const doneCount = due.filter((d) => d.completion).length;

  return (
    <>
      <FamilyChrome ctx={ctx} />
      <PageHeader
        title="Chores"
        subtitle={due.length > 0 ? `${doneCount} of ${due.length} done ${date === today ? "today" : `on ${formatDay(date)}`}` : "Chores earn kids points when they're marked done."}
        actions={
          <Link href="/chores/new" className={buttonClass("primary")}>
            <Icon name="plus" className="size-5" />
            Add a chore
          </Link>
        }
      />

      {kids.length === 0 ? (
        <Card className="py-10 text-center text-muted">Add your kids in Family settings first.</Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_24rem]">
          <div className="flex flex-col gap-5">
            <nav className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 lg:mx-0 lg:flex-wrap lg:px-0" aria-label="Pick a day">
              {days.map((d) => (
                <Link key={d} href={d === today ? "/chores" : `/chores?day=${d}`} className={chipClass(d === date)}>
                  {dayLabel(d)}
                </Link>
              ))}
            </nav>

            {kids.map((kid) => {
              const theirs = due.filter((d) => d.memberId === kid.id);
              if (theirs.length === 0) return null;
              return (
                <section key={kid.id} className="flex flex-col gap-2">
                  <h2 className="flex items-center gap-2 font-display text-xl">
                    <Avatar member={kid} className="size-8" label={false} />
                    {kid.display_name}
                    <span className="text-base text-muted">
                      {theirs.filter((d) => d.completion).length}/{theirs.length}
                    </span>
                  </h2>
                  <ul className="flex flex-col gap-2">
                    {theirs.map((item) => (
                      <ChoreRow key={item.chore.id} item={item}>
                        <DoneButton item={item} date={date} memberId={kid.id} />
                      </ChoreRow>
                    ))}
                  </ul>
                </section>
              );
            })}

            {pool.length > 0 && (
              <section className="flex flex-col gap-2">
                <h2 className="font-display text-xl">Extra chores</h2>
                <ul className="flex flex-col gap-2">
                  {pool.map((item) => {
                    const doer = item.completion ? byId.get(item.completion.member_id) : undefined;
                    return (
                      <ChoreRow key={item.chore.id} item={item} doneBy={doer}>
                        {item.completion ? (
                          <DoneButton item={item} date={date} memberId={item.completion.member_id} />
                        ) : (
                          // Credit whichever kid did it
                          <form action={setChoreDone} className="flex items-center gap-2">
                            <input type="hidden" name="choreId" value={item.chore.id} />
                            <input type="hidden" name="date" value={date} />
                            <input type="hidden" name="done" value="1" />
                            <select name="memberId" aria-label={`Who did ${item.chore.title}`} className="rounded-full bg-field px-3 py-2 text-sm font-semibold">
                              {kids.map((k) => (
                                <option key={k.id} value={k.id}>
                                  {k.display_name}
                                </option>
                              ))}
                            </select>
                            <SubmitButton pendingText="…" className="!px-4 !py-2 text-sm">
                              Mark done
                            </SubmitButton>
                          </form>
                        )}
                      </ChoreRow>
                    );
                  })}
                </ul>
              </section>
            )}

            {due.length === 0 && <Card className="py-8 text-center text-muted">No chores scheduled {date === today ? "today" : "that day"}.</Card>}
          </div>

          <aside className="flex flex-col gap-3">
            <h2 className="font-display text-2xl">All chores</h2>
            {data.chores.length === 0 ? (
              <Card className="text-sm text-muted">No chores yet. Add one, give it points, and pick who does it when.</Card>
            ) : (
              <ul className="flex flex-col gap-2">
                {data.chores.map((chore) => {
                  const schedule = data.assignments.filter((a) => a.chore_id === chore.id);
                  return (
                    <li key={chore.id}>
                      <Link href={`/chores/${chore.id}/edit`} className="flex flex-col gap-1 rounded-[1.5rem] bg-white p-4 hover:ring-2 hover:ring-table/30">
                        <span className="flex justify-between gap-2">
                          <span className="font-semibold">{chore.title}</span>
                          <span className="text-sm font-semibold">{chore.points} pts</span>
                        </span>
                        {chore.kind === "pool" ? (
                          <span className="text-sm text-muted">Any kid · {daysLabel(chore.pool_days)}</span>
                        ) : (
                          schedule.map((a) => (
                            <span key={a.member_id} className="text-sm text-muted">
                              {byId.get(a.member_id)?.display_name ?? "A kid"}: {daysLabel(a.days)}
                            </span>
                          ))
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
