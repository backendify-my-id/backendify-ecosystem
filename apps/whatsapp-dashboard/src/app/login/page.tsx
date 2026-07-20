'use client';

import React, { useState } from 'react';
import { Button, Card, CardHeader, CardTitle, CardDescription, CardContent } from '@monorepo/ui';
import { MessageSquare, ShieldCheck, ArrowRight } from 'lucide-react';
import { generateRandomString, generateCodeChallenge } from '@/lib/pkce';

export default function LoginPage() {
  const [loading, setLoading] = useState(false);

  const handleSsoLogin = async () => {
    setLoading(true);
    try {
      const verifier = generateRandomString(64);
      sessionStorage.setItem('code_verifier', verifier);
      
      const challenge = await generateCodeChallenge(verifier);
      const clientId = process.env.NEXT_PUBLIC_OIDC_CLIENT_ID || 'cli_whatsapp_dashboard';
      const redirectUri = encodeURIComponent('http://localhost:7502/callback');
      
      const idpAuthorizeUrl = `http://localhost:8601/api/auth/oauth/authorize?client_id=${clientId}&redirect_uri=${redirectUri}&response_type=code&scope=openid%20profile%20email%20roles&code_challenge=${challenge}&code_challenge_method=S256`;
      
      window.location.href = idpAuthorizeUrl;
    } catch (err) {
      console.error('Failed to initialize SSO login:', err);
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full bg-background bg-grid-pattern flex items-center justify-center p-6 overflow-hidden font-sans">
      <style>{`
        .bg-grid-pattern {
          background-size: 40px 40px;
          background-image: 
            linear-gradient(to right, hsl(var(--border) / 0.15) 1px, transparent 1px),
            linear-gradient(to bottom, hsl(var(--border) / 0.15) 1px, transparent 1px);
        }
      `}</style>

      {/* Decorative Blur Spheres */}
      <div className="absolute -top-40 -left-40 w-96 h-96 rounded-full bg-primary/10 blur-[100px] pointer-events-none opacity-70" />
      <div className="absolute -bottom-40 -right-40 w-96 h-96 rounded-full bg-emerald-500/10 blur-[100px] pointer-events-none opacity-70" />

      <Card className="w-full max-w-[450px] border-border/40 bg-card/60 backdrop-blur-xl shadow-2xl relative z-10 animate-fade-in p-4">
        <CardHeader className="text-center space-y-3 pb-8">
          <div className="mx-auto p-3.5 bg-primary/15 border border-primary/30 rounded-2xl w-fit shadow-inner">
            <MessageSquare className="h-7 w-7 text-primary" />
          </div>
          <div className="space-y-1">
            <CardTitle className="text-2xl font-extrabold tracking-tight bg-gradient-to-r from-foreground to-foreground/80 bg-clip-text text-transparent uppercase">
              WACM Portal
            </CardTitle>
            <CardDescription className="text-xs text-muted-foreground uppercase tracking-widest font-bold">
              WhatsApp Center Management
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          <div className="bg-muted/10 border border-border/20 rounded-2xl p-4 flex gap-3.5 items-start">
            <ShieldCheck className="h-5 w-5 text-primary shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="text-xs font-bold text-foreground">Secure Single Sign-On</h4>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Portal ini terintegrasi secara aman dengan layanan autentikasi pusat Backendify Identity Provider (IdP).
              </p>
            </div>
          </div>

          <Button
            onClick={handleSsoLogin}
            disabled={loading}
            className="w-full h-12 text-xs font-bold gap-2 transition-all duration-300 hover:scale-[1.02] active:scale-[0.98] cursor-pointer shadow-lg shadow-primary/20"
          >
            {loading ? (
              <div className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-background" />
            ) : (
              <>
                Login with Backendify SSO
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
              </>
            )}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
