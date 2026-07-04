import React from 'react';
import { 
  Button, 
  Card, 
  CardHeader, 
  CardTitle, 
  CardContent, 
  Input, 
  Badge, 
  DataTable, 
  Skeleton, 
  Tooltip 
} from '@monorepo/ui';
import { Search, Filter, FileSpreadsheet } from 'lucide-react';
import { AuditLog } from '../types';

interface AuditLogsTabProps {
  auditSearchQuery: string;
  setAuditSearchQuery: (query: string) => void;
  auditActionFilter: string;
  setAuditActionFilter: (filter: string) => void;
  handleAuditSearchSubmit: (e: React.FormEvent) => void;
  dataLoading: boolean;
  auditLogs: AuditLog[];
}

export function AuditLogsTab({
  auditSearchQuery,
  setAuditSearchQuery,
  auditActionFilter,
  setAuditActionFilter,
  handleAuditSearchSubmit,
  dataLoading,
  auditLogs,
}: AuditLogsTabProps) {
  const auditColumns = [
    {
      header: "Timestamp",
      accessorKey: "timestamp",
      cell: (log: AuditLog) => (
        <span className="text-zinc-500 whitespace-nowrap pl-2">{new Date(log.timestamp).toLocaleString()}</span>
      )
    },
    {
      header: "Actor ID / Hash",
      accessorKey: "actor_id",
      cell: (log: AuditLog) => (
        <span className="py-1 font-semibold text-primary max-w-[150px] truncate block cursor-help">
          <Tooltip content={log.actor_id || log.email_hash || 'system'} delay={200}>
            <span>{log.actor_id || log.email_hash || 'system'}</span>
          </Tooltip>
        </span>
      )
    },
    {
      header: "Action Code",
      accessorKey: "action",
      cell: (log: AuditLog) => {
        const isFailed = log.action.includes('FAILED');
        const isSuccess = log.action.includes('SUCCESS');
        return (
          <Badge variant={isFailed ? 'destructive' : isSuccess ? 'success' : 'default'} className="text-[9px] px-2 py-0.5">
            {log.action}
          </Badge>
        );
      }
    },
    {
      header: "IP Address",
      accessorKey: "ip_address",
      cell: (log: AuditLog) => (
        <span className="text-slate-300">{log.ip_address || '127.0.0.1'}</span>
      )
    },
    {
      header: "Details",
      accessorKey: "details",
      cell: (log: AuditLog) => (
        <span className="text-zinc-400 break-all max-w-[280px] block">{log.details || '-'}</span>
      )
    }
  ];

  return (
    <div className="space-y-4">
      {/* Filters Form */}
      <form onSubmit={handleAuditSearchSubmit} className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
          <Input
            type="text"
            placeholder="Search audit details or actor ID..."
            value={auditSearchQuery}
            onChange={(e) => setAuditSearchQuery(e.target.value)}
            className="pl-9 h-11"
          />
        </div>
        
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <select
            value={auditActionFilter}
            onChange={(e) => setAuditActionFilter(e.target.value)}
            className="h-11 px-3 rounded-xl border border-border/40 bg-card/30 text-foreground text-xs outline-none focus:ring-2 focus:ring-primary focus:border-transparent backdrop-blur-md select-none cursor-pointer"
          >
            <option value="">All Security Actions</option>
            <option value="LOGIN_SUCCESS">LOGIN_SUCCESS</option>
            <option value="LOGIN_FAILED">LOGIN_FAILED</option>
            <option value="MFA_ENABLED">MFA_ENABLED</option>
            <option value="REGISTER_SUCCESS">REGISTER_SUCCESS</option>
            <option value="PASSWORD_RESET_SUCCESS">PASSWORD_RESET_SUCCESS</option>
            <option value="EMAIL_CHANGE_SUCCESS">EMAIL_CHANGE_SUCCESS</option>
          </select>
        </div>
        
        <Button type="submit" className="h-11 text-xs font-bold px-5">Filter Logs</Button>
      </form>

      {/* Audit Logs Table */}
      <Card className="bg-card/30 border-border/40 backdrop-blur-md overflow-hidden shadow-lg">
        <CardHeader className="border-b border-border/20 pb-3">
          <CardTitle className="text-sm font-bold flex items-center gap-2 text-foreground">
            <FileSpreadsheet className="h-4.5 w-4.5 text-primary" />
            Security Log Registry
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {dataLoading ? (
            <div className="p-6 space-y-2">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          ) : auditLogs.length > 0 ? (
            <div className="font-mono text-[11px]">
              <DataTable columns={auditColumns} data={auditLogs} />
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground text-xs font-semibold">
              No matching security audit logs found.
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
