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
  ChevronDown,
  User,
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
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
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
          className={`w-full rounded-xl border border-border/30 bg-muted/20 ${isCollapsed ? 'flex items-center justify-center p-2' : 'flex items-center gap-2.5 px-3 py-2.5'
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

      {/* Sidebar Navigation — Hidden on mobile, visible md+ */}
      <div className="hidden md:block">
        <Sidebar
          items={sidebarItems}
          logo={sidebarLogo}
          footer={sidebarFooter}
          isCollapsed={isCollapsed}
          className="w-full md:w-auto border-b md:border-b-0 md:border-r border-border/40 bg-card flex flex-col justify-between p-4 h-auto md:h-screen md:sticky md:top-0 z-20 shadow-xl"
        />
      </div>

      {/* Main Content Area */}
      <main className="flex-1 h-screen overflow-y-auto relative z-10 pb-16 md:pb-0">

        {/* Sticky Topbar */}
        <div className="sticky top-0 z-50 bg-background/80 backdrop-blur-md border-b border-border/20 pt-4 pb-3 px-4 md:px-8">
          <header className="flex flex-row justify-between items-center gap-3 w-full">
            {/* Left: breadcrumb + page title */}
            <div className="space-y-0.5 min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold text-muted-foreground uppercase tracking-widest">
                <span className="hidden sm:inline">WACM Portal</span>
                <span className="hidden sm:inline">/</span>
                <span className="text-foreground">
                  {pathname === '/' && 'Overview'}
                  {pathname.startsWith('/devices') && 'Devices'}
                  {pathname.startsWith('/contacts') && 'Contacts'}
                  {pathname.startsWith('/send-message') && 'Compose'}
                  {pathname.startsWith('/broadcast') && 'Dispatcher'}
                  {pathname.startsWith('/chatbot') && 'Chatbot'}
                </span>
              </div>
              <h2 className="text-base md:text-xl font-extrabold tracking-tight text-foreground truncate">
                {pathname === '/' && 'Mission Control'}
                {pathname.startsWith('/devices') && 'Device Management'}
                {pathname.startsWith('/contacts') && 'Contact Registry'}
                {pathname.startsWith('/send-message') && 'Compose Message'}
                {pathname.startsWith('/broadcast') && 'Broadcast Dispatcher'}
                {pathname.startsWith('/chatbot') && 'Chatbot Configuration'}
              </h2>
            </div>

            {/* Right: theme toggle + avatar */}
            <div className="flex items-center gap-2 shrink-0 relative">
              <Button
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted-foreground hover:text-foreground rounded-lg hover:bg-muted/10 flex items-center justify-center"
                title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </Button>

              <div className="relative">
                <button
                  onClick={() => setIsProfileOpen(!isProfileOpen)}
                  className="flex items-center gap-1.5 rounded-xl px-2 py-1.5 hover:bg-muted/20 border border-transparent hover:border-border/40 cursor-pointer select-none"
                >
                  <div
                    className="h-7 w-7 rounded-full bg-primary/10 border border-primary/30 flex items-center justify-center font-bold text-xs text-primary shrink-0"
                    title={`Logged in as ${email}`}
                  >
                    {getInitials(displayName || email)}
                  </div>
                  <ChevronDown className={`h-3 w-3 text-muted-foreground hidden sm:block ${isProfileOpen ? 'rotate-180' : ''}`} />
                </button>

                {isProfileOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setIsProfileOpen(false)} />
                    <div className="fixed md:absolute right-2 md:right-0 left-2 md:left-auto top-[72px] md:top-auto md:mt-2 w-auto md:w-64 bg-card/95 border border-border/60 rounded-2xl shadow-2xl backdrop-blur-xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
                      <div className="p-4 border-b border-border/20">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 rounded-full bg-primary/10 border border-primary/30 flex items-center justify-center font-bold text-sm text-primary shrink-0">
                            {getInitials(displayName || email)}
                          </div>
                          <div className="overflow-hidden">
                            <p className="text-sm font-bold text-foreground truncate">{displayName || 'User'}</p>
                            <p className="text-[11px] text-muted-foreground truncate font-mono">{email}</p>
                          </div>
                        </div>
                      </div>
                      <div className="p-1.5 space-y-0.5">
                        <button
                          onClick={() => { setIsProfileOpen(false); handleLogout(); }}
                          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-destructive hover:bg-destructive/10 font-medium text-left bg-transparent border-none cursor-pointer"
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

        {children}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 h-16 bg-card/95 border-t border-border/10 z-40 flex items-center justify-around text-muted-foreground">
        <button onClick={() => router.push('/')} className={`flex flex-col items-center gap-1 bg-transparent border-none cursor-pointer px-2 py-1 ${pathname === '/' ? 'text-primary' : 'text-muted-foreground'}`}>
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /></svg>
          <span className="text-[9px] font-bold uppercase tracking-wider">Home</span>
        </button>
        <button onClick={() => router.push('/devices')} className={`flex flex-col items-center gap-1 bg-transparent border-none cursor-pointer px-2 py-1 ${pathname.startsWith('/devices') ? 'text-primary' : 'text-muted-foreground'}`}>
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="2" width="14" height="20" rx="2" ry="2" /><path d="M12 18h.01" /></svg>
          <span className="text-[9px] font-bold uppercase tracking-wider">Devices</span>
        </button>
        <button onClick={() => router.push('/contacts')} className={`flex flex-col items-center gap-1 bg-transparent border-none cursor-pointer px-2 py-1 ${pathname.startsWith('/contacts') ? 'text-primary' : 'text-muted-foreground'}`}>
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
          <span className="text-[9px] font-bold uppercase tracking-wider">Contacts</span>
        </button>
        <button onClick={() => router.push('/send-message')} className={`flex flex-col items-center gap-1 bg-transparent border-none cursor-pointer px-2 py-1 ${pathname.startsWith('/send-message') ? 'text-primary' : 'text-muted-foreground'}`}>
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>
          <span className="text-[9px] font-bold uppercase tracking-wider">Send</span>
        </button>
        <button onClick={() => router.push('/broadcast')} className={`flex flex-col items-center gap-1 bg-transparent border-none cursor-pointer px-2 py-1 ${pathname.startsWith('/broadcast') ? 'text-primary' : 'text-muted-foreground'}`}>
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 13a19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 3.6 2.18h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.91 9.91a16 16 0 0 0 6.11 6.11l.97-.97a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 17z" /></svg>
          <span className="text-[9px] font-bold uppercase tracking-wider">Blast</span>
        </button>
      </nav>
    </div>
  );
}
