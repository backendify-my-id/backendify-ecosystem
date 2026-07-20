'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button, Card, CardHeader, CardTitle, CardDescription, CardContent, Input, Label, useToast, Banner } from '@monorepo/ui';
import { API_URL } from '@/lib/api';

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  // OIDC query parameters
  const clientId = searchParams.get('client_id') || '';
  const redirectUri = searchParams.get('redirect_uri') || '';
  const responseType = searchParams.get('response_type') || '';
  const scope = searchParams.get('scope') || '';
  const state = searchParams.get('state') || '';
  const codeChallenge = searchParams.get('code_challenge') || '';
  const codeChallengeMethod = searchParams.get('code_challenge_method') || '';

  const isOidcFlow = clientId !== '' && redirectUri !== '';
  const [resolvedClientName, setResolvedClientName] = useState('');
  const [isFetchingClient, setIsFetchingClient] = useState(isOidcFlow);

  useEffect(() => {
    if (clientId) {
      setIsFetchingClient(true);
      fetch(`${API_URL}/oauth/client-info?client_id=${encodeURIComponent(clientId)}`)
        .then((res) => res.json())
        .then((data) => {
          if (data.success && data.client_name) {
            setResolvedClientName(data.client_name);
          } else {
            setResolvedClientName(clientId);
          }
        })
        .catch((err) => {
          console.warn('Failed to fetch client info:', err);
          setResolvedClientName(clientId);
        })
        .finally(() => {
          setIsFetchingClient(false);
        });
    }
  }, [clientId]);

  // Forms state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [mfaRequired, setMfaRequired] = useState(false);
  const [mfaToken, setMfaToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Handle standard login
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setLoading(true);

    try {
      const response = await fetch(API_URL + '/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          email,
          password,
          captcha_token: 'dev-bypass',
          remember_me: true,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Authentication failed');
      }

      if (result.data && result.data.mfa_required) {
        setMfaRequired(true);
        setMfaToken(result.data.mfa_token);
        setSuccessMsg('MFA verification is required. Please check your authenticator app.');
        toast({ title: 'MFA Required', description: 'TOTP security code validation required.', variant: 'warning' });
      } else {
        const token = result.data.access_token;
        const refreshToken = result.data.refresh_token;

        // Save tokens locally
        localStorage.setItem('token', token);
        localStorage.setItem('refresh_token', refreshToken);
        localStorage.setItem('email', email);

        toast({ title: 'Signed In', description: 'Successfully authenticated session.', variant: 'success' });
        completeAuthFlow(token);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Connection error. Make sure the backend is running.');
      toast({ title: 'Sign In Failed', description: err instanceof Error ? err.message : 'Login credentials incorrect.', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  // Handle MFA verification
  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setLoading(true);

    try {
      const response = await fetch(API_URL + '/api/login/mfa', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${mfaToken}`
        },
        credentials: 'include',
        body: JSON.stringify({
          code: mfaCode,
          remember_me: true
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'MFA code verification failed');
      }

      const token = result.data.access_token;
      const refreshToken = result.data.refresh_token;

      localStorage.setItem('token', token);
      localStorage.setItem('refresh_token', refreshToken);
      localStorage.setItem('email', email);

      toast({ title: 'MFA Verified', description: 'TOTP session verified successfully.', variant: 'success' });
      completeAuthFlow(token);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid MFA verification code');
      toast({ title: 'Verification Failed', description: err instanceof Error ? err.message : 'TOTP code validation failed.', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  // Logic to finish OIDC flow or local redirection
  const completeAuthFlow = (token: string) => {
    if (isOidcFlow) {
      // Redirect back to backend authorization endpoint with OIDC query parameters + JWT token
      const backendAuthUrl = `${API_URL}/oauth/authorize?client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=${encodeURIComponent(responseType)}&scope=${encodeURIComponent(scope)}&state=${encodeURIComponent(state)}&code_challenge=${encodeURIComponent(codeChallenge)}&code_challenge_method=${encodeURIComponent(codeChallengeMethod)}&token=${encodeURIComponent(token)}`;
      window.location.href = backendAuthUrl;
    } else {
      // Local authentication redirection to dashboard page
      router.push('/dashboard');
    }
  };

  return (
    <div className="flex min-h-[85vh] items-center justify-center p-6 animate-fade-in">
      <Card className="w-full max-w-[450px] shadow-sm border-border bg-card/70 backdrop-blur-md p-2">
        <CardHeader className="text-center space-y-2">
          <CardTitle className="text-2xl font-bold tracking-tight">
            Backendify <span className="text-primary">IdP</span>
          </CardTitle>
          <CardDescription>
            {isOidcFlow ? (
              isFetchingClient ? (
                <span className="inline-flex items-center justify-center gap-1.5 text-muted-foreground w-full">
                  Sign in to authorize access for client app{" "}
                  <span className="inline-block h-3.5 w-24 bg-muted-foreground/20 animate-pulse rounded" />
                </span>
              ) : (
                `Sign in to authorize access for client app "${resolvedClientName}"`
              )
            ) : (
              'Sign in to access your secure developer gateway'
            )}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {errorMsg && (
            <Banner variant="error" onClose={() => setErrorMsg('')}>
              {errorMsg}
            </Banner>
          )}

          {successMsg && (
            <Banner variant="success" onClose={() => setSuccessMsg('')}>
              {successMsg}
            </Banner>
          )}

          {!mfaRequired ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label className="text-xs tracking-wider">Email Address</Label>
                <Input
                  type="email"
                  placeholder="example@backendify.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <Label className="text-xs tracking-wider">Password</Label>
                  <a href="/forgot-password" className="text-xs font-semibold text-primary hover:underline">Forgot Password?</a>
                </div>
                <Input
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <Button
                type="submit"
                disabled={loading}
                className="w-full mt-2"
              >
                {loading ? 'Authenticating...' : 'Sign In'}
              </Button>

              <div className="text-center mt-4 text-sm text-muted-foreground">
                Don't have an account?{' '}
                <a
                  href={`/register${isOidcFlow ? `?client_id=${clientId}&redirect_uri=${redirectUri}&response_type=${responseType}&scope=${scope}&state=${state}&code_challenge=${codeChallenge}&code_challenge_method=${codeChallengeMethod}` : ''}`}
                  className="font-bold text-primary hover:underline"
                >
                  Sign Up
                </a>
              </div>
            </form>
          ) : (
            <form onSubmit={handleMfaSubmit} className="space-y-4">
              <div className="space-y-2 text-center">
                <Label className="text-xs tracking-wider block mb-1">Authenticator TOTP Code</Label>
                <Input
                  type="text"
                  placeholder="000000"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  maxLength={6}
                  className="h-12 text-lg tracking-[0.3em] text-center font-bold"
                  required
                />
              </div>
              <Button
                type="submit"
                disabled={loading}
                className="w-full mt-2"
              >
                {loading ? 'Verifying Code...' : 'Verify & Continue'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setMfaRequired(false)}
                className="w-full text-muted-foreground mt-1"
              >
                Cancel and Return
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function LoginPage() {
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
      <LoginContent />
    </Suspense>
  );
}
