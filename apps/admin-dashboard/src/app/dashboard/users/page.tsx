'use client';

import React from 'react';
import { useAdminDashboardContext } from '@/contexts/AdminDashboardContext';
import { UsersTab } from '@/components/UsersTab';

export default function UsersPage() {
  const {
    users,
    dataLoading,
    adminEmail,
    handleUpdateUserRole,
    handleUpdateUserStatus,
    handleUnlockUser,
    handleDeleteUser
  } = useAdminDashboardContext();

  return (
    <UsersTab
      users={users}
      dataLoading={dataLoading}
      adminEmail={adminEmail}
      handleUpdateUserRole={handleUpdateUserRole}
      handleUpdateUserStatus={handleUpdateUserStatus}
      handleUnlockUser={handleUnlockUser}
      handleDeleteUser={handleDeleteUser}
    />
  );
}
