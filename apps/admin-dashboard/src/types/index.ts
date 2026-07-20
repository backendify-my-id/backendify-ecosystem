export interface ClientApp {
  id: string;
  client_id: string;
  client_name: string;
  is_pkce_required: boolean;
  redirect_urls: string[];
  user_id?: string;
  created_at?: string;
}

export interface UserAccount {
  id: string;
  email: string;
  status: string;
  mfa_enabled: boolean;
  roles: string[];
}

export interface AuditLog {
  id: number;
  timestamp: string;
  actor_id: string;
  action: string;
  email_hash: string;
  ip_address: string;
  user_agent: string;
  details: string;
}

export interface Notification {
  id: number;
  user_id: string;
  text: string;
  unread: boolean;
  created_at: string;
}

export interface ProfileData {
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

export interface SessionData {
  id: string;
  ip_address: string;
  user_agent: string;
  created_at: string;
  expires_at: string;
}

/** Shared tab identifier for the admin dashboard navigation. */
export type TabType = 'dashboard' | 'clients' | 'users' | 'audit_logs' | 'profile' | 'gateway' | 'music';
