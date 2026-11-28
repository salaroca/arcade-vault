import { createClient as createBrowserClient } from "./client";
import { createClient as createServerClient } from "./server";

export type Score = {
  id: string;
  game: string;
  player_name: string;
  score: number;
  created_at: string;
};

export async function saveScore(game: string, score: number, playerName: string): Promise<void> {
  const supabase = createBrowserClient();
  const { error } = await supabase.from("scores").insert({ game, score, player_name: playerName });
  if (error) console.error("[scores] saveScore error:", error.message);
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
