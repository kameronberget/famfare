import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { nextFromConfirmLink } from "@/lib/paths";

// Landing spot for email links: sign-up confirmation, invites, password resets.
// The email templates link here with ?token_hash=&type= (works on any device);
// ?code= covers the default links.
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const next = nextFromConfirmLink(searchParams);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  const supabase = await createClient();
  let failed = true;
  if (code) {
    failed = Boolean((await supabase.auth.exchangeCodeForSession(code)).error);
  } else if (tokenHash && type) {
    failed = Boolean((await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error);
  }

  return NextResponse.redirect(new URL(failed ? "/login?error=confirm" : next, request.url));
}
