export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground flex relative overflow-x-hidden overflow-y-auto md:overflow-hidden">
      {/* Chess board pattern */}
      <div
        className="absolute inset-0 pointer-events-none z-0"
        style={{
          backgroundImage:
            'repeating-conic-gradient(rgba(34,197,94,0.025) 0% 25%, transparent 0% 50%)',
          backgroundSize: '64px 64px',
        }}
      />
      {/* Top-left glow */}
      <div
        className="absolute pointer-events-none z-0"
        style={{
          top: -240, left: -240, width: 680, height: 680,
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(34,197,94,0.11) 0%, transparent 65%)',
        }}
      />
      {/* Bottom-right glow */}
      <div
        className="absolute pointer-events-none z-0"
        style={{
          bottom: -160, right: -160, width: 480, height: 480,
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(20,83,45,0.08) 0%, transparent 65%)',
        }}
      />
      <div className="relative z-10 flex w-full">{children}</div>
    </div>
  );
}