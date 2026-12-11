import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AuthForm from "./AuthForm";

export default async function Auth() {
  // Si ya hay sesión, /auth no tiene sentido: redirige en servidor (sin flash del formulario).
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect("/biblioteca");

  return <AuthForm />;
}
