import React from 'react';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background w-full overflow-hidden">
      {children}
    </div>
  );
}
