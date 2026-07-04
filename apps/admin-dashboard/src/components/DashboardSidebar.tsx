'use client';

import React from 'react';
import { Button, Badge, Sidebar, cn } from '@monorepo/ui';
import { 
  ShieldAlert, 
  Layers, 
  Key, 
  Users, 
  FileSpreadsheet, 
  Sun, 
  Moon 
} from 'lucide-react';

interface DashboardSidebarProps {
  activeTab: 'dashboard' | 'clients' | 'users' | 'audit_logs';
  setActiveTab: (tab: 'dashboard' | 'clients' | 'users' | 'audit_logs') => void;
  wsStatus: string;
  adminEmail: string;
  theme: any;
  setTheme: (theme: any) => void;
  handleAdminLogout: () => void;
}

export function DashboardSidebar({
  activeTab,
  setActiveTab,
  wsStatus,
  adminEmail,
  theme,
  setTheme,
  handleAdminLogout,
}: DashboardSidebarProps) {
  const [isCollapsed, setIsCollapsed] = React.useState(false);

  const sidebarItems = [
    { label: 'Ecosystem Logs', icon: Layers, onClick: () => setActiveTab('dashboard'), isActive: activeTab === 'dashboard' },
    { label: 'OIDC Clients', icon: Key, onClick: () => setActiveTab('clients'), isActive: activeTab === 'clients' },
    { label: 'User Directory', icon: Users, onClick: () => setActiveTab('users'), isActive: activeTab === 'users' },
    { label: 'Security Audit', icon: FileSpreadsheet, onClick: () => setActiveTab('audit_logs'), isActive: activeTab === 'audit_logs' }
  ];

  const sidebarLogo = (
    <div className="flex items-center justify-between w-full gap-2">
      <div className="flex items-center gap-3 overflow-hidden">
        <div className="p-2.5 bg-primary/10 border border-primary/20 rounded-xl shrink-0">
          <ShieldAlert className="h-5 w-5 text-primary animate-pulse" />
        </div>
        {!isCollapsed && (
          <div className="animate-fade-in truncate">
            <h1 className="font-extrabold text-sm tracking-wide bg-gradient-to-r from-foreground to-foreground/80 bg-clip-text text-transparent uppercase">
              Backendify
            </h1>
            <span className="text-[10px] text-muted-foreground font-bold tracking-widest block uppercase">
              Admin Center
            </span>
          </div>
        )}
      </div>
      <Button
        onClick={() => setIsCollapsed(!isCollapsed)}
        variant="ghost"
        size="icon"
        className="h-8 w-8 text-muted-foreground hover:text-foreground hidden md:flex shrink-0 rounded-lg hover:bg-muted/10"
        title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
      >
        {isCollapsed ? <Sun className="h-4 w-4" style={{ display: 'none' }} /> : null} {/* dummy to avoid blank imports */}
        <Layers className="h-4 w-4" /> {/* replacing with standard layers icon or simple chevron/panel */}
      </Button>
    </div>
  );

  const sidebarFooter = (
    <div className="pt-4 border-t border-border/20 space-y-4 w-full overflow-hidden">
      {!isCollapsed && (
        <div className="p-3.5 rounded-xl bg-card/50 border border-border/45 backdrop-blur-md space-y-1.5 animate-fade-in">
          <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest block">WebSocket Hub</span>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-foreground">Telemetry Stream</span>
            <Badge variant={wsStatus === 'Connected' ? 'success' : 'destructive'} className="gap-1.5 select-none font-mono">
              <span className={`h-1.5 w-1.5 rounded-full ${
                wsStatus === 'Connected' ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'
              }`} />
              {wsStatus}
            </Badge>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {!isCollapsed && (
          <div className="text-[10px] font-semibold text-muted-foreground truncate animate-fade-in" title={adminEmail}>
            Logged in as: <strong className="text-foreground">{adminEmail}</strong>
          </div>
        )}
        <div className={cn("flex gap-2", isCollapsed ? "flex-col items-center" : "flex-row")}>
          <Button 
            onClick={handleAdminLogout}
            variant="outline"
            size="sm"
            className={cn("font-bold border-border/60 hover:bg-destructive hover:text-destructive-foreground transition-all duration-300", isCollapsed ? "h-9 w-9 p-0 rounded-lg" : "flex-1 h-8 text-[11px]")}
            title="Sign Out"
          >
            {isCollapsed ? <Layers className="h-4 w-4 text-destructive rotate-90" style={{ display: 'none' }} /> : null}
            {isCollapsed ? "🔑" : "Sign Out"}
          </Button>
          <Button
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            variant="outline"
            size="sm"
            className="h-8 w-8 p-0 border-border/60 flex items-center justify-center shrink-0 rounded-lg transition-all duration-300"
            title="Toggle Theme"
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5 text-foreground" /> : <Moon className="h-3.5 w-3.5 text-foreground" />}
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <Sidebar 
      items={sidebarItems} 
      logo={sidebarLogo} 
      footer={sidebarFooter} 
      isCollapsed={isCollapsed}
      className="w-full md:w-auto border-b md:border-b-0 md:border-r border-border/40 bg-card/45 backdrop-blur-xl flex flex-col justify-between p-4 h-auto md:h-screen md:sticky md:top-0 z-20 shadow-xl transition-all duration-300"
    />
  );
}
