import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Refresca la sesión; no colocar lógica entre createServerClient y getUser.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Rutas que exigen sesión. Se excluyen las rutas de jugar (modo invitado).
  if (!user && isProtectedRoute(request.nextUrl.pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}

// Protege /biblioteca, /salon y el detalle /juego/[id]; deja libre
// /juego/[id]/jugar y /games/*/play para preservar el modo invitado.
function isProtectedRoute(pathname: string): boolean {
  if (pathname === "/biblioteca" || pathname.startsWith("/biblioteca/")) return true;
  if (pathname === "/salon" || pathname.startsWith("/salon/")) return true;
  if (/^\/juego\/[^/]+$/.test(pathname)) return true; // detalle, NO /jugar
  return false;
}
