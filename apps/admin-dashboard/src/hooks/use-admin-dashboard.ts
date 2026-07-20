'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useTheme, useToast } from '@monorepo/ui';
import { ClientApp, UserAccount, AuditLog, TabType, Notification, ProfileData, SessionData } from '../types';
import { API_URL, WS_URL } from '@/lib/api';

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Shared authenticated fetch wrapper.
 * Returns parsed JSON or throws an Error with the backend `message` field.
 */
async function apiRequest<T = unknown>(
  url: string,
  token: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      ...(options.headers as Record<string, string>),
    },
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || 'Request failed.');
  return json as T;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useAdminDashboard() {
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();

  // --- Authentication & Session ---
  const [isAdmin, setIsAdmin] = useState(false);
  const [token, setToken] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [loginEmail, setLoginEmail] = useState('admin@backendify.com');
  const [loginPassword, setLoginPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);

  // --- Tab Navigation ---
  const [activeTab, setActiveTab] = useState<TabType>('dashboard');

  // --- Loading ---
  const [dataLoading, setDataLoading] = useState(false);

  // --- OIDC Clients ---
  const [clients, setClients] = useState<ClientApp[]>([]);
  const [newClientName, setNewClientName] = useState('');
  const [newRedirectUrls, setNewRedirectUrls] = useState('http://localhost:3000/callback');
  const [newClientSecret, setNewClientSecret] = useState('');
  const [showClientModal, setShowClientModal] = useState(false);
  const [newClientPkce, setNewClientPkce] = useState(true);
  const [editingClient, setEditingClient] = useState<ClientApp | null>(null);

  // --- Users ---
  const [users, setUsers] = useState<UserAccount[]>([]);

  // --- Audit Logs ---
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [auditActionFilter, setAuditActionFilter] = useState('');
  const [auditSearchQuery, setAuditSearchQuery] = useState('');

  // --- WebSocket Telemetry ---
  const [telemetryLogs, setTelemetryLogs] = useState<Array<{ time: string; msg: string; service: string }>>([
    { time: new Date().toLocaleTimeString(), service: 'System', msg: 'Admin Portal initialized. Connecting to WebSocket telemetry stream...' }
  ]);
  const [liveRequests, setLiveRequests] = useState(0);
  const [liveWsConnections, setLiveWsConnections] = useState(0);
  const [reqHistory, setReqHistory] = useState<number[]>([10, 15, 12, 17, 14, 18, 22, 16, 20, 19, 21, 18, 24, 20, 22]);
  const [wsStatus, setWsStatus] = useState('Disconnected');
  const socketRef = useRef<WebSocket | null>(null);

  // --- Notifications ---
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loadingNotifications, setLoadingNotifications] = useState(false);

  // --- Admin Profile & MFA ---
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [sessions, setSessions] = useState<SessionData[]>([]);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [mfaSecret, setMfaSecret] = useState('');
  const [mfaUrl, setMfaUrl] = useState('');
  const [mfaVerificationCode, setMfaVerificationCode] = useState('');
  const [mfaSetupVisible, setMfaSetupVisible] = useState(false);

  // --- Feedback ---
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // --- Confirmation ---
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

  // ---------------------------------------------------------------------------
  // Helpers: feedback reset + error toast
  // ---------------------------------------------------------------------------
  const clearFeedback = () => { setErrorMsg(''); setSuccessMsg(''); };

  const handleError = useCallback((title: string, err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    setErrorMsg(msg);
    toast({ title, description: msg, variant: 'destructive' });
  }, [toast]);

  // ---------------------------------------------------------------------------
  // 1. Initial Auth Check — verifies token validity against backend on startup
  // ---------------------------------------------------------------------------
  useEffect(() => {
    const savedToken = localStorage.getItem('admin_token');
    const savedEmail = localStorage.getItem('admin_email');

    if (!savedToken || !savedEmail) {
      setIsCheckingAuth(false);
      return;
    }

    // Verify the token is still accepted by the backend
    fetch(API_URL + '/api/profile', {
      headers: { 'Authorization': `Bearer ${savedToken}` }
    })
      .then(async (res) => {
        if (res.ok) {
          // Token is valid — restore session
          setToken(savedToken);
          setAdminEmail(savedEmail);
          setIsAdmin(true);
          loadAdminData(savedToken);
        } else {
          // Token expired or invalid — clear stale session
          localStorage.removeItem('admin_token');
          localStorage.removeItem('admin_email');
        }
      })
      .catch(() => {
        // Backend unreachable — clear session to be safe
        localStorage.removeItem('admin_token');
        localStorage.removeItem('admin_email');
      })
      .finally(() => {
        setIsCheckingAuth(false);
      });
  }, []);

  // ---------------------------------------------------------------------------
  // 2. WebSocket Telemetry Stream
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (!isAdmin || !token) return;

    let active = true;
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      setWsStatus('Connecting...');
      socket = new WebSocket(WS_URL + '/ws');
      socketRef.current = socket;

      socket.onopen = () => {
        if (!active) { socket?.close(); return; }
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
          if (data.type === 'log') {
            setTelemetryLogs(prev => [
              { time: new Date().toLocaleTimeString(), service: data.service, msg: data.msg },
              ...prev.slice(0, 50)
            ]);
          } else if (data.requests !== undefined && data.sessions !== undefined) {
            setLiveRequests(data.requests);
            setLiveWsConnections(data.sessions);
            setReqHistory(prev => {
              const next = [...prev, data.requests];
              if (next.length > 20) next.shift();
              return next;
            });
            setTelemetryLogs(prev => [
              { time: new Date().toLocaleTimeString(), service: 'Gateway', msg: `Telemetry: ${data.requests} req/s · ${data.sessions} OIDC sessions active.` },
              ...prev.slice(0, 50)
            ]);
          }
        } catch {
          // Ignore malformed WS frames
        }
      };

      socket.onclose = () => {
        if (!active) return;
        setWsStatus('Disconnected');
        reconnectTimer = setTimeout(() => {
          if (active && localStorage.getItem('admin_token')) connect();
        }, 5000);
      };
    };

    connect();

    return () => {
      active = false;
      socket?.close();
      if (reconnectTimer) clearTimeout(reconnectTimer);
    };
  }, [isAdmin, token]);

  // ---------------------------------------------------------------------------
  // 3. Data Fetchers
  // ---------------------------------------------------------------------------
  const fetchClients = useCallback(async (activeToken: string) => {
    if (!activeToken) return;
    try {
      const result = await apiRequest<{ data: ClientApp[] }>(API_URL + '/api/admin/clients', activeToken);
      setClients(result.data || []);
    } catch (e: unknown) {
      if (e instanceof Error && e.message.toLowerCase().includes('token')) {
        // Token expired mid-session — force logout
        handleAdminLogout();
      } else {
        console.error('Error fetching clients:', e);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchUsers = useCallback(async (activeToken: string) => {
    if (!activeToken) return;
    try {
      const result = await apiRequest<{ data: UserAccount[] }>(API_URL + '/api/admin/users', activeToken);
      setUsers(result.data || []);
    } catch (e: unknown) {
      if (e instanceof Error && e.message.toLowerCase().includes('token')) {
        handleAdminLogout();
      } else {
        console.error('Error fetching users:', e);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchAuditLogs = useCallback(async (activeToken: string, action: string, search: string) => {
    if (!activeToken) return;
    try {
      const url = `${API_URL}/api/admin/audit-logs?page=1&limit=50&action=${encodeURIComponent(action)}&search=${encodeURIComponent(search)}`;
      const result = await apiRequest<{ data: { events: AuditLog[] } }>(url, activeToken);
      setAuditLogs(result.data?.events || []);
    } catch (e: unknown) {
      if (e instanceof Error && e.message.toLowerCase().includes('token')) {
        handleAdminLogout();
      } else {
        console.error('Error fetching audit logs:', e);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchNotifications = useCallback(async (activeToken: string) => {
    if (!activeToken) return;
    setLoadingNotifications(true);
    try {
      const result = await apiRequest<{ data: Notification[] }>(API_URL + '/api/notifications', activeToken);
      setNotifications(result.data || []);
    } catch (e: unknown) {
      if (e instanceof Error && e.message.toLowerCase().includes('token')) {
        handleAdminLogout();
      } else {
        console.error('Error fetching notifications:', e);
      }
    } finally {
      setLoadingNotifications(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchAdminProfile = useCallback(async (activeToken: string) => {
    if (!activeToken) return;
    setLoadingProfile(true);
    try {
      const result = await apiRequest<{ data: ProfileData }>(API_URL + '/api/profile', activeToken);
      setProfile(result.data);
    } catch (e: unknown) {
      if (e instanceof Error && e.message.toLowerCase().includes('token')) {
        handleAdminLogout();
      } else {
        console.error('Error fetching admin profile:', e);
      }
    } finally {
      setLoadingProfile(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchAdminSessions = useCallback(async (activeToken: string) => {
    if (!activeToken) return;
    try {
      const result = await apiRequest<{ data: SessionData[] }>(API_URL + '/api/profile/sessions', activeToken);
      setSessions(result.data || []);
    } catch (e: unknown) {
      if (e instanceof Error && e.message.toLowerCase().includes('token')) {
        handleAdminLogout();
      } else {
        console.error('Error fetching admin sessions:', e);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadAdminData = async (activeToken: string) => {
    if (!activeToken) return;  // guard: skip if token not yet available
    setDataLoading(true);
    await Promise.all([
      fetchClients(activeToken),
      fetchUsers(activeToken),
      fetchAuditLogs(activeToken, '', ''),
      fetchNotifications(activeToken),
      fetchAdminProfile(activeToken),
      fetchAdminSessions(activeToken)
    ]);
    setDataLoading(false);
  };

  // ---------------------------------------------------------------------------
  // 4. Authentication
  // ---------------------------------------------------------------------------
  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setAuthLoading(true);

    try {
      // Step 1: obtain token
      const loginResult = await apiRequest<{ data: { access_token: string } }>(
        API_URL + '/api/login',
        '',
        {
          method: 'POST',
          body: JSON.stringify({ email: loginEmail, password: loginPassword, captcha_token: 'dev-bypass' }),
        }
      );
      const activeToken = loginResult.data.access_token;

      // Step 2: verify admin/support/developer role
      const profileResult = await apiRequest<{ data: { roles: string[] } }>(
        API_URL + '/api/profile',
        activeToken
      );
      const roles = profileResult.data?.roles || [];
      const hasPrivilege = roles.some(r => ['admin', 'idp_support', 'developer'].includes(r));
      if (!hasPrivilege) throw new Error('Access denied: Insufficient administration permissions.');

      // Step 3: persist session
      localStorage.setItem('admin_token', activeToken);
      localStorage.setItem('admin_email', loginEmail);
      setToken(activeToken);
      setAdminEmail(loginEmail);
      setIsAdmin(true);
      loadAdminData(activeToken);
      toast({ title: 'Welcome Back', description: 'Admin authentication successful.', variant: 'success' });
    } catch (err) {
      handleError('Auth Error', err);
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
    socketRef.current?.close();
    toast({ title: 'Signed Out', description: 'Admin session terminated.', variant: 'default' });
  };

  // ---------------------------------------------------------------------------
  // 5. OIDC Client Operations
  // ---------------------------------------------------------------------------
  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    try {
      const redirectUrlsArray = newRedirectUrls.split(',').map(u => u.trim());
      const result = await apiRequest<{ data: { client_secret: string } }>(
        API_URL + '/api/admin/clients',
        token,
        {
          method: 'POST',
          body: JSON.stringify({
            client_name: newClientName,
            redirect_urls: redirectUrlsArray,
            is_pkce_required: newClientPkce
          }),
        }
      );
      setNewClientSecret(result.data.client_secret);
      setSuccessMsg('Client App created! Copy the client secret now.');
      toast({ title: 'App Registered', description: 'Copy the client secret immediately.', variant: 'success' });
      fetchClients(token);
      setNewClientName('');
      setNewClientPkce(true); // Reset to default true
    } catch (err) {
      handleError('Error', err);
    }
  };

  const handleUpdateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClient) return;
    clearFeedback();
    try {
      const redirectUrlsArray = newRedirectUrls.split(',').map(u => u.trim());
      await apiRequest(
        `${API_URL}/api/admin/clients/${editingClient.id}`,
        token,
        {
          method: 'PUT',
          body: JSON.stringify({
            client_name: newClientName,
            redirect_urls: redirectUrlsArray,
            is_pkce_required: newClientPkce
          }),
        }
      );
      setSuccessMsg('Client App updated successfully!');
      toast({ title: 'App Updated', description: 'Client App updated successfully.', variant: 'success' });
      fetchClients(token);
      setShowClientModal(false);
      setEditingClient(null);
      setNewClientName('');
      setNewRedirectUrls('http://localhost:3000/callback');
      setNewClientPkce(true);
    } catch (err) {
      handleError('Error', err);
    }
  };

  const handleDeleteClient = (id: string) => {
    askConfirmation(
      'Delete OIDC Client',
      'Are you sure you want to permanently delete this OIDC Client application? Redirect rules, client credentials, and access configuration will be immediately destroyed.',
      async () => {
        clearFeedback();
        try {
          await apiRequest(`${API_URL}/api/admin/clients/${id}`, token, { method: 'DELETE' });
          setSuccessMsg('OIDC Client deleted.');
          toast({ title: 'Client Deleted', description: 'OIDC Client deleted successfully.', variant: 'success' });
          fetchClients(token);
        } catch (err) {
          handleError('Delete Failed', err);
        }
      }
    );
  };

  const handleRegenerateSecret = (id: string) => {
    askConfirmation(
      'Regenerate Client Secret',
      'Are you sure you want to regenerate the client secret? The existing secret will be immediately invalidated and all active integrations using it will fail.',
      async () => {
        clearFeedback();
        try {
          const result = await apiRequest<{ data: { client_secret: string } }>(
            `${API_URL}/api/admin/clients/${id}/regenerate-secret`,
            token,
            { method: 'POST' }
          );
          setNewClientSecret(result.data.client_secret);
          setShowClientModal(true);
          setSuccessMsg('Secret regenerated! Copy it immediately.');
          toast({ title: 'Secret Regenerated', description: 'Copy the new secret immediately.', variant: 'success' });
        } catch (err) {
          handleError('Error', err);
        }
      }
    );
  };

  // ---------------------------------------------------------------------------
  // 6. User Management
  // ---------------------------------------------------------------------------
  const handleUpdateUserStatus = async (userId: string, status: string) => {
    clearFeedback();
    try {
      await apiRequest(`${API_URL}/api/admin/users/${userId}/status`, token, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });
      setSuccessMsg(`User status updated to ${status}.`);
      toast({ title: 'Status Updated', description: `User status set to ${status}.`, variant: 'success' });
      fetchUsers(token);
    } catch (err) {
      handleError('Update Failed', err);
    }
  };

  const handleUpdateUserRole = async (userId: string, roleName: string, assign: boolean) => {
    clearFeedback();
    try {
      await apiRequest(`${API_URL}/api/admin/users/${userId}/role`, token, {
        method: 'PUT',
        body: JSON.stringify({ role_name: roleName, assign }),
      });
      setSuccessMsg('User role updated successfully.');
      toast({ title: 'Role Updated', description: 'User roles updated successfully.', variant: 'success' });
      fetchUsers(token);
    } catch (err) {
      handleError('Update Failed', err);
    }
  };

  const handleUnlockUser = async (userId: string) => {
    clearFeedback();
    try {
      await apiRequest(`${API_URL}/api/admin/users/${userId}/unlock`, token, { method: 'PUT' });
      setSuccessMsg('User account unlocked.');
      toast({ title: 'Account Unlocked', description: 'User security lockouts cleared.', variant: 'success' });
      fetchUsers(token);
    } catch (err) {
      handleError('Unlock Failed', err);
    }
  };

  const handleDeleteUser = (userId: string) => {
    askConfirmation(
      'Delete User Account',
      'Are you sure you want to permanently delete this user account from the identity directory? All active OIDC authorizations, roles, and profile data will be destroyed.',
      async () => {
        clearFeedback();
        try {
          await apiRequest(`${API_URL}/api/admin/users/${userId}`, token, { method: 'DELETE' });
          setSuccessMsg('User deleted.');
          toast({ title: 'User Deleted', description: 'User record deleted successfully.', variant: 'success' });
          fetchUsers(token);
        } catch (err) {
          handleError('Delete Failed', err);
        }
      }
    );
  };

  const handleAuditSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchAuditLogs(token, auditActionFilter, auditSearchQuery);
  };

  const handleCreateNotification = async (text: string) => {
    if (!text.trim()) return;
    clearFeedback();
    try {
      await apiRequest(API_URL + '/api/notifications', token, {
        method: 'POST',
        body: JSON.stringify({ text }),
      });
      setSuccessMsg('Notification created successfully.');
      toast({ title: 'Notification Created', description: 'System notification posted successfully.', variant: 'success' });
      fetchNotifications(token);
    } catch (err) {
      handleError('Failed to create notification', err);
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    clearFeedback();
    try {
      await apiRequest(API_URL + '/api/notifications/read', token, {
        method: 'PUT',
      });
      setSuccessMsg('All notifications marked as read.');
      toast({ title: 'Notifications Read', description: 'All notifications marked as read.', variant: 'success' });
      fetchNotifications(token);
    } catch (err) {
      handleError('Failed to mark notifications as read', err);
    }
  };

  const handleUpdateProfile = async (fullName: string, avatarUrl: string, bio: string) => {
    clearFeedback();
    try {
      const result = await apiRequest<{ data: ProfileData }>(API_URL + '/api/profile', token, {
        method: 'PUT',
        body: JSON.stringify({ full_name: fullName, avatar_url: avatarUrl, bio }),
      });
      setProfile(result.data);
      setSuccessMsg('Profile updated successfully.');
      toast({ title: 'Profile Updated', description: 'Admin profile changes saved successfully.', variant: 'success' });
    } catch (err) {
      handleError('Failed to update profile', err);
    }
  };

  const handleInitiateMfa = async () => {
    clearFeedback();
    try {
      const result = await apiRequest<{ data: { secret: string; url: string } }>(API_URL + '/api/mfa/setup', token);
      setMfaSecret(result.data.secret);
      setMfaUrl(result.data.url);
      setMfaSetupVisible(true);
      toast({ title: 'MFA Setup Initiated', description: 'Enter code from authenticator app to enable.', variant: 'default' });
    } catch (err) {
      handleError('MFA Setup Failed', err);
    }
  };

  const handleVerifyAndEnableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    try {
      await apiRequest(API_URL + '/api/mfa/enable', token, {
        method: 'POST',
        body: JSON.stringify({ code: mfaVerificationCode }),
      });
      setSuccessMsg('MFA has been successfully activated.');
      toast({ title: 'MFA Enabled', description: 'TOTP Multi-Factor Authentication is active.', variant: 'success' });
      setMfaSetupVisible(false);
      setMfaVerificationCode('');
      fetchAdminProfile(token);
    } catch (err) {
      handleError('MFA Verification Failed', err);
    }
  };

  const handleDisableMfa = async (code: string) => {
    if (!code) return;
    clearFeedback();
    try {
      await apiRequest(API_URL + '/api/mfa/disable', token, {
        method: 'POST',
        body: JSON.stringify({ code }),
      });
      setSuccessMsg('MFA deactivated.');
      toast({ title: 'MFA Deactivated', description: 'Multi-factor authentication disabled.', variant: 'default' });
      fetchAdminProfile(token);
    } catch (err) {
      handleError('MFA Deactivation Failed', err);
    }
  };

  const handleRevokeSession = (sessId: string) => {
    askConfirmation(
      'Revoke User Session',
      'Are you sure you want to terminate this user session? The device using this session will be logged out and required to re-authenticate.',
      async () => {
        clearFeedback();
        try {
          await apiRequest(`${API_URL}/api/profile/sessions/${sessId}`, token, { method: 'DELETE' });
          setSuccessMsg('Session successfully revoked.');
          toast({ title: 'Session Revoked', description: 'Selected user session terminated.', variant: 'success' });
          fetchAdminSessions(token);
        } catch (err) {
          handleError('Session Revocation Failed', err);
        }
      }
    );
  };

  const handleRevokeAllOtherSessions = () => {
    askConfirmation(
      'Revoke All Other Sessions',
      'Are you sure you want to terminate all other active admin sessions? All other logged-in devices will be signed out immediately.',
      async () => {
        clearFeedback();
        try {
          await apiRequest(`${API_URL}/api/profile/sessions`, token, { method: 'DELETE' });
          setSuccessMsg('All other sessions revoked.');
          toast({ title: 'Sessions Revoked', description: 'All other active sessions terminated.', variant: 'success' });
          fetchAdminSessions(token);
        } catch (err) {
          handleError('Revocation Failed', err);
        }
      }
    );
  };

  // Helper to extract session ID (sid) from current JWT token
  const getCurrentSessionId = () => {
    if (!token) return '';
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(window.atob(base64));
      return payload.sid || '';
    } catch {
      return '';
    }
  };

  const currentSessionId = getCurrentSessionId();

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------
  return {
    theme, setTheme, toast,
    currentSessionId,
    isAdmin, token, adminEmail,
    loginEmail, setLoginEmail,
    loginPassword, setLoginPassword,
    authLoading, isCheckingAuth,
    activeTab, setActiveTab,
    dataLoading,
    clients,
    newClientName, setNewClientName,
    newRedirectUrls, setNewRedirectUrls,
    newClientSecret, setNewClientSecret,
    showClientModal, setShowClientModal,
    newClientPkce, setNewClientPkce,
    editingClient, setEditingClient,
    users,
    auditLogs,
    auditActionFilter, setAuditActionFilter,
    auditSearchQuery, setAuditSearchQuery,
    telemetryLogs, setTelemetryLogs,
    liveRequests, liveWsConnections,
    reqHistory, wsStatus,
    errorMsg, setErrorMsg,
    successMsg, setSuccessMsg,
    notifications, loadingNotifications,
    profile, sessions, loadingProfile,
    mfaSecret, mfaUrl, mfaVerificationCode, setMfaVerificationCode, mfaSetupVisible,
    confirmOpen, setConfirmOpen, confirmTitle, confirmDesc, confirmAction, askConfirmation,
    handleAdminLogin, handleAdminLogout,
    handleCreateClient, handleUpdateClient, handleDeleteClient, handleRegenerateSecret,
    handleUpdateUserStatus, handleUpdateUserRole, handleUnlockUser, handleDeleteUser,
    handleAuditSearchSubmit, handleCreateNotification, handleMarkAllNotificationsRead,
    handleUpdateProfile, handleInitiateMfa, handleVerifyAndEnableMfa, handleDisableMfa,
    handleRevokeSession, handleRevokeAllOtherSessions,
  };
}
