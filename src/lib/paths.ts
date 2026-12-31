// Only allow same-site relative paths for post-login redirects.
export function safeNextPath(value: unknown, fallback = "/"): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) {
    return fallback;
  }
  return value;
}

// Where an email link should land after confirming: ?next=, or the `next` inside
// ?redirect_to= (the sign-up's own redirect, which the email templates pass
// through so an invite link survives email confirmation)
export function nextFromConfirmLink(params: URLSearchParams, fallback = "/"): string {
  const direct = params.get("next");
  if (direct) return safeNextPath(direct, fallback);
  try {
    const redirectTo = params.get("redirect_to");
    return safeNextPath(redirectTo ? new URL(redirectTo).searchParams.get("next") : null, fallback);
  } catch {
    return fallback;
  }
}
