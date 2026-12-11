import { createClient as createBrowserClient } from "./client";

export type Score = {
  id: string;
  game: string;
  player_name: string;
  score: number;
  created_at: string;
  user_id: string | null;
};

export async function saveScore(
  game: string,
  score: number,
  playerName: string,
  userId?: string | null
): Promise<void> {
  const supabase = createBrowserClient();
  const { error } = await supabase
    .from("scores")
    .insert({ game, score, player_name: playerName, user_id: userId ?? null });
  if (error) console.error("[scores] saveScore error:", error.message);
}
