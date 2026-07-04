'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function RootRedirector() {
  const router = useRouter();

  useEffect(() => {
    const token = localStorage.getItem('admin_token');
    if (token) {
      router.push('/dashboard');
    } else {
      router.push('/login');
    }
  }, [router]);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center text-xs text-muted-foreground">
      Redirecting to authorization console...
    </div>
  );
}
