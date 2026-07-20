'use client';

import React, { useState, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Button, Sidebar, useTheme } from '@monorepo/ui';
import {
  LayoutDashboard,
  Smartphone,
  Users,
  Send,
  Activity,
  PanelLeftClose,
  PanelLeft,
  MessageSquare,
  Sun,
  Moon,
  Bot,
  LogOut,
} from 'lucide-react';
import { generateRandomString, generateCodeChallenge } from '@/lib/pkce';

interface DashboardLayoutProps {
  children: React.ReactNode;
}

export function DashboardLayout({ children }: DashboardLayoutProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme } = useTheme();

  useEffect(() => {
    setMounted(true);
    const token = localStorage.getItem('token');
    const savedEmail = localStorage.getItem('email') || '';

    if (pathname === '/callback' || pathname === '/login') {
      return;
    }

    if (!token) {
      router.push('/login');
    } else {
      setIsLoggedIn(true);
      setEmail(savedEmail);

      // Decode JWT payload to extract display name
      try {
        const parts = token.split('.');
        if (parts.length === 3) {
          const payload = JSON.parse(atob(parts[1]));
          const name = payload.name || payload.preferred_username || payload.email || savedEmail;
          setDisplayName(name);
        }
      } catch {
        setDisplayName(savedEmail);
      }
    }
  }, [pathname, router]);

  const sidebarItems = [
    {
      label: 'Overview',
      icon: LayoutDashboard,
      onClick: () => router.push('/'),
      isActive: pathname === '/',
    },
    {
      label: 'Devices',
      icon: Smartphone,
      onClick: () => router.push('/devices'),
      isActive: pathname.startsWith('/devices'),
    },
    {
      label: 'Contacts',
      icon: Users,
      onClick: () => router.push('/contacts'),
      isActive: pathname.startsWith('/contacts'),
    },
    {
      label: 'Compose',
      icon: Send,
      onClick: () => router.push('/send-message'),
      isActive: pathname.startsWith('/send-message'),
    },
    {
      label: 'Dispatcher',
      icon: Activity,
      onClick: () => router.push('/broadcast'),
      isActive: pathname.startsWith('/broadcast'),
    },
    {
      label: 'Chatbot',
      icon: Bot,
      onClick: () => router.push('/chatbot'),
      isActive: pathname.startsWith('/chatbot'),
    },
  ];

  const sidebarLogo = (
    <div className="flex items-center justify-between w-full gap-2">
      <div className="flex items-center gap-3 overflow-hidden">
        <div className="p-2.5 bg-primary/10 border border-primary/20 rounded-xl shrink-0">
          <MessageSquare className="h-5 w-5 text-primary" />
        </div>
        {!isCollapsed && (
          <div className="animate-fade-in truncate">
            <h1 className="font-extrabold text-sm tracking-wide bg-gradient-to-r from-foreground to-foreground/80 bg-clip-text text-transparent uppercase">
              WACM Portal
            </h1>
            <span className="text-[10px] text-muted-foreground font-bold tracking-widest block uppercase">
              WhatsApp Center
            </span>
          </div>
        )}
      </div>
      <Button
        onClick={() => setIsCollapsed(!isCollapsed)}
        variant="ghost"
        size="icon"
        className="h-8 w-8 text-muted-foreground hover:text-foreground hidden md:flex shrink-0 rounded-lg hover:bg-muted/10 items-center justify-center border-none bg-transparent cursor-pointer"
        title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
      >
        {isCollapsed ? <PanelLeft className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
      </Button>
    </div>
  );

  const handleLogout = async () => {
    const savedToken = localStorage.getItem('token');
    if (savedToken) {
      try {
        await fetch('http://localhost:8601/api/auth/logout', {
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
    document.cookie = 'token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';

    router.push('/login');
  };

  // Generate initials avatar from display name or email
  const getInitials = (name: string): string => {
    if (!name) return '?';
    const parts = name.split(/[\s@.]+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return parts[0]?.[0]?.toUpperCase() || '?';
  };

  const shortEmail = email.length > 20 ? email.slice(0, 18) + '…' : email;
  const initials = getInitials(displayName || email);

  const sidebarFooter = (
    <div className="pt-4 border-t border-border/20 w-full overflow-hidden flex flex-col items-center gap-3">
      {/* Logged-in User Info Card */}
      {isLoggedIn && (
        <div
          className={`w-full rounded-xl border border-border/30 bg-muted/20 ${
            isCollapsed ? 'flex items-center justify-center p-2' : 'flex items-center gap-2.5 px-3 py-2.5'
          }`}
          title={displayName || email}
        >
          {/* Avatar bubble */}
          <div className="shrink-0 w-7 h-7 rounded-lg bg-primary/20 border border-primary/30 flex items-center justify-center">
            <span className="text-[10px] font-bold text-primary">{initials}</span>
          </div>
          {!isCollapsed && (
            <div className="overflow-hidden flex-1 min-w-0">
              <p className="text-[11px] font-semibold text-foreground truncate leading-tight">
                {displayName || 'User'}
              </p>
              <p className="text-[9px] text-muted-foreground truncate leading-tight font-mono">
                {shortEmail}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Theme Toggle */}
      <Button
        onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        variant="ghost"
        size="sm"
        className="w-full flex items-center justify-center gap-2 hover:bg-muted/10 text-muted-foreground hover:text-foreground border-none bg-transparent cursor-pointer py-1"
        title="Toggle Theme"
      >
        {!mounted ? (
          <>
            <Sun className="h-4 w-4 text-amber-400 shrink-0" />
            {!isCollapsed && <span className="text-[10px] font-bold uppercase tracking-wider">Light Mode</span>}
          </>
        ) : theme === 'dark' ? (
          <>
            <Sun className="h-4 w-4 text-amber-400 shrink-0" />
            {!isCollapsed && <span className="text-[10px] font-bold uppercase tracking-wider">Light Mode</span>}
          </>
        ) : (
          <>
            <Moon className="h-4 w-4 text-indigo-400 shrink-0" />
            {!isCollapsed && <span className="text-[10px] font-bold uppercase tracking-wider">Dark Mode</span>}
          </>
        )}
      </Button>

      {/* Sign Out */}
      <Button
        onClick={handleLogout}
        variant="ghost"
        size="sm"
        className="w-full flex items-center justify-center gap-2 hover:bg-destructive/10 text-destructive border-none bg-transparent cursor-pointer py-1"
        title="Sign Out"
      >
        <LogOut className="h-4 w-4 shrink-0" />
        {!isCollapsed && <span className="text-[10px] font-bold uppercase tracking-wider">Sign Out</span>}
      </Button>

      {!isCollapsed && (
        <span className="text-[9px] text-muted-foreground/60 font-mono tracking-wider">
          v1.0.0 (Postgres)
        </span>
      )}
    </div>
  );

  if (pathname === '/login' || pathname === '/callback') {
    return <>{children}</>;
  }

  if (!isLoggedIn) {
    return (
      <div className="relative min-h-screen w-full bg-background flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-primary" />
      </div>
    );
  }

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
      <Sidebar
        items={sidebarItems}
        logo={sidebarLogo}
        footer={sidebarFooter}
        isCollapsed={isCollapsed}
        className="w-full md:w-auto border-b md:border-b-0 md:border-r border-border/40 bg-card flex flex-col justify-between p-4 h-auto md:h-screen md:sticky md:top-0 z-20 shadow-xl"
      />

      {/* Main Content Area */}
      <main className="flex-1 h-screen overflow-y-auto relative z-10">
        {children}
      </main>
    </div>
  );
}
