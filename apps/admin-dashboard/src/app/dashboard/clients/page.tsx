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
    newRedirectUrls,
    setNewRedirectUrls,
    handleCreateClient,
    handleUpdateClient,
    dataLoading,
    clients,
    handleRegenerateSecret,
    handleDeleteClient,
    toast,
    newClientPkce,
    setNewClientPkce,
    editingClient,
    setEditingClient
  } = useAdminDashboardContext();

  return (
    <ClientsTab
      showClientModal={showClientModal}
      setShowClientModal={setShowClientModal}
      newClientSecret={newClientSecret}
      setNewClientSecret={setNewClientSecret}
      newClientName={newClientName}
      setNewClientName={setNewClientName}
      newRedirectUrls={newRedirectUrls}
      setNewRedirectUrls={setNewRedirectUrls}
      handleCreateClient={handleCreateClient}
      handleUpdateClient={handleUpdateClient}
      dataLoading={dataLoading}
      clients={clients}
      handleRegenerateSecret={handleRegenerateSecret}
      handleDeleteClient={handleDeleteClient}
      toast={toast}
      newClientPkce={newClientPkce}
      setNewClientPkce={setNewClientPkce}
      editingClient={editingClient}
      setEditingClient={setEditingClient}
    />
  );
}
