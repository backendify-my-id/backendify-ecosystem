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
  Banner
} from '@monorepo/ui';
import { Shield, Key, Terminal, RotateCw, Ban } from 'lucide-react';
import { API_URL } from '@/lib/api';

export default function DeveloperPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [token, setToken] = useState('');
  const [email, setEmail] = useState('');
  
  // Developer Portal States
  const [devProfile, setDevProfile] = useState<any>(null);
  const [devApiKey, setDevApiKey] = useState<string>('');
  const [loadingDev, setLoadingDev] = useState(false);
  const [devRegistered, setDevRegistered] = useState(false);
  const [selectedTier, setSelectedTier] = useState('free');

  // Scopes and Playground States
  const [selectedScopes, setSelectedScopes] = useState<string[]>(['*']);
  const [playgroundPath, setPlaygroundPath] = useState('/api/auth/profile');
  const [playgroundMethod, setPlaygroundMethod] = useState('GET');
  const [playgroundBody, setPlaygroundBody] = useState('{}');
  const [playgroundResult, setPlaygroundResult] = useState<any>(null);
  const [loadingPlayground, setLoadingPlayground] = useState(false);
  const [testApiKey, setTestApiKey] = useState('');

  // Feedbacks
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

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

  const fetchDevUsage = async (userEmail: string) => {
    try {
      const res = await fetch(`http://localhost:8601/portal/usage?email=${encodeURIComponent(userEmail)}`);
      if (res.ok) {
        const result = await res.json();
        setDevProfile(result);
        setDevRegistered(true);

        if (result.has_active_key) {
          const localKey = localStorage.getItem('dev_api_key');
          if (localKey) {
            setDevApiKey(localKey);
            setTestApiKey(localKey);
          } else if (result.masked_keys && result.masked_keys.length > 0) {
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
    } catch (err) {
      console.warn('Failed to fetch developer portal usage:', err);
    }
  };

  const handleRegisterDev = async () => {
    setLoadingDev(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await fetch('http://localhost:8601/portal/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email, tier: selectedTier })
      });
      const result = await res.json();
      if (res.ok) {
        setSuccessMsg('Successfully registered as an API Developer!');
        toast({ title: 'Registered', description: 'Developer profile registered.', variant: 'success' });
        fetchDevUsage(email);
      } else {
        setErrorMsg(result.error || 'Failed to register developer profile');
      }
    } catch (err) {
      setErrorMsg('Failed to connect to gateway');
    } finally {
      setLoadingDev(false);
    }
  };

  const handleGenerateDevKey = async () => {
    setLoadingDev(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await fetch('http://localhost:8601/portal/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email, scopes: selectedScopes.join(',') })
      });
      const result = await res.json();
      if (res.ok) {
        setDevApiKey(result.key);
        setTestApiKey(result.key);
        localStorage.setItem('dev_api_key', result.key);
        setSuccessMsg('New API Key generated successfully! Please copy it now.');
        toast({ title: 'Key Generated', description: 'API Key generated successfully.', variant: 'success' });
        fetchDevUsage(email);
      } else {
        setErrorMsg(result.error || 'Failed to generate key');
      }
    } catch (err) {
      setErrorMsg('Failed to connect to gateway');
    } finally {
      setLoadingDev(false);
    }
  };

  const handleRevokeDevKey = async (keyToRevoke: string) => {
    if (!confirm('Are you sure you want to revoke this API Key? It will immediately stop working.')) return;
    setLoadingDev(true);
    setErrorMsg('');
    setSuccessMsg('');
    const actualKey = keyToRevoke.includes('...') ? localStorage.getItem('dev_api_key') || '' : keyToRevoke;
    
    const payload: any = {};
    if (actualKey) {
      payload.key = actualKey;
    } else {
      payload.email = email;
    }

    try {
      const res = await fetch('http://localhost:8601/portal/keys/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const result = await res.json();
      if (res.ok) {
        setSuccessMsg('API Key successfully revoked.');
        toast({ title: 'Key Revoked', description: 'API Key revoked successfully.', variant: 'default' });
        setDevApiKey('');
        setTestApiKey('');
        localStorage.removeItem('dev_api_key');
        fetchDevUsage(email);
      } else {
        setErrorMsg(result.error || 'Failed to revoke key');
      }
    } catch (err) {
      setErrorMsg('Failed to connect to gateway');
    } finally {
      setLoadingDev(false);
    }
  };

  const handleRotateDevKey = async (oldKey: string) => {
    if (!confirm('Are you sure you want to rotate this key? A new key will be generated, and the old one will stop working.')) return;
    setLoadingDev(true);
    setErrorMsg('');
    setSuccessMsg('');
    const actualKey = oldKey.includes('...') ? localStorage.getItem('dev_api_key') || '' : oldKey;

    const payload: any = {};
    if (actualKey) {
      payload.old_key = actualKey;
    } else {
      payload.email = email;
    }

    try {
      const res = await fetch('http://localhost:8601/portal/keys/rotate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const result = await res.json();
      if (res.ok) {
        setDevApiKey(result.new_key);
        setTestApiKey(result.new_key);
        localStorage.setItem('dev_api_key', result.new_key);
        setSuccessMsg('API Key rotated successfully! Please copy your new key.');
        toast({ title: 'Key Rotated', description: 'New API Key generated.', variant: 'success' });
        fetchDevUsage(email);
      } else {
        setErrorMsg(result.error || 'Failed to rotate key');
      }
    } catch (err) {
      setErrorMsg('Failed to connect to gateway');
    } finally {
      setLoadingDev(false);
    }
  };

  const toggleScope = (scope: string) => {
    if (scope === '*') {
      setSelectedScopes(['*']);
      return;
    }
    let newScopes = [...selectedScopes].filter(s => s !== '*');
    if (newScopes.includes(scope)) {
      newScopes = newScopes.filter(s => s !== scope);
    } else {
      newScopes.push(scope);
    }
    if (newScopes.length === 0) {
      newScopes = ['*'];
    }
    setSelectedScopes(newScopes);
  };

  const handleExecutePlayground = async () => {
    setLoadingPlayground(true);
    setPlaygroundResult(null);
    try {
      const headers: any = {};
      if (testApiKey) {
        headers['X-API-Key'] = testApiKey;
      }
      
      const config: any = {
        method: playgroundMethod,
        headers: {
          ...headers,
          'Content-Type': 'application/json'
        }
      };

      if (playgroundMethod !== 'GET' && playgroundMethod !== 'DELETE') {
        config.body = playgroundBody;
      }

      const start = Date.now();
      const res = await fetch(`http://localhost:8601${playgroundPath}`, config);
      const duration = Date.now() - start;
      
      const text = await res.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch (e) {
        data = text;
      }

      setPlaygroundResult({
        status: res.status,
        statusText: res.statusText,
        duration: `${duration}ms`,
        body: data
      });
    } catch (err: any) {
      setPlaygroundResult({
        error: err.message || 'Network connection error'
      });
    } finally {
      setLoadingPlayground(false);
    }
  };

  const renderAnalyticsChart = () => {
    const chartData = devProfile?.history && devProfile.history.length > 0 ? devProfile.history : [
      { MonthYear: '03_26', TotalHits: 1200 },
      { MonthYear: '04_26', TotalHits: 3500 },
      { MonthYear: '05_26', TotalHits: 7200 },
      { MonthYear: '06_26', TotalHits: 5900 },
      { MonthYear: devProfile?.current_month || '07_26', TotalHits: devProfile?.current_month_hits || 0 }
    ];

    const maxVal = Math.max(...chartData.map((d: any) => d.TotalHits), 100);
    const height = 120;
    const width = 450;
    const padding = 25;

    const points = chartData.map((d: any, idx: number) => {
      const divisor = chartData.length > 1 ? chartData.length - 1 : 1;
      const x = chartData.length > 1
        ? padding + (idx * (width - padding * 2)) / divisor
        : width / 2;
      const y = height - padding - (d.TotalHits * (height - padding * 2)) / maxVal;
      return { x, y, label: d.MonthYear, val: d.TotalHits };
    });

    const polylinePath = points.map((p: any) => `${p.x},${p.y}`).join(' ');
    const areaPath = points.length > 0 ? `${points[0].x},${height - padding} ` + polylinePath + ` ${points[points.length - 1].x},${height - padding}` : '';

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
              <polyline
                fill="none"
                stroke="var(--primary)"
                strokeWidth={3}
                points={polylinePath}
              />
            )}

            {points.map((p: any, idx: number) => (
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
  };

  const isMaskedKey = devApiKey.includes('...');

  return (
    <div className="space-y-6">
      {/* Header section */}
      <div>
        <h2 className="text-xl font-bold tracking-tight">API Developer Center</h2>
        <p className="text-sm text-muted-foreground">Manage your developer credentials, scopes, and test gateway calls inside the sandbox playground.</p>
      </div>

      {/* Feedbacks */}
      {successMsg && (
        <Banner variant="success" onClose={() => setSuccessMsg('')}>
          {successMsg}
        </Banner>
      )}
      {errorMsg && (
        <Banner variant="error" onClose={() => setErrorMsg('')}>
          {errorMsg}
        </Banner>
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
                Unlock API key credentials to build applications with the Backendify Gateway. Register for a developer profile now.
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
                <CardDescription>
                  Your access credential tokens for sending secure calls through the API Gateway.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {!devApiKey ? (
                  <div className="space-y-4">
                    <div className="bg-yellow-500/10 border border-yellow-500/20 text-yellow-500 text-xs rounded-lg p-3 leading-relaxed">
                      You currently do not have an active API Key. Generate one below with access scopes.
                    </div>
                    
                    <div className="space-y-2">
                      <Label className="text-xs font-bold text-muted-foreground uppercase">Configure Scope Permissions:</Label>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {['*', 'read:profile', 'write:payment'].map(scope => (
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
                            Masked Key (Saved value not in local session)
                          </span>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <Input
                          type="text"
                          readOnly
                          value={devApiKey}
                          className="font-mono text-xs h-9 bg-muted/25 border-border select-all"
                        />
                      </div>
                    </div>

                    {isMaskedKey ? (
                      <div className="space-y-4">
                        <div className="bg-yellow-500/10 border border-yellow-500/20 text-yellow-500 text-xs rounded-lg p-3 leading-normal">
                          ⚠️ For security reasons, the full API key is only shown once when generated. Since it is masked, please rotate it to generate a new active key.
                        </div>
                        <div className="flex gap-2">
                          <Button onClick={() => handleRotateDevKey(devApiKey)} size="sm" className="flex-1 flex items-center justify-center gap-1.5" disabled={loadingDev}>
                            <RotateCw className="h-3.5 w-3.5" />
                            Rotate Key
                          </Button>
                          <Button onClick={() => handleRevokeDevKey(devApiKey)} size="sm" variant="destructive" className="flex-1 flex items-center justify-center gap-1.5" disabled={loadingDev}>
                            <Ban className="h-3.5 w-3.5" />
                            Revoke Key
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="bg-accent/10 border border-accent/20 text-accent text-xs rounded-lg p-3 leading-normal">
                          ✓ Copy and save this API key securely. It will not be shown again.
                        </div>
                        <div className="flex gap-2">
                          <Button onClick={() => handleRotateDevKey(devApiKey)} size="sm" className="flex-1 flex items-center justify-center gap-1.5" disabled={loadingDev}>
                            <RotateCw className="h-3.5 w-3.5" />
                            Rotate Key
                          </Button>
                          <Button onClick={() => handleRevokeDevKey(devApiKey)} size="sm" variant="destructive" className="flex-1 flex items-center justify-center gap-1.5" disabled={loadingDev}>
                            <Ban className="h-3.5 w-3.5" />
                            Revoke Key
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* API Sandbox Playground Card */}
            {devRegistered && (
              <Card className="bg-card/75 border-border backdrop-blur-md transition-all duration-300 hover:shadow-lg hover:shadow-primary/5 hover:border-primary/20 hover:-translate-y-[2px]">
                <CardHeader>
                  <CardTitle className="text-lg font-bold flex items-center gap-2">
                    <Shield className="h-5 w-5 text-primary" />
                    API Sandbox Playground
                  </CardTitle>
                  <CardDescription>
                    Test API Gateway routing, rate limits, and permission scopes live.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      value={playgroundMethod}
                      onChange={(e) => setPlaygroundMethod(e.target.value)}
                      className="bg-card border border-border rounded px-2 py-1.5 text-xs text-foreground outline-none"
                    >
                      <option value="GET">GET</option>
                      <option value="POST">POST</option>
                      <option value="PUT">PUT</option>
                      <option value="DELETE">DELETE</option>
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
                            <span>Status: <Badge variant={playgroundResult.status < 400 ? 'success' : 'destructive'} className="text-[9px] py-0 px-1.5">{playgroundResult.status}</Badge></span>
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
            )}
          </div>

          {/* RIGHT COLUMN: Usage Stats & Telemetry */}
          <div className="lg:col-span-5 space-y-6">
            {/* Developer Profile Card */}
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
                        {devProfile.masked_keys && devProfile.masked_keys.length > 0 ? devProfile.masked_keys[0] : 'None'}
                      </span>
                    </div>

                    {renderAnalyticsChart()}
                  </div>
                ) : (
                  <div className="text-center py-4 text-muted-foreground text-sm animate-pulse">
                    Loading subscription logs...
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Scope Information card */}
            <Card className="bg-card/75 border-border backdrop-blur-md">
              <CardHeader>
                <CardTitle className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Scope Authorization Guide</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs leading-relaxed text-muted-foreground">
                <div className="flex justify-between items-center py-1 border-b border-border/25">
                  <strong className="text-foreground font-mono">*</strong>
                  <span>Full access to read/write all API services.</span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-border/25">
                  <strong className="text-foreground font-mono">read:profile</strong>
                  <span>Can read user info profile, user avatar, and basic roles.</span>
                </div>
                <div className="flex justify-between items-center py-1">
                  <strong className="text-foreground font-mono">write:payment</strong>
                  <span>Can trigger simulated gateway payments.</span>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
