'use client';

import React, { useEffect, useState } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, Button } from '@monorepo/ui';
import { Users, Smartphone, Send, Activity, Settings, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { getOverviewStats } from '@/actions/overview';

export default function DashboardHome() {
  const [stats, setStats] = useState({
    activeChannels: 0,
    deviceStatus: 'disconnected',
    contactsCount: 0,
    pendingQueueCount: 0,
    sentQueueCount: 0,
    deviceId: 'None',
  });
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchStats = async (showRefreshIndicator = false) => {
    if (showRefreshIndicator) setIsRefreshing(true);
    const res = await getOverviewStats();
    if (res && res.success && res.stats) {
      setStats(res.stats);
    }
    setLoading(false);
    if (showRefreshIndicator) setIsRefreshing(false);
  };

  useEffect(() => {
    fetchStats();

    // Auto-poll stats every 5 seconds for real-time synchronization
    const interval = setInterval(() => {
      fetchStats();
    }, 5000);

    return () => clearInterval(interval);
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground font-sans p-6 md:p-10 space-y-8">
      {/* Upper header */}
      <header className="flex justify-between items-center border-b border-border/40 pb-5">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground uppercase">
            WhatsApp Contact & Broadcast Manager
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            WACM Mission Control Dashboard
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => fetchStats(true)}
            disabled={isRefreshing}
            className="font-bold gap-2 text-xs h-9 border-border/60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            Sync Stats
          </Button>
          <Link href="/devices">
            <Button size="sm" className="font-bold gap-2 text-xs h-9">
              <Smartphone className="h-4 w-4" />
              Manage Devices
            </Button>
          </Link>
        </div>
      </header>

      {/* Main Stats Rows */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <Card className="bg-card border-border/40 hover:shadow-lg transition-[transform,shadow] duration-200">
          <CardHeader className="pb-2">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Active Channels</span>
              <Smartphone className={`h-4.5 w-4.5 ${stats.activeChannels > 0 ? 'text-emerald-500' : 'text-primary'}`} />
            </div>
            <CardTitle className="text-3xl font-extrabold text-foreground pt-2">
              {loading ? (
                <span className="text-muted-foreground text-sm font-normal">Loading...</span>
              ) : (
                <>
                  {stats.activeChannels}{' '}
                  <span className={`text-xs font-bold uppercase ml-1.5 ${stats.deviceStatus === 'connected' ? 'text-emerald-500' : 'text-rose-500'}`}>
                    {stats.deviceStatus}
                  </span>
                </>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-[11px] text-muted-foreground">Connected WhatsApp Sessions</span>
          </CardContent>
        </Card>

        <Card className="bg-card border-border/40 hover:shadow-lg transition-[transform,shadow] duration-200">
          <CardHeader className="pb-2">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Contact Registry</span>
              <Users className="h-4.5 w-4.5 text-primary" />
            </div>
            <CardTitle className="text-3xl font-extrabold text-foreground pt-2">
              {loading ? (
                <span className="text-muted-foreground text-sm font-normal">Loading...</span>
              ) : (
                <>
                  {stats.contactsCount}{' '}
                  <span className="text-xs text-muted-foreground font-normal">contacts</span>
                </>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-[11px] text-muted-foreground">Normalized JID Database entries</span>
          </CardContent>
        </Card>

        <Card className="bg-card border-border/40 hover:shadow-lg transition-[transform,shadow] duration-200">
          <CardHeader className="pb-2">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Broadcast Queue</span>
              <Activity className="h-4.5 w-4.5 text-primary" />
            </div>
            <CardTitle className="text-3xl font-extrabold text-foreground pt-2">
              {loading ? (
                <span className="text-muted-foreground text-sm font-normal">Loading...</span>
              ) : (
                <>
                  {stats.pendingQueueCount}{' '}
                  <span className="text-xs text-muted-foreground font-normal">messages pending</span>
                </>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-[11px] text-muted-foreground">Safe Queue dispatch engine logs</span>
          </CardContent>
        </Card>

        <Card className="bg-card border-border/40 hover:shadow-lg transition-[transform,shadow] duration-200">
          <CardHeader className="pb-2">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Messages Dispatched</span>
              <Send className="h-4.5 w-4.5 text-primary" />
            </div>
            <CardTitle className="text-3xl font-extrabold text-foreground pt-2">
              {loading ? (
                <span className="text-muted-foreground text-sm font-normal">Loading...</span>
              ) : (
                <>
                  {stats.sentQueueCount}{' '}
                  <span className="text-xs text-muted-foreground font-normal">sent total</span>
                </>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-[11px] text-muted-foreground">Total messages dispatched locally</span>
          </CardContent>
        </Card>
      </section>

      {/* Main Grid Options */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="bg-card border-border/40">
          <CardHeader>
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <Send className="h-4 w-4 text-primary" />
              Quick Actions
            </CardTitle>
            <CardDescription className="text-xs">Access primary system modules</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-3">
              <Link href="/contacts" className="flex-1">
                <Button variant="outline" className="w-full text-xs font-bold border-border/60">
                  Import Contacts
                </Button>
              </Link>
              <Link href="/broadcast" className="flex-1">
                <Button variant="outline" className="w-full text-xs font-bold border-border/60">
                  Blast Broadcast
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border/40">
          <CardHeader>
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <Settings className="h-4 w-4 text-primary" />
              System Status
            </CardTitle>
            <CardDescription className="text-xs">Database and engine configurations</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex justify-between items-center py-2 border-b border-border/10">
              <span className="font-semibold text-muted-foreground">Database Engine:</span>
              <span className="font-mono text-primary font-bold">PostgreSQL (127.0.0.1:5433)</span>
            </div>
            <div className="flex justify-between items-center py-2">
              <span className="font-semibold text-muted-foreground">Active Session ID:</span>
              <span className="font-mono text-foreground font-bold truncate max-w-[200px]" title={stats.deviceId}>
                {stats.deviceId}
              </span>
            </div>
            <div className="flex justify-between items-center py-2">
              <span className="font-semibold text-muted-foreground">Go-WhatsApp Bridge:</span>
              <span className={`font-mono font-bold uppercase ${stats.deviceStatus === 'connected' ? 'text-emerald-500' : 'text-rose-500'}`}>
                {stats.deviceStatus}
              </span>
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
