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
  Skeleton,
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
import { Shield, HardDrive, CreditCard, CheckCircle2, User, Key, Trash2, Power, ShieldAlert } from 'lucide-react';
import { API_URL } from '@/lib/api';

interface ProfileData {
  user_id: string;
  mfa_enabled: boolean;
  email: string;
  roles: string[];
  profile: {
    FullName: string;
    AvatarUrl: string;
    Bio: string;
  };
}

interface SessionData {
  id: string;
  ip_address: string;
  user_agent: string;
  created_at: string;
  expires_at: string;
}

export default function DashboardPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [token, setToken] = useState('');
  const [email, setEmail] = useState('');
  
  // Data State
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [sessions, setSessions] = useState<SessionData[]>([]);
  const [loadingProfile, setLoadingProfile] = useState(false);

  // MFA Setup State
  const [mfaSecret, setMfaSecret] = useState('');
  const [mfaUrl, setMfaUrl] = useState('');
  const [mfaVerificationCode, setMfaVerificationCode] = useState('');
  const [mfaSetupVisible, setMfaSetupVisible] = useState(false);

  // Simulator States
  const [amount, setAmount] = useState('49.99');
  const [paymentStatus, setPaymentStatus] = useState('');
  const [txId, setTxId] = useState('');
  const [fileName, setFileName] = useState('invoice_draft.pdf');
  const [presignedUrl, setPresignedUrl] = useState('');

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

  useEffect(() => {
    const savedToken = localStorage.getItem('token');
    const savedEmail = localStorage.getItem('email') || '';
    
    if (savedToken) {
      setToken(savedToken);
      setEmail(savedEmail);
      fetchUserData(savedToken);
    } else {
      router.push('/login');
    }
  }, [router]);

  const fetchUserData = async (activeToken: string) => {
    setLoadingProfile(true);
    try {
      // 1. Fetch Profile
      const profileRes = await fetch(API_URL + '/api/profile', {
        headers: { 'Authorization': `Bearer ${activeToken}` }
      });
      if (profileRes.ok) {
        const profileResult = await profileRes.json();
        setProfile(profileResult.data);
      } else if (profileRes.status === 401) {
        handleLogout();
        return;
      }

      // 2. Fetch Active Sessions
      const sessionsRes = await fetch(API_URL + '/api/profile/sessions', {
        headers: { 'Authorization': `Bearer ${activeToken}` }
      });
      if (sessionsRes.ok) {
        const sessionsResult = await sessionsRes.json();
        setSessions(sessionsResult.data || []);
      }
    } catch (err) {
      console.error('Error loading account data:', err);
    } finally {
      setLoadingProfile(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('email');
    localStorage.removeItem('dev_api_key');
    router.push('/login');
  };

  // Revoke specific session
  const handleRevokeSession = (sessId: string) => {
    askConfirmation(
      'Revoke User Session',
      'Are you sure you want to terminate this user session? The device using this session will be logged out and required to re-authenticate.',
      async () => {
        try {
          const res = await fetch(`${API_URL}/api/profile/sessions/${sessId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
          });
          if (res.ok) {
            setSuccessMsg('Session successfully revoked');
            toast({ title: 'Session Revoked', description: 'Selected user session revoked successfully.', variant: 'success' });
            fetchUserData(token);
          } else {
            const result = await res.json();
            setErrorMsg(result.message || 'Failed to revoke session');
            toast({ title: 'Error', description: result.message || 'Failed to revoke session.', variant: 'destructive' });
          }
        } catch (err) {
          setErrorMsg('Failed to connect to backend');
          toast({ title: 'Connection Error', description: 'Failed to connect to authentication server.', variant: 'destructive' });
        }
      }
    );
  };

  // Revoke all other sessions
  const handleRevokeAllOtherSessions = () => {
    askConfirmation(
      'Revoke All Other Sessions',
      'Are you sure you want to terminate all other active user sessions? All other logged-in devices will be signed out immediately.',
      async () => {
        try {
          const res = await fetch(API_URL + '/api/profile/sessions', {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
          });
          if (res.ok) {
            setSuccessMsg('All other sessions revoked successfully.');
            toast({ title: 'Sessions Revoked', description: 'All other active sessions revoked.', variant: 'success' });
            fetchUserData(token);
          } else {
            const result = await res.json();
            setErrorMsg(result.message || 'Failed to revoke other sessions');
            toast({ title: 'Error', description: result.message || 'Failed to revoke sessions.', variant: 'destructive' });
          }
        } catch (err) {
          setErrorMsg('Failed to connect to backend');
          toast({ title: 'Connection Error', description: 'Failed to connect to authentication server.', variant: 'destructive' });
        }
      }
    );
  };

  // MFA Setup Actions
  const handleInitiateMfa = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await fetch(API_URL + '/api/mfa/setup', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const result = await res.json();
      if (res.ok && result.data) {
        setMfaSecret(result.data.secret);
        setMfaUrl(result.data.url);
        setMfaSetupVisible(true);
        toast({ title: 'MFA Initiated', description: 'Enter the verification code to activate.', variant: 'default' });
      } else {
        setErrorMsg(result.message || 'Failed to initiate MFA setup.');
        toast({ title: 'MFA Error', description: result.message || 'Failed to initiate MFA.', variant: 'destructive' });
      }
    } catch (err) {
      setErrorMsg('Failed to reach authentication server.');
      toast({ title: 'Connection Error', description: 'Failed to reach authentication server.', variant: 'destructive' });
    }
  };

  const handleVerifyAndEnableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await fetch(API_URL + '/api/mfa/validate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ code: mfaVerificationCode })
      });
      const result = await res.json();
      if (res.ok) {
        setSuccessMsg('MFA has been successfully configured and activated!');
        toast({ title: 'MFA Activated', description: 'TOTP Multi-Factor Authentication is active.', variant: 'success' });
        setMfaSetupVisible(false);
        setMfaVerificationCode('');
        fetchUserData(token);
      } else {
        setErrorMsg(result.message || 'MFA validation failed.');
        toast({ title: 'MFA Verification Failed', description: result.message || 'Code validation failed.', variant: 'destructive' });
      }
    } catch (err) {
      setErrorMsg('Failed to submit verification.');
      toast({ title: 'Error', description: 'Failed to submit verification code.', variant: 'destructive' });
    }
  };

  const handleDisableMfa = async () => {
    const code = prompt('Please enter your MFA TOTP Code to disable MFA:');
    if (!code) return;
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await fetch(API_URL + '/api/mfa/disable', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ code })
      });
      const result = await res.json();
      if (res.ok) {
        setSuccessMsg('MFA deactivated.');
        toast({ title: 'MFA Deactivated', description: 'Multi-factor authentication disabled.', variant: 'default' });
        fetchUserData(token);
      } else {
        setErrorMsg(result.message || 'MFA validation failed.');
        toast({ title: 'MFA Deactivation Failed', description: result.message || 'Code validation failed.', variant: 'destructive' });
      }
    } catch (err) {
      setErrorMsg('Failed to submit request.');
      toast({ title: 'Error', description: 'Failed to submit request to server.', variant: 'destructive' });
    }
  };

  // Simulators
  const handleSimulatePayment = () => {
    setPaymentStatus('Processing through Gateway...');
    setTimeout(() => {
      setTxId('tx_' + Math.random().toString(36).substr(2, 9));
      setPaymentStatus('SUCCESS');
    }, 1200);
  };

  const handleGetPresignedUrl = () => {
    const bucket = 'user-uploads';
    setPresignedUrl(`http://localhost:9000/${bucket}/${fileName}?expires=900&access_key=minioadmin&signature=${Math.random().toString(36).substr(2, 16)}`);
  };

  return (
    <div className="space-y-6">
      {/* Header section */}
      <div>
        <h2 className="text-xl font-bold tracking-tight">Account & Security Settings</h2>
        <p className="text-sm text-muted-foreground">Manage your developer profile settings, MFA security layers, and active web sessions.</p>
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT COLUMN: Profile & Gateway Simulators */}
        <div className="lg:col-span-7 space-y-6">
          {/* Identity Profile Card */}
          <Card className="bg-card/75 border-border backdrop-blur-md transition-all duration-300 hover:shadow-lg hover:shadow-primary/5 hover:border-primary/20 hover:-translate-y-[2px]">
            <CardHeader>
              <CardTitle className="text-lg font-bold flex items-center gap-2">
                <User className="h-5 w-5 text-primary" />
                Your Identity Profile
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loadingProfile ? (
                <div className="flex gap-4 items-center">
                  <Skeleton className="h-16 w-16 rounded-full" />
                  <div className="space-y-2 flex-1">
                    <Skeleton className="h-5 w-1/3" />
                    <Skeleton className="h-4 w-1/2" />
                  </div>
                </div>
              ) : profile ? (
                <div className="flex flex-col sm:flex-row gap-4 sm:items-center">
                  <img 
                    src={profile.profile?.AvatarUrl || 'https://www.gravatar.com/avatar/00000000000000000000000000000000?d=mp&f=y'} 
                    alt="Avatar" 
                    className="w-16 h-16 rounded-full border-2 border-primary object-cover"
                  />
                  <div className="flex-1 space-y-1">
                    <h3 className="text-base font-bold text-foreground">{profile.profile?.FullName || 'Anonymous User'}</h3>
                    <span className="text-sm text-muted-foreground block">Email: {profile.email}</span>
                    <div className="flex gap-2 flex-wrap pt-1">
                      {profile.roles?.map(role => (
                        <Badge key={role} variant="default" className="text-xs px-2 py-0.5">
                          {role}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center py-4 text-muted-foreground text-sm">
                  Failed to load profile details.
                </div>
              )}
            </CardContent>
          </Card>

          {/* Storage Gateway Card */}
          <Card className="bg-card/75 border-border backdrop-blur-md transition-all duration-300 hover:shadow-lg hover:shadow-primary/5 hover:border-primary/20 hover:-translate-y-[2px]">
            <CardHeader>
              <CardTitle className="text-lg font-bold flex items-center gap-2">
                <HardDrive className="h-5 w-5 text-primary" />
                File Upload & Pre-signed URL (MinIO Gateway)
              </CardTitle>
              <CardDescription>
                Simulate getting a secure URL from MinIO storage backend to safely upload files.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label className="text-xs tracking-wider">File Name to Upload:</Label>
                <Input
                  type="text"
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                  placeholder="invoice_draft.pdf"
                />
              </div>
              <Button onClick={handleGetPresignedUrl} size="sm" className="w-full">
                Get Pre-signed Upload Link
              </Button>
              {presignedUrl && (
                <div className="bg-muted/30 border border-border/50 rounded-lg p-3 text-xs font-mono break-all space-y-1">
                  <span className="text-[10px] text-muted-foreground font-bold block uppercase">Generated URL:</span>
                  <a href={presignedUrl} target="_blank" className="text-primary hover:underline font-semibold block">{presignedUrl}</a>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Payment Simulator Card */}
          <Card className="bg-card/75 border-border backdrop-blur-md transition-all duration-300 hover:shadow-lg hover:shadow-primary/5 hover:border-primary/20 hover:-translate-y-[2px]">
            <CardHeader>
              <CardTitle className="text-lg font-bold flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-primary" />
                Payment Billing Simulator (mock)
              </CardTitle>
              <CardDescription>
                Test downstream mock billing payment transactions.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label className="text-xs tracking-wider">Amount ($USD):</Label>
                <Input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="49.99"
                />
              </div>
              <Button onClick={handleSimulatePayment} size="sm" className="w-full">
                Trigger Sandbox Payment
              </Button>
              {paymentStatus && (
                <div className="flex justify-between items-center bg-muted/30 border border-border/50 rounded-lg p-3 text-xs font-mono">
                  <span>Status: <strong className={paymentStatus === 'SUCCESS' ? 'text-accent' : 'text-primary'}>{paymentStatus}</strong></span>
                  {txId && <span>Tx ID: <strong>{txId}</strong></span>}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* RIGHT COLUMN: Sessions & Security */}
        <div className="lg:col-span-5 space-y-6">
          {/* MFA Settings Card */}
          <Card className="bg-card/75 border-border backdrop-blur-md transition-all duration-300 hover:shadow-lg hover:shadow-primary/5 hover:border-primary/20 hover:-translate-y-[2px]">
            <CardHeader>
              <CardTitle className="text-lg font-bold flex items-center gap-2">
                <Key className="h-5 w-5 text-primary" />
                Multi-Factor Auth (MFA)
              </CardTitle>
            </CardHeader>
            <CardContent>
              {profile?.mfa_enabled ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-accent text-sm font-bold bg-accent/10 border border-accent/20 p-2.5 rounded-lg">
                    <CheckCircle2 className="h-4 w-4" />
                    TOTP MFA is active on your developer account.
                  </div>
                  <Button 
                    onClick={handleDisableMfa}
                    variant="destructive"
                    className="w-full"
                  >
                    Deactivate MFA Settings
                  </Button>
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="text-sm text-muted-foreground">
                    Enhance your account safety by configuring dynamic time-based authenticator passwords (TOTP).
                  </p>
                  
                  {!mfaSetupVisible ? (
                    <Button 
                      onClick={handleInitiateMfa}
                      className="w-full"
                    >
                      Configure Authenticator App
                    </Button>
                  ) : (
                    <form onSubmit={handleVerifyAndEnableMfa} className="space-y-4">
                      <div className="bg-muted/40 border border-border p-3 rounded-lg text-center space-y-1">
                        <span className="text-xs text-muted-foreground block uppercase tracking-wider font-bold">Secret Key:</span>
                        <code className="text-sm text-primary font-bold block select-all">{mfaSecret}</code>
                        <span className="text-[10px] text-muted-foreground block pt-1">
                          Manually add this key or scan configuration link in Google/Microsoft Authenticator.
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs tracking-wider">Verify Code:</Label>
                        <Input
                          type="text"
                          placeholder="000000"
                          value={mfaVerificationCode}
                          onChange={(e) => setMfaVerificationCode(e.target.value)}
                          maxLength={6}
                          className="text-center font-bold tracking-[0.2em]"
                          required
                        />
                      </div>
                      <div className="flex gap-2">
                        <Button type="submit" className="flex-1">Activate</Button>
                        <Button type="button" variant="outline" onClick={() => setMfaSetupVisible(false)} className="flex-1">Cancel</Button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Active Sessions Card */}
          <Card className="bg-card/75 border-border backdrop-blur-md transition-all duration-300 hover:shadow-lg hover:shadow-primary/5 hover:border-primary/20 hover:-translate-y-[2px]">
            <CardHeader className="flex flex-row justify-between items-center space-y-0">
              <CardTitle className="text-lg font-bold flex items-center gap-2">
                <Power className="h-5 w-5 text-primary" />
                Active Sessions
              </CardTitle>
              {sessions.length > 1 && (
                <button 
                  onClick={handleRevokeAllOtherSessions}
                  className="text-xs font-bold text-destructive hover:underline bg-transparent border-none cursor-pointer"
                >
                  Kill Others
                </button>
              )}
            </CardHeader>
            <CardContent className="space-y-3 max-h-[350px] overflow-y-auto pr-1">
              {loadingProfile ? (
                <div className="space-y-2">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </div>
              ) : sessions.length > 0 ? (
                sessions.map(sess => (
                  <div 
                    key={sess.id} 
                    className="flex justify-between items-center p-3 rounded-lg bg-muted/20 border border-border/20 text-sm"
                  >
                    <div className="flex-1 overflow-hidden space-y-0.5">
                      <span className="block font-bold text-foreground">IP: {sess.ip_address || '127.0.0.1'}</span>
                      <span className="block text-xs text-muted-foreground truncate">
                        {sess.user_agent || 'Unknown browser / tool'}
                      </span>
                    </div>
                    <button 
                      onClick={() => handleRevokeSession(sess.id)}
                      className="text-destructive hover:text-destructive/80 p-1.5 ml-2 cursor-pointer transition-colors"
                      title="Revoke Session"
                    >
                      <Trash2 className="h-4.5 w-4.5" />
                    </button>
                  </div>
                ))
              ) : (
                <div className="text-center py-6 text-muted-foreground text-sm">
                  No active sessions found.
                </div>
              )}
            </CardContent>
          </Card>
        </div>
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
