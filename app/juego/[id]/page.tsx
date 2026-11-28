import { Suspense } from "react";
import GameDetail from "./GameDetail";
import Leaderboard from "../../components/Leaderboard";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <GameDetail
      id={id}
      leaderboard={
        <Suspense fallback={<div className="lb-empty">CARGANDO…</div>}>
          <Leaderboard game={id} />
        </Suspense>
      }
    />
  );
}
