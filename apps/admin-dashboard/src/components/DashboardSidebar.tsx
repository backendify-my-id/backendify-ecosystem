'use client';

import React from 'react';
import { Button, Sidebar, Theme } from '@monorepo/ui';
import {
  ShieldAlert,
  Key,
  Users,
  FileSpreadsheet,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeft,
  Shield,
  Music,
} from 'lucide-react';
import { TabType } from '../types';

/** Props for the DashboardSidebar navigation panel. */
interface DashboardSidebarProps {
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;
}

export function DashboardSidebar({
  activeTab,
  setActiveTab,
}: DashboardSidebarProps) {
  const [isCollapsed, setIsCollapsed] = React.useState(false);

  const sidebarItems = [
    { label: 'Ecosystem Logs', icon: LayoutDashboard, onClick: () => setActiveTab('dashboard'), isActive: activeTab === 'dashboard' },
    { label: 'OIDC Clients',   icon: Key,             onClick: () => setActiveTab('clients'),   isActive: activeTab === 'clients'   },
    { label: 'User Directory', icon: Users,            onClick: () => setActiveTab('users'),     isActive: activeTab === 'users'     },
    { label: 'Security Audit', icon: FileSpreadsheet,  onClick: () => setActiveTab('audit_logs'),isActive: activeTab === 'audit_logs'},
    { label: 'Gateway Security', icon: Shield,         onClick: () => setActiveTab('gateway'),   isActive: activeTab === 'gateway'   },
    { label: 'Music Catalog',  icon: Music,           onClick: () => setActiveTab('music'),     isActive: activeTab === 'music'     },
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
        className="h-8 w-8 text-muted-foreground hover:text-foreground hidden md:flex shrink-0 rounded-lg hover:bg-muted/10 items-center justify-center"
        title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
      >
        {isCollapsed
          ? <PanelLeft className="h-4 w-4" />
          : <PanelLeftClose className="h-4 w-4" />
        }
      </Button>
    </div>
  );

  const sidebarFooter = (
    <div className="pt-4 border-t border-border/20 w-full overflow-hidden" />
  );

  return (
    <Sidebar
      items={sidebarItems}
      logo={sidebarLogo}
      footer={sidebarFooter}
      isCollapsed={isCollapsed}
      className="w-full md:w-auto border-b md:border-b-0 md:border-r border-border/40 bg-card flex flex-col justify-between p-4 h-auto md:h-screen md:sticky md:top-0 z-20 shadow-xl"
    />
  );
}
