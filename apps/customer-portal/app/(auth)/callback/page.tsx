'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button, Card, CardHeader, CardTitle, CardContent, Skeleton } from '@monorepo/ui';
import { API_URL } from '@/lib/api';

function CallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState('Processing login callback...');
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

        // Determine current host callback URI (e.g. port 3000 or 3001)
        const host = window.location.origin;
        const redirectUri = `${host}/callback`;

        // Request OAuth2 Token Exchange
        const res = await fetch(API_URL + '/oauth/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            grant_type: 'authorization_code',
            client_id: 'test-client-id',
            client_secret: 'test-client-secret',
            code: code,
            redirect_uri: redirectUri
          })
        });

        const result = await res.json();

        if (!res.ok) {
          throw new Error(result.message || 'Token exchange failed');
        }

        // Save tokens to localStorage
        localStorage.setItem('token', result.access_token);
        if (result.refresh_token) {
          localStorage.setItem('refresh_token', result.refresh_token);
        }

        // Fetch User Info using the token to set email in localStorage
        try {
          const userinfoRes = await fetch(API_URL + '/api/userinfo', {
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

        setStatus('Authentication successful! Redirecting...');
        setTimeout(() => {
          router.push('/dashboard');
        }, 1000);
      } catch (err: any) {
        setErrorMsg(err.message || 'Failed to exchange authorization code');
        setStatus('');
      }
    };

    exchangeCode();
  }, [searchParams]);

  return (
    <div className="flex min-h-[85vh] items-center justify-center p-6 animate-fade-in">
      <Card className="w-full max-w-[450px] shadow-sm border-border bg-card/70 backdrop-blur-md p-4 text-center">
        <CardHeader>
          <CardTitle className="text-2xl font-bold tracking-tight">
            OAuth2 Callback
          </CardTitle>
        </CardHeader>
        
        <CardContent className="space-y-4">
          {status && (
            <div className="space-y-4 py-4">
              <Skeleton className="h-10 w-10 rounded-full mx-auto animate-spin border-4 border-muted border-t-primary" />
              <p className="text-sm text-muted-foreground">{status}</p>
            </div>
          )}

          {errorMsg && (
            <div className="space-y-4">
              <div className="bg-destructive/15 border border-destructive/25 text-destructive text-sm rounded-lg p-3">
                {errorMsg}
              </div>
              <Button
                onClick={() => router.push('/login')}
                className="w-full"
              >
                Back to Login
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function CallbackPage() {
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
      <CallbackContent />
    </Suspense>
  );
}
