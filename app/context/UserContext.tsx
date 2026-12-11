"use client";

import { createContext, useContext, useState, useEffect, useMemo } from "react";
import type { User as SupabaseUser } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

interface User {
  id: string;
  email: string;
  name: string;
}

interface UserContextValue {
  user: User | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const UserContext = createContext<UserContextValue>({
  user: null,
  loading: true,
  signOut: async () => {},
});

// Deriva el nombre de jugador: username del metadata o parte local del email,
// en MAYÚSCULAS y máx 10 caracteres.
function mapUser(u: SupabaseUser | null): User | null {
  if (!u) return null;
  const raw =
    (u.user_metadata?.username as string | undefined) || u.email?.split("@")[0] || "PLAYER1";
  return {
    id: u.id,
    email: u.email ?? "",
    name: raw.toUpperCase().slice(0, 10),
  };
}

export function UserProvider({ children }: { children: React.ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUser(mapUser(data.user));
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(mapUser(session?.user ?? null));
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, [supabase]);

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
  };

  return <UserContext.Provider value={{ user, loading, signOut }}>{children}</UserContext.Provider>;
}

export function useUser() {
  return useContext(UserContext);
}
