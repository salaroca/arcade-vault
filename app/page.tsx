import Leaderboard from "./components/Leaderboard";
import HomeClient from "./components/HomeClient";

export default function Home() {
  return <HomeClient leaderboard={<Leaderboard />} />;
}
