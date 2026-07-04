'use client';

import React, { createContext, useContext } from 'react';
import { useAdminDashboard } from '../hooks/use-admin-dashboard';

const AdminDashboardContext = createContext<ReturnType<typeof useAdminDashboard> | null>(null);

export function AdminDashboardProvider({ children }: { children: React.ReactNode }) {
  const value = useAdminDashboard();
  return (
    <AdminDashboardContext.Provider value={value}>
      {children}
    </AdminDashboardContext.Provider>
  );
}

export function useAdminDashboardContext() {
  const context = useContext(AdminDashboardContext);
  if (!context) {
    throw new Error('useAdminDashboardContext must be used within an AdminDashboardProvider');
  }
  return context;
}
