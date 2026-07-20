'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Input,
  Label,
  Badge,
  useToast,
  Banner,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription
} from '@monorepo/ui';
import { Shield, Key, Terminal, RotateCw, Ban, ShieldAlert } from 'lucide-react';
import { API_URL, PORTAL_URL } from '@/lib/api';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface DevProfile {
  tier: string;
  current_month: string;
  current_month_hits: number;
  has_active_key: boolean;
  masked_keys: string[];
  history?: Array<{ MonthYear: string; TotalHits: number }>;
}

interface PlaygroundResult {
  status?: number;
  statusText?: string;
  duration?: string;
  body?: unknown;
  error?: string;
}

type RevokePayload = { key: string } | { email: string };
type RotatePayload = { old_key: string } | { email: string };

// ---------------------------------------------------------------------------
// Sub-component: Analytics Chart (extracted from render fn)
// ---------------------------------------------------------------------------

function AnalyticsChart({ devProfile }: { devProfile: DevProfile | null }) {
  const chartData = devProfile?.history && devProfile.history.length > 0
    ? devProfile.history
    : [
        { MonthYear: '03_26', TotalHits: 1200 },
        { MonthYear: '04_26', TotalHits: 3500 },
        { MonthYear: '05_26', TotalHits: 7200 },
        { MonthYear: '06_26', TotalHits: 5900 },
        { MonthYear: devProfile?.current_month || '07_26', TotalHits: devProfile?.current_month_hits || 0 }
      ];

  const maxVal = Math.max(...chartData.map(d => d.TotalHits), 100);
  const height = 120;
  const width = 450;
  const padding = 25;
  const divisor = chartData.length > 1 ? chartData.length - 1 : 1;

  const points = chartData.map((d, idx) => ({
    x: chartData.length > 1
      ? padding + (idx * (width - padding * 2)) / divisor
      : width / 2,
    y: height - padding - (d.TotalHits * (height - padding * 2)) / maxVal,
    label: d.MonthYear,
    val: d.TotalHits,
  }));

  const polylinePath = points.map(p => `${p.x},${p.y}`).join(' ');
  const areaPath = points.length > 0
    ? `${points[0].x},${height - padding} ` + polylinePath + ` ${points[points.length - 1].x},${height - padding}`
    : '';

  return (
    <div className="space-y-2 mt-4 bg-muted/10 border border-border/30 rounded-xl p-4">
      <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wide">Developer Analytics (Past Months)</h4>
      <div className="relative">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
          <defs>
            <linearGradient id="chart-glow" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.25" />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.0" />
            </linearGradient>
          </defs>
          <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="rgba(255,255,255,0.05)" strokeWidth={1} />
          <line x1={padding} y1={padding} x2={width - padding} y2={padding} stroke="rgba(255,255,255,0.03)" strokeWidth={1} />
          {areaPath && <polygon points={areaPath} fill="url(#chart-glow)" />}
          {polylinePath && (
            <polyline fill="none" stroke="var(--primary)" strokeWidth={3} points={polylinePath} />
          )}
          {points.map((p, idx) => (
            <g key={idx} className="group cursor-pointer">
              <circle cx={p.x} cy={p.y} r={4} fill="var(--primary)" className="transition-all duration-300" />
              <text x={p.x} y={p.y - 10} textAnchor="middle" fill="white" fontSize={9} className="opacity-0 group-hover:opacity-100 transition-opacity duration-300 font-bold">
                {p.val.toLocaleString()}
              </text>
              <text x={p.x} y={height - 8} textAnchor="middle" fill="rgba(255,255,255,0.4)" fontSize={8}>
                {p.label}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page Component
// ---------------------------------------------------------------------------

export default function DeveloperPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [token, setToken] = useState('');
  const [email, setEmail] = useState('');

  // Developer Portal States
  const [devProfile, setDevProfile] = useState<DevProfile | null>(null);
  const [devApiKey, setDevApiKey] = useState<string>('');
  const [loadingDev, setLoadingDev] = useState(false);
  const [devRegistered, setDevRegistered] = useState(false);
  const [selectedTier, setSelectedTier] = useState('free');

  // Scopes & Playground States
  const [selectedScopes, setSelectedScopes] = useState<string[]>(['*']);
  const [playgroundPath, setPlaygroundPath] = useState('/api/auth/profile');
  const [playgroundMethod, setPlaygroundMethod] = useState('GET');
  const [playgroundBody, setPlaygroundBody] = useState('{}');
  const [playgroundResult, setPlaygroundResult] = useState<PlaygroundResult | null>(null);
  const [loadingPlayground, setLoadingPlayground] = useState(false);
  const [testApiKey, setTestApiKey] = useState('');

  // Feedbacks
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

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

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------
  const clearFeedback = () => { setErrorMsg(''); setSuccessMsg(''); };

  const setError = (msg: string) => setErrorMsg(msg);

  // -------------------------------------------------------------------------
  // Auth Init
  // -------------------------------------------------------------------------
  useEffect(() => {
    const savedToken = localStorage.getItem('token');
    const savedEmail = localStorage.getItem('email') || '';
    if (savedToken) {
      setToken(savedToken);
      setEmail(savedEmail);
      fetchDevUsage(savedEmail);
    } else {
      router.push('/login');
    }
  }, [router]);

  // -------------------------------------------------------------------------
  // Data Fetchers
  // -------------------------------------------------------------------------
  const fetchDevUsage = async (userEmail: string) => {
    try {
      const res = await fetch(`${PORTAL_URL}/portal/usage?email=${encodeURIComponent(userEmail)}`);
      if (res.ok) {
        const result = await res.json();
        setDevProfile(result);
        setDevRegistered(true);

        if (result.has_active_key) {
          const localKey = localStorage.getItem('dev_api_key');
          if (localKey) {
            setDevApiKey(localKey);
            setTestApiKey(localKey);
          } else if (result.masked_keys?.length > 0) {
            setDevApiKey(result.masked_keys[0]);
            setTestApiKey('');
          }
        } else {
          setDevApiKey('');
          setTestApiKey('');
          localStorage.removeItem('dev_api_key');
        }
      } else if (res.status === 404) {
        setDevRegistered(false);
        setDevProfile(null);
      }
    } catch {
      // Non-critical — portal may not be running
    }
  };

  // -------------------------------------------------------------------------
  // Handlers
  // -------------------------------------------------------------------------
  const handleRegisterDev = async () => {
    setLoadingDev(true);
    clearFeedback();
    try {
      let userId = '';
      if (token) {
        try {
          const parts = token.split('.');
          if (parts.length === 3) {
            const payload = JSON.parse(atob(parts[1]));
            userId = payload.sub || '';
          }
        } catch (e) {
          console.warn('Failed to parse token for sub claim:', e);
        }
      }

      const res = await fetch(`${PORTAL_URL}/portal/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: userId, email, tier: selectedTier })
      });
      const result = await res.json();
      if (res.ok) {
        setSuccessMsg('Successfully registered as an API Developer!');
        toast({ title: 'Registered', description: 'Developer profile registered.', variant: 'success' });
        fetchDevUsage(email);
      } else {
        setError(result.error || 'Failed to register developer profile.');
      }
    } catch {
      setError('Failed to connect to gateway.');
    } finally {
      setLoadingDev(false);
    }
  };

  const handleGenerateDevKey = async () => {
    setLoadingDev(true);
    clearFeedback();
    try {
      const res = await fetch(`${PORTAL_URL}/portal/keys`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, scopes: selectedScopes.join(',') })
      });
      const result = await res.json();
      if (res.ok) {
        setDevApiKey(result.key);
        setTestApiKey(result.key);
        localStorage.setItem('dev_api_key', result.key);
        setSuccessMsg('New API Key generated! Please copy it now.');
        toast({ title: 'Key Generated', description: 'API Key generated successfully.', variant: 'success' });
        fetchDevUsage(email);
      } else {
        setError(result.error || 'Failed to generate key.');
      }
    } catch {
      setError('Failed to connect to gateway.');
    } finally {
      setLoadingDev(false);
    }
  };

  /** Resolve full key from masked representation, falling back to localStorage. */
  const resolveActualKey = (displayedKey: string): string =>
    displayedKey.includes('...') ? localStorage.getItem('dev_api_key') || '' : displayedKey;

  const handleRevokeDevKey = (keyToRevoke: string) => {
    askConfirmation(
      'Revoke API Key',
      'Are you sure you want to permanently revoke this API Key? Client applications and integration scripts using this credential will fail immediately with 401 Unauthorized errors.',
      async () => {
        setLoadingDev(true);
        clearFeedback();
        const actualKey = resolveActualKey(keyToRevoke);
        const payload: RevokePayload = actualKey ? { key: actualKey } : { email };

        try {
          const res = await fetch(`${PORTAL_URL}/portal/keys/revoke`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          const result = await res.json();
          if (res.ok) {
            setSuccessMsg('API Key successfully revoked.');
            toast({ title: 'Key Revoked', description: 'API Key revoked.', variant: 'default' });
            setDevApiKey('');
            setTestApiKey('');
            localStorage.removeItem('dev_api_key');
            fetchDevUsage(email);
          } else {
            setError(result.error || 'Failed to revoke key.');
          }
        } catch {
          setError('Failed to connect to gateway.');
        } finally {
          setLoadingDev(false);
        }
      }
    );
  };

  const handleRotateDevKey = (oldKey: string) => {
    askConfirmation(
      'Rotate API Key',
      'Are you sure you want to rotate your API Key? The current key will be deactivated immediately, and you will be issued a new one. Update your client config files with the new key right away.',
      async () => {
        setLoadingDev(true);
        clearFeedback();
        const actualKey = resolveActualKey(oldKey);
        const payload: RotatePayload = actualKey ? { old_key: actualKey } : { email };

        try {
          const res = await fetch(`${PORTAL_URL}/portal/keys/rotate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          const result = await res.json();
          if (res.ok) {
            setDevApiKey(result.new_key);
            setTestApiKey(result.new_key);
            localStorage.setItem('dev_api_key', result.new_key);
            setSuccessMsg('API Key rotated! Please copy your new key.');
            toast({ title: 'Key Rotated', description: 'New API Key generated.', variant: 'success' });
            fetchDevUsage(email);
          } else {
            setError(result.error || 'Failed to rotate key.');
          }
        } catch {
          setError('Failed to connect to gateway.');
        } finally {
          setLoadingDev(false);
        }
      }
    );
  };

  const toggleScope = (scope: string) => {
    if (scope === '*') { setSelectedScopes(['*']); return; }
    let next = selectedScopes.filter(s => s !== '*');
    next = next.includes(scope) ? next.filter(s => s !== scope) : [...next, scope];
    setSelectedScopes(next.length === 0 ? ['*'] : next);
  };

  const handleExecutePlayground = async () => {
    setLoadingPlayground(true);
    setPlaygroundResult(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (testApiKey) headers['X-API-Key'] = testApiKey;

      const init: RequestInit = { method: playgroundMethod, headers };
      if (playgroundMethod !== 'GET' && playgroundMethod !== 'DELETE') {
        init.body = playgroundBody;
      }

      const start = Date.now();
      const res = await fetch(`${PORTAL_URL}${playgroundPath}`, init);
      const duration = Date.now() - start;

      const text = await res.text();
      let body: unknown;
      try { body = JSON.parse(text); } catch { body = text; }

      setPlaygroundResult({ status: res.status, statusText: res.statusText, duration: `${duration}ms`, body });
    } catch (err) {
      setPlaygroundResult({ error: err instanceof Error ? err.message : 'Network connection error' });
    } finally {
      setLoadingPlayground(false);
    }
  };

  const isMaskedKey = devApiKey.includes('...');

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------
  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold tracking-tight">API Developer Center</h2>
        <p className="text-sm text-muted-foreground">Manage your developer credentials, scopes, and test gateway calls inside the sandbox playground.</p>
      </div>

      {/* Feedbacks */}
      {successMsg && (
        <Banner variant="success" onClose={() => setSuccessMsg('')}>{successMsg}</Banner>
      )}
      {errorMsg && (
        <Banner variant="error" onClose={() => setErrorMsg('')}>{errorMsg}</Banner>
      )}

      {!devRegistered ? (
        <div className="w-full max-w-[650px] mx-auto pt-8 text-center">
          <Card className="bg-card/75 border-border backdrop-blur-md p-10 space-y-6">
            <div className="mx-auto h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center">
              <Key className="h-6 w-6 text-primary" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-bold tracking-tight">Register as an API Developer</h2>
              <p className="text-muted-foreground text-sm leading-relaxed">
                Unlock API key credentials to build applications with the Backendify Gateway.
              </p>
            </div>

            <div className="space-y-3 pt-2 text-left max-w-sm mx-auto">
              <Label className="text-xs tracking-wider">Select Subscription Tier Plan:</Label>
              <select
                value={selectedTier}
                onChange={(e) => setSelectedTier(e.target.value)}
                className="w-full bg-card border border-border rounded-lg p-2 text-sm text-foreground outline-none"
              >
                <option value="free">Free Tier (60 req/min, 10k/mo)</option>
                <option value="pro">Pro Tier (500 req/min, 100k/mo)</option>
                <option value="enterprise">Enterprise Tier (Unlimited, custom SLA)</option>
              </select>
            </div>

            <div className="pt-2">
              <Button onClick={handleRegisterDev} disabled={loadingDev} className="w-full sm:w-auto shadow-md">
                {loadingDev ? 'Registering...' : 'Register Developer Account'}
              </Button>
            </div>
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* LEFT COLUMN: API Credentials & Sandbox */}
          <div className="lg:col-span-7 space-y-6">
            {/* API Credentials Card */}
            <Card className="bg-card/75 border-border backdrop-blur-md transition-all duration-300 hover:shadow-lg hover:shadow-primary/5 hover:border-primary/20 hover:-translate-y-[2px]">
              <CardHeader>
                <CardTitle className="text-lg font-bold flex items-center gap-2">
                  <Key className="h-5 w-5 text-primary" />
                  API Gateway Credentials
                </CardTitle>
                <CardDescription>Your access credential tokens for sending secure calls through the API Gateway.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {!devApiKey ? (
                  <div className="space-y-4">
                    <div className="bg-yellow-500/10 border border-yellow-500/20 text-yellow-500 text-xs rounded-lg p-3 leading-relaxed">
                      You do not have an active API Key. Generate one below with access scopes.
                    </div>
                    <div className="space-y-2">
                      <Label className="text-xs font-bold text-muted-foreground uppercase">Configure Scope Permissions:</Label>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {['*', 'whatsapp', 'read:profile', 'write:payment'].map(scope => (
                          <button
                            key={scope}
                            type="button"
                            onClick={() => toggleScope(scope)}
                            className={`px-3 py-1 text-xs rounded-lg border font-semibold transition-all ${
                              selectedScopes.includes(scope)
                                ? 'bg-primary/25 border-primary text-foreground'
                                : 'bg-muted/10 border-border text-muted-foreground hover:bg-muted/20'
                            }`}
                          >
                            {scope === '*' ? 'Full Access (*)' : scope}
                          </button>
                        ))}
                      </div>
                    </div>
                    <Button onClick={handleGenerateDevKey} className="w-full mt-2" size="sm" disabled={loadingDev}>
                      {loadingDev ? 'Generating...' : 'Generate New API Key'}
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center">
                        <span className="text-[10px] font-bold text-muted-foreground uppercase">Your API Key:</span>
                        {isMaskedKey && (
                          <span className="text-[9px] text-yellow-500 font-semibold bg-yellow-500/10 px-1.5 py-0.5 rounded">
                            Masked Key
                          </span>
                        )}
                      </div>
                      <Input
                        type="text"
                        readOnly
                        value={devApiKey}
                        className="font-mono text-xs h-9 bg-muted/25 border-border select-all"
                      />
                    </div>

                    {isMaskedKey ? (
                      <div className="space-y-4">
                        <div className="bg-yellow-500/10 border border-yellow-500/20 text-yellow-500 text-xs rounded-lg p-3 leading-normal">
                          ⚠️ Full API key shown once at creation. Please rotate to get a new active key.
                        </div>
                        <KeyActions devApiKey={devApiKey} loadingDev={loadingDev} onRotate={handleRotateDevKey} onRevoke={handleRevokeDevKey} />
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="bg-accent/10 border border-accent/20 text-accent text-xs rounded-lg p-3 leading-normal">
                          ✓ Copy and save this API key securely. It will not be shown again.
                        </div>
                        <KeyActions devApiKey={devApiKey} loadingDev={loadingDev} onRotate={handleRotateDevKey} onRevoke={handleRevokeDevKey} />
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* API Sandbox Playground */}
            <Card className="bg-card/75 border-border backdrop-blur-md transition-all duration-300 hover:shadow-lg hover:shadow-primary/5 hover:border-primary/20 hover:-translate-y-[2px]">
              <CardHeader>
                <CardTitle className="text-lg font-bold flex items-center gap-2">
                  <Shield className="h-5 w-5 text-primary" />
                  API Sandbox Playground
                </CardTitle>
                <CardDescription>Test API Gateway routing, rate limits, and permission scopes live.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={playgroundMethod}
                    onChange={(e) => setPlaygroundMethod(e.target.value)}
                    className="bg-card border border-border rounded px-2 py-1.5 text-xs text-foreground outline-none"
                  >
                    {['GET', 'POST', 'PUT', 'DELETE'].map(m => <option key={m} value={m}>{m}</option>)}
                  </select>
                  <select
                    value={playgroundPath}
                    onChange={(e) => setPlaygroundPath(e.target.value)}
                    className="col-span-2 bg-card border border-border rounded px-2 py-1.5 text-xs text-foreground outline-none"
                  >
                    <option value="/api/auth/profile">/api/auth/profile (IDP)</option>
                    <option value="/api/payment/orders">/api/payment/orders (Payment)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] font-bold text-muted-foreground uppercase">API Key (X-API-Key header):</span>
                  <Input
                    type="text"
                    placeholder="bk_your_api_key"
                    value={testApiKey}
                    onChange={(e) => setTestApiKey(e.target.value)}
                    className="text-xs font-mono py-1 h-8"
                  />
                </div>

                {playgroundMethod !== 'GET' && playgroundMethod !== 'DELETE' && (
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-muted-foreground uppercase">JSON Payload Body:</span>
                    <textarea
                      value={playgroundBody}
                      onChange={(e) => setPlaygroundBody(e.target.value)}
                      className="w-full bg-card border border-border rounded p-2 text-xs font-mono text-foreground outline-none h-16"
                    />
                  </div>
                )}

                <Button onClick={handleExecutePlayground} className="w-full" size="sm" disabled={loadingPlayground}>
                  {loadingPlayground ? 'Executing...' : 'Execute Gateway Request'}
                </Button>

                {playgroundResult && (
                  <div className="bg-muted/30 border border-border/50 rounded-lg p-3 space-y-2 text-xs font-mono">
                    {playgroundResult.error ? (
                      <div className="text-destructive font-bold">Error: {playgroundResult.error}</div>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="flex justify-between font-bold">
                          <span>Status: <Badge variant={playgroundResult.status! < 400 ? 'success' : 'destructive'} className="text-[9px] py-0 px-1.5">{playgroundResult.status}</Badge></span>
                          <span className="text-muted-foreground">Latency: {playgroundResult.duration}</span>
                        </div>
                        <pre className="bg-background/60 p-2 rounded border border-border/20 overflow-x-auto max-h-[150px] text-[10px] text-foreground">
                          {JSON.stringify(playgroundResult.body, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* RIGHT COLUMN: Usage Stats & Telemetry */}
          <div className="lg:col-span-5 space-y-6">
            {/* Subscription Telemetry Card */}
            <Card className="bg-card/75 border-border backdrop-blur-md transition-all duration-300 hover:shadow-lg hover:shadow-primary/5 hover:border-primary/20 hover:-translate-y-[2px]">
              <CardHeader>
                <CardTitle className="text-lg font-bold flex items-center gap-2">
                  <Terminal className="h-5 w-5 text-primary" />
                  Subscription Telemetry
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {devProfile ? (
                  <div className="space-y-3">
                    <div className="flex justify-between text-sm py-1.5 border-b border-border/25">
                      <span className="text-muted-foreground">Status Plan:</span>
                      <strong className="text-primary font-bold uppercase">{devProfile.tier}</strong>
                    </div>
                    <div className="flex justify-between text-sm py-1.5 border-b border-border/25">
                      <span className="text-muted-foreground">Usage Hits (Month):</span>
                      <strong className="text-foreground">{devProfile.current_month_hits?.toLocaleString() || 0} hits</strong>
                    </div>
                    <div className="flex justify-between text-sm py-1.5">
                      <span className="text-muted-foreground">Assigned Key:</span>
                      <span className="text-xs font-mono text-muted-foreground truncate max-w-[180px]">
                        {devProfile.masked_keys?.length > 0 ? devProfile.masked_keys[0] : 'None'}
                      </span>
                    </div>
                    <AnalyticsChart devProfile={devProfile} />
                  </div>
                ) : (
                  <div className="text-center py-4 text-muted-foreground text-sm animate-pulse">
                    Loading subscription logs...
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Scope Guide Card */}
            <Card className="bg-card/75 border-border backdrop-blur-md">
              <CardHeader>
                <CardTitle className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Scope Authorization Guide</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs leading-relaxed text-muted-foreground">
                {[
                  { scope: '*', desc: 'Full access to read/write all API services.' },
                  { scope: 'read:profile', desc: 'Can read user info profile, avatar, and basic roles.' },
                  { scope: 'write:payment', desc: 'Can trigger simulated gateway payments.' },
                ].map(({ scope, desc }) => (
                  <div key={scope} className="flex justify-between items-center py-1 border-b last:border-0 border-border/25">
                    <strong className="text-foreground font-mono">{scope}</strong>
                    <span>{desc}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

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
            className="text-xs font-semibold hover:bg-muted/10 text-foreground"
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

// ---------------------------------------------------------------------------
// Small reusable sub-component: Key action buttons
// ---------------------------------------------------------------------------

function KeyActions({
  devApiKey,
  loadingDev,
  onRotate,
  onRevoke,
}: {
  devApiKey: string;
  loadingDev: boolean;
  onRotate: (key: string) => void;
  onRevoke: (key: string) => void;
}) {
  return (
    <div className="flex gap-2">
      <Button onClick={() => onRotate(devApiKey)} size="sm" className="flex-1 flex items-center justify-center gap-1.5" disabled={loadingDev}>
        <RotateCw className="h-3.5 w-3.5" />
        Rotate Key
      </Button>
      <Button onClick={() => onRevoke(devApiKey)} size="sm" variant="destructive" className="flex-1 flex items-center justify-center gap-1.5" disabled={loadingDev}>
        <Ban className="h-3.5 w-3.5" />
        Revoke Key
      </Button>
    </div>
  );
}
