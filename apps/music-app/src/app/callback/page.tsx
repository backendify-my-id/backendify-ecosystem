'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, CardHeader, CardTitle, CardContent } from '@monorepo/ui';

export default function CallbackPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState('Initializing callback...');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const exchangeCode = async () => {
      const code = searchParams.get('code');
      const error = searchParams.get('error');
      const errorDescription = searchParams.get('error_description');

      if (error) {
        setErrorMsg(`${error}: ${errorDescription || 'Authorization failed'}`);
        setStatus('');
        return;
      }

      if (!code) {
        setErrorMsg('Authorization code not found in redirect URL');
        setStatus('');
        return;
      }

      try {
        setStatus('Exchanging code for token...');

        const redirectUri = 'http://localhost:7503/callback';
        const clientId = 'cli_music_app';
        const verifier = localStorage.getItem('code_verifier') || '';

        // Request OAuth2 Token Exchange using PKCE
        const res = await fetch('http://localhost:8601/api/auth/oauth/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            grant_type: 'authorization_code',
            client_id: clientId,
            code: code,
            redirect_uri: redirectUri,
            code_verifier: verifier
          })
        });

        const result = await res.json();

        if (!res.ok) {
          throw new Error(result.message || 'Token exchange failed');
        }

        // Save tokens to localStorage
        localStorage.setItem('token', result.access_token);
        // Set token cookie so Next.js server actions can access it
        document.cookie = `token=${result.access_token}; path=/; max-age=86400; SameSite=Lax`;
        if (result.refresh_token) {
          localStorage.setItem('refresh_token', result.refresh_token);
        }

        // Fetch User Info using the token to set email in localStorage
        try {
          const userinfoRes = await fetch('http://localhost:8601/api/auth/api/userinfo', {
            headers: { 'Authorization': `Bearer ${result.access_token}` }
          });
          if (userinfoRes.ok) {
            const userinfo = await userinfoRes.json();
            if (userinfo.email) {
              localStorage.setItem('email', userinfo.email);
            }
          }
        } catch (uErr) {
          console.warn('Could not fetch user profile details:', uErr);
        }

        setStatus('Authentication successful! Redirecting to Dashboard...');
        setTimeout(() => {
          router.push('/dashboard');
        }, 1000);
      } catch (err: any) {
        setErrorMsg(err.message || 'Failed to exchange authorization code');
        setStatus('');
      }
    };

    exchangeCode();
  }, [searchParams, router]);

  return (
    <div className="flex min-h-screen items-center justify-center p-6 bg-background">
      <Card className="w-full max-w-[450px] shadow-sm border-border bg-card/70 backdrop-blur-md p-4 text-center">
        <CardHeader>
          <CardTitle className="text-2xl font-bold tracking-tight">
            OAuth2 Callback
          </CardTitle>
        </CardHeader>
        
        <CardContent className="space-y-4">
          {status && (
            <div className="space-y-4 py-4">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto" />
              <p className="text-sm text-muted-foreground">{status}</p>
            </div>
          )}
          {errorMsg && (
            <div className="space-y-2 py-4 text-destructive">
              <p className="text-sm font-bold">Error Authenticating</p>
              <p className="text-xs">{errorMsg}</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
