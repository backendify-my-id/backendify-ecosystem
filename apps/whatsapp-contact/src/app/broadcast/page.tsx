'use client';

import React, { useEffect, useState, useRef } from 'react';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Button,
  Badge,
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
  Play,
  Pause,
  Trash2,
  RefreshCw,
  Clock,
  CheckCircle,
  XCircle,
  AlertTriangle,
  ArrowLeft,
  ChevronRight,
} from 'lucide-react';
import Link from 'next/link';
import { getQueue, clearQueue, processNextQueueItem } from '@/actions/broadcast';

interface QueueItem {
  id: string;
  deviceId: string;
  recipientPhone: string;
  messageText: string;
  mediaUrl?: string;
  mediaType?: string;
  status: string;
  errorMessage?: string;
  scheduledAt: string;
  sentAt?: string | null;
  createdAt: string;
}

export default function BroadcastPage() {
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Queue Processing Control State
  const [isProcessing, setIsProcessing] = useState(false);
  const [minDelay, setMinDelay] = useState(5);
  const [maxDelay, setMaxDelay] = useState(10);
  const [logMessages, setLogMessages] = useState<string[]>([]);
  const [stats, setStats] = useState({ pending: 0, sending: 0, sent: 0, failed: 0 });

  const { toast } = useToast();
  const processingRef = useRef(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const loadQueue = async () => {
    setLoading(true);
    const res = await getQueue({ status: filterStatus, page, limit: 10 });
    if (res.success && res.queue) {
      setQueue(res.queue);
      setTotalPages(res.pages || 1);
      setTotalCount(res.total || 0);

      // Fetch overview statistics
      const allRes = await getQueue({ status: 'all', page: 1, limit: 1000 });
      if (allRes.success && allRes.queue) {
        const counts = { pending: 0, sending: 0, sent: 0, failed: 0 };
        allRes.queue.forEach((q) => {
          if (q.status === 'PENDING') counts.pending++;
          else if (q.status === 'SENDING') counts.sending++;
          else if (q.status === 'SENT') counts.sent++;
          else if (q.status === 'FAILED') counts.failed++;
        });
        setStats(counts);

        // Auto-pause if processing was running and pending list hits 0
        if (isProcessing && counts.pending === 0 && counts.sending === 0) {
          handleStopQueueProcessor('All messages dispatched successfully!');
        }
      }
    } else {
      toast({
        title: 'Error loading queue',
        description: res.error,
        variant: 'destructive',
      });
    }
    setLoading(false);
  };

  useEffect(() => {
    loadQueue();
  }, [filterStatus, page]);

  // Queue background loop controller
  const runProcessorLoop = async () => {
    if (!processingRef.current) return;

    addLog('Querying next pending message in queue...');
    const res = await processNextQueueItem(minDelay, maxDelay);

    if (res.success) {
      if (res.processed) {
        addLog(
          `Message sent to ${res.recipient} successfully! Result: [${res.status}]. Anti-ban interval delay: ${res.delayApplied}s.`
        );
        loadQueue(); // Refresh table and stats
      } else {
        addLog('No pending messages found in queue. Finished.');
        handleStopQueueProcessor('Broadcast queue is empty.');
        loadQueue();
        return;
      }
    } else {
      addLog(`Error processing next item: ${res.error || 'Network error'}`);
      loadQueue();
    }

    // Schedule next iteration if still processing
    if (processingRef.current) {
      timerRef.current = setTimeout(runProcessorLoop, 500);
    }
  };

  const handleStartQueueProcessor = () => {
    if (minDelay > maxDelay) {
      toast({
        title: 'Invalid delay config',
        description: 'Min delay cannot exceed max delay range.',
        variant: 'destructive',
      });
      return;
    }

    setIsProcessing(true);
    processingRef.current = true;
    addLog(`Safe Delay Engine started. Range: [${minDelay}s - ${maxDelay}s]`);
    runProcessorLoop();
  };

  const handleStopQueueProcessor = (message = 'Processing paused.') => {
    setIsProcessing(false);
    processingRef.current = false;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    addLog(message);
    toast({
      title: 'Queue Processor stopped',
      description: message,
      variant: 'default',
    });
  };

  const addLog = (text: string) => {
    const time = new Date().toLocaleTimeString();
    setLogMessages((prev) => [`[${time}] ${text}`, ...prev.slice(0, 49)]);
  };

  const handleClearQueue = async (status: string) => {
    const confirmationText =
      status === 'all'
        ? 'Are you sure you want to clear the entire queue?'
        : `Are you sure you want to clear all ${status} messages?`;

    if (!confirm(confirmationText)) return;

    const res = await clearQueue(status);
    if (res.success) {
      toast({
        title: 'Queue cleared',
        description: 'Selected queue records deleted successfully.',
        variant: 'success',
      });
      setPage(1);
      loadQueue();
    } else {
      toast({
        title: 'Failed to clear queue',
        description: res.error,
        variant: 'destructive',
      });
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'SENT':
        return <Badge variant="success">Sent</Badge>;
      case 'SENDING':
        return <Badge variant="info">Sending</Badge>;
      case 'FAILED':
        return <Badge variant="destructive">Failed</Badge>;
      default:
        return <Badge variant="warning">Pending</Badge>;
    }
  };

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      processingRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const totalProcessed = stats.sent + stats.failed;
  const totalQueueSize = stats.pending + stats.sending + totalProcessed;
  const progressPercent = totalQueueSize > 0 ? Math.round((totalProcessed / totalQueueSize) * 100) : 0;

  return (
    <div className="min-h-screen bg-background text-foreground font-sans p-6 md:p-10 space-y-8">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:justify-between sm:items-center border-b border-border/40 pb-5 gap-4">
        <div className="flex items-center gap-3">
          <Link href="/" className="text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground uppercase">
              Safe Delay Broadcast Engine
            </h1>
            <p className="text-xs text-muted-foreground mt-1">
              Monitor active message queues and execute anti-ban dispatchers
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Link href="/send-message">
            <Button size="sm" className="font-bold text-xs">
              Compose Message
            </Button>
          </Link>
          <Button
            variant="outline"
            size="sm"
            className="font-bold text-xs border-border/60"
            onClick={loadQueue}
            disabled={isProcessing}
          >
            <RefreshCw className="h-4 w-4 mr-1.5" />
            Refresh
          </Button>
        </div>
      </header>

      {/* Stats row & Controller */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Engine Controller Card */}
        <Card className="bg-card border-border/40 lg:col-span-1">
          <CardHeader className="pb-2 border-b border-border/10">
            <CardTitle className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
              Dispatcher Console
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 pt-4">
            {/* Safe Delay Configurations */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="minD" className="text-[10px] text-muted-foreground font-bold uppercase">
                  Min Delay (sec)
                </Label>
                <Input
                  id="minD"
                  type="number"
                  min={1}
                  value={minDelay}
                  onChange={(e) => setMinDelay(Math.max(1, parseInt(e.target.value) || 1))}
                  disabled={isProcessing}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="maxD" className="text-[10px] text-muted-foreground font-bold uppercase">
                  Max Delay (sec)
                </Label>
                <Input
                  id="maxD"
                  type="number"
                  min={1}
                  value={maxDelay}
                  onChange={(e) => setMaxDelay(Math.max(1, parseInt(e.target.value) || 1))}
                  disabled={isProcessing}
                />
              </div>
            </div>

            {/* Play/Pause Button */}
            <div className="pt-2">
              {isProcessing ? (
                <Button
                  onClick={() => handleStopQueueProcessor()}
                  className="w-full font-bold h-11 text-xs gap-2 bg-amber-500 hover:bg-amber-600 border-none text-black"
                >
                  <Pause className="h-4 w-4" />
                  Pause Dispatcher
                </Button>
              ) : (
                <Button
                  onClick={handleStartQueueProcessor}
                  disabled={stats.pending === 0}
                  className="w-full font-bold h-11 text-xs gap-2"
                >
                  <Play className="h-4 w-4" />
                  Start Dispatcher ({stats.pending} pending)
                </Button>
              )}
            </div>

            {/* Progress bar */}
            {totalQueueSize > 0 && (
              <div className="space-y-1.5 pt-2">
                <div className="flex justify-between text-[10px] font-bold text-muted-foreground uppercase">
                  <span>Progress</span>
                  <span>{progressPercent}%</span>
                </div>
                <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <div className="flex justify-between text-[9px] text-muted-foreground">
                  <span>Processed: {totalProcessed}</span>
                  <span>Total Queue Size: {totalQueueSize}</span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Real-time counters card */}
        <Card className="bg-card border-border/40 lg:col-span-2">
          <CardHeader className="pb-2 border-b border-border/10">
            <CardTitle className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
              Live Queue Counters
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-muted/30 border border-border/20 rounded-xl p-3 text-center">
                <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest block">
                  Pending
                </span>
                <span className="text-2xl font-extrabold text-amber-400 block mt-1">{stats.pending}</span>
              </div>
              <div className="bg-muted/30 border border-border/20 rounded-xl p-3 text-center">
                <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest block">
                  Sending
                </span>
                <span className="text-2xl font-extrabold text-blue-400 block mt-1">{stats.sending}</span>
              </div>
              <div className="bg-muted/30 border border-border/20 rounded-xl p-3 text-center">
                <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest block">
                  Sent
                </span>
                <span className="text-2xl font-extrabold text-emerald-400 block mt-1">{stats.sent}</span>
              </div>
              <div className="bg-muted/30 border border-border/20 rounded-xl p-3 text-center">
                <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest block">
                  Failed
                </span>
                <span className="text-2xl font-extrabold text-destructive block mt-1">{stats.failed}</span>
              </div>
            </div>

            {/* Clear options */}
            <div className="flex gap-2 justify-end pt-4 mt-2 border-t border-border/10">
              <Button
                variant="outline"
                size="sm"
                className="text-[10px] font-bold border-destructive/20 text-destructive hover:bg-destructive/10 h-8"
                onClick={() => handleClearQueue('FAILED')}
                disabled={stats.failed === 0}
              >
                Clear Failed
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="text-[10px] font-bold border-border/60 h-8"
                onClick={() => handleClearQueue('all')}
                disabled={totalQueueSize === 0}
              >
                Clear All Queue
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Grid: Queue Table & Logs Console */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Table List */}
        <div className="xl:col-span-2 space-y-4">
          <Card className="bg-card border-border/40 overflow-hidden">
            <CardHeader className="pb-2 border-b border-border/10 bg-muted/20 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
                  Antrean Queue List
                </CardTitle>
              </div>
              <select
                value={filterStatus}
                onChange={(e) => {
                  setFilterStatus(e.target.value);
                  setPage(1);
                }}
                className="h-8 px-2 rounded-md border border-border/40 bg-card text-[11px] text-foreground font-semibold focus:outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="PENDING">PENDING</option>
                <option value="SENDING">SENDING</option>
                <option value="SENT">SENT</option>
                <option value="FAILED">FAILED</option>
              </select>
            </CardHeader>
            <CardContent className="p-0">
              {loading ? (
                <div className="p-8 space-y-3 animate-pulse">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="h-10 bg-muted rounded-lg" />
                  ))}
                </div>
              ) : queue.length === 0 ? (
                <div className="py-16 text-center text-muted-foreground flex flex-col items-center">
                  <Clock className="h-10 w-10 opacity-30 mb-2" />
                  <p className="text-xs">Antrean kosong.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-40 font-bold text-[10px] uppercase">Recipient</TableHead>
                        <TableHead className="font-bold text-[10px] uppercase">Message Content</TableHead>
                        <TableHead className="w-24 font-bold text-[10px] uppercase">Status</TableHead>
                        <TableHead className="w-32 font-bold text-[10px] uppercase">Sent Time</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {queue.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell className="font-mono text-xs text-foreground truncate max-w-[150px]">
                            {item.recipientPhone.split('@')[0]}
                          </TableCell>
                          <TableCell className="text-xs">
                            <p className="text-foreground font-medium line-clamp-2 leading-relaxed">
                              {item.messageText}
                            </p>
                            {item.mediaUrl && (
                              <span className="inline-flex items-center text-[9px] font-bold text-primary bg-primary/10 border border-primary/20 px-1.5 py-0.5 rounded-full mt-1.5">
                                Media: {item.mediaType}
                              </span>
                            )}
                            {item.errorMessage && (
                              <p className="text-[10px] text-destructive mt-1 italic flex items-center gap-1">
                                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                {item.errorMessage}
                              </p>
                            )}
                          </TableCell>
                          <TableCell>{getStatusBadge(item.status)}</TableCell>
                          <TableCell className="font-mono text-[11px] text-muted-foreground">
                            {item.sentAt ? new Date(item.sentAt).toLocaleTimeString() : '-'}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Table Pagination */}
          {totalPages > 1 && (
            <div className="flex justify-between items-center bg-card border border-border/40 p-4 rounded-xl text-xs">
              <span className="text-muted-foreground">
                Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({totalCount} rows)
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs font-bold border-border/60"
                  disabled={page === 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs font-bold border-border/60"
                  disabled={page === totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Real-time Logs Console */}
        <Card className="bg-card border-border/40 xl:col-span-1 h-[450px] flex flex-col overflow-hidden">
          <CardHeader className="pb-2 border-b border-border/10 bg-muted/20">
            <CardTitle className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
              Live Engine Logs
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 overflow-y-auto bg-black text-[10px] font-mono text-emerald-400 p-4 space-y-1.5 h-full">
            {logMessages.length === 0 ? (
              <span className="text-muted-foreground/60 italic">Console idle. Awaiting dispatcher...</span>
            ) : (
              logMessages.map((msg, index) => (
                <div key={index} className="flex gap-1">
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-emerald-600 mt-0.5" />
                  <span className="leading-relaxed">{msg}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
