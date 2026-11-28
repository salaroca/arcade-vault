import { Suspense } from "react";
import Leaderboard from "./components/Leaderboard";
import HomeClient from "./components/HomeClient";

export default function Home() {
  return (
    <HomeClient
      leaderboard={
        <Suspense fallback={<div className="lb-empty">CARGANDO RANKING…</div>}>
          <Leaderboard />
        </Suspense>
      }
    />
  );
}
