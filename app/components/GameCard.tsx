"use client";

import { useRef } from "react";
import { useRouter } from "next/navigation";
import type { Game } from "../data/games";

export default function GameCard({ game }: { game: Game }) {
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);

  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `translateY(-6px) rotateX(${-py * 6}deg) rotateY(${px * 8}deg)`;
  };

  const onLeave = () => {
    if (ref.current) ref.current.style.transform = "";
  };

  return (
    <div
      ref={ref}
      className="card"
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      onClick={() => router.push(`/juego/${game.id}`)}
    >
      <div className="cover">
        <div className={`cover-bg ${game.cover}`} />
        {game.cover === "cover-snake" && (
          <>
            {/* banana */}
            <div
              style={{
                position: "absolute",
                top: "12%",
                left: "6%",
                width: 55,
                height: 80,
                backgroundImage: "url('/games/serpentina/fruits.png')",
                backgroundSize: "1895px 221px",
                backgroundPosition: "-17px -68px",
                opacity: 0.92,
              }}
            />
            {/* strawberry */}
            <div
              style={{
                position: "absolute",
                top: "8%",
                left: "38%",
                width: 55,
                height: 80,
                backgroundImage: "url('/games/serpentina/fruits.png')",
                backgroundSize: "1895px 221px",
                backgroundPosition: "-447px -68px",
                opacity: 0.92,
              }}
            />
            {/* watermelon */}
            <div
              style={{
                position: "absolute",
                top: "15%",
                right: "8%",
                width: 75,
                height: 80,
                backgroundImage: "url('/games/serpentina/fruits.png')",
                backgroundSize: "1895px 221px",
                backgroundPosition: "-867px -68px",
                opacity: 0.92,
              }}
            />
            {/* cherry */}
            <div
              style={{
                position: "absolute",
                bottom: "18%",
                left: "22%",
                width: 55,
                height: 80,
                backgroundImage: "url('/games/serpentina/fruits.png')",
                backgroundSize: "1895px 221px",
                backgroundPosition: "-533px -68px",
                opacity: 0.92,
              }}
            />
            {/* apple */}
            <div
              style={{
                position: "absolute",
                bottom: "14%",
                right: "14%",
                width: 55,
                height: 80,
                backgroundImage: "url('/games/serpentina/fruits.png')",
                backgroundSize: "1895px 221px",
                backgroundPosition: "-1393px -68px",
                opacity: 0.92,
              }}
            />
          </>
        )}
        <div className="label">{game.cat}</div>
      </div>
      <div className="meta">
        <div className="title">{game.title}</div>
        <div className="desc">{game.short}</div>
        <div className="row">
          <div className="score-badge">
            <span>MEJOR PUNTUACIÓN</span>
            <b>{game.best.toLocaleString("es-ES")}</b>
          </div>
          <button
            className={`btn ${game.color === "magenta" ? "magenta" : game.color === "yellow" ? "yellow" : ""}`}
            onClick={(e) => {
              e.stopPropagation();
              router.push(`/juego/${game.id}`);
            }}
          >
            JUGAR
          </button>
        </div>
      </div>
    </div>
  );
}
