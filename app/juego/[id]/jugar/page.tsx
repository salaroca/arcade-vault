import { Suspense } from "react";
import GamePlayer from "./GamePlayer";

type PageProps = { params: Promise<{ id: string }> };

export default function Page({ params }: PageProps) {
  return (
    <Suspense fallback={<div className="lb-empty">CARGANDO…</div>}>
      <GamePlayerContent params={params} />
    </Suspense>
  );
}

async function GamePlayerContent({ params }: PageProps) {
  const { id } = await params;
  return <GamePlayer id={id} />;
}
