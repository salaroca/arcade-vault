import { Suspense } from "react";
import { GAMES } from "../data/games";
import { getLeaderboard } from "../../lib/supabase/scores-server";
import SalonClient from "./SalonClient";

async function SalonData() {
  const entries = await Promise.all(
    GAMES.map((g) => getLeaderboard(g.id, 10).then((scores) => [g.id, scores] as const))
  );
  const scoresByGame = Object.fromEntries(entries);
  return <SalonClient scoresByGame={scoresByGame} />;
}

export default function SalonPage() {
  return (
    <Suspense fallback={null}>
      <SalonData />
    </Suspense>
  );
}
