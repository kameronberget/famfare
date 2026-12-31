"use client";

import { useOffline } from "next/offline";

export function OfflineBanner() {
  const offline = useOffline();
  if (!offline) return null;
  return (
    <p
      role="status"
      className="sticky top-0 z-40 -mx-5 -mt-4 bg-ink px-5 py-2.5 text-center text-sm font-semibold text-white lg:-mx-10 lg:-mt-12"
    >
      You&apos;re offline. Check-offs are saved and will sync when you&apos;re back online.
    </p>
  );
}
