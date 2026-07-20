'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Input, Button } from '@monorepo/ui';
import { Search, Bell, CheckCheck, Loader2, User, LogOut, ChevronDown, Sun, Moon } from 'lucide-react';
import { API_URL } from '@/lib/api';
import { TabType } from '../types';
import { useAdminDashboardContext } from '@/contexts/AdminDashboardContext';

interface DashboardHeaderProps {
  activeTab: TabType;
  adminEmail: string;
}

export function DashboardHeader({ activeTab, adminEmail }: DashboardHeaderProps) {
  const router = useRouter();
  const nodeAddress = API_URL.replace(/^https?:\/\//, '');
  const {
    notifications,
    loadingNotifications,
    handleMarkAllNotificationsRead,
    handleAdminLogout,
    profile,
    theme,
    setTheme,
  } = useAdminDashboardContext();

  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  const unreadCount = notifications.filter((n) => n.unread).length;

  const fullName = profile?.profile?.FullName || 'Administrator';
  const avatarInitials = fullName
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <header className="flex flex-row justify-between items-center gap-3 w-full">
      <div className="space-y-0.5 min-w-0 flex-1">
        {/* Breadcrumbs */}
        <div className="flex items-center gap-1.5 text-[10px] font-semibold text-muted-foreground uppercase tracking-widest">
          <span className="hidden sm:inline">Dashboard</span>
          <span className="hidden sm:inline">/</span>
          <span className="text-foreground">
            {activeTab === 'dashboard' && 'Ecosystem Logs'}
            {activeTab === 'clients' && 'OIDC Clients'}
            {activeTab === 'users' && 'User Directory'}
            {activeTab === 'audit_logs' && 'Security Audit'}
            {activeTab === 'profile' && 'My Profile'}
            {activeTab === 'gateway' && 'Gateway Security'}
            {activeTab === 'music' && 'Music Catalog'}
          </span>
        </div>
        <h2 className="text-base md:text-xl font-extrabold tracking-tight text-foreground truncate">
          {activeTab === 'dashboard' && 'Telemetry Mission Control'}
          {activeTab === 'clients' && 'Client Applications (OIDC)'}
          {activeTab === 'users' && 'User Directory Management'}
          {activeTab === 'audit_logs' && 'Security Audit Log Center'}
          {activeTab === 'profile' && 'Admin Account Settings'}
          {activeTab === 'gateway' && 'API Gateway Security'}
          {activeTab === 'music' && 'Music Content & Catalog Management'}
        </h2>
      </div>

      <div className="flex items-center gap-1.5 shrink-0 relative">
        {/* Search Input — hidden on mobile */}
        <div className="relative hidden lg:flex">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            className="pl-8 h-9 text-xs w-52 bg-card/40 border-border/60 placeholder:text-muted-foreground/70"
            placeholder="Search metrics or profiles..."
          />
        </div>

        {/* Local Node stats — hidden on mobile */}
        <div className="text-[10px] bg-muted/40 border border-border/40 px-2.5 py-1.5 rounded-lg text-muted-foreground font-bold tracking-wide hidden xl:block">
          Node: <span className="font-mono text-primary">{nodeAddress}</span>
        </div>

        {/* ── Notifications Popover ── */}
        <div className="relative">
          <Button
            onClick={() => { setIsNotifOpen(!isNotifOpen); setIsProfileOpen(false); }}
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground hover:text-foreground rounded-lg hover:bg-muted/10 relative"
            title="Notifications Hub"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[9px] font-bold text-primary-foreground animate-pulse">
                {unreadCount}
              </span>
            )}
          </Button>

          {isNotifOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setIsNotifOpen(false)} />
              <div className="fixed md:absolute right-2 md:right-0 left-2 md:left-auto top-[72px] md:top-auto md:mt-2 w-auto md:w-80 bg-card/95 border border-border/60 rounded-2xl shadow-2xl backdrop-blur-xl z-50 p-4 space-y-4 animate-in fade-in slide-in-from-top-2 duration-200">
                <div className="flex items-center justify-between border-b border-border/20 pb-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-foreground">
                    Notifications
                  </h3>
                  {unreadCount > 0 && (
                    <button
                      onClick={handleMarkAllNotificationsRead}
                      className="text-[10px] font-bold text-primary hover:text-primary/80 flex items-center gap-1"
                    >
                      <CheckCheck className="h-3 w-3" />
                      Mark all read
                    </button>
                  )}
                </div>

                <div className="max-h-[220px] overflow-y-auto space-y-2 pr-1">
                  {loadingNotifications ? (
                    <div className="flex items-center justify-center py-6 text-muted-foreground text-xs gap-2">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Syncing...
                    </div>
                  ) : notifications.length > 0 ? (
                    notifications.map((notif) => (
                      <div
                        key={notif.id}
                        className={`p-2.5 rounded-xl border text-xs ${
                          notif.unread
                            ? 'bg-primary/5 border-primary/20 text-foreground font-semibold'
                            : 'bg-muted/5 border-border/10 text-muted-foreground'
                        }`}
                      >
                        <p className="leading-relaxed break-words">{notif.text}</p>
                        <span className="text-[9px] text-muted-foreground block mt-1">
                          {new Date(notif.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-8 text-muted-foreground text-xs">
                      No notifications yet.
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Theme mode toggle button */}
        <Button
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-muted-foreground hover:text-foreground rounded-lg hover:bg-muted/10 flex items-center justify-center"
          title="Toggle Theme"
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </Button>

        {/* ── Profile Avatar + Dropdown ── */}
        <div className="relative">
          <button
            onClick={() => { setIsProfileOpen(!isProfileOpen); setIsNotifOpen(false); }}
            className="flex items-center gap-1.5 rounded-xl px-2 py-1.5 hover:bg-muted/20 border border-transparent hover:border-border/40 cursor-pointer select-none"
          >
            {/* Avatar circle */}
            <div
              className="h-7 w-7 rounded-full bg-primary/10 border border-primary/30 flex items-center justify-center font-bold text-xs text-primary shrink-0"
              title={`Logged in as ${adminEmail}`}
            >
              {avatarInitials}
            </div>
            <ChevronDown
              className={`h-3 w-3 text-muted-foreground hidden sm:block ${isProfileOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {isProfileOpen && (
            <>
              {/* Backdrop */}
              <div className="fixed inset-0 z-40" onClick={() => setIsProfileOpen(false)} />

              {/* Dropdown */}
              <div className="absolute right-0 mt-2 w-64 bg-card/95 border border-border/60 rounded-2xl shadow-2xl backdrop-blur-xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
                {/* Identity block */}
                <div className="p-4 border-b border-border/20 space-y-1">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-full bg-primary/10 border border-primary/30 flex items-center justify-center font-bold text-sm text-primary shrink-0">
                      {avatarInitials}
                    </div>
                    <div className="overflow-hidden">
                      <p className="text-sm font-bold text-foreground truncate">{fullName}</p>
                      <p className="text-[11px] text-muted-foreground truncate">{adminEmail}</p>
                    </div>
                  </div>
                </div>

                {/* Menu Items */}
                <div className="p-1.5 space-y-0.5">
                  <button
                    onClick={() => { setIsProfileOpen(false); router.push('/dashboard/profile'); }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-foreground hover:bg-primary/5 hover:text-primary font-medium text-left"
                  >
                    <User className="h-4 w-4 shrink-0 opacity-70" />
                    My Profile
                  </button>

                  <div className="h-px bg-border/30 my-1" />

                  <button
                    onClick={() => { setIsProfileOpen(false); handleAdminLogout(); }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-destructive hover:bg-destructive/10 font-medium text-left"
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
  );
}
