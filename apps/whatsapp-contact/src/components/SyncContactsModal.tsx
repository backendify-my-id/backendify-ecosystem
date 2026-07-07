'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Button,
  Input,
  Badge,
  useToast,
} from '@monorepo/ui';
import { Search, RefreshCw, Download, Database, Users, MessageSquare, CheckCircle2, ChevronDown } from 'lucide-react';
import { fetchWhatsAppContacts, syncContactsFromWhatsApp, WaContact } from '@/actions/contacts';

interface SyncContactsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  devices: { id: string; state: string }[];
  onSyncComplete: () => void;
}

export function SyncContactsModal({ open, onOpenChange, devices, onSyncComplete }: SyncContactsModalProps) {
  const [step, setStep] = useState<'select' | 'preview' | 'done'>('select');
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [fetching, setFetching] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [previewContacts, setPreviewContacts] = useState<WaContact[]>([]);
  const [selectedJids, setSelectedJids] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'contact' | 'group'>('all');
  const [result, setResult] = useState<{ contacts: number; groups: number } | null>(null);

  const { toast } = useToast();

  useEffect(() => {
    if (open) {
      setStep('select');
      setPreviewContacts([]);
      setSelectedJids(new Set());
      setSearchQuery('');
      setTypeFilter('all');
      setResult(null);
      if (devices.length > 0) setSelectedDeviceId(devices[0].id);
    }
  }, [open, devices]);

  const filteredContacts = useMemo(() => {
    return previewContacts.filter((c) => {
      const matchSearch =
        !searchQuery ||
        c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.jid.includes(searchQuery);
      const matchType = typeFilter === 'all' || c.type === typeFilter;
      return matchSearch && matchType;
    });
  }, [previewContacts, searchQuery, typeFilter]);

  const handleFetch = async () => {
    if (!selectedDeviceId) {
      toast({ title: 'Select device', description: 'Select a device first', variant: 'destructive' });
      return;
    }
    setFetching(true);
    const res = await fetchWhatsAppContacts(selectedDeviceId);
    setFetching(false);

    if (!res.success || !res.contacts) {
      toast({
        title: 'Fetch failed',
        description: res.error || 'Unable to retrieve contacts from WhatsApp backend',
        variant: 'destructive',
      });
      return;
    }

    setPreviewContacts(res.contacts);
    // Select all by default
    setSelectedJids(new Set(res.contacts.map((c) => c.jid)));
    setStep('preview');
  };

  const toggleSelectAll = () => {
    if (selectedJids.size === filteredContacts.length) {
      // Deselect filtered items
      const next = new Set(selectedJids);
      filteredContacts.forEach((c) => next.delete(c.jid));
      setSelectedJids(next);
    } else {
      const next = new Set(selectedJids);
      filteredContacts.forEach((c) => next.add(c.jid));
      setSelectedJids(next);
    }
  };

  const toggleOne = (jid: string) => {
    const next = new Set(selectedJids);
    if (next.has(jid)) next.delete(jid);
    else next.add(jid);
    setSelectedJids(next);
  };

  const handleImport = async () => {
    if (selectedJids.size === 0) {
      toast({ title: 'Import validation', description: 'No contacts selected', variant: 'destructive' });
      return;
    }

    setSyncing(true);
    const res = await syncContactsFromWhatsApp(selectedDeviceId);
    setSyncing(false);

    if (res.success) {
      setResult({ contacts: res.syncedContacts ?? 0, groups: res.syncedGroups ?? 0 });
      setStep('done');
      onSyncComplete();
    } else {
      toast({
        title: 'Import failed',
        description: res.error || 'Sync failed',
        variant: 'destructive',
      });
    }
  };

  const handleExportCSV = () => {
    const toExport = previewContacts.filter((c) => selectedJids.has(c.jid));
    if (toExport.length === 0) {
      toast({ title: 'Export validation', description: 'No contacts selected to export', variant: 'destructive' });
      return;
    }

    const header = 'Phone Number,Name\n';
    const rows = toExport
      .map((c) => {
        const phoneOnly = c.jid.split('@')[0];
        // If the name is blank, export it as empty string
        const safeName = c.name ? c.name.replace(/"/g, '""') : '';
        return `${phoneOnly},"${safeName}"`;
      })
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `whatsapp-contacts-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    toast({ title: 'Export complete', description: `Exported ${toExport.length} rows to CSV`, variant: 'success' });
  };

  const totalContacts = previewContacts.filter((c) => c.type === 'contact').length;
  const totalGroups = previewContacts.filter((c) => c.type === 'group').length;
  const allFilteredSelected = filteredContacts.length > 0 && filteredContacts.every((c) => selectedJids.has(c.jid));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Sync from WhatsApp</DialogTitle>
          <DialogDescription>
            {step === 'select' && 'Select your active WhatsApp session to fetch the contact and group list.'}
            {step === 'preview' && `Fetched ${previewContacts.length} entries. Review, select, then import or export.`}
            {step === 'done' && 'Synchronization complete! Data has been saved to the database.'}
          </DialogDescription>
        </DialogHeader>

        {/* STEP 1: Select Device */}
        {step === 'select' && (
          <div className="space-y-4 pt-2">
            {devices.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-6">
                No active WhatsApp devices found. Connect one in the Device Registry first.
              </p>
            ) : (
              <>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">
                    Active Session Device
                  </label>
                  <select
                    value={selectedDeviceId}
                    onChange={(e) => setSelectedDeviceId(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-border/40 bg-card text-xs text-foreground font-semibold focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                    {devices.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.id} (Connected)
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex justify-end pt-2">
                  <Button
                    onClick={handleFetch}
                    disabled={fetching || !selectedDeviceId}
                    className="font-bold gap-2"
                  >
                    <RefreshCw className={`h-4 w-4 ${fetching ? 'animate-spin' : ''}`} />
                    {fetching ? 'Fetching...' : 'Fetch Contacts & Groups'}
                  </Button>
                </div>
              </>
            )}
          </div>
        )}

        {/* STEP 2: Preview & Select */}
        {step === 'preview' && (
          <div className="flex flex-col gap-3 flex-1 min-h-0">
            {/* Stats row */}
            <div className="flex gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 bg-primary/10 border border-primary/20 text-primary text-[10px] font-bold px-2.5 py-1 rounded-full">
                <Users className="h-3 w-3" />
                {totalContacts} Contacts
              </span>
              <span className="inline-flex items-center gap-1 bg-fuchsia-500/10 border border-fuchsia-500/20 text-fuchsia-400 text-[10px] font-bold px-2.5 py-1 rounded-full">
                <MessageSquare className="h-3 w-3" />
                {totalGroups} Groups
              </span>
              <span className="inline-flex items-center gap-1 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] font-bold px-2.5 py-1 rounded-full">
                <CheckCircle2 className="h-3 w-3" />
                {selectedJids.size} Selected
              </span>
            </div>

            {/* Filters row */}
            <div className="flex gap-2 items-center">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground/60" />
                <Input
                  placeholder="Search name or JID..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-8 h-9 text-xs"
                />
              </div>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as any)}
                className="h-9 px-2 rounded-lg border border-border/40 bg-card text-xs text-foreground font-semibold focus:outline-none"
              >
                <option value="all">All Types</option>
                <option value="contact">Contacts Only</option>
                <option value="group">Groups Only</option>
              </select>
              <Button
                variant="outline"
                size="sm"
                className="h-9 text-xs font-bold border-border/60 gap-1"
                onClick={toggleSelectAll}
              >
                {allFilteredSelected ? 'Deselect All' : 'Select All'}
              </Button>
            </div>

            {/* Preview Table */}
            <div className="flex-1 overflow-y-auto border border-border/30 rounded-xl min-h-0 max-h-[350px]">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-muted/80 border-b border-border/30 z-10">
                  <tr>
                    <th className="w-10 p-2 text-left">
                      <input
                        type="checkbox"
                        checked={allFilteredSelected}
                        onChange={toggleSelectAll}
                        className="h-3.5 w-3.5 cursor-pointer accent-primary"
                      />
                    </th>
                    <th className="p-2 text-left font-bold text-muted-foreground uppercase tracking-wider">Name</th>
                    <th className="p-2 text-left font-bold text-muted-foreground uppercase tracking-wider">JID</th>
                    <th className="p-2 text-left font-bold text-muted-foreground uppercase tracking-wider">Type</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredContacts.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="text-center py-10 text-muted-foreground">
                        No entries match the filter.
                      </td>
                    </tr>
                  ) : (
                    filteredContacts.map((c) => {
                      const isSelected = selectedJids.has(c.jid);
                      return (
                        <tr
                          key={c.jid}
                          onClick={() => toggleOne(c.jid)}
                          className={`border-b border-border/10 cursor-pointer transition-colors ${
                            isSelected ? 'bg-primary/5' : 'hover:bg-muted/20'
                          }`}
                        >
                          <td className="p-2 w-10">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleOne(c.jid)}
                              onClick={(e) => e.stopPropagation()}
                              className="h-3.5 w-3.5 cursor-pointer accent-primary"
                            />
                          </td>
                          <td className="p-2 font-medium max-w-[180px] truncate">
                            {c.name ? (
                              <span className="text-foreground">{c.name}</span>
                            ) : (
                              <span className="text-muted-foreground/50 italic font-normal text-[11px]">
                                {c.jid.split('@')[0]}
                              </span>
                            )}
                          </td>
                          <td className="p-2 font-mono text-muted-foreground text-[10px] max-w-[200px] truncate">{c.jid}</td>
                          <td className="p-2">
                            {c.type === 'contact' ? (
                              <Badge variant="outline" className="text-[9px] border-primary/20 bg-primary/5 text-primary font-bold">
                                Contact
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-[9px] border-fuchsia-500/20 bg-fuchsia-500/5 text-fuchsia-400 font-bold">
                                Group
                              </Badge>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Action buttons */}
            <div className="flex justify-between items-center pt-1 border-t border-border/20">
              <Button
                variant="outline"
                size="sm"
                className="font-bold text-xs gap-2 border-border/60"
                onClick={handleExportCSV}
              >
                <Download className="h-3.5 w-3.5" />
                Export {selectedJids.size} as CSV
              </Button>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="font-bold text-xs border-border/60"
                  onClick={() => setStep('select')}
                  disabled={syncing}
                >
                  Back
                </Button>
                <Button
                  size="sm"
                  className="font-bold text-xs gap-2"
                  onClick={handleImport}
                  disabled={syncing || selectedJids.size === 0}
                >
                  <Database className={`h-3.5 w-3.5 ${syncing ? 'animate-pulse' : ''}`} />
                  {syncing ? 'Importing...' : `Import ${selectedJids.size} to Database`}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: Done */}
        {step === 'done' && result && (
          <div className="py-8 flex flex-col items-center gap-4 text-center">
            <div className="h-16 w-16 bg-emerald-500/10 border border-emerald-500/20 rounded-full flex items-center justify-center">
              <CheckCircle2 className="h-8 w-8 text-emerald-400" />
            </div>
            <div>
              <h3 className="font-bold text-foreground">Import Successful!</h3>
              <p className="text-xs text-muted-foreground mt-1">
                Saved <strong>{result.contacts}</strong> contacts and <strong>{result.groups}</strong> groups to the database.
              </p>
            </div>
            <Button onClick={() => onOpenChange(false)} className="font-bold">
              Close
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
