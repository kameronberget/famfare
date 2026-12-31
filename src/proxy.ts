import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Skip static assets, image optimization, PWA files and images
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|offline.html|favicon.svg|brand/|.*\.(?:png|jpg|jpeg|gif|webp|svg)$).*)",
  ],
};
