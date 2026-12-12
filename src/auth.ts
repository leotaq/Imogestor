import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { loginSchema } from "@/lib/credentials";
import { getDatabase } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import { getNovabasePerson } from "@/lib/novabase-catalog";

export const { handlers, auth, signIn, signOut } = NextAuth({
  pages: { signIn: "/entrar", error: "/entrar" },
  session: { strategy: "jwt", maxAge: 8 * 60 * 60 },
  providers: [
    Credentials({
      credentials: {
        identifier: { label: "E-mail ou WhatsApp", type: "text" },
        email: { label: "E-mail", type: "email" },
        password: { label: "Senha", type: "password" },
      },
      async authorize(credentials) {
        const result = loginSchema.safeParse({
          identifier: credentials.identifier ?? credentials.email,
          password: credentials.password,
        });
        if (!result.success) return null;

        const { identifier, password } = result.data;
        const account = await getDatabase().user.findFirst({
          where: identifier.startsWith("+") ? { phone: identifier, role: "PRESTADOR" } : { email: identifier },
          select: { id: true, name: true, email: true, passwordHash: true, active: true, sourcePersonId: true, sessionVersion: true },
        });
        const passwordMatches = await verifyPassword(password, account?.passwordHash);
        if (!account?.active || !passwordMatches) return null;

        const person = account.sourcePersonId ? await getNovabasePerson(account.sourcePersonId) : null;
        if (account.sourcePersonId && !person?.active) return null;
        return { id: account.id, name: person?.name ?? account.name, email: account.email, sessionVersion: account.sessionVersion };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      const id = user?.id ?? token.sub;
      if (!id) return null;

      const account = await getDatabase().user.findUnique({
        where: { id },
        select: { name: true, email: true, role: true, active: true, sourcePersonId: true, sessionVersion: true },
      });
      // Sessões anteriores à migração pertencem à versão inicial.
      const version = user?.sessionVersion ?? token.sessionVersion ?? 0;
      if (!account?.active || account.sessionVersion !== version) return null;

      const person = account.sourcePersonId ? await getNovabasePerson(account.sourcePersonId) : null;
      if (account.sourcePersonId && !person?.active) return null;
      token.sub = id;
      token.sessionVersion = version;
      token.name = person?.name ?? account.name;
      token.email = account.email;
      token.role = account.role;
      return token;
    },
    session({ session, token }) {
      if (!token.sub || !token.role) {
        throw new Error("Sessão sem identificação ou perfil.");
      }
      session.user.id = token.sub;
      session.user.role = token.role;
      return session;
    },
  },
});
