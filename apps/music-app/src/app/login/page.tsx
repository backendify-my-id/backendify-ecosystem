'use client';

import React, { useState } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, Button } from '@monorepo/ui';
import { Music, ShieldAlert } from 'lucide-react';

function dec2hex(dec: number) {
  return dec.toString(16).padStart(2, '0');
}

function generateCodeVerifier(len: number = 48) {
  const arr = new Uint8Array((len || 40) / 2);
  if (typeof window !== 'undefined') {
    window.crypto.getRandomValues(arr);
  }
  return Array.from(arr, dec2hex).join('');
}

async function sha256(plain: string) {
  const encoder = new TextEncoder();
  const data = encoder.encode(plain);
  return window.crypto.subtle.digest('SHA-256', data);
}

function base64urlencode(a: ArrayBuffer) {
  let str = '';
  const bytes = new Uint8Array(a);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    str += String.fromCharCode(bytes[i]);
  }
  return btoa(str)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

async function generateChallenge(verifier: string) {
  const hashed = await sha256(verifier);
  return base64urlencode(hashed);
}

export default function LoginPage() {
  const [loading, setLoading] = useState(false);

  const handleSSOLogin = async () => {
    setLoading(true);
    const verifier = generateCodeVerifier();
    localStorage.setItem('code_verifier', verifier);

    const challenge = await generateChallenge(verifier);
    const clientId = process.env.NEXT_PUBLIC_OIDC_CLIENT_ID || 'cli_music_app';
    const redirectUri = 'http://localhost:7503/callback';
    const state = 'musicstate123';
    const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8601/api/auth';

    const authURL = `${apiBase}/oauth/authorize?client_id=${clientId}&redirect_uri=${encodeURIComponent(
      redirectUri
    )}&response_type=code&scope=openid%20profile%20email%20roles&state=${state}&code_challenge=${challenge}&code_challenge_method=S256`;

    window.location.href = authURL;
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-6 bg-background bg-grid-pattern">
      <div className="absolute top-0 left-1/4 w-[500px] h-[500px] rounded-full bg-primary/5 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-10 right-1/4 w-[400px] h-[400px] rounded-full bg-emerald-500/5 blur-[120px] pointer-events-none" />
      
      <Card className="w-full max-w-sm bg-card/40 border-border/40 backdrop-blur-xl shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-[3px] bg-gradient-to-r from-primary to-emerald-500" />
        <CardHeader className="text-center pt-8 pb-4">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center mb-4">
            <Music className="h-6 w-6 text-primary" />
          </div>
          <CardTitle className="text-xl font-extrabold tracking-tight bg-gradient-to-r from-foreground to-foreground/80 bg-clip-text text-transparent uppercase">
            Backendify Music
          </CardTitle>
          <CardDescription className="text-xs mt-1.5 leading-relaxed">
            Streaming music application without buffering. Secure single-sign-on (SSO) authentication.
          </CardDescription>
        </CardHeader>
        <CardContent className="pb-8 pt-2">
          <Button
            onClick={handleSSOLogin}
            disabled={loading}
            className="w-full py-2.5 bg-primary hover:bg-primary/95 text-white font-bold text-xs uppercase tracking-wider rounded-xl cursor-pointer shadow-lg shadow-primary/20 border-none"
          >
            {loading ? 'Redirecting to SSO...' : 'Login with SSO'}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
