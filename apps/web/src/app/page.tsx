import { getOptionalSession } from '@/lib/session';
import { redirect } from 'next/navigation';

export default async function Home() {
  const session = await getOptionalSession();
  if (session?.user) redirect('/dashboard');
  redirect('/login');
}