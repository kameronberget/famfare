import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppPage, FamilyChrome, PageHeader } from "@/components/app-shell";
import { requireParentMode } from "@/lib/dal";
import { getHouseholdItem } from "@/lib/data/stuff";
import { ItemForm } from "../../item-form";

export const metadata: Metadata = { title: "Edit · Our Stuff · Famfare" };

export default function EditStuffPage({ params }: PageProps<"/stuff/[id]/edit">) {
  return (
    <AppPage>
      <EditStuff params={params} />
    </AppPage>
  );
}

async function EditStuff({ params }: Pick<PageProps<"/stuff/[id]/edit">, "params">) {
  const ctx = await requireParentMode();
  const { id } = await params;
  const item = await getHouseholdItem(ctx.family.id, id);
  if (!item) notFound();
  return (
    <>
      <FamilyChrome ctx={ctx} />
      <PageHeader back={{ href: `/stuff?item=${item.id}`, label: "Our Stuff" }} title={`Edit ${item.name}`} />
      <ItemForm
        values={{
          id: item.id,
          upc: item.upc ?? "",
          name: item.name,
          brand: item.brand ?? "",
          size: item.size ?? "",
          specs_note: item.specs_note ?? "",
          category: item.category ?? "",
          where_to_buy: item.where_to_buy ?? "",
          reorder_cadence_days: item.reorder_cadence_days ? String(item.reorder_cadence_days) : "",
          photoUrl: item.photoUrl,
        }}
      />
    </>
  );
}
