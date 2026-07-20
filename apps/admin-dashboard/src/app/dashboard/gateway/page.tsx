'use client';

import React, { useState, useEffect } from 'react';
import { useAdminDashboardContext } from '@/contexts/AdminDashboardContext';
import { API_URL } from '@/lib/api';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, Badge, Button, Input, Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@monorepo/ui';
import { Activity, ShieldAlert, Ban, Unlock, RefreshCw, Key, Layers, Plus, Trash2, Users, Sliders, CreditCard, HardDrive, FileText, CheckCircle2 } from 'lucide-react';

interface CircuitBreakerInfo {
  prefix: string;
  state: 'CLOSED' | 'OPEN' | 'HALF-OPEN';
  failure_count: number;
  success_count: number;
  last_state_change: string;
}

interface GatewayRoute {
  ID?: number;
  Prefix: string;
  Target: string;
  ServiceName: string;
  CanaryTarget: string;
  CanaryWeight: number;
}

interface APIKey {
  Key: string;
  ConsumerID: string;
  IsActive: boolean;
  Scopes: string;
}

interface Consumer {
  ID: string;
  Email: string;
  Tier: string;
  APIKeys: APIKey[];
}

interface Transaction {
  id: string;
  order_id: string;
  amount: number;
  status: string;
  created_at: string;
}

interface StorageObject {
  key: string;
  size: number;
  last_modified: string;
}

