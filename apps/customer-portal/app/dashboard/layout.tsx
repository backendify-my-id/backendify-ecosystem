'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { Button, Sidebar, useToast, useTheme } from '@monorepo/ui';
import {
  Shield,
  LogOut,
  User,
  Terminal,
  PanelLeftClose,
  PanelLeft,
  CreditCard,
  HardDrive,
  ChevronRight,
  ChevronDown,
  Sun,
  Moon,
} from 'lucide-react';
import { API_URL } from '@/lib/api';

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const { theme, setTheme } = useTheme();
  const [email, setEmail] = useState('');
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isAvatarOpen, setIsAvatarOpen] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem('token');
    const savedEmail = localStorage.getItem('email') || '';
    if (!token) {
      router.push('/login');
    } else {
      setIsLoggedIn(true);
      setEmail(savedEmail);
    }
  }, [router]);

  const handleLogout = async () => {
    const savedToken = localStorage.getItem('token');
    if (savedToken) {
      try {
        await fetch(API_URL + '/api/logout', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${savedToken}` },
          credentials: 'include',
        });
      } catch {
        console.warn('Logout request failed or backend unreachable');
      }
    }

    localStorage.removeItem('token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('email');
    localStorage.removeItem('dev_api_key');

    toast({ title: 'Signed Out', description: 'Session terminated successfully.', variant: 'default' });
    router.push('/login');
  };

  if (!isLoggedIn) {
    return (
      <div className="relative min-h-screen w-full bg-background flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-primary" />
      </div>
    );
  }

  const menuItems = [
    { label: 'Developer Portal',    path: '/dashboard/developer', icon: Terminal,   desc: 'API keys, analytics & sandbox'           },
    { label: 'Billing & Plans',     path: '/dashboard/billing',   icon: CreditCard, desc: 'API subscription plans & payments'      },
    { label: 'Media & Storage',     path: '/dashboard/media',     icon: HardDrive,  desc: 'S3 MinIO object upload directory'       },
  ];

  const sidebarItems = menuItems.map((item) => ({
    label: item.label,
    icon: item.icon,
    onClick: () => router.push(item.path),
    isActive: pathname === item.path,
  }));

  const activeMenu = menuItems.find((m) => m.path === pathname);
  const pageLabel = activeMenu?.label ?? 'Dashboard';
  const pageDesc  = activeMenu?.desc  ?? '';
  const pageHeaderTitle =
    pathname === '/dashboard' ? 'Account Security & Profile' :
    pathname.startsWith('/dashboard/developer') ? 'API Credentials & Sandbox' :
    pathname.startsWith('/dashboard/billing') ? 'Billing, Credits & Subscriptions' :
    pathname.startsWith('/dashboard/media') ? 'S3 Storage & Media Assets' :
    'Customer Portal Hub';

  const avatarInitials = email
    ? email.split('@')[0].slice(0, 2).toUpperCase()
    : 'DE';

  /* ── Sidebar Logo slot (matches admin-dashboard style exactly) ── */
  const sidebarLogo = (
    <div className="flex items-center justify-between w-full gap-2">
      <div className="flex items-center gap-3 overflow-hidden">
        <div className="p-2.5 bg-primary/10 border border-primary/20 rounded-xl shrink-0">
          <Shield className="h-5 w-5 text-primary" />
        </div>
        {!isSidebarCollapsed && (
          <div className="animate-fade-in truncate">
            <h1 className="font-extrabold text-sm tracking-wide bg-gradient-to-r from-foreground to-foreground/80 bg-clip-text text-transparent uppercase">
              Backendify
            </h1>
            <span className="text-[10px] text-muted-foreground font-bold tracking-widest block uppercase">
              Customer Hub
            </span>
          </div>
        )}
      </div>
      <Button
        onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        variant="ghost"
        size="icon"
        className="h-8 w-8 text-muted-foreground hover:text-foreground hidden md:flex shrink-0 rounded-lg hover:bg-muted/10 items-center justify-center"
        title={isSidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
      >
        {isSidebarCollapsed
          ? <PanelLeft className="h-4 w-4" />
          : <PanelLeftClose className="h-4 w-4" />
        }
      </Button>
    </div>
  );

  /* ── Sidebar Footer slot ── */
  const sidebarFooter = (
    <div className="pt-4 border-t border-border/20 w-full overflow-hidden" />
  );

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

      {/* ── SIDEBAR (same Sidebar component as admin-dashboard) ── */}
      <Sidebar
        items={sidebarItems}
        logo={sidebarLogo}
        footer={sidebarFooter}
        isCollapsed={isSidebarCollapsed}
        className="w-full md:w-auto border-b md:border-b-0 md:border-r border-border/40 bg-card flex flex-col justify-between p-4 h-auto md:h-screen md:sticky md:top-0 z-20 shadow-xl"
      />

      {/* ── MAIN CONTENT AREA ── */}
      <main className="flex-1 h-screen overflow-y-auto px-6 md:px-10 pb-10 space-y-8 relative z-10">
        
        {/* STICKY TOP BAR */}
        <div className="sticky top-0 z-50 bg-background/80 backdrop-blur-md border-b border-border/20 pt-6 pb-4 -mx-6 md:-mx-10 px-6 md:px-10">
          <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 w-full">
            {/* Left: Breadcrumb + Page Title */}
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold text-muted-foreground uppercase tracking-widest">
                <span>Customer Hub</span>
                <span>/</span>
                <span className="text-foreground">{pageLabel}</span>
              </div>
              <h2 className="text-xl font-extrabold tracking-tight text-foreground">
                {pageHeaderTitle}
              </h2>
            </div>

            {/* Right: Theme toggle + Avatar Dropdown */}
            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto relative">
              <Button
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                variant="ghost"
                size="icon"
                className="h-9 w-9 text-muted-foreground hover:text-foreground rounded-lg hover:bg-muted/10 flex items-center justify-center transition-all duration-300"
                title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </Button>

              <div className="relative">
                <button
                  id="portal-avatar-btn"
                  onClick={() => setIsAvatarOpen(!isAvatarOpen)}
                  className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-muted/20 border border-transparent hover:border-border/40 transition-all duration-200 cursor-pointer select-none"
                >
                  <div
                    className="h-8 w-8 rounded-full bg-primary/10 border border-primary/30 flex items-center justify-center font-bold text-xs text-primary shrink-0"
                    title={`Logged in as ${email}`}
                  >
                    {avatarInitials}
                  </div>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-muted-foreground transition-transform duration-200 ${isAvatarOpen ? 'rotate-180' : ''}`}
                  />
                </button>

              {isAvatarOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setIsAvatarOpen(false)} />
                  <div className="absolute right-0 mt-2 w-64 bg-card/95 border border-border/60 rounded-2xl shadow-2xl backdrop-blur-xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
                    <div className="p-4 border-b border-border/20 space-y-1">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-primary/10 border border-primary/30 flex items-center justify-center font-bold text-sm text-primary shrink-0">
                          {avatarInitials}
                        </div>
                        <div className="overflow-hidden">
                          <p className="text-sm font-bold text-foreground truncate">{email.split('@')[0]}</p>
                          <p className="text-[11px] text-muted-foreground truncate">{email}</p>
                        </div>
                      </div>
                    </div>

                    <div className="p-1.5 space-y-0.5">
                      <button
                        onClick={() => { setIsAvatarOpen(false); router.push('/dashboard'); }}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-foreground hover:bg-primary/5 hover:text-primary transition-all duration-150 font-medium text-left"
                      >
                        <User className="h-4 w-4 shrink-0 opacity-70" />
                        My Profile
                      </button>

                      <div className="h-px bg-border/30 my-1" />

                      <button
                        id="portal-logout-btn"
                        onClick={() => { setIsAvatarOpen(false); handleLogout(); }}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-destructive hover:bg-destructive/10 transition-all duration-150 font-medium text-left"
                      >
                        <LogOut className="h-4 w-4 shrink-0 opacity-80" />
                        Sign Out
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>
      </div>

        {/* PAGE CONTENT */}
        <div className="pt-2">
          {children}
        </div>
      </main>
    </div>
  );
}
