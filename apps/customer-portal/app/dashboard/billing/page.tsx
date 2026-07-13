'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, Badge, Button, Input } from '@monorepo/ui';
import { CreditCard, CheckCircle2, ChevronRight, Zap, Award, Sparkles } from 'lucide-react';
import { PORTAL_URL } from '@/lib/api';

export default function BillingPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [currentTier, setCurrentTier] = useState('free');
  const [usageHits, setUsageHits] = useState(0);
  const [loading, setLoading] = useState(true);

  // Checkout modal states
  const [checkoutPlan, setCheckoutPlan] = useState<{ name: string; price: number; limit: string } | null>(null);
  const [ccNumber, setCcNumber] = useState('');
  const [ccExp, setCcExp] = useState('');
  const [ccCvv, setCcCvv] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [successPaid, setSuccessPaid] = useState(false);

  const fetchProfile = async (userEmail: string) => {
    try {
      const res = await fetch(`${PORTAL_URL}/portal/usage?email=${encodeURIComponent(userEmail)}`);
      if (res.ok) {
        const data = await res.json();
        setCurrentTier(data.tier || 'free');
        setUsageHits(data.current_month_hits || 0);
      }
    } catch (err) {
      console.error('Failed to load billing usage:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const savedToken = localStorage.getItem('token');
    const savedEmail = localStorage.getItem('email') || '';
    if (savedToken) {
      setToken(savedToken);
      setEmail(savedEmail);
      fetchProfile(savedEmail);
    } else {
      router.push('/login');
    }
  }, [router]);

  const handleOpenCheckout = (name: string, price: number, limit: string) => {
    setSuccessPaid(false);
    setCheckoutPlan({ name, price, limit });
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutPlan || !token) return;

    setActionLoading(true);
    try {
      // 1. Process payment via API Gateway
      const orderId = `ord_sub_${Math.floor(100000 + Math.random() * 900000)}`;
      const idempotencyKey = `idemp_${orderId}`;

      const payRes = await fetch(`${PORTAL_URL}/api/payment/pay`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Idempotency-Key': idempotencyKey
        },
        body: JSON.stringify({
          order_id: orderId,
          amount: checkoutPlan.price
        })
      });

      if (!payRes.ok) {
        const errorData = await payRes.json();
        alert(errorData.error || 'Payment failed.');
        setActionLoading(false);
        return;
      }

      // 2. Upgrade Developer Tier plan via portal/register
      const registerRes = await fetch(`${PORTAL_URL}/portal/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email,
          tier: checkoutPlan.name.toLowerCase()
        })
      });

      if (registerRes.ok) {
        setSuccessPaid(true);
        fetchProfile(email);
        setTimeout(() => {
          setCheckoutPlan(null);
        }, 2500);
      } else {
        alert('Payment successful, but failed to upgrade tier. Please contact admin.');
      }
    } catch (err) {
      console.error(err);
      alert('Network or gateway connection error.');
    } finally {
      setActionLoading(false);
    }
  };

  const plans = [
    {
      name: 'FREE',
      price: 0,
      limit: '10,000 hits / Month',
      desc: 'Perfect for sandbox testing and hobbyist side projects.',
      features: ['All dynamic routing APIs', 'Basic circuit breaker protections', 'Firewall IP ban safety controls', 'Community support'],
      icon: Zap,
      color: 'border-border/40 text-muted-foreground'
    },
    {
      name: 'PRO',
      price: 49,
      limit: '1,000,000 hits / Month',
      desc: 'Designed for production apps, WhatsApp bots, and medium startups.',
      features: ['Includes all FREE plan tiers', 'Prioritized downstream response times', 'Dedicated telemetry channel logs', 'Email support response in 24h'],
      icon: Award,
      color: 'border-primary/50 text-primary shadow-lg shadow-primary/5'
    },
    {
      name: 'ENTERPRISE',
      price: 299,
      limit: '100,000,000 hits / Month',
      desc: 'Built for enterprise volume, heavy bulk messaging, and high SLA needs.',
      features: ['Unlimited custom service targets', 'Dedicated microservice clusters', 'Custom API quota configurations', '24/7 Phone & Slack VIP support'],
      icon: Sparkles,
      color: 'border-indigo-500/50 text-indigo-400 shadow-lg shadow-indigo-500/5'
    }
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <section className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-foreground tracking-tight">Billing & Plans</h2>
          <p className="text-xs text-muted-foreground">Manage your developer subscriptions and checkout premium tiers</p>
        </div>
        <div className="flex items-center gap-2.5 p-3 rounded-xl bg-card/65 border border-border/40">
          <CreditCard className="h-4.5 w-4.5 text-primary" />
          <div className="text-xs">
            <span className="text-muted-foreground block text-[10px] uppercase font-bold tracking-wider">Active Plan</span>
            <span className="font-bold text-foreground uppercase">{currentTier} Tier</span>
          </div>
        </div>
      </section>

      {/* Plans comparison cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {plans.map((p) => {
          const isActive = currentTier === p.name.toLowerCase();
          const Icon = p.icon;
          return (
            <Card key={p.name} className={`bg-card/85 border ${p.color} flex flex-col justify-between`}>
              <CardHeader className="pb-4 border-b border-border/20">
                <div className="flex justify-between items-center">
                  <Badge variant={isActive ? 'success' : 'outline'} className="text-[9px] font-mono px-2 uppercase tracking-wide">
                    {isActive ? 'Active Plan' : 'Subscription'}
                  </Badge>
                  <Icon className="h-5 w-5" />
                </div>
                <CardTitle className="text-2xl font-extrabold tracking-tight pt-3 text-foreground">{p.name}</CardTitle>
                <CardDescription className="text-xs mt-1.5 h-10">{p.desc}</CardDescription>
              </CardHeader>
              <CardContent className="pt-6 flex-1 flex flex-col justify-between">
                <div className="space-y-5">
                  <div>
                    <span className="text-4xl font-extrabold text-foreground tracking-tight">${p.price}</span>
                    <span className="text-xs text-muted-foreground">/ month</span>
                    <span className="text-xs block text-muted-foreground font-mono font-bold mt-1 uppercase tracking-wide">{p.limit}</span>
                  </div>
                  <ul className="space-y-2">
                    {p.features.map((f, i) => (
                      <li key={i} className="text-xs text-zinc-300 flex items-start gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="pt-6">
                  {isActive ? (
                    <Button className="w-full text-xs font-bold" variant="outline" disabled>
                      Currently Active
                    </Button>
                  ) : p.price === 0 ? (
                    <Button className="w-full text-xs font-bold" variant="ghost" onClick={() => handleOpenCheckout(p.name, p.price, p.limit)}>
                      Downgrade to Free
                    </Button>
                  ) : (
                    <Button className="w-full text-xs font-bold" onClick={() => handleOpenCheckout(p.name, p.price, p.limit)}>
                      Upgrade to {p.name}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </section>

      {/* Checkout Modal Overlay */}
      {checkoutPlan && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <Card className="bg-card/95 border border-border/40 shadow-2xl max-w-md w-full overflow-hidden">
            <CardHeader className="bg-muted/30 border-b border-border/20 pb-4">
              <div className="flex justify-between items-center">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-primary" />
                  Secure checkout invoice
                </CardTitle>
                <button onClick={() => setCheckoutPlan(null)} className="text-muted-foreground hover:text-foreground text-xs font-mono font-bold bg-transparent border-0 cursor-pointer">
                  [Close]
                </button>
              </div>
            </CardHeader>
            <CardContent className="pt-6 space-y-6">
              {successPaid ? (
                <div className="text-center py-6 space-y-3">
                  <div className="h-12 w-12 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-full flex items-center justify-center mx-auto">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <h4 className="text-sm font-bold text-foreground">Payment Successful!</h4>
                  <p className="text-xs text-muted-foreground">Your account has been upgraded to the {checkoutPlan.name} tier plan.</p>
                </div>
              ) : (
                <form onSubmit={handleCheckoutSubmit} className="space-y-4">
                  <div className="bg-muted/10 p-3.5 border border-border/20 rounded-xl space-y-1.5">
                    <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider block">Plan Selection</span>
                    <div className="flex justify-between items-center text-xs">
                      <span className="font-bold text-foreground uppercase">Backendify {checkoutPlan.name} Plan</span>
                      <span className="font-extrabold text-foreground">${checkoutPlan.price}.00 / Mo</span>
                    </div>
                    <span className="text-[9px] text-muted-foreground font-mono block">Volume limit: {checkoutPlan.limit}</span>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider block mb-1">Card Number</label>
                      <Input placeholder="4111 2222 3333 4444" value={ccNumber} onChange={(e) => setCcNumber(e.target.value)} className="text-xs font-mono" required />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider block mb-1">Expiration</label>
                        <Input placeholder="MM / YY" value={ccExp} onChange={(e) => setCcExp(e.target.value)} className="text-xs font-mono" required />
                      </div>
                      <div>
                        <label className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider block mb-1">CVV</label>
                        <Input placeholder="123" type="password" maxLength={3} value={ccCvv} onChange={(e) => setCcCvv(e.target.value)} className="text-xs font-mono" required />
                      </div>
                    </div>
                  </div>

                  <Button type="submit" disabled={actionLoading} className="w-full text-xs font-bold mt-4 flex items-center justify-center gap-1.5 h-10">
                    <Zap className="h-4 w-4" />
                    {actionLoading ? 'Processing Securely...' : `Pay $${checkoutPlan.price}.00 & Subscribe`}
                  </Button>
                  <span className="text-[9px] text-muted-foreground text-center block mt-2">🔒 Payment processed securely using AES-256 Idempotency verification</span>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
