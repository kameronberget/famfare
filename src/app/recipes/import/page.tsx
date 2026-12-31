import Link from "next/link";
import type { Metadata } from "next";
import { AppPage, FamilyChrome, PageHeader } from "@/components/app-shell";
import { Dish } from "@/components/art";
import { requireParentMode } from "@/lib/dal";
import { aiImportAllowance } from "@/lib/data/ai-imports";
import { isClaudeConfigured } from "@/lib/recipe-import/claude";
import { ImportForm } from "./import-form";

export const metadata: Metadata = { title: "Import a recipe · Famfare" };

export default function ImportRecipePage({ searchParams }: PageProps<"/recipes/import">) {
  return (
    <AppPage>
      <ImportRecipe searchParams={searchParams} />
    </AppPage>
  );
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

async function ImportRecipe({ searchParams }: Pick<PageProps<"/recipes/import">, "searchParams">) {
  const ctx = await requireParentMode();
  const params = await searchParams;

  // Shared from another app (Web Share Target): apps put the link in `url` or
  // somewhere inside `text`
  const sharedText = first(params.text);
  const initialUrl = first(params.url) || sharedText.match(/https?:\/\/\S+/)?.[0] || "";
  const initialText = initialUrl ? "" : [first(params.title), sharedText].filter(Boolean).join("\n");

  const { used, limit } = await aiImportAllowance(ctx.family.id);

  return (
    <>
      <FamilyChrome ctx={ctx} />
      <PageHeader back={{ href: "/recipes", label: "Our meals" }} title="Add a meal" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.15fr_1fr] lg:gap-6">
        <section className="rounded-[2rem] bg-sky-soft p-5 lg:p-8">
          <ImportForm
            initialUrl={initialUrl}
            initialText={initialText}
            smartImportsLeft={limit === null ? null : Math.max(0, limit - used)}
            smartImportsEnabled={isClaudeConfigured()}
          />
        </section>
        <section className="flex flex-col gap-5 rounded-[2rem] bg-white p-6 lg:p-8">
          <div className="flex items-center gap-4">
            <Dish kind="spaghetti" className="size-20" />
            <h2 className="font-display text-2xl leading-tight lg:text-3xl">From Grandma&apos;s card to this week&apos;s ballot</h2>
          </div>
          <ol className="flex flex-col gap-4">
            {[
              ["Share it", "Paste a link, snap a recipe card, or paste the text from a message."],
              ["We read it", "Ingredients, amounts and steps come out tidy, ready for the shopping list."],
              ["You check it", "Fix anything that looks off, pick which meals it suits, and save."],
            ].map(([title, body], i) => (
              <li key={title} className="flex gap-4">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sun font-display text-lg">{i + 1}</span>
                <span>
                  <span className="block font-bold">{title}</span>
                  <span className="text-muted">{body}</span>
                </span>
              </li>
            ))}
          </ol>
          <Link href="/recipes/new" className="mt-auto font-bold text-table">
            Rather type it in? Add a meal by hand →
          </Link>
        </section>
      </div>
    </>
  );
}
