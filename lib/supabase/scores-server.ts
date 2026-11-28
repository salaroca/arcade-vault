import { createClient as createServerClient } from "./server";
import type { Score } from "./scores";

export type { Score };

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
