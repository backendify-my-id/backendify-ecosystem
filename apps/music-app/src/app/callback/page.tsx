'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, CardHeader, CardTitle, CardContent, Button } from '@monorepo/ui';
import { AlertTriangle, ArrowLeft, Loader2 } from 'lucide-react';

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
        setStatus('Exchanging authorization code...');

        const redirectUri = 'http://localhost:7503/callback';
        const clientId = process.env.NEXT_PUBLIC_OIDC_CLIENT_ID || 'cli_music_app';
        const clientSecret = process.env.NEXT_PUBLIC_OIDC_CLIENT_SECRET || '';
        const verifier = localStorage.getItem('code_verifier') || '';
        const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8601/api/auth';

        // Request OAuth2 Token Exchange using PKCE
        const res = await fetch(`${apiBase}/oauth/token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            grant_type: 'authorization_code',
            client_id: clientId,
            client_secret: clientSecret,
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
          const userinfoRes = await fetch(`${apiBase}/api/userinfo`, {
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
    <div className="flex min-h-screen items-center justify-center p-6 bg-background bg-grid-pattern relative overflow-hidden">
      {/* Glow backgrounds */}
      <div className="absolute top-0 left-1/4 w-[500px] h-[500px] rounded-full bg-primary/5 blur-[120px] pointer-events-none" />
      {errorMsg && (
        <div className="absolute bottom-10 right-1/4 w-[400px] h-[400px] rounded-full bg-rose-500/5 blur-[120px] pointer-events-none animate-pulse" />
      )}

      <Card className="w-full max-w-[420px] shadow-2xl border-border/40 bg-card/40 backdrop-blur-xl relative overflow-hidden">
        {/* Dynamic top gradient line based on state */}
        <div className={`absolute top-0 left-0 w-full h-[3px] ${errorMsg ? 'bg-rose-500' : 'bg-primary'}`} />
        
        <CardHeader className="text-center pt-8 pb-4">
          {errorMsg ? (
            <div className="mx-auto h-12 w-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center mb-4 text-rose-500">
              <AlertTriangle className="h-6 w-6" />
            </div>
          ) : (
            <div className="mx-auto h-12 w-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center mb-4 text-primary">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          )}
          <CardTitle className="text-xl font-extrabold tracking-tight bg-gradient-to-r from-foreground to-foreground/80 bg-clip-text text-transparent uppercase">
            {errorMsg ? 'Authentication Failed' : 'SSO Authentication'}
          </CardTitle>
        </CardHeader>
        
        <CardContent className="pb-8 pt-2">
          {status && (
            <div className="text-center space-y-2">
              <p className="text-xs text-muted-foreground font-semibold uppercase tracking-wider animate-pulse">{status}</p>
            </div>
          )}
          
          {errorMsg && (
            <div className="space-y-6">
              {/* Soft alert banner for error details */}
              <div className="bg-rose-500/5 border border-rose-500/15 rounded-xl p-3.5 text-center">
                <p className="text-[10px] font-bold uppercase tracking-widest text-rose-500 mb-1">Reason</p>
                <p className="text-xs font-mono font-medium text-rose-400 break-all select-all leading-relaxed">
                  {errorMsg}
                </p>
              </div>
              
              {/* Back to Login action */}
              <Button
                onClick={() => router.push('/login')}
                className="w-full py-2.5 bg-primary hover:bg-primary/95 text-white font-bold text-xs uppercase tracking-wider rounded-xl cursor-pointer shadow-lg shadow-primary/25 border-none flex items-center justify-center gap-1.5"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Login
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
