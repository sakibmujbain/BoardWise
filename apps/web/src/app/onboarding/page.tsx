import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db, chessAccounts } from '@chess/db';
import { eq } from 'drizzle-orm';
import { OnboardingForm } from './onboarding-form';

// First-run onboarding: prompt for the Chess.com username right after sign-up.
// Skipped (redirects to dashboard) once an account is already linked — so it
// only ever shows to users who haven't connected a platform yet.
export default async function OnboardingPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect('/login');

  const [existing] = await db
    .select({ id: chessAccounts.id })
    .from(chessAccounts)
    .where(eq(chessAccounts.userId, session.user.id))
    .limit(1);

  if (existing) redirect('/dashboard');

  return <OnboardingForm name={session.user.name} />;
}
