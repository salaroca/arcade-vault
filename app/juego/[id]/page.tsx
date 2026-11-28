import GameDetail from "./GameDetail";
import Leaderboard from "../../components/Leaderboard";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <GameDetail id={id} leaderboard={<Leaderboard game={id} />} />;
}
