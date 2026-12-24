"use server";

import { createClient } from "./server";

// Deriva el nombre de jugador igual que UserContext: username del metadata o
// parte local del email, en MAYÚSCULAS y máx 10 caracteres.
function derivePlayerName(username: string | undefined, email: string | undefined): string {
  const raw = username || email?.split("@")[0] || "PLAYER1";
  return raw.toUpperCase().slice(0, 10);
}

// Guarda una puntuación ligándola SIEMPRE a la sesión del servidor.
// El cliente nunca aporta user_id ni player_name.
export async function saveScoreAction(game: string, score: number): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false };

  const playerName = derivePlayerName(
    user.user_metadata?.username as string | undefined,
    user.email
  );

  const { error } = await supabase
    .from("scores")
    .insert({ game, score, player_name: playerName, user_id: user.id });

  if (error) {
    console.error("[scores] saveScoreAction error:", error.message);
    return { ok: false };
  }
  return { ok: true };
}
