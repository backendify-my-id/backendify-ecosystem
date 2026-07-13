import React from 'react';
import { 
  Card, 
  CardHeader, 
  CardTitle, 
  CardDescription, 
  CardContent, 
  Badge, 
  Button, 
  DataTable, 
  Skeleton 
} from '@monorepo/ui';
import { Users, UserMinus } from 'lucide-react';
import { UserAccount } from '../types';

interface UsersTabProps {
  users: UserAccount[];
  dataLoading: boolean;
  adminEmail: string;
  handleUpdateUserRole: (id: string, role: string, promote: boolean) => void;
  handleUpdateUserStatus: (id: string, status: string) => void;
  handleUnlockUser: (id: string) => void;
  handleDeleteUser: (id: string) => void;
}

export function UsersTab({
  users,
  dataLoading,
  adminEmail,
  handleUpdateUserRole,
  handleUpdateUserStatus,
  handleUnlockUser,
  handleDeleteUser,
}: UsersTabProps) {
  const userColumns = [
    {
      header: "Email Address",
      accessorKey: "email",
      cell: (user: UserAccount) => (
        <span className="font-bold text-foreground/90 pl-2 text-xs">{user.email}</span>
      )
    },
    {
      header: "Roles",
      accessorKey: "roles",
      cell: (user: UserAccount) => (
        <div className="flex gap-1.5 flex-wrap">
          {user.roles?.map(r => (
            <Badge key={r} variant={r === 'admin' ? 'default' : r === 'idp_support' ? 'secondary' : 'outline'} className="text-[9px] px-2 py-0.5">
              {r}
            </Badge>
          ))}
        </div>
      )
    },
    {
      header: "Access Status",
      accessorKey: "status",
      cell: (user: UserAccount) => (
        <Badge variant={user.status === 'active' ? 'success' : 'destructive'} className="text-[9px] px-2 py-0.5">
          {user.status}
        </Badge>
      )
    },
    {
      header: "2FA Security",
      accessorKey: "mfa_enabled",
      cell: (user: UserAccount) => (
        <Badge variant={user.mfa_enabled ? 'info' : 'outline'} className="text-[9px] px-2 py-0.5 normal-case font-mono">
          {user.mfa_enabled ? 'TOTP Enabled' : 'Disabled'}
        </Badge>
      )
    },
    {
      header: "Management",
      accessorKey: "actions",
      cell: (user: UserAccount) => {
        const isAdminAccount = user.roles?.includes('admin');
        return (
          <div className="flex gap-2 justify-end items-center pr-2">
            <select
              defaultValue=""
              disabled={isAdminAccount && user.email === adminEmail}
              onChange={(e) => {
                if (e.target.value === 'promote-admin') handleUpdateUserRole(user.id, 'admin', true);
                if (e.target.value === 'demote-admin') handleUpdateUserRole(user.id, 'admin', false);
                if (e.target.value === 'promote-support') handleUpdateUserRole(user.id, 'idp_support', true);
                if (e.target.value === 'demote-support') handleUpdateUserRole(user.id, 'idp_support', false);
                e.target.value = '';
              }}
              className="bg-card text-foreground border border-border/40 rounded-lg px-2.5 py-1 text-xs outline-none focus:ring-1 focus:ring-ring select-none cursor-pointer"
            >
              <option value="" disabled>Modify Roles...</option>
              {!user.roles?.includes('admin') && <option value="promote-admin">Promote to Admin</option>}
              {user.roles?.includes('admin') && <option value="demote-admin">Remove Admin Role</option>}
              {!user.roles?.includes('idp_support') && <option value="promote-support">Add Support Role</option>}
              {user.roles?.includes('idp_support') && <option value="demote-support">Remove Support Role</option>}
            </select>

            {user.status === 'active' ? (
              <Button
                disabled={isAdminAccount}
                onClick={() => handleUpdateUserStatus(user.id, 'suspended')}
                variant="outline"
                size="sm"
                className="h-7 text-[10px] font-bold text-destructive border-destructive hover:bg-destructive/10"
              >
                Suspend
              </Button>
            ) : (
              <Button
                onClick={() => handleUpdateUserStatus(user.id, 'active')}
                variant="outline"
                size="sm"
                className="h-7 text-[10px] font-bold text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/10"
              >
                Activate
              </Button>
            )}

            <Button
              disabled={user.email === adminEmail}
              onClick={() => handleUnlockUser(user.id)}
              variant="outline"
              size="sm"
              className="h-7 text-[10px] font-bold border-border/60"
              title={user.email === adminEmail ? "You cannot unlock your own active account" : "Reset Login Lockouts"}
            >
              Unlock
            </Button>

            <button
              disabled={isAdminAccount}
              onClick={() => handleDeleteUser(user.id)}
              className="text-destructive hover:text-destructive/80 p-1 cursor-pointer transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
              title="Delete Account"
            >
              <UserMinus className="h-4.5 w-4.5" />
            </button>
          </div>
        );
      }
    }
  ];

  return (
    <Card className="bg-card/85 border-border/40 overflow-hidden shadow-lg">
      <CardHeader className="border-b border-border/20 pb-3">
        <CardTitle className="text-sm font-bold flex items-center gap-2">
          <Users className="h-4.5 w-4.5 text-primary" />
          User Accounts Registry
        </CardTitle>
        <CardDescription className="text-xs">Lock accounts, edit role associations, or delete records.</CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {dataLoading ? (
          <div className="p-6 space-y-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : (
          <DataTable columns={userColumns} data={users} />
        )}
      </CardContent>
    </Card>
  );
}
