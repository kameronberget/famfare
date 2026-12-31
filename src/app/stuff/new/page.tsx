import type { Metadata } from "next";
import { AppPage, FamilyChrome, PageHeader } from "@/components/app-shell";
import { requireParentMode } from "@/lib/dal";
import { ItemForm } from "../item-form";

export const metadata: Metadata = { title: "Add to Our Stuff · Famfare" };

export default function NewStuffPage({ searchParams }: PageProps<"/stuff/new">) {
  return (
    <AppPage>
      <NewStuff searchParams={searchParams} />
    </AppPage>
  );
}

async function NewStuff({ searchParams }: Pick<PageProps<"/stuff/new">, "searchParams">) {
  const ctx = await requireParentMode();
  const { start, upc } = await searchParams;
  return (
    <>
      <FamilyChrome ctx={ctx} />
      <PageHeader back={{ href: "/stuff", label: "Our Stuff" }} title="Add an item" subtitle="Scan the barcode and we'll fill in what we can." />
      <ItemForm
        startWith={start === "scan" ? "scan" : start === "photo" ? "photo" : undefined}
        initialUpc={typeof upc === "string" ? upc.replace(/\D/g, "") : undefined}
        values={{
          upc: "",
          name: "",
          brand: "",
          size: "",
          specs_note: "",
          category: "",
          where_to_buy: "",
          reorder_cadence_days: "",
          photoUrl: null,
        }}
      />
    </>
  );
}
