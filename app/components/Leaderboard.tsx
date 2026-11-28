import { createClient } from "../../lib/supabase/server";
import { getLeaderboard } from "../../lib/supabase/scores";

interface LeaderboardProps {
  game?: string;
}

export default async function Leaderboard({ game }: LeaderboardProps) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <div className="lb-wrap">
        <div className="lb-head">{game ? `TOP 10 — ${game.toUpperCase()}` : "RANKING GLOBAL"}</div>
        <div className="lb-locked">
          <span className="pixel" style={{ fontSize: 10, letterSpacing: "0.14em" }}>
            🔒 INICIA SESIÓN PARA VER EL RANKING
          </span>
        </div>
      </div>
    );
  }

  const scores = await getLeaderboard(game);

  return (
    <div className="lb-wrap">
      <div className="lb-head">{game ? `TOP 10 — ${game.toUpperCase()}` : "RANKING GLOBAL"}</div>
      {scores.length === 0 ? (
        <div className="lb-empty">SIN PUNTUACIONES AÚN</div>
      ) : (
        <div className="lb-table">
          <div className="lb-th">
            <div>#</div>
            <div>JUGADOR</div>
            <div>PUNTOS</div>
            {!game && <div>JUEGO</div>}
            <div>FECHA</div>
          </div>
          {scores.map((s, i) => (
            <div
              key={s.id}
              className={`lb-tr${i === 0 ? " top1" : i === 1 ? " top2" : i === 2 ? " top3" : ""}`}
            >
              <div className="lb-rk">#{String(i + 1).padStart(2, "0")}</div>
              <div className="lb-pl">{s.player_name}</div>
              <div className="lb-sc">{s.score.toLocaleString("es-ES")}</div>
              {!game && <div className="lb-gm">{s.game}</div>}
              <div className="lb-dt">
                {new Date(s.created_at).toLocaleDateString("es-ES", {
                  day: "2-digit",
                  month: "2-digit",
                  year: "2-digit",
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
