import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { loginKey, loginSchema } from "@/lib/credentials";
import { getDatabase } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import { getNovabasePerson } from "@/lib/novabase-catalog";
import { accountRoles, resolveActiveRole } from "@/lib/roles";

export const { handlers, auth, signIn, signOut, unstable_update } = NextAuth({
  pages: { signIn: "/entrar", error: "/entrar" },
  session: { strategy: "jwt", maxAge: 8 * 60 * 60 },
  providers: [
    Credentials({
      credentials: {
        identifier: { label: "Nome de usuário, e-mail ou telefone", type: "text" },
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
        const account = await getDatabase().user.findUnique({
          where: loginKey(identifier),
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
    async jwt({ token, user, trigger, session }) {
      const id = user?.id ?? token.sub;
      if (!id) return null;

      const account = await getDatabase().user.findUnique({
        where: { id },
        select: { name: true, email: true, role: true, roles: true, active: true, sourcePersonId: true, sessionVersion: true },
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
      const available = accountRoles(account.role, account.roles);
      const requested = trigger === "update" ? session?.user?.role : undefined;
      const previous = user ? account.role : token.role;
      token.role = resolveActiveRole(available, requested, previous, account.role);
      token.roles = available;
      return token;
    },
    session({ session, token }) {
      if (!token.sub || !token.role) {
        throw new Error("Sessão sem identificação ou perfil.");
      }
      session.user.id = token.sub;
      session.user.role = token.role;
      session.user.roles = token.roles ?? [token.role];
      return session;
    },
  },
});
