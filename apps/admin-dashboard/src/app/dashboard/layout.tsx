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

  // Auto-dismiss feedback notifications after 4 seconds
  useEffect(() => {
    if (successMsg) {
      const timer = setTimeout(() => {
        setSuccessMsg('');
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [successMsg, setSuccessMsg]);

  useEffect(() => {
    if (errorMsg) {
      const timer = setTimeout(() => {
        setErrorMsg('');
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [errorMsg, setErrorMsg]);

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

      {/* Sidebar Navigation — Hidden on mobile, visible md+ */}
      <div className="hidden md:block">
        <DashboardSidebar
          activeTab={activeTab}
          setActiveTab={handleTabChange}
        />
      </div>

      {/* Main Content Area */}
      <main className="flex-1 h-screen overflow-y-auto px-4 md:px-10 pb-20 md:pb-10 space-y-8 relative z-10">
        <div className="sticky top-0 z-50 bg-background/80 backdrop-blur-md border-b border-border/20 pt-6 pb-4 -mx-4 md:-mx-10 px-4 md:px-10">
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

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 h-16 bg-card/95 border-t border-border/10 z-40 flex items-center justify-around text-muted-foreground">
        <button onClick={() => handleTabChange('dashboard')} className={`flex flex-col items-center gap-1 bg-transparent border-none cursor-pointer px-3 py-1 ${activeTab === 'dashboard' ? 'text-primary' : 'text-muted-foreground'}`}>
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
          <span className="text-[9px] font-bold uppercase tracking-wider">Logs</span>
        </button>
        <button onClick={() => handleTabChange('clients')} className={`flex flex-col items-center gap-1 bg-transparent border-none cursor-pointer px-3 py-1 ${activeTab === 'clients' ? 'text-primary' : 'text-muted-foreground'}`}>
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/></svg>
          <span className="text-[9px] font-bold uppercase tracking-wider">OIDC</span>
        </button>
        <button onClick={() => handleTabChange('users')} className={`flex flex-col items-center gap-1 bg-transparent border-none cursor-pointer px-3 py-1 ${activeTab === 'users' ? 'text-primary' : 'text-muted-foreground'}`}>
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
          <span className="text-[9px] font-bold uppercase tracking-wider">Users</span>
        </button>
        <button onClick={() => handleTabChange('gateway')} className={`flex flex-col items-center gap-1 bg-transparent border-none cursor-pointer px-3 py-1 ${activeTab === 'gateway' ? 'text-primary' : 'text-muted-foreground'}`}>
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
          <span className="text-[9px] font-bold uppercase tracking-wider">Gateway</span>
        </button>
        <button onClick={() => handleTabChange('music')} className={`flex flex-col items-center gap-1 bg-transparent border-none cursor-pointer px-3 py-1 ${activeTab === 'music' ? 'text-primary' : 'text-muted-foreground'}`}>
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
          <span className="text-[9px] font-bold uppercase tracking-wider">Music</span>
        </button>
      </nav>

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
