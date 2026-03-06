import { Sidebar } from '@/components/sidebar';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <main className="flex-1 overflow-x-hidden overflow-y-auto min-w-0 pt-14 md:pt-0 p-4 sm:p-6">
        {children}
      </main>
    </div>
  );
}
