import { createClient as createServerClient } from "./server";
import type { Score } from "./scores";

export type { Score };

export async function getGameStats(game: string): Promise<{ plays: number; best: number }> {
  const supabase = await createServerClient();
  const { data, error } = await supabase.from("scores").select("score").eq("game", game);
  if (error || !data || data.length === 0) return { plays: 0, best: 0 };
  return {
    plays: data.length,
    best: Math.max(...data.map((r) => r.score)),
  };
}

export async function getLeaderboard(game?: string, limit = 10): Promise<Score[]> {
  const supabase = await createServerClient();
  let query = supabase
    .from("scores")
    .select("id, game, player_name, score, created_at")
    .order("score", { ascending: false })
    .limit(limit);
  if (game) query = query.eq("game", game);
  const { data, error } = await query;
  if (error) {
    console.error("[scores] getLeaderboard error:", error.message);
    return [];
  }
  return (data as Score[]) ?? [];
}
