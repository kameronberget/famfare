import Link from "next/link";
import { Card } from "@/components/ui";
import { isFamilyFavorite, type RecipeScore } from "@/lib/meal-scores";
import { formatDay } from "@/lib/weeks";

// Small "★ 4.6" on meal cards, with a heart for family favorites
export function ScoreBadge({ score }: { score: RecipeScore | undefined }) {
  if (!score || score.rating.average === null) {
    return isFamilyFavorite(score) ? <span className="rounded-full bg-white/80 px-2 py-0.5 text-xs font-semibold">♥ Favorite</span> : null;
  }
  return (
    <span className="rounded-full bg-white/80 px-2 py-0.5 text-xs font-semibold" title={`${score.rating.count} rating${score.rating.count === 1 ? "" : "s"}`}>
      ★ {score.rating.average.toFixed(1)}
      {isFamilyFavorite(score) && " · ♥"}
    </span>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-col rounded-2xl bg-canvas px-4 py-3">
      <span className="text-xs font-semibold text-muted">{label}</span>
      <span className="font-display text-2xl leading-tight">{value}</span>
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </div>
  );
}

// The meal page's breakdown: stars, kids vs. parents, how often it gets voted for
export function FamilyScoreCard({ score }: { score: RecipeScore | undefined }) {
  if (!score || score.confidence === "new") {
    return (
      <Card className="flex flex-col gap-2">
        <h2 className="font-display text-2xl">Family score</h2>
        <p className="text-sm text-muted">
          No ratings or votes yet. After it&apos;s on a weekly plan, everyone can{" "}
          <Link href="/rate" className="font-bold text-table underline">
            rate it
          </Link>
          .
        </p>
      </Card>
    );
  }
  const { rating, votes } = score;
  const yesShare = votes.chances > 0 ? Math.round((100 * votes.yes) / votes.chances) : null;

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-3">
        <h2 className="font-display text-2xl">Family score</h2>
        {score.score !== null && (
          <span className="rounded-full bg-sun px-3 py-1 font-display text-xl" title="Blends star ratings and votes, favoring recent weeks">
            {score.score}
            <span className="text-sm">/100</span>
          </span>
        )}
      </div>
      {isFamilyFavorite(score) && <p className="font-semibold">♥ A family favorite</p>}
      <div className="grid grid-cols-2 gap-2">
        <Stat
          label="Stars"
          value={rating.average !== null ? `★ ${rating.average.toFixed(1)}` : "—"}
          hint={rating.count > 0 ? `${rating.count} rating${rating.count === 1 ? "" : "s"}` : "Not rated yet"}
        />
        <Stat
          label="Voted yes"
          value={yesShare !== null ? `${yesShare}%` : "—"}
          hint={votes.ballots > 0 ? `On ${votes.ballots} ballot${votes.ballots === 1 ? "" : "s"}` : "Not on a ballot yet"}
        />
        {rating.kidsAverage !== null && <Stat label="Kids" value={`★ ${rating.kidsAverage.toFixed(1)}`} />}
        {rating.parentsAverage !== null && <Stat label="Parents" value={`★ ${rating.parentsAverage.toFixed(1)}`} />}
      </div>
      {score.timesServed > 0 && (
        <p className="text-sm text-muted">
          Served {score.timesServed === 1 ? "once" : `${score.timesServed} times`}
          {score.lastServed && `, last on ${formatDay(score.lastServed)}`}.
          {score.confidence === "early" && " The score firms up as more people rate and vote."}
        </p>
      )}
    </Card>
  );
}
