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
  useToast,
} from '@monorepo/ui';
import {
  Send,
  Smartphone,
  Users,
  Image as ImageIcon,
  FileText,
  AlertTriangle,
  Info,
  ArrowLeft,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getDevices } from '@/actions/devices';
import { getTags } from '@/actions/contacts';
import { addMessagesToQueue } from '@/actions/broadcast';

interface Device {
  id: string;
  state: string;
}

interface Tag {
  id: string;
  name: string;
}

export default function SendMessagePage() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [loading, setLoading] = useState(true);

  // Form State
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [recipientMode, setRecipientMode] = useState<'single' | 'tag' | 'group'>('single');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [selectedTagId, setSelectedTagId] = useState('');
  const [groupJid, setGroupJid] = useState('');
  const [messageText, setMessageText] = useState('');

  // Media Attachment State
  const [mediaType, setMediaType] = useState<'none' | 'image' | 'file'>('none');
  const [mediaUrl, setMediaUrl] = useState('');

  const [submitting, setSubmitting] = useState(false);

  const { toast } = useToast();
  const router = useRouter();

  const loadInitialData = async () => {
    setLoading(true);
    const [resDevices, resTags] = await Promise.all([getDevices(), getTags()]);

    if (resDevices.success && resDevices.data) {
      // Filter only connected devices for selection
      const connected = resDevices.data.filter((d: any) => d.state === 'logged_in');
      setDevices(connected);
      if (connected.length > 0) {
        setSelectedDeviceId(connected[0].id);
      }
    }

    if (resTags.success && resTags.tags) {
      setTags(resTags.tags);
      if (resTags.tags.length > 0) {
        setSelectedTagId(resTags.tags[0].id);
      }
    }

    setLoading(false);
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedDeviceId) {
      toast({
        title: 'Validation failed',
        description: 'You must select a connected sender device session.',
        variant: 'destructive',
      });
      return;
    }

    if (!messageText.trim() && mediaType === 'none') {
      toast({
        title: 'Empty message',
        description: 'Please type a text body or attach a media link.',
        variant: 'destructive',
      });
      return;
    }

    // Determine recipient value
    let recipientValue = '';
    if (recipientMode === 'single') {
      if (!recipientPhone.trim()) {
        toast({
          title: 'Recipient missing',
          description: 'Please type a valid target phone number.',
          variant: 'destructive',
        });
        return;
      }
      recipientValue = recipientPhone.trim();
    } else if (recipientMode === 'tag') {
      if (!selectedTagId) {
        toast({
          title: 'Label segment missing',
          description: 'Create tags first and select one to broadcast.',
          variant: 'destructive',
        });
        return;
      }
      recipientValue = selectedTagId;
    } else if (recipientMode === 'group') {
      if (!groupJid.trim()) {
        toast({
          title: 'Group JID missing',
          description: 'Type a valid target WhatsApp group JID (e.g. 12345678@g.us).',
          variant: 'destructive',
        });
        return;
      }
      recipientValue = groupJid.trim();
    }

    setSubmitting(true);
    const res = await addMessagesToQueue({
      deviceId: selectedDeviceId,
      recipientMode,
      recipientValue,
      messageText,
      mediaUrl: mediaType !== 'none' ? mediaUrl.trim() : undefined,
      mediaType: mediaType !== 'none' ? mediaType : undefined,
    });

    if (res.success) {
      toast({
        title: 'Broadcast Scheduled',
        description: `Successfully added ${res.count} messages to the queue.`,
        variant: 'success',
      });
      // Redirect to broadcast monitor
      router.push('/broadcast');
    } else {
      toast({
        title: 'Scheduling failed',
        description: res.error || 'Failed to populate broadcast queue',
        variant: 'destructive',
      });
    }
    setSubmitting(false);
  };

  return (
    <div className="min-h-screen bg-background text-foreground font-sans p-6 md:p-10 space-y-8">
      {/* Header */}
      <header className="flex justify-between items-center border-b border-border/40 pb-5">
        <div className="flex items-center gap-3">
          <Link href="/" className="text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground uppercase">
              Rich Media Message Composer
            </h1>
            <p className="text-xs text-muted-foreground mt-1">
              Draft messages, attach media URLs, and segment recipients
            </p>
          </div>
        </div>
      </header>

      {loading ? (
        <Card className="bg-card border-border/40 h-96 animate-pulse" />
      ) : devices.length === 0 ? (
        <Card className="border-dashed border-border/60 py-16 flex flex-col items-center justify-center text-center max-w-lg mx-auto">
          <Smartphone className="h-12 w-12 text-muted-foreground mb-4 opacity-50" />
          <h2 className="text-base font-bold text-foreground">No Active Sender Devices</h2>
          <p className="text-xs text-muted-foreground mt-1 px-6 max-w-sm">
            You must connect at least one WhatsApp device in the device registry to send messages.
          </p>
          <Link href="/devices" className="mt-5">
            <Button size="sm" className="font-bold text-xs">
              Go to Device Registry
            </Button>
          </Link>
        </Card>
      ) : (
        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
          {/* Main Composer Form */}
          <div className="lg:col-span-2 space-y-6">
            <Card className="bg-card border-border/40">
              <CardHeader className="pb-3 border-b border-border/10">
                <CardTitle className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
                  Message Details
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 pt-4">
                {/* Text Body */}
                <div className="space-y-1.5">
                  <Label htmlFor="body" className="text-xs font-semibold">Message Text Content</Label>
                  <textarea
                    id="body"
                    rows={6}
                    placeholder="Type your message body. You can use dynamic variables like {{nama}} for recipient name or {{phone}} for target phone number..."
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    className="w-full rounded-lg border border-border/40 bg-card p-3 text-xs text-foreground font-medium focus:outline-none focus:ring-1 focus:ring-primary placeholder:text-muted-foreground/60"
                  />
                  <div className="flex gap-2 text-[10px] text-muted-foreground bg-muted/40 p-2.5 rounded-lg border border-border/20">
                    <Info className="h-4 w-4 text-primary shrink-0" />
                    <span>
                      Variables <strong>{"{{nama}}"}</strong> and <strong>{"{{phone}}"}</strong> will render dynamically for each target contact.
                    </span>
                  </div>
                </div>

                {/* Media Attachment section */}
                <div className="space-y-3 pt-2">
                  <Label className="text-xs font-semibold block">Attach Media (Optional)</Label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['none', 'image', 'file'] as const).map((type) => {
                      const isActive = mediaType === type;
                      return (
                        <button
                          key={type}
                          type="button"
                          onClick={() => setMediaType(type)}
                          className={`flex items-center justify-center gap-1.5 py-2.5 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                            isActive
                              ? 'bg-primary/20 border-primary text-primary'
                              : 'bg-card border-border/60 text-muted-foreground hover:border-border'
                          }`}
                        >
                          {type === 'image' && <ImageIcon className="h-3.5 w-3.5" />}
                          {type === 'file' && <FileText className="h-3.5 w-3.5" />}
                          <span className="capitalize">{type === 'none' ? 'No Media' : type}</span>
                        </button>
                      );
                    })}
                  </div>

                  {mediaType !== 'none' && (
                    <div className="space-y-1.5 pt-1.5">
                      <Label htmlFor="mediaUrl" className="text-[10px] text-muted-foreground font-bold uppercase">
                        Media URL
                      </Label>
                      <Input
                        id="mediaUrl"
                        type="url"
                        placeholder="https://your-server.com/assets/banner.png"
                        value={mediaUrl}
                        onChange={(e) => setMediaUrl(e.target.value)}
                        required
                      />
                      <p className="text-[9px] text-muted-foreground leading-normal">
                        * Input a public, direct download URL. File sizes should comply with WhatsApp limitations (Image &lt; 16MB, Document &lt; 100MB).
                      </p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Sidebar Settings Panel */}
          <div className="space-y-6">
            {/* Sender & Recipient Config */}
            <Card className="bg-card border-border/40">
              <CardHeader className="pb-3 border-b border-border/10">
                <CardTitle className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
                  Queue Configurations
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 pt-4">
                {/* Sender Device */}
                <div className="space-y-1.5">
                  <Label htmlFor="device" className="text-xs font-semibold">Active Sender Device</Label>
                  <select
                    id="device"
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

                {/* Recipient Mode */}
                <div className="space-y-1.5 pt-2">
                  <Label className="text-xs font-semibold block">Recipient Segment</Label>
                  <div className="grid grid-cols-3 gap-1 border border-border/40 p-0.5 rounded-lg bg-card/60">
                    {(['single', 'tag', 'group'] as const).map((mode) => {
                      const isActive = recipientMode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setRecipientMode(mode)}
                          className={`py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer ${
                            isActive
                              ? 'bg-primary text-primary-foreground shadow-sm'
                              : 'bg-transparent text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          {mode}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Recipient Values Inputs */}
                {recipientMode === 'single' && (
                  <div className="space-y-1.5">
                    <Label htmlFor="phoneVal" className="text-xs font-semibold">Target Phone Number</Label>
                    <Input
                      id="phoneVal"
                      placeholder="e.g. 08123456789 or +62..."
                      value={recipientPhone}
                      onChange={(e) => setRecipientPhone(e.target.value)}
                      required
                    />
                  </div>
                )}

                {recipientMode === 'tag' && (
                  <div className="space-y-1.5">
                    <Label htmlFor="tagVal" className="text-xs font-semibold">Contact Label Segment</Label>
                    {tags.length === 0 ? (
                      <p className="text-[10px] text-destructive italic">
                        No contact tags defined. Create tags in the contact registry first.
                      </p>
                    ) : (
                      <select
                        id="tagVal"
                        value={selectedTagId}
                        onChange={(e) => setSelectedTagId(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-border/40 bg-card text-xs text-foreground font-semibold focus:outline-none focus:ring-1 focus:ring-primary"
                      >
                        {tags.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}

                {recipientMode === 'group' && (
                  <div className="space-y-1.5">
                    <Label htmlFor="groupVal" className="text-xs font-semibold">Group JID Address</Label>
                    <Input
                      id="groupVal"
                      placeholder="e.g. 120363123456789@g.us"
                      value={groupJid}
                      onChange={(e) => setGroupJid(e.target.value)}
                      required
                    />
                  </div>
                )}

                <div className="border-t border-border/40 pt-4">
                  <Button
                    type="submit"
                    disabled={submitting || (recipientMode === 'tag' && tags.length === 0)}
                    className="w-full font-bold h-10 gap-2 text-xs"
                  >
                    <Send className="h-4 w-4" />
                    {submitting ? 'Scheduling...' : 'Queue Broadcast'}
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Anti Ban Disclaimer */}
            <Card className="bg-card border-border/40 border-amber-500/20 bg-amber-500/[0.02]">
              <CardContent className="p-4 flex gap-3 text-xs">
                <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />
                <div className="space-y-1">
                  <span className="font-bold text-amber-400 block uppercase tracking-wider text-[10px]">
                    Anti-Ban Warning
                  </span>
                  <p className="text-[10px] text-muted-foreground leading-normal">
                    Broadcasting to multiple numbers generates high messaging frequency. Safe delays will apply during queue processing on the next page.
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </form>
      )}
    </div>
  );
}