export default function GatewaySecurityPage() {
  const { token, setErrorMsg, setSuccessMsg } = useAdminDashboardContext();
  const [breakers, setBreakers] = useState<CircuitBreakerInfo[]>([]);
  const [blockedIps, setBlockedIps] = useState<string[]>([]);
  const [routes, setRoutes] = useState<GatewayRoute[]>([]);
  const [consumers, setConsumers] = useState<Consumer[]>([]);
  const [consumerUsages, setConsumerUsages] = useState<Record<string, number>>({});
  
  // Confirmation Modal States
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmTitle, setConfirmTitle] = useState('');
  const [confirmDesc, setConfirmDesc] = useState('');
  const [confirmAction, setConfirmAction] = useState<(() => void) | null>(null);

  const askConfirmation = (title: string, desc: string, action: () => void) => {
    setConfirmTitle(title);
    setConfirmDesc(desc);
    setConfirmAction(() => action);
    setConfirmOpen(true);
  };
  
  // Phase 4 States
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [storageObjects, setStorageObjects] = useState<StorageObject[]>([]);
  const [oidcClients, setOidcClients] = useState<any[]>([]);

  // Forms states
  const [newIp, setNewIp] = useState('');
  const [newPrefix, setNewPrefix] = useState('');
  const [newTarget, setNewTarget] = useState('');
  const [newServiceName, setNewServiceName] = useState('');
  const [newCanaryTarget, setNewCanaryTarget] = useState('');
  const [newCanaryWeight, setNewCanaryWeight] = useState(0);

  const [devEmail, setDevEmail] = useState('');
  const [devTier, setDevTier] = useState('free');
  
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const baseGatewayUrl = API_URL.replace('/api/auth', '');

  const fetchData = async () => {
    if (!token) return;
    try {
      // 1. Fetch Circuit Breakers
      const cbRes = await fetch(`${baseGatewayUrl}/api/gateway/circuit-breakers`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (cbRes.ok) {
        const cbData = await cbRes.json();
        setBreakers(cbData);
      }

      // 2. Fetch Firewall Blocklist
      const fwRes = await fetch(`${baseGatewayUrl}/api/gateway/firewall`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (fwRes.ok) {
        const fwData = await fwRes.json();
        setBlockedIps(fwData);
      }

      // 3. Fetch Dynamic Routes
      const rtRes = await fetch(`${baseGatewayUrl}/api/gateway/routes`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (rtRes.ok) {
        const rtData = await rtRes.json();
        setRoutes(rtData);
      }

      // 4. Fetch Consumers & Keys
      const csRes = await fetch(`${baseGatewayUrl}/api/gateway/consumers`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (csRes.ok) {
        const csData = await csRes.json();
        setConsumers(csData);

        // Fetch usages for each consumer
        for (const c of csData) {
          const usRes = await fetch(`${baseGatewayUrl}/api/gateway/usage?id=${c.ID}`, {
            headers: { 'Authorization': `Bearer ${token}` }
          });
          if (usRes.ok) {
            const usData = await usRes.json();
            setConsumerUsages(prev => ({
              ...prev,
              [c.ID]: usData.current_month_hits
            }));
          }
        }
      }

      // 5. Fetch Financial Transactions (Phase 4)
      const txRes = await fetch(`${baseGatewayUrl}/api/gateway/transactions`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (txRes.ok) {
        const txData = await txRes.json();
        setTransactions(txData);
      }

      // 6. Fetch Storage Objects (Phase 4)
      const stRes = await fetch(`${baseGatewayUrl}/api/gateway/storage/objects`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (stRes.ok) {
        const stData = await stRes.json();
        setStorageObjects(stData);
      }

      // 7. Fetch OIDC Clients to map S3 storage objects to apps
      const clientsRes = await fetch(`${baseGatewayUrl}/api/auth/api/admin/clients`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (clientsRes.ok) {
        const clientsData = await clientsRes.json();
        setOidcClients(clientsData.data || []);
      }
    } catch (err) {
      console.error('Failed to fetch gateway governance data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 5000);
    return () => clearInterval(interval);
  }, [token]);

  // Firewall handlers
  const handleBlockIp = async (e: React.FormEvent) => {
    e.preventDefault();
    const ip = newIp.trim();
    if (!ip) return;
    setActionLoading('block');
    try {
      const res = await fetch(`${baseGatewayUrl}/api/gateway/firewall`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ ip })
      });
      if (res.ok) {
        setSuccessMsg(`IP Address ${ip} blocked successfully.`);
        setNewIp('');
        fetchData();
      } else {
        const data = await res.json();
        setErrorMsg(data.error || 'Failed to block IP.');
      }
    } catch {
      setErrorMsg('Network error.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleUnblockIp = async (ip: string) => {
    setActionLoading(`unblock-${ip}`);
    try {
      const res = await fetch(`${baseGatewayUrl}/api/gateway/firewall?ip=${encodeURIComponent(ip)}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        setSuccessMsg(`IP Address ${ip} unblocked successfully.`);
        fetchData();
      } else {
        const data = await res.json();
        setErrorMsg(data.error || 'Failed to unblock IP.');
      }
    } catch {
      setErrorMsg('Network error.');
    } finally {
      setActionLoading(null);
    }
  };

  // Route handlers
  const handleAddRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPrefix.trim() || !newTarget.trim()) return;

    setActionLoading('add-route');
    try {
      const res = await fetch(`${baseGatewayUrl}/api/gateway/routes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({
          Prefix: newPrefix.trim(),
          Target: newTarget.trim(),
          ServiceName: newServiceName.trim(),
          CanaryTarget: newCanaryTarget.trim(),
          CanaryWeight: Number(newCanaryWeight)
        })
      });
      if (res.ok) {
        setSuccessMsg(`Route ${newPrefix} configured successfully.`);
        setNewPrefix('');
        setNewTarget('');
        setNewServiceName('');
        setNewCanaryTarget('');
        setNewCanaryWeight(0);
        fetchData();
      } else {
        const data = await res.json();
        setErrorMsg(data.error || 'Failed to configure route.');
      }
    } catch {
      setErrorMsg('Network error.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteRoute = (prefix: string) => {
    askConfirmation(
      'Delete Gateway Route',
      `Are you sure you want to permanently delete the route with prefix "${prefix}"? Downstream routing for this path will cease immediately.`,
      async () => {
        setActionLoading(`del-route-${prefix}`);
        try {
          const res = await fetch(`${baseGatewayUrl}/api/gateway/routes?prefix=${encodeURIComponent(prefix)}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
          });
          if (res.ok) {
            setSuccessMsg(`Route ${prefix} deleted.`);
            fetchData();
          } else {
            const data = await res.json();
            setErrorMsg(data.error || 'Failed to delete route.');
          }
        } catch {
          setErrorMsg('Network error.');
        } finally {
          setActionLoading(null);
        }
      }
    );
  };

  // Consumer/Developer handlers
  const handleRegisterDev = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!devEmail.trim()) return;
    setActionLoading('reg-dev');
    try {
      const res = await fetch(`${baseGatewayUrl}/api/gateway/consumers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ email: devEmail.trim(), tier: devTier })
      });
      if (res.ok) {
        setSuccessMsg(`Developer ${devEmail} registered under ${devTier.toUpperCase()} tier.`);
        setDevEmail('');
        fetchData();
      } else {
        const data = await res.json();
        setErrorMsg(data.error || 'Failed to register developer.');
      }
    } catch {
      setErrorMsg('Network error.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteDev = (id: string, email: string) => {
    askConfirmation(
      'Delete Developer Account',
      `Are you sure you want to permanently remove developer "${email}"? This action will immediately revoke all of their active OIDC configuration, cached client credentials, and API access keys.`,
      async () => {
        setActionLoading(`del-dev-${id}`);
        try {
          const res = await fetch(`${baseGatewayUrl}/api/gateway/consumers?id=${id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
          });
          if (res.ok) {
            setSuccessMsg(`Developer ${email} removed.`);
            fetchData();
          } else {
            const data = await res.json();
            setErrorMsg(data.error || 'Failed to remove developer.');
          }
        } catch {
          setErrorMsg('Network error.');
        } finally {
          setActionLoading(null);
        }
      }
    );
  };

  const handleGenerateKey = async (devId: string) => {
    setActionLoading(`gen-key-${devId}`);
    try {
      const res = await fetch(`${baseGatewayUrl}/api/gateway/keys`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ consumer_id: devId, scopes: '*' })
      });
      if (res.ok) {
        setSuccessMsg(`New API Key generated successfully.`);
        fetchData();
      } else {
        const data = await res.json();
        setErrorMsg(data.error || 'Failed to generate key.');
      }
    } catch {
      setErrorMsg('Network error.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleRevokeKey = (key: string) => {
    askConfirmation(
      'Revoke API Key',
      `Are you sure you want to permanently revoke this API Key (${key.substring(0, 8)}...)? Applications and clients relying on this credential will lose access immediately.`,
      async () => {
        setActionLoading(`revoke-key-${key}`);
        try {
          const res = await fetch(`${baseGatewayUrl}/api/gateway/keys?key=${encodeURIComponent(key)}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
          });
          if (res.ok) {
            setSuccessMsg('API Key successfully revoked.');
            fetchData();
          } else {
            const data = await res.json();
            setErrorMsg(data.error || 'Failed to revoke key.');
          }
        } catch {
          setErrorMsg('Network error.');
        } finally {
          setActionLoading(null);
        }
      }
    );
  };

  const handleUpdateTier = async (email: string, tier: string) => {
    setActionLoading(`tier-${email}`);
    try {
      const res = await fetch(`${baseGatewayUrl}/api/gateway/consumers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ email, tier })
      });
      if (res.ok) {
        setSuccessMsg(`Developer tier updated to ${tier.toUpperCase()}.`);
        fetchData();
      } else {
        const data = await res.json();
        setErrorMsg(data.error || 'Failed to update tier.');
      }
    } catch {
      setErrorMsg('Network error.');
    } finally {
      setActionLoading(null);
    }
  };

  const getClientNameFromKey = (key: string): string => {
    if (key.startsWith('clients/')) {
      const parts = key.split('/');
      const clientId = parts[1];
      const client = oidcClients.find(c => c.client_id === clientId);
      if (client) return client.client_name;
      return clientId;
    }
    if (key.startsWith('songs/') || key.startsWith('lyrics/') || key.startsWith('covers/')) {
      const musicClient = oidcClients.find(c => c.client_name.toLowerCase().includes('music') || c.client_id.includes('music'));
      return musicClient ? musicClient.client_name : 'Music App';
    }
    if (key.startsWith('whatsapp/') || key.startsWith('media/')) {
      const waClient = oidcClients.find(c => c.client_name.toLowerCase().includes('whatsapp') || c.client_id.includes('whatsapp'));
      return waClient ? waClient.client_name : 'WhatsApp App';
    }
    return 'System / Shared';
  };

  const getClientBadgeStyle = (key: string): string => {
    if (key.startsWith('clients/')) {
      return 'border-primary text-primary text-[8px] px-1 py-0 uppercase font-bold';
    }
    if (key.startsWith('songs/') || key.startsWith('lyrics/') || key.startsWith('covers/')) {
      return 'border-emerald-500 text-emerald-500 text-[8px] px-1.5 py-0.5 uppercase font-bold';
    }
    if (key.startsWith('whatsapp/') || key.startsWith('media/')) {
      return 'border-indigo-400 text-indigo-400 text-[8px] px-1.5 py-0.5 uppercase font-bold';
    }
    return 'border-muted text-muted text-[8px] px-1.5 py-0.5 uppercase font-bold';
  };

  return (
    <div className="space-y-6">
      {/* Overview stats header */}
      <section className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <Card className="bg-card/85 border-border/40 shadow-lg">
          <CardHeader className="pb-2">
            <div className="flex justify-between items-start">
              <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest font-sans">Gateway Circuits</span>
              <div className="p-1.5 bg-primary/10 rounded-lg text-primary border border-primary/10">
                <Activity className="h-4 w-4" />
              </div>
            </div>
            <CardTitle className="text-3xl font-extrabold text-foreground pt-3 tracking-tight">
              {breakers.length} <span className="text-xs text-muted-foreground font-normal">circuits</span>
            </CardTitle>
          </CardHeader>
        </Card>

        <Card className="bg-card/85 border-border/40 shadow-lg">
          <CardHeader className="pb-2">
            <div className="flex justify-between items-start">
              <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest font-sans">Dynamic Routes</span>
              <div className="p-1.5 bg-indigo-500/10 rounded-lg text-indigo-400 border border-indigo-500/10">
                <Layers className="h-4 w-4" />
              </div>
            </div>
            <CardTitle className="text-3xl font-extrabold text-indigo-400 pt-3 tracking-tight">
              {routes.length} <span className="text-xs text-muted-foreground font-normal text-foreground">active rules</span>
            </CardTitle>
          </CardHeader>
        </Card>

        <Card className="bg-card/85 border-border/40 shadow-lg">
          <CardHeader className="pb-2">
            <div className="flex justify-between items-start">
              <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest font-sans font-sans">Registered Devs</span>
              <div className="p-1.5 bg-cyan-500/10 rounded-lg text-cyan-400 border border-cyan-500/10">
                <Users className="h-4 w-4" />
              </div>
            </div>
            <CardTitle className="text-3xl font-extrabold text-cyan-400 pt-3 tracking-tight">
              {consumers.length} <span className="text-xs text-muted-foreground font-normal text-foreground">accounts</span>
            </CardTitle>
          </CardHeader>
        </Card>

        <Card className="bg-card/85 border-border/40 shadow-lg">
          <CardHeader className="pb-2">
            <div className="flex justify-between items-start">
              <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest font-sans">Blacklisted IPs</span>
              <div className="p-1.5 bg-rose-500/10 rounded-lg text-rose-400 border border-rose-500/10">
                <Ban className="h-4 w-4" />
              </div>
            </div>
            <CardTitle className="text-3xl font-extrabold text-rose-400 pt-3 tracking-tight">
              {blockedIps.length} <span className="text-xs text-muted-foreground font-normal text-foreground">blocked</span>
            </CardTitle>
          </CardHeader>
        </Card>
      </section>

      {/* Main Grid: Circuit Breakers & Firewall */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Side: Circuit Breakers */}
        <Card className="bg-card/85 border-border/40 shadow-lg lg:col-span-7 flex flex-col justify-between">
          <CardHeader className="border-b border-border/20 pb-4">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Activity className="h-4 w-4 text-primary" />
                  Circuit Breakers Health Board
                </CardTitle>
                <CardDescription className="text-xs">Dynamic service fallback trip switches</CardDescription>
              </div>
              <Button size="icon" variant="ghost" onClick={fetchData} className="h-8 w-8 text-muted-foreground hover:text-foreground">
                <RefreshCw className="h-3.5 w-3.5" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="pt-6 flex-1 space-y-4">
            {loading ? (
              <div className="text-center py-10 text-xs text-muted-foreground">Loading status board...</div>
            ) : breakers.length === 0 ? (
              <div className="text-center py-10 text-xs text-muted-foreground">No active circuit breakers found.</div>
            ) : (
              breakers.map((cb) => {
                const isClosed = cb.state === 'CLOSED';
                const isOpen = cb.state === 'OPEN';
                return (
                  <div key={cb.prefix} className="flex justify-between items-center p-3.5 rounded-xl bg-card/45 border border-border/45 hover:border-primary/20">
                    <div className="flex items-center gap-4">
                      <div className="relative">
                        <span className={`flex h-2.5 w-2.5 rounded-full ${
                          isClosed ? 'bg-emerald-500' : isOpen ? 'bg-rose-500' : 'bg-amber-400'
                        }`} />
                        <span className={`absolute top-0 left-0 h-2.5 w-2.5 rounded-full animate-ping ${
                          isClosed ? 'bg-emerald-500/60' : isOpen ? 'bg-rose-500/60' : 'bg-amber-400/60'
                        }`} />
                      </div>
                      <div>
                        <span className="font-mono text-xs font-bold block text-foreground">{cb.prefix}</span>
                        <span className="text-[10px] text-muted-foreground font-sans">
                          Failures: <span className="font-bold text-foreground">{cb.failure_count}</span> • Successes: <span className="font-bold text-foreground">{cb.success_count}</span>
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge variant={isClosed ? 'success' : isOpen ? 'destructive' : 'warning'} className="text-[9px] font-mono px-2 py-0.5 uppercase">
                        {cb.state}
                      </Badge>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Right Side: Firewall (IP Blocklist) */}
        <Card className="bg-card/85 border-border/40 shadow-lg lg:col-span-5 flex flex-col justify-between">
          <CardHeader className="border-b border-border/20 pb-4">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <Ban className="h-4 w-4 text-rose-400" />
              Dynamic Firewall Guard
            </CardTitle>
            <CardDescription className="text-xs">Ban or unban malicious IP addresses instantly</CardDescription>
          </CardHeader>
          <CardContent className="pt-6 flex-1 space-y-6">
            <form onSubmit={handleBlockIp} className="flex gap-2">
              <Input
                placeholder="Enter IP Address (e.g. 192.168.1.50)"
                value={newIp}
                onChange={(e) => setNewIp(e.target.value)}
                disabled={actionLoading === 'block'}
                className="flex-1 text-xs"
              />
              <Button type="submit" variant="destructive" size="sm" disabled={actionLoading === 'block'} className="text-xs flex gap-1 items-center">
                <Ban className="h-3.5 w-3.5" />
                {actionLoading === 'block' ? 'Blocking...' : 'Block IP'}
              </Button>
            </form>

            <div className="rounded-xl border border-border/40 overflow-hidden bg-background/30 max-h-[175px] overflow-y-auto">
              <table className="min-w-full divide-y divide-border/20">
                <thead className="bg-muted/30">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 text-left text-[10px] font-bold text-muted-foreground uppercase tracking-wider font-sans">Blocked IP Address</th>
                    <th scope="col" className="px-4 py-2.5 text-right text-[10px] font-bold text-muted-foreground uppercase tracking-wider font-sans font-sans">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/20">
                  {loading ? (
                    <tr>
                      <td colSpan={2} className="px-4 py-4 text-center text-xs text-muted-foreground">Loading blocklist...</td>
                    </tr>
                  ) : blockedIps.length === 0 ? (
                    <tr>
                      <td colSpan={2} className="px-4 py-6 text-center text-xs text-muted-foreground">No IP addresses currently blocked.</td>
                    </tr>
                  ) : (
                    blockedIps.map((ip) => (
                      <tr key={ip} className="hover:bg-muted/10">
                        <td className="px-4 py-2.5 text-xs font-mono text-foreground font-semibold">{ip}</td>
                        <td className="px-4 py-2.5 text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleUnblockIp(ip)}
                            disabled={actionLoading === `unblock-${ip}`}
                            className="text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10 h-7 px-2.5 text-[10px]"
                          >
                            <Unlock className="h-3 w-3 mr-1" />
                            {actionLoading === `unblock-${ip}` ? 'Unblocking...' : 'Unblock'}
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Dynamic Routing Manager Section */}
      <Card className="bg-card/85 border-border/40 shadow-lg w-full">
        <CardHeader className="border-b border-border/20 pb-4">
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <Layers className="h-4 w-4 text-indigo-400" />
            Dynamic Routing Rules Manager (Canary Release)
          </CardTitle>
          <CardDescription className="text-xs">Adjust Gateway redirection routes and Canary weights instantly</CardDescription>
        </CardHeader>
        <CardContent className="pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Add Route Form (Col 4) */}
          <form onSubmit={handleAddRoute} className="lg:col-span-4 space-y-4 bg-background/20 p-4 border border-border/30 rounded-2xl">
            <h4 className="text-xs font-bold text-foreground flex items-center gap-1.5 uppercase tracking-wide">
              <Plus className="h-4 w-4" /> Add / Update Route
            </h4>
            <div className="space-y-3">
              <div>
                <label className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider block mb-1">Prefix Path</label>
                <Input placeholder="/api/payment" value={newPrefix} onChange={(e) => setNewPrefix(e.target.value)} className="text-xs" required />
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider block mb-1">Target Downstream URL</label>
                <Input placeholder="http://localhost:8083" value={newTarget} onChange={(e) => setNewTarget(e.target.value)} className="text-xs" required />
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider block mb-1">Consul Service (Optional)</label>
                <Input placeholder="payment-gateway" value={newServiceName} onChange={(e) => setNewServiceName(e.target.value)} className="text-xs" />
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider block mb-1">Canary Target URL (Optional)</label>
                <Input placeholder="http://localhost:8084" value={newCanaryTarget} onChange={(e) => setNewCanaryTarget(e.target.value)} className="text-xs" />
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider block mb-1">Canary Weight ({newCanaryWeight}%)</label>
                <input type="range" min="0" max="100" value={newCanaryWeight} onChange={(e) => setNewCanaryWeight(Number(e.target.value))} className="w-full h-1.5 bg-border rounded-lg appearance-none cursor-pointer accent-primary" />
              </div>
            </div>
            <Button type="submit" disabled={actionLoading === 'add-route'} className="w-full text-xs">
              {actionLoading === 'add-route' ? 'Saving Route...' : 'Save & Apply Route'}
            </Button>
          </form>

          {/* Active Routes Table (Col 8) */}
          <div className="lg:col-span-8 border border-border/40 rounded-2xl overflow-hidden bg-background/30">
            <table className="min-w-full divide-y divide-border/20">
              <thead className="bg-muted/30">
                <tr>
                  <th scope="col" className="px-4 py-3 text-left text-[10px] font-bold text-muted-foreground uppercase tracking-wider font-sans">Prefix</th>
                  <th scope="col" className="px-4 py-3 text-left text-[10px] font-bold text-muted-foreground uppercase tracking-wider font-sans">Downstream Target</th>
                  <th scope="col" className="px-4 py-3 text-left text-[10px] font-bold text-muted-foreground uppercase tracking-wider font-sans">Canary Info</th>
                  <th scope="col" className="px-4 py-3 text-right text-[10px] font-bold text-muted-foreground uppercase tracking-wider font-sans">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/20">
                {routes.map((r) => (
                  <tr key={r.Prefix} className="hover:bg-muted/10">
                    <td className="px-4 py-3 text-xs font-mono font-bold text-foreground">{r.Prefix}</td>
                    <td className="px-4 py-3">
                      <span className="text-xs font-mono text-zinc-300 block">{r.Target}</span>
                      {r.ServiceName && <span className="text-[9px] text-muted-foreground font-bold uppercase">Consul: {r.ServiceName}</span>}
                    </td>
                    <td className="px-4 py-3">
                      {r.CanaryTarget ? (
                        <div>
                          <span className="text-xs font-mono text-amber-400 block">{r.CanaryTarget}</span>
                          <span className="text-[9px] text-muted-foreground">Weight: <span className="text-foreground font-bold">{r.CanaryWeight}%</span></span>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground font-semibold">Disabled</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => handleDeleteRoute(r.Prefix)}
                        disabled={actionLoading === `del-route-${r.Prefix}`}
                        className="h-8 w-8 text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 rounded-lg"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Developer Consumers & API Keys Governor */}
      <Card className="bg-card/85 border-border/40 shadow-lg w-full">
        <CardHeader className="border-b border-border/20 pb-4">
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <Key className="h-4 w-4 text-cyan-400" />
            API Keys & Quota Governor (Developer Accounts)
          </CardTitle>
          <CardDescription className="text-xs">Manage developer client accounts, rotate credentials, and inspect monthly quota metrics</CardDescription>
        </CardHeader>
        <CardContent className="pt-6 space-y-6">
          {/* Register dev form */}
          <form onSubmit={handleRegisterDev} className="flex flex-col md:flex-row gap-4 items-end bg-background/20 p-4 border border-border/30 rounded-2xl max-w-3xl">
            <div className="flex-1 w-full">
              <label className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider block mb-1">Developer Email</label>
              <Input placeholder="developer@company.com" value={devEmail} onChange={(e) => setDevEmail(e.target.value)} className="text-xs w-full" required />
            </div>
            <div className="w-full md:w-48">
              <label className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider block mb-1">Subscription Tier</label>
              <select 
                value={devTier} 
                onChange={(e) => setDevTier(e.target.value)} 
                className="w-full h-9 rounded-xl border border-border/45 bg-background text-foreground text-xs px-3 focus:outline-none focus:border-primary font-medium"
              >
                <option value="free">FREE (10k / Mo)</option>
                <option value="pro">PRO (1M / Mo)</option>
                <option value="enterprise">ENTERPRISE (100M / Mo)</option>
              </select>
            </div>
            <Button type="submit" disabled={actionLoading === 'reg-dev'} className="text-xs flex gap-1 items-center shrink-0 w-full md:w-auto h-9">
              <Plus className="h-4 w-4" /> Register Developer
            </Button>
          </form>

          {/* Consumers table */}
          <div className="border border-border/40 rounded-2xl overflow-hidden bg-background/30">
            <table className="min-w-full divide-y divide-border/20">
              <thead className="bg-muted/30">
                <tr>
                  <th scope="col" className="px-4 py-3 text-left text-[10px] font-bold text-muted-foreground uppercase tracking-wider font-sans">Developer Email</th>
                  <th scope="col" className="px-4 py-3 text-left text-[10px] font-bold text-muted-foreground uppercase tracking-wider font-sans">Tier Plan</th>
                  <th scope="col" className="px-4 py-3 text-left text-[10px] font-bold text-muted-foreground uppercase tracking-wider font-sans">Monthly Volume Usage</th>
                  <th scope="col" className="px-4 py-3 text-left text-[10px] font-bold text-muted-foreground uppercase tracking-wider font-sans font-sans">Credential Keys</th>
                  <th scope="col" className="px-4 py-3 text-right text-[10px] font-bold text-muted-foreground uppercase tracking-wider font-sans">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/20">
                {consumers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-muted-foreground font-semibold">No registered developer accounts found.</td>
                  </tr>
                ) : (
                  consumers.map((dev) => {
                    const usage = consumerUsages[dev.ID] || 0;
                    let maxLimit = 10000;
                    if (dev.Tier === 'pro') maxLimit = 1000000;
                    if (dev.Tier === 'enterprise') maxLimit = 100000000;
                    const pct = Math.min((usage / maxLimit) * 100, 100);

                    return (
                      <tr key={dev.ID} className="hover:bg-muted/10 align-top">
                        <td className="px-4 py-4">
                          <span className="text-xs font-bold text-foreground block">{dev.Email}</span>
                          <span className="text-[9px] text-muted-foreground font-mono font-bold block">{dev.ID}</span>
                        </td>
                        <td className="px-4 py-4">
                          <select 
                            value={dev.Tier} 
                            onChange={(e) => handleUpdateTier(dev.Email, e.target.value)} 
                            className="h-7 rounded-lg border border-border/40 bg-background text-foreground text-[10px] px-2 focus:outline-none focus:border-primary font-bold uppercase tracking-wider"
                          >
                            <option value="free">FREE</option>
                            <option value="pro">PRO</option>
                            <option value="enterprise">ENTERPRISE</option>
                          </select>
                        </td>
                        <td className="px-4 py-4 w-56">
                          <div className="space-y-1.5">
                            <span className="text-[10px] font-mono text-zinc-300 font-bold block">{usage.toLocaleString()} / {maxLimit.toLocaleString()} Hits</span>
                            <div className="w-full bg-border/40 h-1.5 rounded-full overflow-hidden">
                              <div className={`h-full ${pct > 90 ? 'bg-rose-500' : pct > 70 ? 'bg-amber-500' : 'bg-primary'}`} style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          <div className="space-y-2">
                            {dev.APIKeys && dev.APIKeys.map((keyObj) => (
                              <div key={keyObj.Key} className="flex justify-between items-center gap-3 p-1.5 rounded-lg bg-background/50 border border-border/40 max-w-sm">
                                <span className="text-[10px] font-mono text-zinc-300 truncate select-all" title={keyObj.Key}>{keyObj.Key}</span>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  onClick={() => handleRevokeKey(keyObj.Key)}
                                  disabled={actionLoading === `revoke-key-${keyObj.Key}`}
                                  className="h-6 w-6 text-rose-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-md shrink-0"
                                  title="Revoke Key"
                                >
                                  <Unlock className="h-3 w-3" />
                                </Button>
                              </div>
                            ))}
                            {(!dev.APIKeys || dev.APIKeys.length === 0) && (
                              <span className="text-[10px] text-muted-foreground font-bold italic block">No active credentials</span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-4 text-right space-y-2">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleGenerateKey(dev.ID)}
                            disabled={actionLoading === `gen-key-${dev.ID}`}
                            className="text-cyan-400 hover:text-cyan-300 hover:bg-cyan-500/10 h-8 px-2.5 text-[10px] w-full block text-left md:inline-flex md:w-auto"
                          >
                            <Key className="h-3 w-3 mr-1" />
                            {actionLoading === `gen-key-${dev.ID}` ? 'Generating...' : 'Gen Key'}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleDeleteDev(dev.ID, dev.Email)}
                            disabled={actionLoading === `del-dev-${dev.ID}`}
                            className="text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 h-8 px-2.5 text-[10px] w-full block text-left md:inline-flex md:w-auto ml-0 md:ml-2"
                          >
                            <Trash2 className="h-3 w-3 mr-1" />
                            {actionLoading === `del-dev-${dev.ID}` ? 'Removing...' : 'Delete Account'}
                          </Button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Phase 4: Financial Analytics & S3 storage objects monitor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6">
        {/* Left Side: Financial Analytics */}
        <Card className="bg-card/85 border-border/40 shadow-lg lg:col-span-6 flex flex-col justify-between">
          <CardHeader className="border-b border-border/20 pb-4">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <CreditCard className="h-4.5 w-4.5 text-primary" />
              Gateway Billing & Financial Analytics
            </CardTitle>
            <CardDescription className="text-xs">Monitor subscription sales, transactional volumes, and checkout statuses</CardDescription>
          </CardHeader>
          <CardContent className="pt-6 space-y-6">
            {/* Financial Stats cards */}
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-background/25 border border-border/30 rounded-xl p-3 text-center">
                <span className="text-[9px] text-muted-foreground uppercase font-bold tracking-wider block">Total Revenue</span>
                <span className="text-sm font-extrabold text-emerald-400">
                  ${transactions.reduce((acc, tx) => tx.status === 'PAID' ? acc + tx.amount : acc, 0).toLocaleString()}
                </span>
              </div>
              <div className="bg-background/25 border border-border/30 rounded-xl p-3 text-center">
                <span className="text-[9px] text-muted-foreground uppercase font-bold tracking-wider block">Paid Invoices</span>
                <span className="text-sm font-extrabold text-foreground">
                  {transactions.filter(tx => tx.status === 'PAID').length}
                </span>
              </div>
              <div className="bg-background/25 border border-border/30 rounded-xl p-3 text-center">
                <span className="text-[9px] text-muted-foreground uppercase font-bold tracking-wider block">Failed Sales</span>
                <span className="text-sm font-extrabold text-rose-400">
                  {transactions.filter(tx => tx.status === 'FAILED').length}
                </span>
              </div>
            </div>

            {/* Transactions table */}
            <div className="border border-border/40 rounded-2xl overflow-hidden bg-background/30">
              <table className="min-w-full divide-y divide-border/20">
                <thead className="bg-muted/30">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 text-left text-[9px] font-bold text-muted-foreground uppercase tracking-wider font-sans">Tx ID</th>
                    <th scope="col" className="px-4 py-2.5 text-left text-[9px] font-bold text-muted-foreground uppercase tracking-wider font-sans">Order ID</th>
                    <th scope="col" className="px-4 py-2.5 text-left text-[9px] font-bold text-muted-foreground uppercase tracking-wider font-sans">Amount</th>
                    <th scope="col" className="px-4 py-2.5 text-right text-[9px] font-bold text-muted-foreground uppercase tracking-wider font-sans">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/20">
                  {transactions.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-xs text-muted-foreground italic font-medium">No sales recorded yet.</td>
                    </tr>
                  ) : (
                    transactions.slice(0, 5).map((tx) => (
                      <tr key={tx.id} className="hover:bg-muted/5">
                        <td className="px-4 py-2.5 text-[10px] font-mono font-bold text-muted-foreground truncate max-w-[120px]" title={tx.id}>{tx.id}</td>
                        <td className="px-4 py-2.5 text-[10px] font-mono text-foreground truncate max-w-[120px]" title={tx.order_id}>{tx.order_id}</td>
                        <td className="px-4 py-2.5 text-[10px] font-bold text-foreground">${tx.amount}</td>
                        <td className="px-4 py-2.5 text-[10px] text-right">
                          <Badge variant={tx.status === 'PAID' ? 'success' : 'destructive'} className="text-[8px] px-1.5 uppercase font-mono font-bold">
                            {tx.status}
                          </Badge>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Right Side: Storage Objects Monitor */}
        <Card className="bg-card/85 border-border/40 shadow-lg lg:col-span-6 flex flex-col justify-between">
          <CardHeader className="border-b border-border/20 pb-4">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <HardDrive className="h-4.5 w-4.5 text-primary" />
              S3 Storage & Media Asset Monitor
            </CardTitle>
            <CardDescription className="text-xs">Supervise MinIO S3 object capacities, storage metadata, and file lists</CardDescription>
          </CardHeader>
          <CardContent className="pt-6 space-y-6">
            {/* Storage Stats cards */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-background/25 border border-border/30 rounded-xl p-3 text-center">
                <span className="text-[9px] text-muted-foreground uppercase font-bold tracking-wider block">Total Objects</span>
                <span className="text-sm font-extrabold text-foreground">{storageObjects.length} files</span>
              </div>
              <div className="bg-background/25 border border-border/30 rounded-xl p-3 text-center">
                <span className="text-[9px] text-muted-foreground uppercase font-bold tracking-wider block">Bucket Space Used</span>
                <span className="text-sm font-extrabold text-primary">
                  {(storageObjects.reduce((acc, obj) => acc + obj.size, 0) / (1024 * 1024)).toFixed(2)} MB
                </span>
              </div>
            </div>

            {/* Storage Usage by Client Application (OIDC) */}
            <div className="bg-background/20 border border-border/30 rounded-2xl p-4 space-y-3">
              <h4 className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Storage Allocation by Client App</h4>
              <div className="space-y-2">
                {(() => {
                  const clientUsage: Record<string, number> = {};
                  storageObjects.forEach(obj => {
                    const clientName = getClientNameFromKey(obj.key);
                    clientUsage[clientName] = (clientUsage[clientName] || 0) + obj.size;
                  });

                  return Object.entries(clientUsage).map(([name, size]) => {
                    const totalSize = storageObjects.reduce((acc, o) => acc + o.size, 0) || 1;
                    const percent = Math.min(100, Math.round((size / totalSize) * 100));
                    return (
                      <div key={name} className="space-y-1">
                        <div className="flex justify-between text-[10px] font-bold">
                          <span className="text-foreground truncate max-w-[180px]">{name}</span>
                          <span className="text-muted-foreground">{(size / (1024 * 1024)).toFixed(2)} MB ({percent}%)</span>
                        </div>
                        <div className="w-full bg-muted/20 h-1.5 rounded-full overflow-hidden">
                          <div className="bg-primary h-full rounded-full" style={{ width: `${percent}%` }} />
                        </div>
                      </div>
                    );
                  });
                })()}
                {storageObjects.length === 0 && (
                  <p className="text-[10px] text-muted-foreground italic text-center py-2">No storage distribution data available</p>
                )}
              </div>
            </div>

            {/* Objects table */}
            <div className="border border-border/40 rounded-2xl overflow-hidden bg-background/30">
              <table className="min-w-full divide-y divide-border/20">
                <thead className="bg-muted/30">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 text-left text-[9px] font-bold text-muted-foreground uppercase tracking-wider font-sans">Object Name</th>
                    <th scope="col" className="px-4 py-2.5 text-left text-[9px] font-bold text-muted-foreground uppercase tracking-wider font-sans">File Size</th>
                    <th scope="col" className="px-4 py-2.5 text-left text-[9px] font-bold text-muted-foreground uppercase tracking-wider font-sans">OIDC Client</th>
                    <th scope="col" className="px-4 py-2.5 text-right text-[9px] font-bold text-muted-foreground uppercase tracking-wider font-sans">Last Modified</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/20">
                  {storageObjects.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-xs text-muted-foreground italic font-medium">No objects in default bucket.</td>
                    </tr>
                  ) : (
                    storageObjects.slice(0, 5).map((obj) => (
                      <tr key={obj.key} className="hover:bg-muted/5">
                        <td className="px-4 py-2.5 text-[10px] font-bold text-foreground truncate max-w-[150px]" title={obj.key}>{obj.key}</td>
                        <td className="px-4 py-2.5 text-[10px] font-mono text-zinc-300">
                          {(obj.size / 1024).toFixed(1)} KB
                        </td>
                        <td className="px-4 py-2.5 text-[10px] text-left">
                          <Badge variant="outline" className={getClientBadgeStyle(obj.key)}>
                            {getClientNameFromKey(obj.key)}
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5 text-[9px] text-muted-foreground text-right">
                          {new Date(obj.last_modified).toLocaleDateString()} {new Date(obj.last_modified).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Dynamic Confirmation Dialog Modal */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogHeader>
          <DialogTitle className="text-foreground flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-rose-500" />
            {confirmTitle}
          </DialogTitle>
          <DialogDescription className="text-muted-foreground text-xs leading-relaxed mt-2">
            {confirmDesc}
          </DialogDescription>
        </DialogHeader>
        <DialogContent className="space-y-0 flex justify-end gap-3 pt-4 border-t border-border/20">
          <Button
            variant="outline"
            onClick={() => setConfirmOpen(false)}
            className="text-xs font-semibold text-foreground"
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (confirmAction) confirmAction();
              setConfirmOpen(false);
            }}
            className="text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white"
          >
            Confirm
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
