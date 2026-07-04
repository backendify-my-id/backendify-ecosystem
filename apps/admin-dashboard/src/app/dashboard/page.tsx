'use client';

import React from 'react';
import { useAdminDashboardContext } from '@/contexts/AdminDashboardContext';
import { EcosystemLogsTab } from '@/components/EcosystemLogsTab';

export default function DashboardOverviewPage() {
  const {
    liveRequests,
    liveWsConnections,
    users,
    clients,
    reqHistory,
    wsStatus,
    auditLogs,
    telemetryLogs,
    setTelemetryLogs
  } = useAdminDashboardContext();

  return (
    <EcosystemLogsTab
      liveRequests={liveRequests}
      liveWsConnections={liveWsConnections}
      usersCount={users.length}
      clientsCount={clients.length}
      reqHistory={reqHistory}
      wsStatus={wsStatus}
      auditLogs={auditLogs}
      telemetryLogs={telemetryLogs}
      setTelemetryLogs={setTelemetryLogs}
    />
  );
}
