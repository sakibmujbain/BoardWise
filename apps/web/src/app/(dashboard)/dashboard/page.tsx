import { getRequiredSession } from '@/lib/session';

export default async function DashboardPage() {
  const session = await getRequiredSession();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">
          Welcome back{session.user.name ? `, ${session.user.name}` : ''}. Link your Chess.com
          account in{' '}
          <a href="/settings" className="text-primary hover:underline">
            Settings
          </a>{' '}
          to get started.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {['Games Played', 'Win Rate', 'Current Rating', 'Best Streak'].map((label) => (
          <div key={label} className="rounded-xl border border-border bg-card p-5">
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="mt-1 text-2xl font-bold text-foreground">—</p>
          </div>
        ))}
      </div>
    </div>
  );
}
