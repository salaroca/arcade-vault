import { Suspense } from "react";
import GameDetail from "./GameDetail";
import Leaderboard from "../../components/Leaderboard";
import { getGameStats } from "../../../lib/supabase/scores-server";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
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
