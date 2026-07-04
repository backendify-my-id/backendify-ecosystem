'use client';

import React from 'react';
import { Card, CardHeader, CardTitle, CardContent, Button } from '@monorepo/ui';
import { useRouter, useParams } from 'next/navigation';
import { User, ArrowLeft, Shield } from 'lucide-react';

export default function UserDetailPage() {
  const params = useParams();
  const router = useRouter();
  const userId = params.id;

  return (
    <div className="space-y-6">
      <Button 
        onClick={() => router.back()} 
        variant="outline" 
        size="sm" 
        className="flex items-center gap-1.5 h-9 text-xs border-border/60"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Directory
      </Button>

      <Card className="bg-[#09090b]/30 border-border/40 backdrop-blur-md max-w-2xl shadow-lg">
        <CardHeader className="border-b border-border/20 pb-4">
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <User className="h-4.5 w-4.5 text-primary" />
            User Account Detail Registry
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6 pt-6">
          <div className="flex items-center gap-4">
            <div className="h-16 w-16 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center font-bold text-xl text-primary">
              U
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-200">User Record ID: {userId}</h3>
              <p className="text-xs text-muted-foreground">Governance record of the identity pool</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded-xl bg-card/40 border border-border/40">
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest block">Identity Class</span>
              <span className="text-slate-200 mt-1 block font-bold">Standard User Account</span>
            </div>
            <div className="p-3.5 rounded-xl bg-card/40 border border-border/40">
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest block">Security Status</span>
              <span className="text-emerald-400 mt-1 block font-bold">Secured / Normal</span>
            </div>
          </div>

          <div className="bg-amber-500/5 border border-amber-500/20 p-4 rounded-xl text-xs flex gap-3 text-amber-300">
            <Shield className="h-5 w-5 shrink-0 text-amber-400" />
            <div className="space-y-1">
              <strong className="block font-bold">Governance & Audit Policy</strong>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Changes to this user credentials or group permission memberships require high-privilege master key tokens. All interactions will trigger telemetry security audit logs.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
