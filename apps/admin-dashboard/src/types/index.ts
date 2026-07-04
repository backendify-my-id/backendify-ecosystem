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
