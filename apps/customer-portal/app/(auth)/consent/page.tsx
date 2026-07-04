'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button, Card, CardHeader, CardTitle, CardDescription, CardContent, Skeleton } from '@monorepo/ui';
import { API_URL } from '@/lib/api';

function ConsentContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // OIDC query parameters
  const clientId = searchParams.get('client_id') || '';
  const redirectUri = searchParams.get('redirect_uri') || '';
  const responseType = searchParams.get('response_type') || '';
  const scope = searchParams.get('scope') || '';
  const state = searchParams.get('state') || '';
  const codeChallenge = searchParams.get('code_challenge') || '';
  const codeChallengeMethod = searchParams.get('code_challenge_method') || '';

  // App state
  const [clientName, setClientName] = useState(clientId || 'Third-Party App');
  const [requestedScopes, setRequestedScopes] = useState<string[]>([]);
  const [consentedScopes, setConsentedScopes] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Scope descriptions map
  const scopeDescriptions: Record<string, { label: string; desc: string }> = {
    openid: { label: 'User ID (OpenID Connect)', desc: 'Verify your unique user identifier inside the system.' },
    profile: { label: 'Profile Details', desc: 'Read your full name, bio, profile picture, and account details.' },
    email: { label: 'Email Address', desc: 'Access your primary email address for communication.' },
    roles: { label: 'User Roles & Permissions', desc: 'View your assigned group privileges (e.g. User, Developer, Admin).' }
  };

  useEffect(() => {
    const fetchClientInfoAndScopes = async () => {
      if (!clientId) {
        setErrorMsg('Invalid client_id parameter');
        setLoading(false);
        return;
      }

      // Populate scopes from query string
      const parsedScopes = scope ? scope.split(' ') : ['openid'];
      setRequestedScopes(parsedScopes);
      setConsentedScopes(parsedScopes); // Default to check all

      try {
        const res = await fetch(`${API_URL}/api/oidc/client/${clientId}`);
        const result = await res.json();
        
        if (res.ok && result.data && result.data.client_name) {
          setClientName(result.data.client_name);
        }
      } catch (err) {
        console.warn('Failed to fetch client public info, using ID instead.');
      } finally {
        setLoading(false);
      }
    };

    fetchClientInfoAndScopes();
  }, [clientId, scope]);

  const handleCheckboxChange = (sc: string) => {
    if (sc === 'openid') return; // OpenID is mandatory
    if (consentedScopes.includes(sc)) {
      setConsentedScopes(consentedScopes.filter(s => s !== sc));
    } else {
      setConsentedScopes([...consentedScopes, sc]);
    }
  };

  const handleAuthorize = async () => {
    setErrorMsg('');
    setSubmitting(true);

    const token = localStorage.getItem('token');
    if (!token) {
      setErrorMsg('No active authentication token found. Please log in again.');
      setSubmitting(false);
      router.push('/login');
      return;
    }

    try {
      const response = await fetch(API_URL + '/api/oidc/consent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          client_id: clientId,
          scopes: consentedScopes
        })
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Failed to submit consent approval.');
      }

      // Successfully authorized! Redirect back to the authorize endpoint with the token
      const backendAuthUrl = `${API_URL}/oauth/authorize?client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=${encodeURIComponent(responseType)}&scope=${encodeURIComponent(scope)}&state=${encodeURIComponent(state)}&code_challenge=${encodeURIComponent(codeChallenge)}&code_challenge_method=${encodeURIComponent(codeChallengeMethod)}&token=${encodeURIComponent(token)}`;
      window.location.href = backendAuthUrl;
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to connect to the authorization server.');
      setSubmitting(false);
    }
  };

  const handleCancel = () => {
    // Redirect back to redirect_uri with access_denied error
    if (redirectUri) {
      window.location.href = `${redirectUri}?error=access_denied&error_description=User+declined+the+authorization+request`;
    } else {
      router.push('/');
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[85vh] items-center justify-center p-6">
        <Card className="w-full max-w-[500px] p-6 space-y-4 bg-card/70 border-border">
          <Skeleton className="h-8 w-3/4 mx-auto" />
          <Skeleton className="h-4 w-1/2 mx-auto" />
          <div className="space-y-3 pt-4">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
          <div className="flex gap-4 pt-4">
            <Skeleton className="h-10 flex-1" />
            <Skeleton className="h-10 flex-1" />
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-[85vh] items-center justify-center p-6 animate-fade-in">
      <Card className="w-full max-w-[500px] shadow-sm border-border bg-card/70 backdrop-blur-md p-2">
        <CardHeader className="text-center space-y-2">
          <CardTitle className="text-2xl font-bold tracking-tight">
            Application Consent
          </CardTitle>
          <CardDescription>
            <strong className="text-foreground">{clientName}</strong> is requesting permission to access your Backendify account.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          {errorMsg && (
            <div className="bg-destructive/15 border border-destructive/25 text-destructive text-sm rounded-lg p-3 text-center">
              {errorMsg}
            </div>
          )}

          <div>
            <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider block mb-3">
              Requested Permissions:
            </span>

            <div className="flex flex-col gap-3">
              {requestedScopes.map((sc) => {
                const info = scopeDescriptions[sc] || { label: sc, desc: `Access custom authorization data scope: ${sc}` };
                const isMandatory = sc === 'openid';

                return (
                  <div 
                    key={sc} 
                    className="flex items-start gap-3 p-3 rounded-lg bg-muted/20 border border-border/25"
                  >
                    <input
                      type="checkbox"
                      checked={consentedScopes.includes(sc)}
                      disabled={isMandatory}
                      onChange={() => handleCheckboxChange(sc)}
                      className="mt-1 h-4 w-4 accent-primary cursor-pointer disabled:cursor-not-allowed"
                    />
                    <div>
                      <label className="block text-sm font-semibold text-foreground">
                        {info.label} {isMandatory && <span className="text-xs font-normal text-muted-foreground">(Mandatory)</span>}
                      </label>
                      <span className="block text-xs text-muted-foreground mt-0.5">
                        {info.desc}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex gap-4 pt-2">
            <Button
              onClick={handleCancel}
              disabled={submitting}
              variant="outline"
              className="flex-1"
            >
              Cancel
            </Button>
            <Button
              onClick={handleAuthorize}
              disabled={submitting}
              className="flex-1"
            >
              {submitting ? 'Authorizing...' : 'Allow Access'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function ConsentPage() {
  return (
    <Suspense fallback={
      <div className="flex min-h-[85vh] items-center justify-center p-6">
        <Card className="w-full max-w-[450px] shadow-sm border-border bg-card/70 backdrop-blur-md p-6">
          <CardHeader className="text-center space-y-2">
            <CardTitle className="text-2xl font-bold tracking-tight">Loading...</CardTitle>
          </CardHeader>
        </Card>
      </div>
    }>
      <ConsentContent />
    </Suspense>
  );
}
