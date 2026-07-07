'use client';

import React, { useState, useEffect } from 'react';
import { useAdminDashboardContext } from '@/contexts/AdminDashboardContext';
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
  Skeleton,
} from '@monorepo/ui';
import { User, ShieldCheck, Key, ShieldAlert, Trash2, Power, RefreshCw } from 'lucide-react';

export default function AdminProfilePage() {
  const {
    profile,
    sessions,
    loadingProfile,
    mfaSecret,
    mfaUrl,
    mfaVerificationCode,
    setMfaVerificationCode,
    mfaSetupVisible,
    handleUpdateProfile,
    handleInitiateMfa,
    handleVerifyAndEnableMfa,
    handleDisableMfa,
    handleRevokeSession,
    handleRevokeAllOtherSessions,
    currentSessionId,
  } = useAdminDashboardContext();

  const [fullName, setFullName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [bio, setBio] = useState('');
  const [deactivateCode, setDeactivateCode] = useState('');
  const [showDeactivateInput, setShowDeactivateInput] = useState(false);
  const [updating, setUpdating] = useState(false);

  // Sync inputs with profile data when it loads
  useEffect(() => {
    if (profile) {
      setFullName(profile.profile?.FullName || '');
      setAvatarUrl(profile.profile?.AvatarUrl || '');
      setBio(profile.profile?.Bio || '');
    }
  }, [profile]);

  const onUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUpdating(true);
    try {
      await handleUpdateProfile(fullName, avatarUrl, bio);
    } finally {
      setUpdating(false);
    }
  };

  const onDisableMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deactivateCode) return;
    try {
      await handleDisableMfa(deactivateCode);
      setDeactivateCode('');
      setShowDeactivateInput(false);
    } catch {
      // Ignored
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT COLUMN: Identity Profile Settings */}
        <div className="lg:col-span-7 space-y-6">
          <Card className="bg-card/85 border-border/40 hover:shadow-xl hover:shadow-primary/5 hover:border-primary/20 transition-shadow duration-200">
            <CardHeader className="space-y-1.5 pb-4">
              <CardTitle className="text-lg font-bold flex items-center gap-2">
                <div className="p-1.5 bg-primary/10 border border-primary/20 rounded-lg">
                  <User className="h-4 w-4 text-primary" />
                </div>
                Identity Profile Settings
              </CardTitle>
              <CardDescription className="text-xs">
                Manage your administrative identity metadata and profile values
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loadingProfile ? (
                <div className="space-y-4">
                  <div className="flex gap-4 items-center">
                    <Skeleton className="h-16 w-16 rounded-full" />
                    <div className="space-y-2 flex-1">
                      <Skeleton className="h-4 w-1/3" />
                      <Skeleton className="h-3 w-1/2" />
                    </div>
                  </div>
                  <div className="space-y-3 pt-4">
                    <Skeleton className="h-8 w-full" />
                    <Skeleton className="h-8 w-full" />
                  </div>
                </div>
              ) : profile ? (
                <form onSubmit={onUpdateSubmit} className="space-y-4">
                  <div className="flex flex-col sm:flex-row gap-4 sm:items-center pb-4 border-b border-border/10">
                    <img
                      src={profile.profile?.AvatarUrl || 'https://www.gravatar.com/avatar/00000000000000000000000000000000?d=mp&f=y'}
                      alt="Avatar"
                      className="w-16 h-16 rounded-full border-2 border-primary/40 object-cover bg-muted/20"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = 'https://www.gravatar.com/avatar/00000000000000000000000000000000?d=mp&f=y';
                      }}
                    />
                    <div className="flex-1 space-y-1.5">
                      <h3 className="text-base font-bold text-foreground">{profile.profile?.FullName || 'Anonymous Admin'}</h3>
                      <span className="text-xs text-muted-foreground block">{profile.email}</span>
                      <div className="flex gap-2 flex-wrap pt-0.5">
                        {profile.roles?.map((role) => (
                          <Badge key={role} className="text-[10px] px-2 py-0.5 font-bold uppercase tracking-wider bg-primary/10 border-primary/20 text-primary">
                            {role}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold tracking-wide uppercase text-muted-foreground">Full Name</Label>
                      <Input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Master Administrator"
                        required
                        className="bg-card/45 border-border/40"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold tracking-wide uppercase text-muted-foreground">Avatar Image URL</Label>
                      <Input
                        type="url"
                        value={avatarUrl}
                        onChange={(e) => setAvatarUrl(e.target.value)}
                        placeholder="https://example.com/avatar.jpg"
                        className="bg-card/45 border-border/40"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold tracking-wide uppercase text-muted-foreground">Bio Description</Label>
                      <textarea
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        placeholder="Write a short admin bio..."
                        className="w-full bg-card/45 border border-border/40 rounded-lg p-2 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary focus:border-transparent transition-shadow duration-150 h-20"
                      />
                    </div>
                  </div>

                  <Button
                    type="submit"
                    disabled={updating}
                    className="w-full mt-2 bg-primary hover:bg-primary/95 text-primary-foreground font-bold shadow-lg shadow-primary/25 hover:shadow-primary/35 transition-all duration-300 hover:scale-[1.01] active:scale-[0.99]"
                  >
                    {updating ? 'Saving changes...' : 'Save Profile Changes'}
                  </Button>
                </form>
              ) : (
                <div className="text-center py-6 text-muted-foreground text-sm flex flex-col items-center gap-2">
                  <ShieldAlert className="h-8 w-8 text-destructive animate-pulse" />
                  Failed to load profile details. Verify your local backend.
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* RIGHT COLUMN: Multi-Factor Authentication & Sessions */}
        <div className="lg:col-span-5 space-y-6">
          {/* MFA Settings Card */}
          <Card className="bg-card/85 border-border/40 hover:shadow-xl hover:shadow-primary/5 hover:border-primary/20 transition-shadow duration-200">
            <CardHeader className="space-y-1.5 pb-4">
              <CardTitle className="text-lg font-bold flex items-center gap-2">
                <div className="p-1.5 bg-primary/10 border border-primary/20 rounded-lg">
                  <Key className="h-4 w-4 text-primary" />
                </div>
                Multi-Factor Authentication
              </CardTitle>
              <CardDescription className="text-xs">
                Enhance account security with TOTP MFA tokens
              </CardDescription>
            </CardHeader>
            <CardContent>
              {profile?.mfa_enabled ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-2.5 text-emerald-500 bg-emerald-500/10 border border-emerald-500/25 p-3 rounded-xl text-xs font-bold animate-fade-in shadow-inner">
                    <ShieldCheck className="h-4.5 w-4.5 shrink-0" />
                    Multi-Factor Authentication is currently ACTIVE.
                  </div>

                  {!showDeactivateInput ? (
                    <Button
                      onClick={() => setShowDeactivateInput(true)}
                      variant="outline"
                      className="w-full font-bold border-border/60 hover:bg-destructive hover:text-destructive-foreground hover:border-destructive transition-all duration-300"
                    >
                      Deactivate MFA
                    </Button>
                  ) : (
                    <form onSubmit={onDisableMfaSubmit} className="space-y-3 border-t border-border/10 pt-3 animate-fade-in">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold tracking-wide uppercase text-muted-foreground">Confirm TOTP Code to Disable:</Label>
                        <Input
                          type="text"
                          placeholder="000000"
                          value={deactivateCode}
                          onChange={(e) => setDeactivateCode(e.target.value)}
                          maxLength={6}
                          className="text-center font-bold tracking-[0.2em] bg-card/45 border-border/40"
                          required
                        />
                      </div>
                      <div className="flex gap-2">
                        <Button type="submit" variant="destructive" className="flex-1 font-bold">Disable</Button>
                        <Button type="button" variant="outline" onClick={() => setShowDeactivateInput(false)} className="flex-1 font-bold">Cancel</Button>
                      </div>
                    </form>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Protect your administrative privileges with dynamic time-based authenticator passwords (TOTP).
                  </p>

                  {!mfaSetupVisible ? (
                    <Button
                      onClick={handleInitiateMfa}
                      className="w-full font-bold bg-primary hover:bg-primary/95 text-primary-foreground shadow-md hover:scale-[1.01] active:scale-[0.99] transition-all duration-300"
                    >
                      Configure Authenticator
                    </Button>
                  ) : (
                    <form onSubmit={handleVerifyAndEnableMfa} className="space-y-4 border-t border-border/10 pt-3 animate-fade-in">
                      <div className="bg-muted/30 border border-border/40 p-3.5 rounded-xl text-center space-y-1">
                        <span className="text-[10px] text-muted-foreground block uppercase tracking-wider font-bold">Secret Key</span>
                        <code className="text-xs text-primary font-mono font-bold block select-all bg-card/65 py-1 px-2 rounded border border-border/20">{mfaSecret}</code>
                        <span className="text-[9px] text-muted-foreground block pt-1.5">
                          Enter this key or scan the configuration token in Google Authenticator or Microsoft Auth.
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold tracking-wide uppercase text-muted-foreground">Verification Code:</Label>
                        <Input
                          type="text"
                          placeholder="000000"
                          value={mfaVerificationCode}
                          onChange={(e) => setMfaVerificationCode(e.target.value)}
                          maxLength={6}
                          className="text-center font-bold tracking-[0.2em] bg-card/45 border-border/40"
                          required
                        />
                      </div>

                      <div className="flex gap-2">
                        <Button type="submit" className="flex-1 font-bold">Verify & Enable</Button>
                        <Button type="button" variant="outline" onClick={handleInitiateMfa} className="flex-1 font-bold">
                          <RefreshCw className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Active Sessions Card */}
          <Card className="bg-card/85 border-border/40 hover:shadow-xl hover:shadow-primary/5 hover:border-primary/20 transition-shadow duration-200">
            <CardHeader className="flex flex-row justify-between items-center space-y-0 pb-4">
              <div className="space-y-1.5">
                <CardTitle className="text-lg font-bold flex items-center gap-2">
                  <div className="p-1.5 bg-primary/10 border border-primary/20 rounded-lg">
                    <Power className="h-4 w-4 text-primary" />
                  </div>
                  Active Sessions
                </CardTitle>
                <CardDescription className="text-xs">
                  Manage active web tokens for this account
                </CardDescription>
              </div>
              {sessions.length > 1 && (
                <button
                  onClick={handleRevokeAllOtherSessions}
                  className="text-xs font-bold text-destructive hover:underline cursor-pointer bg-transparent border-0 outline-none"
                >
                  Kill Others
                </button>
              )}
            </CardHeader>
            <CardContent className="space-y-3 max-h-[280px] overflow-y-auto pr-1">
              {loadingProfile ? (
                <div className="space-y-2">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ) : sessions.length > 0 ? (
                sessions.map((sess) => {
                  const isCurrent = sess.id === currentSessionId;
                  return (
                    <div
                      key={sess.id}
                      className={`flex justify-between items-center p-3 rounded-xl border text-xs hover:bg-card/50 ${
                        isCurrent
                          ? 'bg-primary/5 border-primary/30 shadow-[0_0_12px_rgba(var(--primary-rgb),0.1)]'
                          : 'bg-card/30 border-border/30'
                      }`}
                    >
                      <div className="flex-1 overflow-hidden space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-foreground">IP: {sess.ip_address || '127.0.0.1'}</span>
                          {isCurrent && (
                            <Badge className="text-[9px] bg-primary/20 border-primary/30 text-primary font-extrabold uppercase px-1.5 py-0">
                              Current Device
                            </Badge>
                          )}
                        </div>
                        <span className="block text-[10px] text-muted-foreground truncate" title={sess.user_agent}>
                          {sess.user_agent || 'Unknown Agent'}
                        </span>
                        <span className="block text-[9px] text-muted-foreground/75 font-medium mt-0.5">
                          Last active: {sess.created_at}
                        </span>
                      </div>
                      {!isCurrent && (
                        <button
                          onClick={() => handleRevokeSession(sess.id)}
                          className="text-muted-foreground hover:text-destructive p-1.5 ml-2 cursor-pointer transition-colors hover:bg-destructive/10 rounded-lg"
                          title="Revoke Session"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  );
                })
              ) : (
                <div className="text-center py-6 text-muted-foreground text-xs">
                  No active sessions found.
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
