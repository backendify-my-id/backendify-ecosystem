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
  Video,
  Music,
  Smile,
  BarChart3,
  Plus,
  Trash,
  Link2,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getDevices } from '@/actions/devices';
import { getTags } from '@/actions/contacts';
import { addMessagesToQueue } from '@/actions/broadcast';
import { fetchLinkMetadata } from '@/actions/link';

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
  const [mediaType, setMediaType] = useState<'none' | 'image' | 'video' | 'audio' | 'document' | 'sticker' | 'poll' | 'link'>('none');
  const [mediaUrl, setMediaUrl] = useState('');

  // Scheduling State
  const [isScheduled, setIsScheduled] = useState(false);
  const [scheduledTime, setScheduledTime] = useState('');

  // Link Preview State
  const [linkPreview, setLinkPreview] = useState<{
    title: string;
    description: string;
    image: string;
    siteName: string;
    url: string;
  } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Debounced Link Metadata Fetching
  useEffect(() => {
    if (mediaType !== 'link' || !mediaUrl.trim()) {
      setLinkPreview(null);
      return;
    }

    // Basic URL validation
    if (!/^(https?:\/\/)?([\da-z.-]+)\.([a-z.]{2,6})([/\w .-]*)*\/?$/i.test(mediaUrl.trim())) {
      setLinkPreview(null);
      return;
    }

    setPreviewLoading(true);
    const handler = setTimeout(async () => {
      const res = await fetchLinkMetadata(mediaUrl);
      if (res.success && res.metadata) {
        setLinkPreview(res.metadata);
      } else {
        setLinkPreview(null);
      }
      setPreviewLoading(false);
    }, 600); // 600ms debounce

    return () => clearTimeout(handler);
  }, [mediaUrl, mediaType]);

  // Poll Creator State
  const [pollOptions, setPollOptions] = useState<string[]>(['Yes', 'No']);
  const [pollMaxAnswers, setPollMaxAnswers] = useState<number>(1);

  const handleAddPollOption = () => {
    if (pollOptions.length < 12) {
      setPollOptions([...pollOptions, '']);
    }
  };

  const handleRemovePollOption = (index: number) => {
    if (pollOptions.length > 2) {
      const updated = [...pollOptions];
      updated.splice(index, 1);
      setPollOptions(updated);
    }
  };

  const handlePollOptionChange = (index: number, val: string) => {
    const updated = [...pollOptions];
    updated[index] = val;
    setPollOptions(updated);
  };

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

    if (mediaType === 'poll' && !messageText.trim()) {
      toast({
        title: 'Empty question',
        description: 'Please type a question for your poll.',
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

    // Serialize media URL or poll data
    let finalMediaUrl = undefined;
    if (mediaType === 'poll') {
      const activeOptions = pollOptions.filter(o => o.trim() !== '');
      if (activeOptions.length < 2) {
        toast({
          title: 'Validation failed',
          description: 'A poll must have at least 2 choices.',
          variant: 'destructive',
        });
        return;
      }
      finalMediaUrl = JSON.stringify({
        options: activeOptions,
        maxAnswer: pollMaxAnswers,
      });
    } else if (mediaType !== 'none') {
      finalMediaUrl = mediaUrl.trim();
    }

    // Validate scheduling time
    let finalScheduledAt: Date | undefined = undefined;
    if (isScheduled) {
      if (!scheduledTime) {
        toast({
          title: 'Scheduling missing',
          description: 'Please pick a future date and time for the broadcast.',
          variant: 'destructive',
        });
        return;
      }
      finalScheduledAt = new Date(scheduledTime);
      if (isNaN(finalScheduledAt.getTime())) {
        toast({
          title: 'Invalid date/time',
          description: 'The selected date/time is invalid.',
          variant: 'destructive',
        });
        return;
      }
      if (finalScheduledAt <= new Date()) {
        toast({
          title: 'Invalid schedule time',
          description: 'Broadcast schedule time must be in the future.',
          variant: 'destructive',
        });
        return;
      }
    }

    setSubmitting(true);
    const res = await addMessagesToQueue({
      deviceId: selectedDeviceId,
      recipientMode,
      recipientValue,
      messageText,
      mediaUrl: finalMediaUrl,
      mediaType: mediaType !== 'none' ? mediaType : undefined,
      scheduledAt: finalScheduledAt,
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
                  <Label htmlFor="body" className="text-xs font-semibold">
                    {mediaType === 'poll' ? 'Poll Question' : 'Message Text Content'}
                  </Label>
                  <textarea
                    id="body"
                    rows={mediaType === 'poll' ? 3 : 6}
                    placeholder={
                      mediaType === 'poll'
                        ? 'Type your poll question here (e.g. Do you want to join our weekly meeting?)'
                        : 'Type your message body. You can use dynamic variables like {{nama}} for recipient name or {{phone}} for target phone number...'
                    }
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
                  <Label className="text-xs font-semibold block">Message Format / Attachment</Label>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    {(['none', 'image', 'video', 'audio', 'document', 'sticker', 'poll', 'link'] as const).map((type) => {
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
                          {type === 'video' && <Video className="h-3.5 w-3.5" />}
                          {type === 'audio' && <Music className="h-3.5 w-3.5" />}
                          {type === 'document' && <FileText className="h-3.5 w-3.5" />}
                          {type === 'sticker' && <Smile className="h-3.5 w-3.5" />}
                          {type === 'poll' && <BarChart3 className="h-3.5 w-3.5" />}
                          {type === 'link' && <Link2 className="h-3.5 w-3.5" />}
                          <span className="capitalize">
                            {type === 'none' ? 'Text Only' : type === 'document' ? 'Document' : type === 'link' ? 'Website Link' : type}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {mediaType !== 'none' && mediaType !== 'poll' && (
                    <div className="space-y-1.5 pt-1.5">
                      <Label htmlFor="mediaUrl" className="text-[10px] text-muted-foreground font-bold uppercase">
                        {mediaType === 'link' ? 'Website Link URL' : `${mediaType} URL`}
                      </Label>
                      <Input
                        id="mediaUrl"
                        type="url"
                        placeholder={
                          mediaType === 'image'
                            ? 'https://your-server.com/assets/banner.png'
                            : mediaType === 'video'
                            ? 'https://your-server.com/assets/video.mp4'
                            : mediaType === 'audio'
                            ? 'https://your-server.com/assets/audio.mp3'
                            : mediaType === 'sticker'
                            ? 'https://your-server.com/assets/sticker.webp'
                            : mediaType === 'link'
                            ? 'https://google.com'
                            : 'https://your-server.com/assets/document.pdf'
                        }
                        value={mediaUrl}
                        onChange={(e) => setMediaUrl(e.target.value)}
                        required
                      />
                      <p className="text-[9px] text-muted-foreground leading-normal">
                        {mediaType === 'image' && '* Input a public, direct download URL for the image (JPG/PNG, max 16MB).'}
                        {mediaType === 'video' && '* Input a public, direct download URL for the video (MP4, max 16MB).'}
                        {mediaType === 'audio' && '* Input a public, direct download URL for the audio (MP3/OGG, max 16MB).'}
                        {mediaType === 'sticker' && '* Input a public, direct download URL for the sticker (WEBP, max 1MB).'}
                        {mediaType === 'document' && '* Input a public, direct download URL for the document (PDF, Excel, Word, ZIP, max 100MB).'}
                        {mediaType === 'link' && '* Input a website URL (including http:// or https://). A preview metadata card (OpenGraph) will be scraped automatically by Go-WhatsApp.'}
                      </p>
                    </div>
                  )}

                  {mediaType === 'link' && linkPreview && (
                    <div className="border border-border/40 rounded-xl overflow-hidden bg-muted/20 flex flex-col sm:flex-row mt-2.5">
                      {linkPreview.image && (
                        <div className="w-full sm:w-1/3 relative min-h-[100px] bg-muted flex items-center justify-center overflow-hidden border-b sm:border-b-0 sm:border-r border-border/40">
                          <img
                            src={linkPreview.image}
                            alt={linkPreview.title}
                            className="object-cover w-full h-full"
                          />
                        </div>
                      )}
                      <div className="p-3.5 flex flex-col justify-center flex-1 space-y-1">
                        <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">
                          {linkPreview.siteName || 'Preview'}
                        </span>
                        <h4 className="text-xs font-bold text-foreground line-clamp-1 leading-snug">
                          {linkPreview.title}
                        </h4>
                        <p className="text-[10px] text-muted-foreground line-clamp-2 leading-relaxed">
                          {linkPreview.description}
                        </p>
                        <span className="text-[9px] font-medium text-primary truncate block pt-0.5">
                          {linkPreview.url}
                        </span>
                      </div>
                    </div>
                  )}

                  {mediaType === 'link' && previewLoading && (
                    <div className="flex items-center gap-2 border border-border/40 border-dashed rounded-xl p-4 bg-muted/10 mt-2.5 animate-pulse">
                      <div className="h-4 w-4 rounded-full border-2 border-primary border-t-transparent animate-spin shrink-0" />
                      <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                        Generating Real-time Link Preview...
                      </span>
                    </div>
                  )}

                  {mediaType === 'poll' && (
                    <div className="space-y-3 pt-3 border-t border-border/20">
                      <div className="flex justify-between items-center">
                        <Label className="text-[10px] text-muted-foreground font-bold uppercase">Poll Choices</Label>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleAddPollOption}
                          disabled={pollOptions.length >= 10}
                          className="h-7 text-[10px] font-bold px-2.5 gap-1"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add Option
                        </Button>
                      </div>

                      <div className="space-y-2">
                        {pollOptions.map((option, idx) => (
                          <div key={idx} className="flex gap-2 items-center">
                            <span className="text-xs font-semibold text-muted-foreground w-4">{idx + 1}.</span>
                            <Input
                              type="text"
                              placeholder={`Choice ${idx + 1}...`}
                              value={option}
                              onChange={(e) => handlePollOptionChange(idx, e.target.value)}
                              className="h-9 text-xs"
                              required={idx < 2}
                            />
                            {pollOptions.length > 2 && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => handleRemovePollOption(idx)}
                                className="h-9 w-9 p-0 shrink-0 border-destructive/20 text-destructive hover:bg-destructive/10"
                              >
                                <Trash className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        ))}
                      </div>

                      <div className="space-y-1.5 pt-1.5">
                        <Label htmlFor="maxAnswer" className="text-[10px] text-muted-foreground font-bold uppercase">
                          Allowed Choices Per User
                        </Label>
                        <select
                          id="maxAnswer"
                          value={pollMaxAnswers}
                          onChange={(e) => setPollMaxAnswers(Number(e.target.value))}
                          className="w-full h-9 px-3 rounded-lg border border-border/40 bg-card text-xs text-foreground font-semibold focus:outline-none focus:ring-1 focus:ring-primary"
                        >
                          <option value={1}>Single Choice (Radio Button)</option>
                          <option value={0}>Multiple Choices (Checkbox)</option>
                          <option value={2}>Maximum 2 Choices</option>
                          <option value={3}>Maximum 3 Choices</option>
                        </select>
                      </div>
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

                {/* Scheduling Config */}
                <div className="space-y-3 pt-3 border-t border-border/40">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="isScheduled" className="text-xs font-semibold cursor-pointer">
                      Schedule Message
                    </Label>
                    <input
                      id="isScheduled"
                      type="checkbox"
                      checked={isScheduled}
                      onChange={(e) => setIsScheduled(e.target.checked)}
                      className="h-4 w-4 rounded border-border/40 text-primary focus:ring-primary cursor-pointer"
                    />
                  </div>

                  {isScheduled && (
                    <div className="space-y-1.5 pt-1.5 animate-in fade-in duration-200">
                      <Label htmlFor="scheduledTime" className="text-[10px] text-muted-foreground font-bold uppercase">
                        Scheduled Send Time
                      </Label>
                      <Input
                        id="scheduledTime"
                        type="datetime-local"
                        value={scheduledTime}
                        onChange={(e) => setScheduledTime(e.target.value)}
                        required
                        className="h-10 text-xs"
                      />
                      <p className="text-[9px] text-muted-foreground leading-normal">
                        * The message will remain pending until the scheduled date-time is reached.
                      </p>
                    </div>
                  )}
                </div>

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
