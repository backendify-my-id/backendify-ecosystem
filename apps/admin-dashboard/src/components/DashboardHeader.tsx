'use client';

import React from 'react';
import { Input } from '@monorepo/ui';
import { Search } from 'lucide-react';
import { API_URL } from '@/lib/api';

interface DashboardHeaderProps {
  activeTab: 'dashboard' | 'clients' | 'users' | 'audit_logs';
  adminEmail: string;
}

export function DashboardHeader({ activeTab, adminEmail }: DashboardHeaderProps) {
  const nodeAddress = API_URL.replace(/^https?:\/\//, '');

  return (
    <header className="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-border/40 pb-5 gap-4">
      <div className="space-y-1">
        {/* Breadcrumbs */}
        <div className="flex items-center gap-1.5 text-[10px] font-semibold text-muted-foreground uppercase tracking-widest">
          <span>Dashboard</span>
          <span>/</span>
          <span className="text-foreground">
            {activeTab === 'dashboard' && 'Ecosystem Logs'}
            {activeTab === 'clients' && 'OIDC Clients'}
            {activeTab === 'users' && 'User Directory'}
            {activeTab === 'audit_logs' && 'Security Audit'}
          </span>
        </div>
        <h2 className="text-xl font-extrabold tracking-tight text-foreground">
          {activeTab === 'dashboard' && 'Telemetry Mission Control'}
          {activeTab === 'clients' && 'Client Applications (OIDC)'}
          {activeTab === 'users' && 'User Directory Management'}
          {activeTab === 'audit_logs' && 'Security Audit Log Center'}
        </h2>
      </div>

      <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
        {/* Search Input */}
        <div className="relative flex-1 sm:flex-initial">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input 
            className="pl-8 h-9 text-xs w-full sm:w-60 bg-card/40 border-border/60 placeholder:text-muted-foreground/70" 
            placeholder="Search metrics or profiles..." 
          />
        </div>
        
        {/* Local Node stats */}
        <div className="text-[10px] bg-muted/40 border border-border/40 px-2.5 py-1.5 rounded-lg text-muted-foreground font-bold tracking-wide hidden sm:block">
          Node: <span className="font-mono text-primary">{nodeAddress}</span>
        </div>

        {/* Profile Avatar */}
        <div className="h-9 w-9 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center font-bold text-xs text-primary cursor-pointer hover:bg-primary/20 transition-all select-none" title={`Logged in as ${adminEmail}`}>
          AD
        </div>
      </div>
    </header>
  );
}
