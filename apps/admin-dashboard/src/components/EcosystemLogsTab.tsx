import React from 'react';
import { 
  Card, 
  CardHeader, 
  CardTitle, 
  CardDescription, 
  CardContent, 
  Badge 
} from '@monorepo/ui';
import { Activity, Layers, Users, Key } from 'lucide-react';
import { AuditLog } from '../types';
import { API_URL } from '@/lib/api';

interface EcosystemLogsTabProps {
  liveRequests: number;
  liveWsConnections: number;
  usersCount: number;
  clientsCount: number;
  reqHistory: number[];
  wsStatus: string;
  auditLogs: AuditLog[];
  telemetryLogs: { time: string; service: string; msg: string }[];
  setTelemetryLogs: React.Dispatch<React.SetStateAction<{ time: string; service: string; msg: string }[]>>;
}

export function EcosystemLogsTab({
  liveRequests,
  liveWsConnections,
  usersCount,
  clientsCount,
  reqHistory,
  wsStatus,
  auditLogs,
  telemetryLogs,
  setTelemetryLogs,
}: EcosystemLogsTabProps) {
  const backendPort = API_URL.split(':').pop() || '8600';

  // Render area chart points for SVG telemetry
  const svgWidth = 500;
  const svgHeight = 150;
  const maxVal = Math.max(...reqHistory, 10);
  const points = reqHistory.map((val, index) => {
    const x = (index / (reqHistory.length - 1)) * svgWidth;
    const y = svgHeight - (val / maxVal) * (svgHeight - 30) - 15;
    return { x, y };
  });

  const pathData = points.reduce((acc, p, i) => {
    return i === 0 ? `M ${p.x} ${p.y}` : `${acc} L ${p.x} ${p.y}`;
  }, "");

  const areaData = points.length > 0
    ? `${pathData} L ${points[points.length - 1].x} ${svgHeight} L ${points[0].x} ${svgHeight} Z`
    : "";

  return (
    <div className="space-y-6">
      {/* Stats Summary row */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <Card className="relative overflow-hidden bg-card/30 border-border/40 backdrop-blur-md hover:scale-[1.02] hover:border-primary/45 hover:shadow-[0_8px_24px_rgba(99,102,241,0.1)] transition-all duration-300">
          <div className="absolute top-0 right-0 w-24 h-24 bg-primary/5 rounded-full blur-2xl pointer-events-none" />
          <CardHeader className="pb-1.5">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">OIDC Live Load</span>
              <div className="p-1.5 bg-primary/10 rounded-lg text-primary border border-primary/10">
                <Activity className="h-4 w-4 animate-pulse" />
              </div>
            </div>
            <CardTitle className="text-3xl font-extrabold text-foreground pt-3 tracking-tight">
              {liveRequests} <span className="text-xs text-muted-foreground font-normal">reqs/sec</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-[11px] text-muted-foreground">Real-time Gateway Request Load</span>
          </CardContent>
        </Card>
        
        <Card className="relative overflow-hidden bg-card/30 border-border/40 backdrop-blur-md hover:scale-[1.02] hover:border-secondary/45 hover:shadow-[0_8px_24px_rgba(124,58,237,0.1)] transition-all duration-300">
          <div className="absolute top-0 right-0 w-24 h-24 bg-secondary/5 rounded-full blur-2xl pointer-events-none" />
          <CardHeader className="pb-1.5">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Telemetry WS</span>
              <div className="p-1.5 bg-secondary/10 rounded-lg text-secondary border border-secondary/10">
                <Layers className="h-4 w-4" />
              </div>
            </div>
            <CardTitle className="text-3xl font-extrabold text-foreground pt-3 tracking-tight">
              {liveWsConnections} <span className="text-xs text-muted-foreground font-normal">client(s)</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-[11px] text-muted-foreground">Connected to WebSocket telemetry hub</span>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden bg-card/30 border-border/40 backdrop-blur-md hover:scale-[1.02] hover:border-emerald-500/35 hover:shadow-[0_8px_24px_rgba(16,185,129,0.06)] transition-all duration-300">
          <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 rounded-full blur-2xl pointer-events-none" />
          <CardHeader className="pb-1.5">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">User Registry</span>
              <div className="p-1.5 bg-emerald-500/10 rounded-lg text-emerald-400 border border-emerald-500/10">
                <Users className="h-4 w-4" />
              </div>
            </div>
            <CardTitle className="text-3xl font-extrabold text-foreground pt-3 tracking-tight">
              {usersCount} <span className="text-xs text-muted-foreground font-normal">registered</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-[11px] text-muted-foreground">Total users stored in postgres</span>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden bg-card/30 border-border/40 backdrop-blur-md hover:scale-[1.02] hover:border-cyan-500/35 hover:shadow-[0_8px_24px_rgba(6,182,212,0.06)] transition-all duration-300">
          <div className="absolute top-0 right-0 w-24 h-24 bg-cyan-500/5 rounded-full blur-2xl pointer-events-none" />
          <CardHeader className="pb-1.5">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">OIDC Clients</span>
              <div className="p-1.5 bg-cyan-500/10 rounded-lg text-cyan-400 border border-cyan-500/10">
                <Key className="h-4 w-4" />
              </div>
            </div>
            <CardTitle className="text-3xl font-extrabold text-foreground pt-3 tracking-tight">
              {clientsCount} <span className="text-xs text-muted-foreground font-normal">configured</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-[11px] text-muted-foreground">Authorized client applications</span>
          </CardContent>
        </Card>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* SVG Area Line Chart Card */}
        <Card className="bg-card/30 border-border/40 backdrop-blur-md shadow-lg overflow-hidden lg:col-span-8 flex flex-col justify-between">
          <CardHeader className="pb-2 flex flex-row items-center justify-between border-b border-border/20 space-y-0">
            <div>
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Activity className="h-4 w-4 text-primary animate-pulse" />
                Live Request Traffic Telemetry
              </CardTitle>
              <CardDescription className="text-xs">OIDC Authorization endpoint load in real-time</CardDescription>
            </div>
            <div className="text-[10px] font-mono font-bold bg-primary/10 border border-primary/20 text-primary px-2.5 py-0.5 rounded">
              Peak: {maxVal} reqs/sec
            </div>
          </CardHeader>
          <CardContent className="pt-6 flex-1 flex items-center justify-center">
            <div className="w-full relative">
              <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="w-full h-auto overflow-visible select-none">
                <defs>
                  <linearGradient id="line-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(var(--primary))" />
                    <stop offset="100%" stopColor="hsl(var(--secondary))" />
                  </linearGradient>
                  <linearGradient id="area-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.25" />
                    <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0.00" />
                  </linearGradient>
                </defs>
                {/* Grid lines */}
                <line x1="0" y1={svgHeight * 0.25} x2={svgWidth} y2={svgHeight * 0.25} stroke="currentColor" className="text-border/30" strokeDasharray="3 3" />
                <line x1="0" y1={svgHeight * 0.5} x2={svgWidth} y2={svgHeight * 0.5} stroke="currentColor" className="text-border/30" strokeDasharray="3 3" />
                <line x1="0" y1={svgHeight * 0.75} x2={svgWidth} y2={svgHeight * 0.75} stroke="currentColor" className="text-border/30" strokeDasharray="3 3" />
                
                {/* Glowing Area Fill & Path Line */}
                <path d={areaData} fill="url(#area-grad)" />
                <path d={pathData} fill="none" stroke="url(#line-grad)" strokeWidth="2.5" strokeLinecap="round" className="drop-shadow-[0_2px_10px_rgba(99,102,241,0.4)]" />
                
                {/* Pulsing indicator dot on the latest metric point */}
                {points.length > 0 && (
                  <>
                    <circle cx={points[points.length - 1].x} cy={points[points.length - 1].y} r="6" className="fill-primary/40 animate-ping" />
                    <circle cx={points[points.length - 1].x} cy={points[points.length - 1].y} r="3.5" className="fill-primary stroke-background stroke-2" />
                  </>
                )}
              </svg>
            </div>
          </CardContent>
        </Card>

        {/* Health Summary & Recent Activity feeds */}
        <div className="lg:col-span-4 space-y-6 flex flex-col justify-between">
          <Card className="bg-card/30 border-border/40 backdrop-blur-md shadow-lg">
            <CardHeader className="border-b border-border/20 pb-3">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Activity className="h-4 w-4 text-primary" />
                Gateways Status Monitor
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 pt-4">
              {[
                { name: 'goceg-gateway', status: 'ONLINE', port: '8601' },
                { name: 'identity-provider', status: 'ONLINE', port: backendPort },
                { name: 'storage-gateway', status: 'ONLINE', port: '8082' },
                { name: 'payment-gateway', status: 'ONLINE', port: '8083' }
              ].map(svc => (
                <div key={svc.name} className="flex justify-between items-center p-2.5 rounded-xl bg-card/20 border border-border/40 backdrop-blur-sm hover:border-primary/25 hover:bg-card/40 transition-all duration-200">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-background/60 border border-border/30 rounded-lg">
                      <Activity className="h-3.5 w-3.5 text-muted-foreground" />
                    </div>
                    <div>
                      <span className="font-bold text-[11px] block text-foreground">{svc.name}</span>
                      <span className="text-[9px] text-muted-foreground font-mono">Port {svc.port}</span>
                    </div>
                  </div>
                  <Badge variant="success" className="gap-1.5 text-[9px] px-2 py-0.5 font-mono">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    {svc.status}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="bg-card/30 border-border/40 backdrop-blur-md shadow-lg flex-1">
            <CardHeader className="border-b border-border/20 pb-3">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" />
                Recent Activity Feed
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-3.5">
              {auditLogs.slice(0, 3).map((log, idx) => {
                const initials = log.action.split('_').map(word => word[0]).join('').substring(0, 2);
                const isError = log.action.includes('FAILED') || log.action.includes('ERROR');
                return (
                  <div key={log.id || idx} className="flex items-center gap-3">
                    <div className={`h-8 w-8 rounded-full flex items-center justify-center font-bold text-[10px] shrink-0 border ${
                      isError 
                        ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' 
                        : 'bg-primary/10 text-primary border-primary/20'
                    }`}>
                      {initials || 'AC'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <span className="font-bold text-[11px] block text-foreground truncate" title={log.details || log.action}>{log.details || log.action}</span>
                      <span className="text-[9px] text-muted-foreground block truncate">{log.actor_id || log.email_hash || 'system'} • {log.ip_address}</span>
                    </div>
                    <div className="text-[9px] text-muted-foreground whitespace-nowrap font-medium pr-1">
                      {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                );
              })}
              {auditLogs.length === 0 && (
                <div className="text-center py-6 text-xs text-muted-foreground font-semibold">No recent activity logs available.</div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* WebSocket stream logs console */}
      <Card className="bg-card/30 border-border/40 backdrop-blur-md shadow-lg overflow-hidden w-full">
        <CardHeader className="bg-muted/50 border-b border-border/25 py-3 px-4 flex justify-between items-center flex-row space-y-0">
          <div className="flex items-center gap-2">
            <div className="flex gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500/70 block" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500/70 block" />
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/70 block" />
            </div>
            <span className="text-[10px] font-mono font-bold text-muted-foreground ml-3 uppercase tracking-wider flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
              Live telemetry stream console
            </span>
          </div>
          <button 
            onClick={() => setTelemetryLogs([{ time: new Date().toLocaleTimeString(), service: 'System', msg: 'Logs cleared.' }])}
            className="text-[10px] font-mono font-bold text-muted-foreground hover:text-foreground hover:underline bg-transparent border-0 cursor-pointer"
          >
            Clear Console
          </button>
        </CardHeader>
        <CardContent className="p-0">
          <div className="font-mono text-xs bg-[#030304]/80 p-4 h-[350px] overflow-y-auto space-y-2 scrollbar-thin scrollbar-thumb-zinc-800 scrollbar-track-transparent">
            {telemetryLogs.map((log, idx) => {
              let serviceColor = "text-amber-400";
              if (log.service.toLowerCase() === "websocket") serviceColor = "text-fuchsia-400";
              if (log.service.toLowerCase() === "gateway") serviceColor = "text-indigo-400";
              if (log.service.toLowerCase() === "system") serviceColor = "text-slate-400";

              return (
                <div key={idx} className="border-b border-white/[0.02] pb-1 flex items-start gap-3">
                  <span className="text-zinc-600 select-none">[{log.time}]</span>
                  <span className={`${serviceColor} font-bold select-none min-w-[80px]`}>
                    [{log.service.toUpperCase()}]
                  </span>
                  <span className="text-zinc-300 break-all flex-1">{log.msg}</span>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
