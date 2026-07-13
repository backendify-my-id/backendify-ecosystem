'use client';

import React, { useEffect, useState, useRef } from 'react';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Button,
  Badge,
  Input,
  Label,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  useToast,
} from '@monorepo/ui';
import {
  Smartphone,
  Plus,
  Trash2,
  LogOut,
  QrCode,
  RefreshCw,
  Link as LinkIcon,
  CheckCircle,
  XCircle,
  HelpCircle,
  ArrowLeft,
  KeyRound,
} from 'lucide-react';
import Link from 'next/link';
import {
  getDevices,
  createDevice,
  deleteDevice,
  getDeviceLogin,
  logoutDevice,
  registerDeviceWebhook,
} from '@/actions/devices';
import { useWhatsAppWs } from '@/hooks/useWhatsAppWs';

interface Device {
  id: string;
  phoneNumber?: string;
  displayName?: string;
  state: string;
  jid?: string;
  createdAt?: string;
}

export default function DevicesPage() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [newDeviceId, setNewDeviceId] = useState('');
  const [creating, setCreating] = useState(false);

  // Login/Pair Modal State
  const [loginOpen, setLoginOpen] = useState(false);
  const [activeDeviceId, setActiveDeviceId] = useState<string | null>(null);
  const [qrLink, setQrLink] = useState<string>('');
  const [qrDuration, setQrDuration] = useState<number>(0);
  const [countdown, setCountdown] = useState<number>(0);
  const [loadingQr, setLoadingQr] = useState(false);

  // Pairing Code State
  const [phoneNumber, setPhoneNumber] = useState('');
  const [pairingCode, setPairingCode] = useState<string>('');
  const [gettingCode, setGettingCode] = useState(false);

  const { toast } = useToast();
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Fetch devices on load
  const loadDevices = async () => {
    setLoading(true);
    const res = await getDevices();
    if (res.success && res.data) {
      setDevices(res.data);
    } else {
      toast({
        title: 'Error fetching devices',
        description: res.error || 'Failed to communicate with Go backend',
        variant: 'destructive',
      });
    }
    setLoading(false);
  };

  useEffect(() => {
    loadDevices();
  }, []);

  // Derive the target device ID for WebSocket connection:
  // Prefer active/selected login device, fall back to first registered device, or null if database is empty.
  const targetDeviceId = activeDeviceId || (devices.length > 0 ? devices[0].id : null);

  // Listen to live WebSocket status updates
  useWhatsAppWs((msg) => {
    console.log('WS event received in DevicesPage:', msg);
    // Refresh device list for any key event (excluding webhook updates to prevent loops)
    if (
      msg.code === 'LOGIN_SUCCESS' ||
      msg.code === 'DEVICE_LOGGED_OUT' ||
      msg.code === 'LIST_DEVICES'
    ) {
      loadDevices();

      if (msg.code === 'LOGIN_SUCCESS') {
        toast({
          title: 'WhatsApp Connected!',
          description: msg.message || 'Device successfully paired',
          variant: 'success',
        });
        
        // Auto register webhook for chatbot
        const idToRegister = targetDeviceId || activeDeviceId;
        if (idToRegister) {
          registerDeviceWebhook(idToRegister).catch((err) =>
            console.error('Failed to register webhook on login:', err)
          );
        }

        // Auto close login modal if it was open
        setLoginOpen(false);
      }
    }
  }, targetDeviceId);

  // Handle countdown for QR code expiration
  useEffect(() => {
    if (countdown > 0) {
      timerRef.current = setTimeout(() => {
        setCountdown((prev) => prev - 1);
      }, 1000);
    } else if (countdown === 0 && qrLink) {
      // Auto-refresh when countdown hits 0
      handleStartLogin(activeDeviceId!);
    }

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [countdown, qrLink]);

  // Actions
  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeviceId.trim()) return;

    setCreating(true);
    const res = await createDevice(newDeviceId.trim());
    if (res.success) {
      toast({
        title: 'Device created',
        description: `Device ID: ${newDeviceId} successfully registered.`,
        variant: 'success',
      });
      setNewDeviceId('');
      setCreateOpen(false);
      loadDevices();
    } else {
      toast({
        title: 'Creation failed',
        description: res.error || 'Failed to create device session',
        variant: 'destructive',
      });
    }
    setCreating(false);
  };

  const handleDelete = async (deviceId: string) => {
    if (!confirm(`Are you sure you want to permanently delete device "${deviceId}"?`)) return;

    const res = await deleteDevice(deviceId);
    if (res.success) {
      toast({
        title: 'Device purged',
        description: `Device ID: ${deviceId} completely removed.`,
        variant: 'success',
      });
      loadDevices();
      if (activeDeviceId === deviceId) {
        setLoginOpen(false);
      }
    } else {
      toast({
        title: 'Deletion failed',
        description: res.error,
        variant: 'destructive',
      });
    }
  };

  const handleLogout = async (deviceId: string) => {
    if (!confirm(`Are you sure you want to logout device "${deviceId}"?`)) return;

    const res = await logoutDevice(deviceId);
    if (res.success) {
      toast({
        title: 'Logout requested',
        description: `WhatsApp session disconnected.`,
        variant: 'success',
      });
      loadDevices();
    } else {
      toast({
        title: 'Logout failed',
        description: res.error,
        variant: 'destructive',
      });
    }
  };

  const handleStartLogin = async (deviceId: string) => {
    setActiveDeviceId(deviceId);
    setLoadingQr(true);
    setQrLink('');
    setPairingCode('');
    setPhoneNumber('');
    setLoginOpen(true);

    const res = await getDeviceLogin(deviceId);
    if (res.success && res.data) {
      setQrLink(res.data.qr_link);
      setQrDuration(res.data.qr_duration);
      setCountdown(res.data.qr_duration);
    } else {
      toast({
        title: 'QR Code Generation failed',
        description: res.error || 'Could not fetch login link',
        variant: 'destructive',
      });
      setLoginOpen(false);
    }
    setLoadingQr(false);
  };

  const handleGetPairingCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneNumber.trim() || !activeDeviceId) return;

    setGettingCode(true);
    setPairingCode('');

    try {
      const sanitizedPhone = phoneNumber.replace(/\D/g, '');
      const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8610';
      const response = await fetch(
        `${apiBase}/devices/${encodeURIComponent(activeDeviceId)}/login/code?phone=${sanitizedPhone}`,
        { method: 'POST' }
      );
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || 'Failed to generate code');
      }
      const data = await response.json();
      if (data.results && data.results.pair_code) {
        setPairingCode(data.results.pair_code);
        toast({
          title: 'Pairing Code Generated',
          description: 'Enter this code in your phone WhatsApp linked devices menu.',
          variant: 'success',
        });
      }
    } catch (err: any) {
      toast({
        title: 'Failed to generate code',
        description: err.message,
        variant: 'destructive',
      });
    } finally {
      setGettingCode(false);
    }
  };

  const getStatusBadge = (state: string) => {
    switch (state) {
      case 'logged_in':
        return <Badge variant="success">Connected</Badge>;
      case 'connected':
        return <Badge variant="info">Handshaking</Badge>;
      case 'connecting':
        return <Badge variant="warning">Connecting</Badge>;
      default:
        return <Badge variant="destructive">Offline</Badge>;
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground font-sans p-6 md:p-10 space-y-8">
      {/* Header */}
      <header className="flex justify-between items-center border-b border-border/40 pb-5">
        <div className="flex items-center gap-3">
          <Link href="/" className="text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground uppercase">
              WhatsApp Device Registry
            </h1>
            <p className="text-xs text-muted-foreground mt-1">
              Add and manage WhatsApp linked session tokens
            </p>
          </div>
        </div>
        <Button size="sm" className="font-bold gap-2" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4.5 w-4.5" />
          Add Device
        </Button>
      </header>

      {/* Main content grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-pulse">
          {[1, 2, 3].map((n) => (
            <Card key={n} className="bg-card border-border/40 h-48" />
          ))}
        </div>
      ) : devices.length === 0 ? (
        <Card className="border-dashed border-border/60 py-16 flex flex-col items-center justify-center text-center max-w-lg mx-auto">
          <Smartphone className="h-12 w-12 text-muted-foreground mb-4 opacity-50" />
          <h2 className="text-base font-bold text-foreground">No devices configured</h2>
          <p className="text-xs text-muted-foreground mt-1 px-6 max-w-sm">
            You must create a session ID to pair your phone to the Go-WhatsApp gateway.
          </p>
          <Button variant="outline" className="mt-5 text-xs font-bold" onClick={() => setCreateOpen(true)}>
            Create First Session
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {devices.map((device) => (
            <Card key={device.id} className="bg-card border-border/40 hover:shadow-lg transition-[transform,shadow] duration-200">
              <CardHeader className="pb-3">
                <div className="flex justify-between items-start">
                  <div>
                    <CardTitle className="text-sm font-extrabold tracking-wide uppercase text-foreground">
                      {device.id}
                    </CardTitle>
                    <CardDescription className="text-[11px] font-mono mt-1 text-muted-foreground">
                      {device.phoneNumber || 'No phone registered'}
                    </CardDescription>
                  </div>
                  {getStatusBadge(device.state)}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="text-[11px] text-muted-foreground space-y-1">
                  <div className="flex justify-between">
                    <span>JID Reference:</span>
                    <span className="font-mono font-bold text-foreground text-right overflow-hidden text-ellipsis max-w-[180px]">
                      {device.jid || '-'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Registered:</span>
                    <span className="font-bold text-foreground">
                      {device.createdAt ? new Date(device.createdAt).toLocaleDateString() : '-'}
                    </span>
                  </div>
                </div>

                <div className="flex gap-2 pt-2">
                  {device.state === 'logged_in' ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1 text-[11px] font-bold border-destructive/20 text-destructive hover:bg-destructive/10"
                      onClick={() => handleLogout(device.id)}
                    >
                      <LogOut className="h-3.5 w-3.5 mr-1" />
                      Logout
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      className="flex-1 text-[11px] font-bold"
                      onClick={() => handleStartLogin(device.id)}
                    >
                      <QrCode className="h-3.5 w-3.5 mr-1" />
                      Pair Session
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-muted-foreground border-border/40 hover:text-destructive hover:border-destructive/40"
                    onClick={() => handleDelete(device.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* dialog modal CREATE DEVICE */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Register New Device ID</DialogTitle>
            <DialogDescription>
              Create a unique local identifier for this WhatsApp phone session.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="deviceId">Device ID (Session Key)</Label>
              <Input
                id="deviceId"
                placeholder="e.g. main-sender, backup-number"
                value={newDeviceId}
                onChange={(e) => setNewDeviceId(e.target.value)}
                disabled={creating}
                required
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)} disabled={creating}>
                Cancel
              </Button>
              <Button type="submit" disabled={creating} className="font-bold">
                {creating ? 'Registering...' : 'Register Session'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* dialog modal QR LOGIN / PAIRING */}
      <Dialog open={loginOpen} onOpenChange={setLoginOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Pair WhatsApp Device: {activeDeviceId}</DialogTitle>
            <DialogDescription>
              Scan the QR Code or request an 8-character pairing code to connect your account.
            </DialogDescription>
          </DialogHeader>

          {/* QR Code Section */}
          <div className="flex flex-col items-center py-6 border-b border-border/40">
            {loadingQr ? (
              <div className="h-48 w-48 bg-muted rounded-xl flex items-center justify-center animate-pulse">
                <RefreshCw className="h-8 w-8 text-primary animate-spin" />
              </div>
            ) : qrLink ? (
              <div className="flex flex-col items-center space-y-4">
                <div className="border border-border/60 p-3 bg-white rounded-2xl shadow-md">
                  <img src={qrLink} alt="WhatsApp QR Code" className="h-48 w-48 object-contain" />
                </div>
                <div className="text-center">
                  <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                    QR Code expires in <span className="text-primary font-mono">{countdown}</span> seconds
                  </p>
                  <p className="text-[10px] text-muted-foreground/60 mt-1">
                    Auto-refreshing continuously
                  </p>
                </div>
              </div>
            ) : (
              <div className="h-48 w-48 bg-muted rounded-xl flex items-center justify-center">
                <XCircle className="h-8 w-8 text-destructive" />
              </div>
            )}
          </div>

          {/* Pairing Code Option */}
          <div className="pt-4 space-y-4">
            <h3 className="text-xs font-bold text-foreground flex items-center gap-1">
              <KeyRound className="h-3.5 w-3.5 text-primary" />
              Or Pair with Phone Number (Pairing Code)
            </h3>
            {pairingCode ? (
              <div className="bg-primary/10 border border-primary/20 rounded-xl p-4 flex flex-col items-center space-y-2">
                <span className="text-[10px] text-primary font-bold uppercase tracking-wider">Your Pairing Code</span>
                <span className="text-2xl font-mono font-extrabold text-primary tracking-widest uppercase">
                  {pairingCode.slice(0, 4)}-{pairingCode.slice(4)}
                </span>
                <span className="text-[10px] text-muted-foreground text-center">
                  Enter this code on your phone linked devices menu.
                </span>
              </div>
            ) : (
              <form onSubmit={handleGetPairingCode} className="flex gap-2 items-end">
                <div className="flex-1 space-y-1.5">
                  <Label htmlFor="phone" className="text-[10px] text-muted-foreground">Phone number (e.g. 628123456789)</Label>
                  <Input
                    id="phone"
                    placeholder="628xxxxxxxx"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    disabled={gettingCode || loadingQr}
                    required
                  />
                </div>
                <Button type="submit" size="sm" className="font-bold h-10 gap-1.5" disabled={gettingCode || loadingQr}>
                  <LinkIcon className="h-3.5 w-3.5" />
                  Get Code
                </Button>
              </form>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
