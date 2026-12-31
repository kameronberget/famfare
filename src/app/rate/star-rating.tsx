"use client";

import { useOptimistic, useTransition } from "react";
import { rateMeal } from "./actions";

const LABELS = ["", "Didn't like it", "It was OK", "Pretty good", "Really good", "Loved it!"];

// Five big tappable stars; saves on tap
export function StarRating({ entryId, recipeId, stars, title }: { entryId: string; recipeId: string; stars: number | null; title: string }) {
  const [shown, setShown] = useOptimistic(stars);
  const [, startTransition] = useTransition();

  const rate = (value: number) => {
    startTransition(async () => {
      setShown(value);
      const formData = new FormData();
      formData.set("entryId", entryId);
      formData.set("recipeId", recipeId);
      formData.set("stars", String(value));
      await rateMeal(formData);
    });
  };

  return (
    <div className="flex flex-col items-start gap-1">
      <div role="radiogroup" aria-label={`Rate ${title}`} className="flex gap-1">
        {[1, 2, 3, 4, 5].map((value) => {
          const on = shown !== null && value <= shown;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={shown === value}
              aria-label={`${value} star${value === 1 ? "" : "s"}: ${LABELS[value]}`}
              onClick={() => rate(value)}
              className="rounded-full p-1 transition active:scale-90"
            >
              <svg viewBox="0 0 24 24" className={`size-9 lg:size-8 ${on ? "text-sun" : "text-ink/15"}`} aria-hidden>
                <path
                  fill="currentColor"
                  stroke={on ? "#c98a00" : "none"}
                  strokeWidth="1"
                  d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"
                />
              </svg>
            </button>
          );
        })}
      </div>
      <span className="h-5 text-sm font-semibold text-ink/70">{shown ? LABELS[shown] : ""}</span>
    </div>
  );
}
