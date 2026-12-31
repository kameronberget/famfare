import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Tick a shopping list item on or off. A plain endpoint (not a Server Action)
// so the service worker can queue it offline and replay it later.
export async function POST(request: NextRequest, { params }: RouteContext<"/api/list-items/[id]/check">) {
  const { id } = await params;
  const body = (await request.json().catch(() => null)) as { checked?: unknown } | null;
  if (typeof body?.checked !== "boolean") {
    return NextResponse.json({ error: "Expected { checked: boolean }" }, { status: 400 });
  }

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  // RLS-backed RPC: any member of the item's family may tick it
  const { error } = await supabase.rpc("set_list_item_checked", { p_item_id: id, p_checked: body.checked });
  if (error) {
    return NextResponse.json({ error: "Item not found" }, { status: error.code === "42501" ? 404 : 500 });
  }
  return NextResponse.json({ ok: true });
}
