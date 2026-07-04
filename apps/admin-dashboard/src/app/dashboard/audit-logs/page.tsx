'use client';

import React from 'react';
import { useAdminDashboardContext } from '@/contexts/AdminDashboardContext';
import { AuditLogsTab } from '@/components/AuditLogsTab';

export default function AuditLogsPage() {
  const {
    auditSearchQuery,
    setAuditSearchQuery,
    auditActionFilter,
    setAuditActionFilter,
    handleAuditSearchSubmit,
    dataLoading,
    auditLogs
  } = useAdminDashboardContext();

  return (
    <AuditLogsTab
      auditSearchQuery={auditSearchQuery}
      setAuditSearchQuery={setAuditSearchQuery}
      auditActionFilter={auditActionFilter}
      setAuditActionFilter={setAuditActionFilter}
      handleAuditSearchSubmit={handleAuditSearchSubmit}
      dataLoading={dataLoading}
      auditLogs={auditLogs}
    />
  );
}
