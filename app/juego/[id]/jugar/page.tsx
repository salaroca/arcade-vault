import GamePlayer from "./GamePlayer";
import Leaderboard from "../../../components/Leaderboard";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <GamePlayer id={id} leaderboard={<Leaderboard game={id} />} />;
}
