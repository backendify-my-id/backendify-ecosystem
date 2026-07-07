'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { Button, useToast } from '@monorepo/ui';
import { Shield, LogOut, User, Terminal, PanelLeftClose, PanelLeft } from 'lucide-react';
import { API_URL } from '@/lib/api';

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const [email, setEmail] = useState('');
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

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
          headers: { 'Authorization': `Bearer ${savedToken}` }
        });
      } catch (err) {
        console.warn('Logout request failed or backend unreachable');
      }
    }
    
    // Clear storage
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
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-primary"></div>
      </div>
    );
  }

  const menuItems = [
    {
      name: 'Account & Security',
      path: '/dashboard',
      icon: User,
      desc: 'Profile settings, sessions & MFA'
    },
    {
      name: 'Developer Portal',
      path: '/dashboard/developer',
      icon: Terminal,
      desc: 'API keys, analytics & sandbox'
    }
  ];

  return (
    <div className="relative h-screen w-full bg-background overflow-hidden text-foreground flex">
      {/* Mesh Glow Blobs */}
      <div className="absolute top-10 left-10 w-[400px] h-[400px] bg-primary/10 rounded-full blur-[120px] pointer-events-none -z-10 animate-pulse" />
      <div className="absolute bottom-10 right-10 w-[500px] h-[500px] bg-indigo-500/10 rounded-full blur-[150px] pointer-events-none -z-10 animate-pulse" />

      {/* LEFT SIDEBAR */}
      <aside className={`border-r border-border/40 bg-card/45 backdrop-blur-md flex flex-col justify-between shrink-0 h-screen transition-all duration-300 ${
        isSidebarCollapsed ? 'w-[80px] p-2' : 'w-[280px] p-6'
      }`}>
        <div className="space-y-6">
          {/* Logo / Brand */}
          <div className={`flex items-center gap-2 ${isSidebarCollapsed ? 'justify-center flex-col' : 'justify-between'}`}>
            <div className="flex items-center gap-2 overflow-hidden">
              <div className="h-9 w-9 bg-primary/10 border border-primary/20 rounded-xl flex items-center justify-center shrink-0">
                <Shield className="h-5 w-5 text-primary" />
              </div>
              {!isSidebarCollapsed && (
                <div className="animate-fade-in">
                  <h1 className="font-bold text-sm tracking-wide leading-none">Backendify</h1>
                  <span className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">Customer Hub</span>
                </div>
              )}
            </div>
            
            <Button
              onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-foreground hidden md:flex shrink-0 rounded-lg hover:bg-muted/10"
              title={isSidebarCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            >
              {isSidebarCollapsed
                ? <PanelLeft className="h-4 w-4" />
                : <PanelLeftClose className="h-4 w-4" />
              }
            </Button>
          </div>

          {/* Navigation Links */}
          <nav className="space-y-1">
            {menuItems.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.path;
              return (
                <button
                  key={item.path}
                  onClick={() => router.push(item.path)}
                  className={`flex items-center gap-3 rounded-xl border transition-all text-left group ${
                    isSidebarCollapsed ? 'justify-center h-12 w-12 p-0 mx-auto' : 'justify-start px-4 py-3 w-full'
                  } ${
                    isActive
                      ? 'bg-primary/10 border-primary/30 text-primary font-semibold shadow-sm'
                      : 'bg-transparent border-transparent hover:bg-muted/10 text-muted-foreground hover:text-foreground'
                  }`}
                  title={isSidebarCollapsed ? item.name : undefined}
                >
                  <Icon className={`h-4.5 w-4.5 transition-colors shrink-0 ${
                    isActive ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground'
                  } ${isSidebarCollapsed ? 'mx-auto' : ''}`} />
                  {!isSidebarCollapsed && (
                    <div className="animate-fade-in truncate">
                      <div className="text-xs font-bold">{item.name}</div>
                      <div className="text-[9px] text-muted-foreground font-normal mt-0.5 group-hover:text-muted-foreground/80">{item.desc}</div>
                    </div>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* User Card */}
        <div className={`border-t border-border/40 bg-muted/5 ${isSidebarCollapsed ? 'p-1' : 'p-2'}`}>
          <div className={`flex items-center gap-2 p-2 rounded-xl bg-card/40 border border-border/20 ${
            isSidebarCollapsed ? 'justify-center flex-col' : 'justify-between'
          }`}>
            {!isSidebarCollapsed && (
              <div className="overflow-hidden animate-fade-in">
                <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Developer</div>
                <div className="text-xs font-semibold truncate text-foreground/90 max-w-[130px]">{email}</div>
              </div>
            )}
            <Button
              onClick={handleLogout}
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg shrink-0"
              title="Logout session"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </aside>

      {/* MAIN CONTAINER */}
      <div className="flex-1 flex flex-col h-screen overflow-y-auto">
        <main className="p-8 max-w-[1400px] w-full mx-auto flex-1">
          {children}
        </main>
      </div>
    </div>
  );
}
