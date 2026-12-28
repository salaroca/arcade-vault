import { Suspense } from "react";
import GameDetail from "./GameDetail";
import Leaderboard from "../../components/Leaderboard";
import { getGameStats } from "../../../lib/supabase/scores-server";

type PageProps = { params: Promise<{ id: string }> };

export default function Page({ params }: PageProps) {
  return (
    <Suspense fallback={<div className="lb-empty">CARGANDO…</div>}>
      <GameDetailContent params={params} />
    </Suspense>
  );
}

async function GameDetailContent({ params }: PageProps) {
  const { id } = await params;
  const stats = await getGameStats(id);
  return (
    <GameDetail
      id={id}
      liveStats={stats.plays > 0 ? stats : undefined}
      leaderboard={
        <Suspense fallback={<div className="lb-empty">CARGANDO…</div>}>
          <Leaderboard game={id} />
        </Suspense>
      }
    />
  );
}
