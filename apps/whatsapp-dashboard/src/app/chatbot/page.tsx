'use client';

import React, { useEffect, useState } from 'react';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Button,
  Input,
  Label,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  useToast,
} from '@monorepo/ui';
import {
  Bot,
  Plus,
  Trash,
  HelpCircle,
  AlertCircle,
  MessageSquare,
} from 'lucide-react';
import {
  getChatbotRules,
  saveChatbotRule,
  deleteChatbotRule,
  ChatbotRule,
} from '@/actions/chatbot';
import { getDevices, registerDeviceWebhook } from '@/actions/devices';

export default function ChatbotRulesPage() {
  const [rules, setRules] = useState<ChatbotRule[]>([]);
  const [devices, setDevices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Form state
  const [targetDeviceId, setTargetDeviceId] = useState('all');
  const [keyword, setKeyword] = useState('');
  const [replyText, setReplyText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { toast } = useToast();

  const loadData = async () => {
    setLoading(true);
    try {
      const [rulesData, devicesData] = await Promise.all([
        getChatbotRules(),
        getDevices(),
      ]);
      setRules(rulesData);
      if (devicesData.success && devicesData.data) {
        const connected = devicesData.data.filter((d: any) => d.state === 'logged_in');
        setDevices(connected);
        
        // Auto register webhooks for all connected devices on chatbot page load
        for (const dev of connected) {
          registerDeviceWebhook(dev.id).catch((err) => {
            console.error(`Failed to register chatbot webhook for device ${dev.id}:`, err.message);
          });
        }
      }
    } catch (e: any) {
      toast({
        title: 'Error loading rules data',
        description: e.message,
        variant: 'destructive',
      });
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!keyword.trim() || !replyText.trim()) {
      toast({
        title: 'Validation failed',
        description: 'Keyword and Reply text are required fields.',
        variant: 'destructive',
      });
      return;
    }

    setSubmitting(true);
    const res = await saveChatbotRule({
      deviceId: targetDeviceId,
      keyword: keyword.trim(),
      replyText: replyText.trim(),
    });

    if (res.success) {
      toast({
        title: 'Rule saved',
        description: `Auto-reply rule for keyword "${keyword}" has been updated.`,
        variant: 'success',
      });
      setKeyword('');
      setReplyText('');
      loadData();
    } else {
      toast({
        title: 'Failed to save rule',
        description: res.error || 'Server error occurred',
        variant: 'destructive',
      });
    }
    setSubmitting(false);
  };

  const handleDelete = async (id: string, kw: string) => {
    if (!confirm(`Are you sure you want to delete the rule for "${kw}"?`)) {
      return;
    }

    const res = await deleteChatbotRule(id);
    if (res.success) {
      toast({
        title: 'Rule deleted',
        description: `Keyword "${kw}" has been removed.`,
        variant: 'success',
      });
      loadData();
    } else {
      toast({
        title: 'Failed to delete rule',
        description: res.error || 'Server error occurred',
        variant: 'destructive',
      });
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      {/* Header section */}
      <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-border/40 pb-5">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-primary/10 border border-primary/20 rounded-2xl">
            <Bot className="h-6 w-6 text-primary" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-foreground tracking-tight">
              Auto-Reply Chatbot
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Configure automatic keyword-based message responders for your active sessions
            </p>
          </div>
        </div>
      </header>

      {/* Main Grid: Form Creator & List Table */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Rules Creator Form */}
        <div className="space-y-6">
          <Card className="bg-card border-border/40">
            <CardHeader className="pb-3 border-b border-border/10">
              <CardTitle className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
                Add Auto-Reply Rule
              </CardTitle>
              <CardDescription className="text-[11px]">
                Create a keyword trigger and response text
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="targetDevice" className="text-xs font-semibold">Target Device</Label>
                  <select
                    id="targetDevice"
                    value={targetDeviceId}
                    onChange={(e) => setTargetDeviceId(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-border/40 bg-card text-xs text-foreground font-semibold focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                    <option value="all">All Connected Devices</option>
                    {devices.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.id}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="keyword" className="text-xs font-semibold">Keyword Trigger</Label>
                  <Input
                    id="keyword"
                    placeholder="e.g. hello, pricing, info..."
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    required
                    className="h-9 text-xs"
                  />
                  <p className="text-[9px] text-muted-foreground leading-normal">
                    * Trigger is case-insensitive and triggers if the incoming message contains this word.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="replyText" className="text-xs font-semibold">Response Message</Label>
                  <textarea
                    id="replyText"
                    rows={5}
                    placeholder="Type the auto-response text..."
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    required
                    className="w-full rounded-lg border border-border/40 bg-card p-3 text-xs text-foreground font-medium focus:outline-none focus:ring-1 focus:ring-primary placeholder:text-muted-foreground/60"
                  />
                </div>

                <Button
                  type="submit"
                  disabled={submitting}
                  className="w-full font-bold h-9 gap-2 text-xs mt-2"
                >
                  <Plus className="h-4 w-4" />
                  {submitting ? 'Saving Rule...' : 'Save Responder Rule'}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Guide Card */}
          <Card className="bg-card border-border/40 border-primary/20 bg-primary/[0.02]">
            <CardContent className="p-4 flex gap-3 text-xs">
              <HelpCircle className="h-5 w-5 text-primary shrink-0" />
              <div className="space-y-1">
                <span className="font-bold text-primary block uppercase tracking-wider text-[10px]">
                  How it works
                </span>
                <p className="text-[10px] text-muted-foreground leading-normal">
                  When a device is connected, the portal automatically sets up a webhook forwarding incoming messages to this app.
                  If the incoming message text contains your keyword, the responder sends the mapped text back automatically.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Rules Table List */}
        <div className="lg:col-span-2">
          <Card className="bg-card border-border/40 overflow-hidden">
            <CardHeader className="pb-3 border-b border-border/10">
              <CardTitle className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
                Active Responder Rules
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {loading ? (
                <div className="p-8 space-y-3 animate-pulse">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="h-10 bg-muted rounded-lg" />
                  ))}
                </div>
              ) : rules.length === 0 ? (
                <div className="py-20 text-center text-muted-foreground flex flex-col items-center justify-center">
                  <AlertCircle className="h-10 w-10 opacity-30 mb-2" />
                  <p className="text-xs font-medium">No chatbot rules defined yet.</p>
                  <p className="text-[10px] text-muted-foreground/60 mt-0.5">Use the left form to create your first rule trigger.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-36 font-bold text-[10px] uppercase">Sender Device</TableHead>
                        <TableHead className="w-40 font-bold text-[10px] uppercase">Keyword Trigger</TableHead>
                        <TableHead className="font-bold text-[10px] uppercase">Auto-Response Message</TableHead>
                        <TableHead className="w-16 font-bold text-[10px] uppercase text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rules.map((rule) => (
                        <TableRow key={rule.id}>
                          <TableCell className="font-mono text-[11px] text-muted-foreground">
                            {rule.deviceId === 'all' || !rule.deviceId ? (
                              <span className="bg-primary/10 text-primary border border-primary/20 px-1.5 py-0.5 rounded-full font-bold text-[9px] uppercase">
                                All Devices
                              </span>
                            ) : (
                              rule.deviceId
                            )}
                          </TableCell>
                          <TableCell className="font-bold text-xs text-primary truncate max-w-[120px]">
                            {rule.keyword}
                          </TableCell>
                          <TableCell className="text-xs">
                            <p className="text-foreground font-medium line-clamp-2 leading-relaxed">
                              {rule.replyText}
                            </p>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleDelete(rule.id, rule.keyword)}
                              className="h-8 w-8 p-0 shrink-0 border-destructive/20 text-destructive hover:bg-destructive/10"
                              title="Delete Rule"
                            >
                              <Trash className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
