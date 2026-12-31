import type { ProductKind } from "@/lib/stuff";

// Flat product illustrations for "Our Stuff", drawn to match the mockup's
// shampoo bottle, oil jug, furnace filter and hair-gel tube.
export function ProductArt({ kind, className = "size-24" }: { kind: ProductKind; className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={`shrink-0 ${className}`} aria-hidden>
      {kind === "bottle" && (
        <>
          <rect x="48" y="12" width="24" height="14" rx="4" fill="#12352B" />
          <rect x="36" y="24" width="48" height="84" rx="16" fill="#5B8DEF" />
          <rect x="36" y="48" width="48" height="32" fill="#FFFFFF" />
          <path d="M46 66c4-6 8-6 12 0s8 6 12 0 6-4 6-4" fill="none" stroke="#5B8DEF" strokeWidth="4" strokeLinecap="round" />
        </>
      )}
      {kind === "jug" && (
        <>
          <rect x="44" y="10" width="20" height="12" rx="3" fill="#12352B" />
          <path d="M34 34l16-14h22l14 14v66a8 8 0 0 1-8 8H42a8 8 0 0 1-8-8z" fill="#E94F2E" />
          <path d="M72 30l14 14v22H72z" fill="#FFD45C" />
          <rect x="44" y="58" width="24" height="24" rx="6" fill="#FFFFFF" />
          <path d="M56 62c-5 7-7 10-7 13a7 7 0 0 0 14 0c0-3-2-6-7-13z" fill="#12352B" />
        </>
      )}
      {kind === "filter" && (
        <>
          <rect x="14" y="24" width="92" height="72" rx="6" fill="#0E5A43" />
          <rect x="24" y="34" width="72" height="52" fill="#FFFFFF" />
          {[30, 41, 52, 63, 74, 85].map((x) => (
            <rect key={x} x={x} y="34" width="5" height="52" fill="#A9CFC0" />
          ))}
        </>
      )}
      {kind === "tube" && (
        <>
          <path d="M34 14h52l-8 74H42z" fill="#7C5BD6" />
          <rect x="44" y="88" width="32" height="18" rx="5" fill="#12352B" />
          <circle cx="60" cy="46" r="15" fill="#FFFFFF" />
          <path d="M52 50c2-8 10-10 15-6" fill="none" stroke="#7C5BD6" strokeWidth="4" strokeLinecap="round" />
        </>
      )}
      {kind === "can" && (
        <>
          <rect x="38" y="12" width="44" height="12" rx="4" fill="#12352B" />
          <rect x="34" y="22" width="52" height="86" rx="10" fill="#50B7F4" />
          <rect x="34" y="50" width="52" height="28" fill="#FFFFFF" />
          <circle cx="60" cy="64" r="8" fill="#FF8FAE" />
        </>
      )}
      {kind === "box" && (
        <>
          <path d="M20 42l40-18 40 18v46l-40 18-40-18z" fill="#FF8FAE" />
          <path d="M20 42l40 18 40-18" fill="none" stroke="#12352B" strokeWidth="4" strokeLinejoin="round" />
          <path d="M60 60v46" stroke="#12352B" strokeWidth="4" />
          <path d="M40 33l40 18" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}
