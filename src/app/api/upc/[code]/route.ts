import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { normalizeBarcode } from "@/lib/stuff";
import { lookupBarcode } from "@/lib/upc-lookup";

// Barcode lookup for "Our Stuff". Signed-in family members only (the proxy
// already rejects signed-out calls; checked again here).
export async function GET(_request: NextRequest, { params }: RouteContext<"/api/upc/[code]">) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { code } = await params;
  const upc = normalizeBarcode(code);
  if (!upc) return NextResponse.json({ error: "That doesn't look like a product barcode." }, { status: 400 });

  if (!process.env.SUPABASE_SECRET_KEY) {
    return NextResponse.json({ upc, found: false });
  }
  return NextResponse.json({ upc, ...(await lookupBarcode(upc)) });
}
