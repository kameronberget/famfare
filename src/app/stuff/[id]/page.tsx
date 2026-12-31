import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppPage, FamilyChrome, PageHeader } from "@/components/app-shell";
import { requireFamily } from "@/lib/dal";
import { getHouseholdItem } from "@/lib/data/stuff";
import { ItemDetails } from "../item-details";

export const metadata: Metadata = { title: "Our Stuff · Famfare" };

export default function StuffItemPage({ params }: PageProps<"/stuff/[id]">) {
  return (
    <AppPage width="narrow">
      <StuffItem params={params} />
    </AppPage>
  );
}

async function StuffItem({ params }: Pick<PageProps<"/stuff/[id]">, "params">) {
  const ctx = await requireFamily();
  const { id } = await params;
  const item = await getHouseholdItem(ctx.family.id, id);
  if (!item) notFound();
  return (
    <>
      <FamilyChrome ctx={ctx} />
      <PageHeader back={{ href: "/stuff", label: "Our Stuff" }} title="Our Stuff" />
      <div className="rounded-[1.75rem] bg-white p-5">
        <ItemDetails
          item={item}
          isParent={ctx.active.role === "parent"}
          now={new Date()}
          neededBy={ctx.members.find((m) => m.id === item.needed_by_member_id)?.display_name}
          showPicture
        />
      </div>
    </>
  );
}
