import type { ReactNode } from "react";
import { Avatar } from "@/components/art";

type Seat = { member: { id: string; avatar_url: string | null; display_name: string }; caption?: string; active?: boolean };

function SeatView({ seat, dark }: { seat: Seat; dark: boolean }) {
  return (
    <>
      <Avatar
        member={seat.member}
        className={`size-12 lg:size-[4.5rem] ${seat.active ? "ring-4 ring-sun" : "ring-4 ring-white/80"}`}
      />
      <span className={`mt-1 max-w-24 truncate text-sm font-bold leading-tight ${dark ? "text-white" : "text-ink"}`}>
        {seat.member.display_name}
      </span>
      {seat.caption && (
        <span className={`text-xs leading-tight lg:text-sm ${dark ? "text-sun" : "text-ink/70"}`}>{seat.caption}</span>
      )}
    </>
  );
}

// The family table: a dish on a gingham cloth. On wide screens family members
// sit around it (left side top and bottom, then right side); on phones they
// line up underneath so nothing overlaps.
export function Plate({
  dish,
  seats = [],
  className = "size-72 lg:size-[22rem]",
  dark = false,
}: {
  dish: ReactNode;
  seats?: Seat[];
  className?: string;
  // Captions on a dark (green) background
  dark?: boolean;
}) {
  const positions = [
    "right-full top-[4%] mr-5",
    "left-full top-[4%] ml-5",
    "right-full bottom-[4%] mr-5",
    "left-full bottom-[4%] ml-5",
    "right-full top-1/2 -translate-y-1/2 mr-5",
    "left-full top-1/2 -translate-y-1/2 ml-5",
  ];
  return (
    <div className="flex flex-col items-center gap-5">
      <div className={`relative shrink-0 ${className}`}>
        <div className="gingham absolute inset-0 rounded-full" />
        <div className="absolute inset-[16%] flex items-center justify-center rounded-full bg-white">
          <div className="size-[88%]">{dish}</div>
        </div>
        {seats.slice(0, positions.length).map((seat, i) => (
          <div key={seat.member.id} className={`absolute hidden flex-col items-center text-center lg:flex ${positions[i]}`}>
            <SeatView seat={seat} dark={dark} />
          </div>
        ))}
      </div>
      {seats.length > 0 && (
        <ul className="flex flex-wrap justify-center gap-x-4 gap-y-3 lg:hidden">
          {seats.map((seat) => (
            <li key={seat.member.id} className="flex flex-col items-center text-center">
              <SeatView seat={seat} dark={dark} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
