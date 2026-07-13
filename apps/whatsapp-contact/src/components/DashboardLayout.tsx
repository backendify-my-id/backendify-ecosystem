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
} from 'lucide-react';

interface DashboardLayoutProps {
  children: React.ReactNode;
}

export function DashboardLayout({ children }: DashboardLayoutProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [mounted, setMounted] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme } = useTheme();

  useEffect(() => {
    setMounted(true);
  }, []);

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

  const sidebarFooter = (
    <div className="pt-4 border-t border-border/20 w-full overflow-hidden flex flex-col items-center gap-3">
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
      {!isCollapsed && (
        <span className="text-[9px] text-muted-foreground/60 font-mono tracking-wider">
          v1.0.0 (Postgres)
        </span>
      )}
    </div>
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
