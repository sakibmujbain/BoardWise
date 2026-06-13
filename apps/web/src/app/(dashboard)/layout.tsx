import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db, chessAccounts } from '@chess/db';
import { eq } from 'drizzle-orm';
import { Sidebar } from '@/components/sidebar';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  // First-run guard: a user with no linked Chess.com account is sent to
  // onboarding (the whole dashboard is data-driven and useless without one).
  // Once linked, they never hit this again. Settings remains for later changes.
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect('/login');

  const [account] = await db
    .select({ id: chessAccounts.id })
    .from(chessAccounts)
    .where(eq(chessAccounts.userId, session.user.id))
    .limit(1);

  if (!account) redirect('/onboarding');

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: '#060a08', position: 'relative' }}>
      {/* Chess grid background */}
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 0,
          pointerEvents: 'none',
          backgroundImage: `
            linear-gradient(rgba(34,197,94,0.025) 1px, transparent 1px),
            linear-gradient(90deg, rgba(34,197,94,0.025) 1px, transparent 1px)
          `,
          backgroundSize: '48px 48px',
        }}
      />
      {/* Ambient glows */}
      <div
        style={{
          position: 'fixed',
          top: '-10%',
          left: '15%',
          width: 600,
          height: 600,
          borderRadius: '50%',
          zIndex: 0,
          pointerEvents: 'none',
          background: 'radial-gradient(circle, rgba(34,197,94,0.06) 0%, transparent 65%)',
        }}
      />
      <div
        style={{
          position: 'fixed',
          bottom: 0,
          right: '10%',
          width: 400,
          height: 400,
          borderRadius: '50%',
          zIndex: 0,
          pointerEvents: 'none',
          background: 'radial-gradient(circle, rgba(34,197,94,0.04) 0%, transparent 65%)',
        }}
      />
      <Sidebar />
      <main
        className="flex-1 overflow-x-hidden overflow-y-auto relative px-4 py-5 sm:px-6 sm:py-6 md:px-8 md:py-8"
        style={{
          flex: 1,
          overflowX: 'hidden',
          overflowY: 'auto',
          paddingTop: 'max(24px, calc(56px + 12px))',
          zIndex: 1,
          position: 'relative',
        }}
      >
        {children}
      </main>
    </div>
  );
}