import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AuthForm from "./AuthForm";

// Códigos de error del callback → texto fijo en español (la URL solo transporta el código).
const ERROR_MESSAGES: Record<string, string> = {
  auth_callback_failed: "No se pudo completar el acceso. Inténtalo de nuevo.",
  missing_code: "El enlace de confirmación no es válido o ha caducado.",
};
const GENERIC_ERROR = "No se pudo completar la operación. Inténtalo de nuevo.";

type AuthProps = { searchParams: Promise<{ error?: string }> };

export default function Auth({ searchParams }: AuthProps) {
  return (
    <Suspense fallback={null}>
      <AuthContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AuthContent({ searchParams }: AuthProps) {
  // Si ya hay sesión, /auth no tiene sentido: redirige en servidor (sin flash del formulario).
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect("/biblioteca");

  const { error } = await searchParams;
  const initialError = error ? (ERROR_MESSAGES[error] ?? GENERIC_ERROR) : null;

  return <AuthForm initialError={initialError} />;
}
