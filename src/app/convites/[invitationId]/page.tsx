import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { PublicShell } from "@/components/public-shell";
import { Button, buttonVariants } from "@/components/ui/button";
import { getDatabase } from "@/lib/db";
import { invitationIdSchema } from "@/lib/invitation-path";
import { openQuoteInvitation } from "@/lib/ticket-policy";

export const metadata: Metadata = {
  title: "Convite para cotação", robots: { index: false, follow: false }, referrer: "no-referrer",
};
export const dynamic = "force-dynamic";

export default async function InvitationPage({ params }: { params: Promise<{ invitationId: string }> }) {
  const parsed = invitationIdSchema.safeParse((await params).invitationId);
  if (!parsed.success) notFound();

  const loginPath = `/entrar?convite=${parsed.data}`;
  const session = await auth();
  if (!session?.user) redirect(loginPath);

  if (session.user.role === "PRESTADOR") {
    const invite = await getDatabase().quoteInvite.findFirst({
      where: {
        invitationId: parsed.data,
        providerId: session.user.id,
        ticket: openQuoteInvitation,
      },
      select: { ticketId: true },
    });
    if (invite) redirect(`/ordens/${invite.ticketId}`);
  }

  return <PublicShell>
    <section className="rounded-xl border bg-card p-5 sm:p-7">
      <h1 className="text-3xl font-semibold tracking-tight">Convite indisponível</h1>
      <p className="mt-2 text-sm text-muted-foreground">Confira se você está usando a conta de prestador convidada e se a cotação ainda está aberta.</p>
      <div className="mt-5 flex flex-wrap gap-2">
        <form action={async () => {
          "use server";
          await signOut({ redirectTo: loginPath });
        }}>
          <Button type="submit">Trocar de conta</Button>
        </form>
        <Link href="/" className={buttonVariants({ variant: "outline" })}>Voltar ao início</Link>
      </div>
    </section>
  </PublicShell>;
}
