'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAdminDashboard } from '@/hooks/use-admin-dashboard';
import { AdminGate } from '@/components/AdminGate';

export default function LoginPage() {
  const router = useRouter();
  const {
    errorMsg,
    setErrorMsg,
    loginEmail,
    setLoginEmail,
    loginPassword,
    setLoginPassword,
    authLoading,
    handleAdminLogin,
    isAdmin
  } = useAdminDashboard();

  useEffect(() => {
    if (isAdmin) {
      router.push('/dashboard');
    }
  }, [isAdmin, router]);

  return (
    <AdminGate
      errorMsg={errorMsg}
      setErrorMsg={setErrorMsg}
      loginEmail={loginEmail}
      setLoginEmail={setLoginEmail}
      loginPassword={loginPassword}
      setLoginPassword={setLoginPassword}
      authLoading={authLoading}
      handleAdminLogin={handleAdminLogin}
    />
  );
}
