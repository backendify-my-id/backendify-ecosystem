'use client';

import React from 'react';
import { Card, CardContent } from '@monorepo/ui';
import { BarChart3 } from 'lucide-react';

export default function AnalyticsPage() {
  return (
    <Card className="bg-[#09090b]/30 border-border/40 py-16 text-center max-w-lg mx-auto backdrop-blur-md shadow-lg">
      <CardContent className="space-y-4">
        <BarChart3 className="h-10 w-10 text-muted-foreground mx-auto animate-pulse" />
        <div className="space-y-1">
          <h3 className="font-bold text-sm text-foreground">Advanced Analytics Engine</h3>
          <p className="text-xs text-muted-foreground">Historical charts and usage projections are coming soon.</p>
        </div>
      </CardContent>
    </Card>
  );
}
