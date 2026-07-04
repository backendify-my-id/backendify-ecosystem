'use client';

import React, { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button, Card, CardHeader, CardTitle, CardDescription, CardContent, Input, Label, Banner } from '@monorepo/ui';
import { API_URL } from '@/lib/api';

function RegisterContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Keep track of OIDC query parameters to redirect back to login
  const clientId = searchParams.get('client_id') || '';
  const redirectUri = searchParams.get('redirect_uri') || '';
  const responseType = searchParams.get('response_type') || '';
  const scope = searchParams.get('scope') || '';
  const state = searchParams.get('state') || '';
  const codeChallenge = searchParams.get('code_challenge') || '';
  const codeChallengeMethod = searchParams.get('code_challenge_method') || '';

  const oidcQueryParams = clientId 
    ? `?client_id=${clientId}&redirect_uri=${redirectUri}&response_type=${responseType}&scope=${scope}&state=${state}&code_challenge=${codeChallenge}&code_challenge_method=${codeChallengeMethod}`
    : '';

  // Form states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [step, setStep] = useState<'signup' | 'verify'>('signup');
  
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match');
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(API_URL + '/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          captcha_token: 'dev-bypass'
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Failed to register account');
      }

      setStep('verify');
      setSuccessMsg('Account registered successfully! An OTP code has been sent to your email.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Connection error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setLoading(true);

    try {
      const response = await fetch(API_URL + '/api/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          otp: otpCode
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Verification failed');
      }

      setSuccessMsg('Email verified successfully! Redirecting you to login...');
      setTimeout(() => {
        router.push(`/login${oidcQueryParams}`);
      }, 1500);
    } catch (err: any) {
      setErrorMsg(err.message || 'Invalid or expired OTP code');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const response = await fetch(API_URL + '/api/resend-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || 'Failed to resend verification code');
      }
      setSuccessMsg('A new OTP has been sent successfully.');
    } catch (err: any) {
      setErrorMsg(err.message);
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
            {step === 'signup' ? 'Create a secure developer account' : 'Verify your email address'}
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

          {step === 'signup' ? (
            <form onSubmit={handleSignupSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email Address</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="example@backendify.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="At least 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirmPassword">Confirm Password</Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>
              <Button
                type="submit"
                disabled={loading}
                className="w-full mt-2"
              >
                {loading ? 'Creating Account...' : 'Sign Up'}
              </Button>

              <div className="text-center mt-4 text-sm text-muted-foreground">
                Already have an account?{' '}
                <a href={`/login${oidcQueryParams}`} className="font-bold text-primary hover:underline">Sign In</a>
              </div>
            </form>
          ) : (
            <form onSubmit={handleVerifySubmit} className="space-y-4">
              <div className="space-y-2 text-center">
                <p className="text-xs text-muted-foreground mb-4">
                  Please check the running Go terminal console logs to extract the OTP code!
                </p>
                <Label htmlFor="otp" className="block mb-1">6-Digit Verification Code</Label>
                <Input
                  id="otp"
                  type="text"
                  placeholder="000000"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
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
                {loading ? 'Verifying OTP...' : 'Verify Email'}
              </Button>
              <div className="flex justify-between mt-4">
                <button
                  type="button"
                  onClick={handleResendOtp}
                  className="text-xs font-semibold text-primary hover:underline bg-transparent border-none cursor-pointer"
                >
                  Resend Code
                </button>
                <button
                  type="button"
                  onClick={() => setStep('signup')}
                  className="text-xs font-semibold text-muted-foreground hover:underline bg-transparent border-none cursor-pointer"
                >
                  Back to Sign Up
                </button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function RegisterPage() {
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
      <RegisterContent />
    </Suspense>
  );
}
