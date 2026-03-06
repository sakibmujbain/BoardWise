import { getOptionalSession } from '@/lib/session';
import { redirect } from 'next/navigation';
import Link from 'next/link';

export default async function Home() {
  const session = await getOptionalSession();
  if (session?.user) {
    redirect('/dashboard');
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-8">
      <div className="text-center space-y-6">
        <h1 className="text-5xl font-bold tracking-tight">
          <span className="text-primary">Board</span>Wise
        </h1>
        <p className="text-muted-foreground text-lg max-w-lg mx-auto">
          Your personal chess analytics dashboard. Analyze your games, find opening leaks, track
          tilt patterns, and compete with friends — powered by Chess.com &amp; Stockfish.
        </p>
        <div className="flex gap-3 justify-center">
          <Link
            href="/register"
            className="rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Get Started
          </Link>
          <Link
            href="/login"
            className="rounded-lg border border-border bg-card px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
          >
            Sign In
          </Link>
        </div>
      </div>
    </main>
  );
}
