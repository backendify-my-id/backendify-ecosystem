'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useTheme, useToast } from '@monorepo/ui';
import { ClientApp, UserAccount, AuditLog } from '../types';
import { API_URL, WS_URL } from '@/lib/api';

export function useAdminDashboard() {
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();
  
  // Authentication & Session
  const [isAdmin, setIsAdmin] = useState(false);
  const [token, setToken] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [loginEmail, setLoginEmail] = useState('admin@backendify.com');
  const [loginPassword, setLoginPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);

  // Tab State: 'dashboard' | 'clients' | 'users' | 'audit_logs'
  const [activeTab, setActiveTab] = useState<'dashboard' | 'clients' | 'users' | 'audit_logs'>('dashboard');

  // Loading States
  const [dataLoading, setDataLoading] = useState(false);

  // OIDC Clients Data
  const [clients, setClients] = useState<ClientApp[]>([]);
  const [newClientName, setNewClientName] = useState('');
  const [newClientId, setNewClientId] = useState('');
  const [newRedirectUrls, setNewRedirectUrls] = useState('http://localhost:3000/callback');
  const [newClientSecret, setNewClientSecret] = useState(''); // Shown once on creation
  const [showClientModal, setShowClientModal] = useState(false);

  // User Accounts Data
  const [users, setUsers] = useState<UserAccount[]>([]);

  // Audit Logs Data
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [auditActionFilter, setAuditActionFilter] = useState('');
  const [auditSearchQuery, setAuditSearchQuery] = useState('');

  // WebSocket Live Telemetry
  const [telemetryLogs, setTelemetryLogs] = useState<Array<{ time: string; msg: string; service: string }>>([
    { time: new Date().toLocaleTimeString(), service: 'System', msg: 'Admin Portal initialized. Connecting to WebSocket telemetry stream...' }
  ]);
  const [liveRequests, setLiveRequests] = useState(0);
  const [liveWsConnections, setLiveWsConnections] = useState(0);
  const [reqHistory, setReqHistory] = useState<number[]>([10, 15, 12, 17, 14, 18, 22, 16, 20, 19, 21, 18, 24, 20, 22]);
  const [wsStatus, setWsStatus] = useState('Disconnected');
  const socketRef = useRef<WebSocket | null>(null);

  // Feedback notifications
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // 1. Initial Authentication Check
  useEffect(() => {
    const savedToken = localStorage.getItem('admin_token');
    const savedEmail = localStorage.getItem('admin_email');
    if (savedToken && savedEmail) {
      setToken(savedToken);
      setAdminEmail(savedEmail);
      setIsAdmin(true);
      loadAdminData(savedToken);
    }
    setIsCheckingAuth(false);
  }, []);

  // Fetch admin databases
  const loadAdminData = async (activeToken: string) => {
    setDataLoading(true);
    await Promise.all([
      fetchClients(activeToken),
      fetchUsers(activeToken),
      fetchAuditLogs(activeToken, '', '')
    ]);
    setDataLoading(false);
  };

  // 2. WebSocket Telemetry Stream Connection Lifecycle
  useEffect(() => {
    console.log('[Telemetry WS Effect] Running. isAdmin:', isAdmin, 'token:', token ? 'exists' : 'null');
    let active = true;
    let socket: WebSocket | null = null;
    let reconnectTimer: NodeJS.Timeout | null = null;

    const connect = () => {
      if (!isAdmin || !token) {
        console.log('[Telemetry WS Effect] Skipping connection: not admin or no token');
        return;
      }

      console.log(`[Telemetry WS Effect] Establishing socket connection to ${WS_URL}/ws`);
      setWsStatus('Connecting...');
      socket = new WebSocket(WS_URL + '/ws');

      socket.onopen = () => {
        if (!active) {
          console.log('[Telemetry WS Effect] Socket opened, but effect is inactive. Closing.');
          socket?.close();
          return;
        }
        console.log('[Telemetry WS Effect] Socket connected successfully');
        setWsStatus('Connected');
        setTelemetryLogs(prev => [
          { time: new Date().toLocaleTimeString(), service: 'WebSocket', msg: 'Connection established. Receiving metrics...' },
          ...prev
        ]);
      };

      socket.onmessage = (event) => {
        if (!active) return;
        try {
          const data = JSON.parse(event.data);
          if (data.requests !== undefined && data.sessions !== undefined) {
            setLiveRequests(data.requests);
            setLiveWsConnections(data.sessions);
            setReqHistory(prev => {
              const text = [...prev, data.requests];
              if (text.length > 20) text.shift();
              return text;
            });
            setTelemetryLogs(prev => [
              { time: new Date().toLocaleTimeString(), service: 'Gateway', msg: `Telemetry received: ${data.requests} reqs/sec active across ${data.sessions} OIDC sessions.` },
              ...prev.slice(0, 50)
            ]);
          }
        } catch (err) {
          console.warn('Failed to parse WebSocket telemetry data:', err);
        }
      };

      socket.onclose = () => {
        if (!active) {
          console.log('[Telemetry WS Effect] Socket closed cleanly (inactive effect)');
          return;
        }
        console.log('[Telemetry WS Effect] Socket closed by server/network. Reconnecting in 5s...');
        setWsStatus('Disconnected');
        // Try reconnecting in 5s
        reconnectTimer = setTimeout(() => {
          if (active && localStorage.getItem('admin_token')) {
            connect();
          }
        }, 5000);
      };
    };

    connect();

    return () => {
      console.log('[Telemetry WS Effect] Cleanup running. Setting active = false and closing socket if open.');
      active = false;
      if (socket) socket.close();
      if (reconnectTimer) clearTimeout(reconnectTimer);
    };
  }, [isAdmin, token]);

  // 3. API Load Operations
  const fetchClients = async (activeToken: string) => {
    try {
      const res = await fetch(API_URL + '/api/admin/clients', {
        headers: { 'Authorization': `Bearer ${activeToken}` }
      });
      if (res.ok) {
        const result = await res.json();
        setClients(result.data || []);
      }
    } catch (e) {
      console.error('Error fetching clients:', e);
    }
  };

  const fetchUsers = async (activeToken: string) => {
    try {
      const res = await fetch(API_URL + '/api/admin/users', {
        headers: { 'Authorization': `Bearer ${activeToken}` }
      });
      if (res.ok) {
        const result = await res.json();
        setUsers(result.data || []);
      }
    } catch (e) {
      console.error('Error fetching users:', e);
    }
  };

  const fetchAuditLogs = async (activeToken: string, action: string, search: string) => {
    try {
      const url = `${API_URL}/api/admin/audit-logs?page=1&limit=50&action=${encodeURIComponent(action)}&search=${encodeURIComponent(search)}`;
      const res = await fetch(url, {
        headers: { 'Authorization': `Bearer ${activeToken}` }
      });
      if (res.ok) {
        const result = await res.json();
        setAuditLogs(result.data?.events || []);
      }
    } catch (e) {
      console.error('Error fetching audit logs:', e);
    }
  };

  // 4. Admin Authentication Handler
  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setAuthLoading(true);

    try {
      const res = await fetch(API_URL + '/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: loginEmail,
          password: loginPassword,
          captcha_token: 'dev-bypass'
        })
      });

      const result = await res.json();
      if (!res.ok) {
        throw new Error(result.message || 'Login failed.');
      }

      const activeToken = result.data.access_token;

      // Validate if user has Admin/Support/Developer role
      const profileRes = await fetch(API_URL + '/api/profile', {
        headers: { 'Authorization': `Bearer ${activeToken}` }
      });
      const profileResult = await profileRes.json();
      
      const roles = profileResult.data?.roles || [];
      const hasPrivilege = roles.includes('admin') || roles.includes('idp_support') || roles.includes('developer');

      if (!hasPrivilege) {
        throw new Error('Access denied: Insufficient administration permissions.');
      }

      localStorage.setItem('admin_token', activeToken);
      localStorage.setItem('admin_email', loginEmail);

      setToken(activeToken);
      setAdminEmail(loginEmail);
      setIsAdmin(true);
      loadAdminData(activeToken);
      toast({ title: 'Welcome Back', description: 'Admin authentication successful.', variant: 'success' });
    } catch (err: any) {
      setErrorMsg(err.message || 'Authentication error.');
      toast({ title: 'Auth Error', description: err.message || 'Authentication failed.', variant: 'destructive' });
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAdminLogout = () => {
    localStorage.removeItem('admin_token');
    localStorage.removeItem('admin_email');
    setIsAdmin(false);
    setToken('');
    setAdminEmail('');
    if (socketRef.current) socketRef.current.close();
    toast({ title: 'Signed Out', description: 'Admin session terminated successfully.', variant: 'default' });
  };

  // 5. OIDC Client Operations
  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const redirectUrlsArray = newRedirectUrls.split(',').map(url => url.trim());
      const res = await fetch(API_URL + '/api/admin/clients', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          client_name: newClientName,
          client_id: newClientId,
          redirect_urls: redirectUrlsArray,
          is_pkce_required: false
        })
      });

      const result = await res.json();
      if (!res.ok) {
        throw new Error(result.message || 'Failed to create client application.');
      }

      setNewClientSecret(result.data.client_secret); // Show to user once!
      setSuccessMsg('Client App created successfully! Copy the client secret now.');
      toast({ title: 'App Registered', description: 'Client App created successfully! Copy the secret.', variant: 'success' });
      fetchClients(token);
      setNewClientName('');
      setNewClientId('');
    } catch (err: any) {
      setErrorMsg(err.message);
      toast({ title: 'Error', description: err.message || 'Failed to create client.', variant: 'destructive' });
    }
  };

  const handleDeleteClient = async (id: string) => {
    if (!confirm('Are you sure you want to delete this OIDC Client?')) return;
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await fetch(`${API_URL}/api/admin/clients/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        setSuccessMsg('OIDC Client deleted.');
        toast({ title: 'Client Deleted', description: 'OIDC Client app deleted successfully.', variant: 'success' });
        fetchClients(token);
      } else {
        const result = await res.json();
        setErrorMsg(result.message || 'Failed to delete client');
        toast({ title: 'Delete Failed', description: result.message || 'Failed to delete client', variant: 'destructive' });
      }
    } catch (e) {
      setErrorMsg('Failed to connect to backend');
      toast({ title: 'Connection Error', description: 'Failed to connect to the backend server.', variant: 'destructive' });
    }
  };

  const handleRegenerateSecret = async (id: string) => {
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await fetch(`${API_URL}/api/admin/clients/${id}/regenerate-secret`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const result = await res.json();
      if (res.ok) {
        setNewClientSecret(result.data.client_secret);
        setSuccessMsg('Secret regenerated! Copy it immediately.');
        toast({ title: 'Secret Regenerated', description: 'Copy the new secret immediately.', variant: 'success' });
      } else {
        setErrorMsg(result.message || 'Failed to regenerate secret');
        toast({ title: 'Error', description: result.message || 'Failed to regenerate secret', variant: 'destructive' });
      }
    } catch (e) {
      setErrorMsg('Failed to connect to backend');
      toast({ title: 'Connection Error', description: 'Failed to connect to the backend server.', variant: 'destructive' });
    }
  };

  // 6. User Management Operations
  const handleUpdateUserStatus = async (userId: string, status: string) => {
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await fetch(`${API_URL}/api/admin/users/${userId}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ status })
      });
      if (res.ok) {
        setSuccessMsg(`User status updated to ${status}`);
        toast({ title: 'Status Updated', description: `User status updated to ${status} successfully.`, variant: 'success' });
        fetchUsers(token);
      } else {
        const result = await res.json();
        setErrorMsg(result.message || 'Failed to update user status');
        toast({ title: 'Update Failed', description: `Failed to update status to ${status}.`, variant: 'destructive' });
      }
    } catch (e) {
      setErrorMsg('Failed to connect to backend');
      toast({ title: 'Connection Error', description: 'Failed to connect to the backend server.', variant: 'destructive' });
    }
  };

  const handleUpdateUserRole = async (userId: string, roleName: string, assign: boolean) => {
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await fetch(`${API_URL}/api/admin/users/${userId}/role`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ role_name: roleName, assign })
      });
      if (res.ok) {
        setSuccessMsg(`User role updated successfully.`);
        toast({ title: 'Role Updated', description: 'User roles updated successfully.', variant: 'success' });
        fetchUsers(token);
      } else {
        const result = await res.json();
        setErrorMsg(result.message || 'Failed to update user role');
        toast({ title: 'Update Failed', description: result.message || 'Failed to update user role.', variant: 'destructive' });
      }
    } catch (e) {
      setErrorMsg('Failed to connect to backend');
      toast({ title: 'Connection Error', description: 'Failed to connect to the backend server.', variant: 'destructive' });
    }
  };

  const handleUnlockUser = async (userId: string) => {
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await fetch(`${API_URL}/api/admin/users/${userId}/unlock`, {
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        setSuccessMsg('User account successfully unlocked.');
        toast({ title: 'Account Unlocked', description: 'User security lockouts cleared.', variant: 'success' });
        fetchUsers(token);
      } else {
        const result = await res.json();
        setErrorMsg(result.message || 'Failed to unlock user');
        toast({ title: 'Unlock Failed', description: 'Failed to unlock account.', variant: 'destructive' });
      }
    } catch (e) {
      setErrorMsg('Failed to connect to backend');
      toast({ title: 'Connection Error', description: 'Failed to connect to the backend server.', variant: 'destructive' });
    }
  };

  const handleDeleteUser = async (userId: string) => {
    if (!confirm('Are you sure you want to delete this user?')) return;
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await fetch(`${API_URL}/api/admin/users/${userId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        setSuccessMsg('User successfully deleted.');
        toast({ title: 'User Deleted', description: 'User registry record deleted successfully.', variant: 'success' });
        fetchUsers(token);
      } else {
        const result = await res.json();
        setErrorMsg(result.message || 'Failed to delete user');
        toast({ title: 'Delete Failed', description: 'Failed to delete user.', variant: 'destructive' });
      }
    } catch (e) {
      setErrorMsg('Failed to connect to backend');
      toast({ title: 'Connection Error', description: 'Failed to connect to the backend server.', variant: 'destructive' });
    }
  };

  const handleAuditSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchAuditLogs(token, auditActionFilter, auditSearchQuery);
  };

  return {
    theme,
    setTheme,
    toast,
    isAdmin,
    token,
    adminEmail,
    loginEmail,
    setLoginEmail,
    loginPassword,
    setLoginPassword,
    authLoading,
    isCheckingAuth,
    activeTab,
    setActiveTab,
    dataLoading,
    clients,
    newClientName,
    setNewClientName,
    newClientId,
    setNewClientId,
    newRedirectUrls,
    setNewRedirectUrls,
    newClientSecret,
    setNewClientSecret,
    showClientModal,
    setShowClientModal,
    users,
    auditLogs,
    auditActionFilter,
    setAuditActionFilter,
    auditSearchQuery,
    setAuditSearchQuery,
    telemetryLogs,
    setTelemetryLogs,
    liveRequests,
    liveWsConnections,
    reqHistory,
    wsStatus,
    errorMsg,
    setErrorMsg,
    successMsg,
    setSuccessMsg,
    handleAdminLogin,
    handleAdminLogout,
    handleCreateClient,
    handleDeleteClient,
    handleRegenerateSecret,
    handleUpdateUserStatus,
    handleUpdateUserRole,
    handleUnlockUser,
    handleDeleteUser,
    handleAuditSearchSubmit
  };
}
