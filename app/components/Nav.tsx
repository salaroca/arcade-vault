"use client";

import { Suspense, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useUser } from "../context/UserContext";

// usePathname suspende al prerenderizar rutas con params dinámicos (/juego/[id]):
// el fallback pinta el mismo nav sin enlace activo.
export default function Nav() {
  return (
    <Suspense fallback={<NavView pathname="" />}>
      <NavWithPathname />
    </Suspense>
  );
}

function NavWithPathname() {
  return <NavView pathname={usePathname()} />;
}

function NavView({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const { user, signOut } = useUser();

  const isActive = (name: string) => {
    if (name === "inicio") return pathname === "/";
    if (name === "biblioteca") return pathname === "/biblioteca" || pathname.startsWith("/juego");
    if (name === "salon") return pathname === "/salon";
    if (name === "acerca") return pathname === "/acerca";
    if (name === "auth") return pathname === "/auth";
    return false;
  };

  const go = (path: string) => {
    setOpen(false);
    router.push(path);
  };

  return (
    <>
      <nav className="av-nav">
        <div className="logo" onClick={() => go("/")}>
          <div className="logo-mark" />
          <div className="logo-text neon-cyan">
            ARCADE <span className="neon-magenta">VAULT</span>
          </div>
        </div>
        <div className="links">
          <a
            className={isActive("inicio") ? "active" : ""}
            onClick={() => go("/")}
          >
            Inicio
          </a>
          <a
            className={isActive("biblioteca") ? "active" : ""}
            onClick={() => go("/biblioteca")}
          >
            Biblioteca
          </a>
          <a
            className={isActive("salon") ? "active" : ""}
            onClick={() => go("/salon")}
          >
            Salón de la Fama
          </a>
          <a
            className={isActive("acerca") ? "active" : ""}
            onClick={() => go("/acerca")}
          >
            Acerca de
          </a>
        </div>
        <div className="spacer" />
        <div className="coin-counter">
          <span className="coin" />
          <span>CRÉDITOS · 03</span>
        </div>
        {user ? (
          <button className="btn ghost auth-btn" onClick={signOut}>
            {user.name} ▾
          </button>
        ) : (
          <button className="btn auth-btn" onClick={() => go("/auth")}>
            Iniciar Sesión
          </button>
        )}
        <button
          className="btn ghost hamburger"
          onClick={() => setOpen(true)}
          aria-label="Menú"
        >
          ≡
        </button>
      </nav>

      <div
        className={`av-mobile-backdrop${open ? " open" : ""}`}
        onClick={() => setOpen(false)}
      />
      <aside className={`av-mobile-panel${open ? " open" : ""}`}>
        <div className="pixel neon-cyan" style={{ fontSize: 11, marginBottom: 16 }}>
          MENÚ
        </div>
        <a
          className={isActive("inicio") ? "active" : ""}
          onClick={() => go("/")}
        >
          Inicio
        </a>
        <a
          className={isActive("biblioteca") ? "active" : ""}
          onClick={() => go("/biblioteca")}
        >
          Biblioteca
        </a>
        <a
          className={isActive("salon") ? "active" : ""}
          onClick={() => go("/salon")}
        >
          Salón de la Fama
        </a>
        <a
          className={isActive("acerca") ? "active" : ""}
          onClick={() => go("/acerca")}
        >
          Acerca de
        </a>
        <a
          className={isActive("auth") ? "active" : ""}
          onClick={() => go("/auth")}
        >
          {user ? "Cuenta" : "Iniciar Sesión"}
        </a>
        <div style={{ flex: 1 }} />
        <div
          className="pixel"
          style={{ fontSize: 9, color: "var(--ink-faint)", letterSpacing: "0.16em" }}
        >
          CRÉDITOS · 03
        </div>
      </aside>
    </>
  );
}
