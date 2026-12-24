"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { PASSWORD_RE } from "@/lib/auth/password";

export default function AuthForm({ initialError = null }: { initialError?: string | null }) {
  const router = useRouter();
  const supabase = createClient();
  const [tab, setTab] = useState<"in" | "up">("in");
  const [username, setUsername] = useState("");
  const [pass, setPass] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(initialError);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (tab === "in") {
      if (!pass) {
        setError("Escribe tu contraseña.");
        return;
      }
      setBusy(true);
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password: pass,
      });
      setBusy(false);
      if (error) {
        setError(error.message);
        return;
      }
      router.push("/biblioteca");
      return;
    }

    // tab === "up" → registro
    if (!PASSWORD_RE.test(pass)) {
      setError(
        "La contraseña debe tener mín. 8 caracteres e incluir mayúscula, minúscula, número y símbolo."
      );
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.signUp({
      email,
      password: pass,
      options: {
        data: { username },
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    setBusy(false);
    if (error) {
      setError(error.message);
      return;
    }
    setSent(true);
  };

  const forgot = async () => {
    setError(null);
    setNotice(null);
    if (!email) {
      setError("Escribe tu correo para recuperar la contraseña.");
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/reset`,
    });
    if (error) {
      setError(error.message);
      return;
    }
    setNotice("Te enviamos un enlace para restablecer la contraseña.");
  };

  const oauth = async (provider: "google" | "github") => {
    setError(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) setError(error.message);
  };

  return (
    <div className="av-auth-wrap fade-in">
      <div className="auth-card">
        <div className="auth-header">
          <div className="mark" />
          <h2 className="neon-cyan">ARCADE VAULT</h2>
          <div
            className="mono"
            style={{
              fontSize: 11,
              color: "var(--ink-faint)",
              letterSpacing: "0.16em",
              marginTop: 6,
            }}
          >
            ACCESO AL SISTEMA · v2.6
          </div>
        </div>

        {sent ? (
          <div className="fade-in" style={{ textAlign: "center", padding: "12px 0" }}>
            <div style={{ fontSize: 42, marginBottom: 8 }}>✉️</div>
            <h3 className="neon-cyan" style={{ marginBottom: 10 }}>
              REVISA TU CORREO
            </h3>
            <p
              className="mono"
              style={{
                fontSize: 12,
                color: "var(--ink-faint)",
                lineHeight: 1.6,
                letterSpacing: "0.04em",
              }}
            >
              Te enviamos un enlace de confirmación a
              <br />
              <strong style={{ color: "var(--ink)" }}>{email}</strong>.
              <br />
              Ábrelo para activar tu cuenta.
            </p>
            <button
              className="btn ghost"
              style={{ width: "100%", marginTop: 16 }}
              onClick={() => {
                setSent(false);
                setTab("in");
              }}
            >
              VOLVER A INICIAR SESIÓN
            </button>
          </div>
        ) : (
          <>
            <div className="auth-tabs">
              <button
                className={tab === "in" ? "on" : ""}
                onClick={() => {
                  setTab("in");
                  setError(null);
                }}
              >
                INICIAR SESIÓN
              </button>
              <button
                className={tab === "up" ? "on" : ""}
                onClick={() => {
                  setTab("up");
                  setError(null);
                }}
              >
                CREAR CUENTA
              </button>
            </div>

            <form onSubmit={submit}>
              {tab === "up" && (
                <div className="field slide-in">
                  <label>Usuario</label>
                  <input
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="px_kai"
                    required
                    autoComplete="username"
                  />
                </div>
              )}
              <div className="field">
                <label>Correo</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="jugador@vault.gg"
                  required
                  autoComplete="email"
                />
              </div>
              <div className="field">
                <label>Contraseña</label>
                <input
                  type="password"
                  value={pass}
                  onChange={(e) => setPass(e.target.value)}
                  placeholder="••••••••"
                  required
                  autoComplete={tab === "up" ? "new-password" : "current-password"}
                />
              </div>

              {tab === "in" && (
                <button
                  type="button"
                  onClick={forgot}
                  className="mono"
                  style={{
                    background: "none",
                    border: "none",
                    padding: 0,
                    cursor: "pointer",
                    fontSize: 11,
                    color: "var(--ink-faint)",
                    letterSpacing: "0.06em",
                    textAlign: "left",
                  }}
                >
                  ¿Olvidaste tu contraseña?
                </button>
              )}

              {notice && (
                <div
                  className="mono"
                  style={{
                    color: "var(--neon-cyan, #32e6e6)",
                    fontSize: 12,
                    marginTop: 4,
                    letterSpacing: "0.04em",
                  }}
                >
                  {notice}
                </div>
              )}

              {error && (
                <div
                  className="mono"
                  style={{
                    color: "var(--neon-magenta, #ff4da6)",
                    fontSize: 12,
                    marginTop: 4,
                    letterSpacing: "0.04em",
                  }}
                >
                  {error}
                </div>
              )}

              <button
                className="btn lg"
                type="submit"
                disabled={busy}
                style={{ width: "100%", marginTop: 8 }}
              >
                {tab === "in" ? (busy ? "ENTRANDO…" : "ENTRAR AL VAULT") : "CREAR Y JUGAR"}
              </button>
            </form>

            <button
              className="btn ghost"
              style={{ width: "100%", marginTop: 10 }}
              onClick={async () => {
                await supabase.auth.signOut();
                router.push("/biblioteca");
              }}
            >
              JUGAR COMO INVITADO
            </button>

            <div className="auth-divider">O CONTINÚA CON</div>
            <div className="social">
              <button className="btn ghost" type="button" onClick={() => oauth("google")}>
                ◆ GOOGLE
              </button>
              <button className="btn ghost" type="button" onClick={() => oauth("github")}>
                ▣ GITHUB
              </button>
            </div>

            <div
              style={{
                marginTop: 18,
                textAlign: "center",
                fontSize: 11,
                color: "var(--ink-faint)",
                letterSpacing: "0.1em",
              }}
            >
              AL ENTRAR ACEPTAS LOS TÉRMINOS DEL SALÓN ARCADE
            </div>
          </>
        )}
      </div>
    </div>
  );
}
