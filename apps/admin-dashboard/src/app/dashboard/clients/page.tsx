'use client';

import React from 'react';
import { useAdminDashboardContext } from '@/contexts/AdminDashboardContext';
import { ClientsTab } from '@/components/ClientsTab';

export default function ClientsPage() {
  const {
    showClientModal,
    setShowClientModal,
    newClientSecret,
    setNewClientSecret,
    newClientName,
    setNewClientName,
    newClientId,
    setNewClientId,
    newRedirectUrls,
    setNewRedirectUrls,
    handleCreateClient,
    dataLoading,
    clients,
    handleRegenerateSecret,
    handleDeleteClient,
    toast
  } = useAdminDashboardContext();

  return (
    <ClientsTab
      showClientModal={showClientModal}
      setShowClientModal={setShowClientModal}
      newClientSecret={newClientSecret}
      setNewClientSecret={setNewClientSecret}
      newClientName={newClientName}
      setNewClientName={setNewClientName}
      newClientId={newClientId}
      setNewClientId={setNewClientId}
      newRedirectUrls={newRedirectUrls}
      setNewRedirectUrls={setNewRedirectUrls}
      handleCreateClient={handleCreateClient}
      dataLoading={dataLoading}
      clients={clients}
      handleRegenerateSecret={handleRegenerateSecret}
      handleDeleteClient={handleDeleteClient}
      toast={toast}
    />
  );
}
