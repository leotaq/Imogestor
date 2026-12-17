"use server";

import { AuthError } from "next-auth";
import { signIn } from "@/auth";
import { loginSchema } from "@/lib/credentials";
import { invitationDestination } from "@/lib/invitation-path";

export async function login(formData: FormData) {
  const credentials = loginSchema.safeParse({
    identifier: formData.get("identifier") ?? formData.get("email"),
    password: formData.get("password"),
  });

  if (!credentials.success) {
    return { message: "Confira seu nome de usuário, e-mail ou telefone e a senha informada." };
  }

  try {
    await signIn("credentials", { ...credentials.data, redirectTo: invitationDestination(formData.get("convite")) });
  } catch (error) {
    if (!(error instanceof AuthError)) throw error;
    return {
      message: error.type === "CredentialsSignin"
        ? "Identificação ou senha inválida."
        : "Não foi possível entrar agora. Tente novamente em alguns instantes.",
    };
  }

  return { message: "Não foi possível iniciar a sessão." };
}
