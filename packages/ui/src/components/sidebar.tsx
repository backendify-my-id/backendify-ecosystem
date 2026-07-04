"use client";

import React from "react";
import { cn } from "../lib/utils";

export interface SidebarItem {
  label: string;
  href?: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick?: () => void;
  isActive?: boolean;
}

interface SidebarProps {
  items: SidebarItem[];
  logo: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  linkComponent?: React.ComponentType<any>;
  isCollapsed?: boolean;
}

export function Sidebar({ items, logo, footer, className, linkComponent, isCollapsed = false }: SidebarProps) {
  const LinkComponent = linkComponent || "a";

  return (
    <aside className={cn(
      "flex flex-col justify-between p-4 bg-card/45 backdrop-blur-xl border-r border-border/40 transition-all duration-300 shrink-0",
      isCollapsed ? "w-20" : "w-64",
      className
    )}>
      <div className="space-y-8">
        <div className={cn("px-2 flex items-center", isCollapsed ? "justify-center" : "justify-between")}>
          {logo}
        </div>
        <nav className="space-y-1">
          {items.map((item, idx) => {
            const isActive = item.isActive || false;
            const Icon = item.icon;

            const content = (
              <>
                <Icon className={cn("h-4.5 w-4.5 shrink-0", isCollapsed ? "mx-auto" : "")} />
                {!isCollapsed && <span className="animate-fade-in truncate">{item.label}</span>}
              </>
            );
            
            const itemClassName = cn(
              "flex items-center gap-3 text-xs font-bold transition-all duration-200 cursor-pointer rounded-xl border bg-transparent",
              isCollapsed ? "justify-center w-12 h-12 p-0 mx-auto" : "justify-start w-full px-4 py-3",
              isActive
                ? "bg-primary text-primary-foreground border-primary/40 shadow-lg shadow-primary/15"
                : "text-muted-foreground hover:text-foreground hover:bg-muted/40 border-transparent"
            );

            if (item.href) {
              return (
                <LinkComponent key={item.href || idx} href={item.href} className={itemClassName}>
                  {content}
                </LinkComponent>
              );
            }

            return (
              <button key={idx} onClick={item.onClick} className={itemClassName} type="button">
                {content}
              </button>
            );
          })}
        </nav>
      </div>
      {footer && <div className={cn("mt-8 md:mt-0", isCollapsed ? "mx-auto text-center" : "")}>{footer}</div>}
    </aside>
  );
}
