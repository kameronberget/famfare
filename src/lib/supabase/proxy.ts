import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "./database.types";
import { safeNextPath } from "@/lib/paths";

// Pages anyone can open without signing in
const PUBLIC_PATHS = ["/login", "/signup", "/auth", "/invite", "/kid-login"];
// Pages a signed-in user has no reason to see
const SIGNED_OUT_ONLY = ["/login", "/signup"];

function matches(pathname: string, prefixes: string[]) {
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

// Refreshes the auth session cookie on each request so Server Components
// see a valid session, and sends signed-out visitors to the login page.
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
        },
      },
    },
  );

  // Do not run code between createServerClient and getClaims(): it validates
  // the token and triggers the refresh that writes cookies above.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);
  const { pathname, search } = request.nextUrl;

  // APIs answer 401 rather than redirecting, so callers (like the service
  // worker's offline queue) can tell "signed out" from success
  // Scheduled jobs authenticate with CRON_SECRET in the route itself, and the
  // family calendar feed with the secret token in its URL
  if (pathname.startsWith("/api/cron/") || pathname.startsWith("/api/calendar-feed/")) return response;
  if (!signedIn && pathname.startsWith("/api/")) {
    // Copy only cookies: NextResponse.next() carries internal headers that would
    // tell Next.js to continue to the route anyway
    const unauthorized = NextResponse.json({ error: "Not signed in" }, { status: 401 });
    response.cookies.getAll().forEach((cookie) => unauthorized.cookies.set(cookie));
    return unauthorized;
  }
  if (!signedIn && !matches(pathname, PUBLIC_PATHS)) {
    const next = `${pathname}${search}`;
    const target = next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`;
    return redirectWithCookies(request, response, target);
  }
  if (signedIn && matches(pathname, SIGNED_OUT_ONLY)) {
    return redirectWithCookies(request, response, safeNextPath(request.nextUrl.searchParams.get("next")));
  }

  return response;
}

// Redirect while keeping any refreshed session cookies.
function redirectWithCookies(request: NextRequest, response: NextResponse, target: string) {
  const redirect = NextResponse.redirect(new URL(target, request.url));
  response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}
