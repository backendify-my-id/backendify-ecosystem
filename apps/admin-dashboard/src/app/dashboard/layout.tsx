'use client';

import React, { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { TabType } from '../../types';

import { AdminDashboardProvider, useAdminDashboardContext } from '@/contexts/AdminDashboardContext';
import { DashboardSidebar } from '@/components/DashboardSidebar';
import { DashboardHeader } from '@/components/DashboardHeader';
import { Banner, Button, Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@monorepo/ui';

function DashboardLayoutContent({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const {
    theme,
    setTheme,
    isAdmin,
    adminEmail,
    isCheckingAuth,
    wsStatus,
    errorMsg,
    setErrorMsg,
    successMsg,
    setSuccessMsg,
    confirmOpen,
    setConfirmOpen,
    confirmTitle,
    confirmDesc,
    confirmAction,
    handleAdminLogout
  } = useAdminDashboardContext();

  // Redirect to login if auth check finishes and user is not admin
  useEffect(() => {
    if (!isCheckingAuth && !isAdmin) {
      router.push('/login');
    }
  }, [isCheckingAuth, isAdmin, router]);

  if (isCheckingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6 bg-background">
        <div className="flex flex-col items-center gap-4 text-center max-w-xs p-8 rounded-2xl bg-card/50 border border-border/40 backdrop-blur-xl shadow-2xl">
          <div className="relative flex items-center justify-center h-16 w-16">
            <div className="animate-ping absolute inline-flex h-12 w-12 rounded-full bg-primary/20 opacity-75"></div>
            <div className="relative rounded-full h-10 w-10 bg-primary/10 border border-primary/30 flex items-center justify-center">
              <ShieldAlert className="h-5 w-5 text-primary animate-pulse" />
            </div>
          </div>
          <div className="space-y-2 mt-2">
            <h3 className="font-bold text-sm tracking-wide text-foreground">Verifying Session</h3>
            <p className="text-xs text-muted-foreground">Reading credentials securely from browser locker...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return null; // Will redirect shortly in useEffect
  }

  // Map route pathname to dashboard tab
  const activeTab: TabType = pathname === '/dashboard' 
    ? 'dashboard' 
    : pathname.startsWith('/dashboard/clients') 
    ? 'clients' 
    : pathname.startsWith('/dashboard/users') 
    ? 'users' 
    : pathname.startsWith('/dashboard/audit-logs') 
    ? 'audit_logs' 
    : pathname.startsWith('/dashboard/profile')
    ? 'profile'
    : pathname.startsWith('/dashboard/gateway')
    ? 'gateway'
    : pathname.startsWith('/dashboard/music')
    ? 'music'
    : 'dashboard';

  const handleTabChange = (tab: TabType) => {
    if (tab === 'dashboard') router.push('/dashboard');
    else if (tab === 'clients') router.push('/dashboard/clients');
    else if (tab === 'users') router.push('/dashboard/users');
    else if (tab === 'audit_logs') router.push('/dashboard/audit-logs');
    else if (tab === 'profile') router.push('/dashboard/profile');
    else if (tab === 'gateway') router.push('/dashboard/gateway');
    else if (tab === 'music') router.push('/dashboard/music');
  };

  return (
    <div className="relative h-screen bg-background bg-grid-pattern text-foreground overflow-hidden font-sans flex flex-col md:flex-row w-full space-y-0">
      <style>{`
        .bg-grid-pattern {
          background-size: 40px 40px;
          background-image: 
            linear-gradient(to right, hsl(var(--border) / 0.15) 1px, transparent 1px),
            linear-gradient(to bottom, hsl(var(--border) / 0.15) 1px, transparent 1px);
        }
      `}</style>
      
      {/* Background radial glow spots */}
      <div className="absolute top-0 left-1/4 w-[500px] h-[500px] rounded-full bg-primary/5 blur-[120px] pointer-events-none opacity-60 dark:opacity-30" />
      <div className="absolute bottom-10 right-1/4 w-[400px] h-[400px] rounded-full bg-fuchsia-500/5 blur-[120px] pointer-events-none opacity-60 dark:opacity-30" />

      {/* Sidebar Navigation */}
      <DashboardSidebar
        activeTab={activeTab}
        setActiveTab={handleTabChange}
      />

      {/* Main Content Area */}
      <main className="flex-1 h-screen overflow-y-auto px-6 md:px-10 pb-10 space-y-8 relative z-10">
        <div className="sticky top-0 z-50 bg-background/80 backdrop-blur-md border-b border-border/20 pt-6 pb-4 -mx-6 md:-mx-10 px-6 md:px-10">
          <DashboardHeader
            activeTab={activeTab}
            adminEmail={adminEmail}
          />
        </div>

        {/* Feedback Notifications */}
        {successMsg && (
          <Banner variant="success" onClose={() => setSuccessMsg('')}>
            {successMsg}
          </Banner>
        )}
        {errorMsg && (
          <Banner variant="error" onClose={() => setErrorMsg('')}>
            {errorMsg}
          </Banner>
        )}

        {/* Children views representing separate sub-pages */}
        <div className="pt-2">
          {children}
        </div>
      </main>

      {/* Global Confirmation Dialog Modal */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogHeader>
          <DialogTitle className="text-foreground flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-rose-500" />
            {confirmTitle}
          </DialogTitle>
          <DialogDescription className="text-muted-foreground text-xs leading-relaxed mt-2">
            {confirmDesc}
          </DialogDescription>
        </DialogHeader>
        <DialogContent className="space-y-0 flex justify-end gap-3 pt-4 border-t border-border/20">
          <Button
            variant="outline"
            onClick={() => setConfirmOpen(false)}
             className="text-xs font-semibold text-foreground"
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (confirmAction) confirmAction();
              setConfirmOpen(false);
            }}
            className="text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white"
          >
            Confirm
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminDashboardProvider>
      <DashboardLayoutContent>{children}</DashboardLayoutContent>
    </AdminDashboardProvider>
  );
}
