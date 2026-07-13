'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, Button, Input, Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@monorepo/ui';
import { HardDrive, UploadCloud, FileText, CheckCircle2, AlertCircle, Copy, Check, ShieldAlert } from 'lucide-react';
import { PORTAL_URL } from '@/lib/api';

interface UploadedMedia {
  name: string;
  size: string;
  url: string;
  uploadedAt: string;
}

export default function MediaPage() {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [objectName, setObjectName] = useState('');
  const [mediaList, setMediaList] = useState<UploadedMedia[]>([]);

  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [copiedUrl, setCopiedUrl] = useState('');

  // Confirmation Modal States
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmTitle, setConfirmTitle] = useState('');
  const [confirmDesc, setConfirmDesc] = useState('');
  const [confirmAction, setConfirmAction] = useState<(() => void) | null>(null);

  const askConfirmation = (title: string, desc: string, action: () => void) => {
    setConfirmTitle(title);
    setConfirmDesc(desc);
    setConfirmAction(() => action);
    setConfirmOpen(true);
  };

  useEffect(() => {
    const savedToken = localStorage.getItem('token');
    if (savedToken) {
      setToken(savedToken);
      // Load media list from localStorage
      const cached = localStorage.getItem('uploaded_media_list');
      if (cached) {
        try {
          setMediaList(JSON.parse(cached));
        } catch {
          setMediaList([]);
        }
      }
    } else {
      router.push('/login');
    }
  }, [router]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const selected = e.target.files[0];
      setFile(selected);
      // Pre-fill object name with clean filename (replace spaces/chars)
      const cleanName = selected.name.toLowerCase().replace(/[^a-z0-9.-]/g, '_');
      setObjectName(cleanName);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !objectName.trim() || !token) return;

    setLoading(true);
    setErrorMsg('');
    setSuccessMsg('');
    setUploadProgress(0);

    const bucketName = 'backendify-media';
    const cleanObjectName = objectName.trim();

    try {
      // Step 1: Request presigned PUT URL from Storage Gateway via API Gateway
      const presignRes = await fetch(`${PORTAL_URL}/api/storage/presigned`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          bucket: bucketName,
          object: cleanObjectName
        })
      });

      if (!presignRes.ok) {
        const errorData = await presignRes.json();
        setErrorMsg(errorData.error || 'Failed to request presigned upload URL.');
        setLoading(false);
        setUploadProgress(null);
        return;
      }

      const { url: uploadUrl } = await presignRes.json();
      setUploadProgress(40);

      // Step 2: Upload file directly to S3/MinIO using the presigned PUT URL
      const uploadRes = await fetch(uploadUrl, {
        method: 'PUT',
        body: file,
        headers: {
          'Content-Type': file.type
        }
      });

      if (uploadRes.ok) {
        setUploadProgress(100);
        // Construct the public retrieval URL from Custom S3 Proxy
        const publicFileUrl = `${PORTAL_URL}/api/storage/files/${cleanObjectName}`;
        
        setSuccessMsg(`File "${cleanObjectName}" uploaded successfully to S3 storage!`);
        
        // Update list
        const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
        const newItem: UploadedMedia = {
          name: cleanObjectName,
          size: `${sizeMb} MB`,
          url: publicFileUrl,
          uploadedAt: new Date().toLocaleString()
        };

        const updatedList = [newItem, ...mediaList];
        setMediaList(updatedList);
        localStorage.setItem('uploaded_media_list', JSON.stringify(updatedList));

        // Reset inputs
        setFile(null);
        setObjectName('');
      } else {
        setErrorMsg('Direct S3 upload request was rejected by MinIO server.');
      }
    } catch (err) {
      console.error(err);
      setErrorMsg('Network or storage gateway connection error.');
    } finally {
      setLoading(false);
      setTimeout(() => {
        setUploadProgress(null);
      }, 1500);
    }
  };

  const copyToClipboard = (url: string) => {
    navigator.clipboard.writeText(url);
    setCopiedUrl(url);
    setTimeout(() => {
      setCopiedUrl('');
    }, 2000);
  };

  const handleDeleteMedia = (index: number) => {
    const filename = mediaList[index]?.name || 'this file';
    askConfirmation(
      'Remove File from History',
      `Are you sure you want to remove "${filename}" from your upload history list? This will only remove the item from your dashboard view; it will not delete the physical file stored in the S3 MinIO bucket.`,
      () => {
        const updated = [...mediaList];
        updated.splice(index, 1);
        setMediaList(updated);
        localStorage.setItem('uploaded_media_list', JSON.stringify(updated));
      }
    );
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <section>
        <h2 className="text-xl font-extrabold text-foreground tracking-tight">Media & Object Storage</h2>
        <p className="text-xs text-muted-foreground">Upload assets directly to S3 MinIO object storage using dynamic pre-signed URLs</p>
      </section>

      {/* Main Grid: Upload form & Media directory */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Side: Upload Form */}
        <Card className="bg-card/85 border-border/40 shadow-lg lg:col-span-5 flex flex-col justify-between">
          <CardHeader className="border-b border-border/20 pb-4">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <UploadCloud className="h-4.5 w-4.5 text-primary" />
              S3 Direct Media Uploader
            </CardTitle>
            <CardDescription className="text-xs">Secure pre-signed PUT upload channel</CardDescription>
          </CardHeader>
          <CardContent className="pt-6 flex-1">
            <form onSubmit={handleUploadSubmit} className="space-y-4">
              {/* Drag/Drop area wrapper */}
              <div className="border-2 border-dashed border-border/60 hover:border-primary/50 rounded-2xl p-6 text-center cursor-pointer transition-colors bg-background/20 relative group">
                <input
                  type="file"
                  onChange={handleFileChange}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  required={!file}
                />
                <div className="space-y-2">
                  <div className="h-10 w-10 bg-primary/10 border border-primary/20 text-primary rounded-xl flex items-center justify-center mx-auto group-hover:scale-105 transition-transform duration-200">
                    <UploadCloud className="h-5 w-5" />
                  </div>
                  {file ? (
                    <div className="text-xs">
                      <span className="font-bold text-foreground block truncate">{file.name}</span>
                      <span className="text-[10px] text-muted-foreground font-mono">{(file.size / 1024).toFixed(1)} KB</span>
                    </div>
                  ) : (
                    <div className="text-xs text-muted-foreground">
                      <span className="font-bold text-foreground block">Click or Drag file to upload</span>
                      <span>Supports Images, PDFs, Videos, or Files</span>
                    </div>
                  )}
                </div>
              </div>

              {file && (
                <div>
                  <label className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider block mb-1">Target Object Name in S3</label>
                  <Input
                    placeholder="clean_filename.png"
                    value={objectName}
                    onChange={(e) => setObjectName(e.target.value)}
                    className="text-xs font-mono"
                    required
                  />
                </div>
              )}

              {/* Upload feedbacks */}
              {errorMsg && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-xl text-xs flex gap-2 items-start">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}
              {successMsg && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-xl text-xs flex gap-2 items-start">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{successMsg}</span>
                </div>
              )}

              {/* Progress bar */}
              {uploadProgress !== null && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[10px] font-mono">
                    <span className="text-muted-foreground">Uploading...</span>
                    <span className="text-foreground font-bold">{uploadProgress}%</span>
                  </div>
                  <div className="w-full bg-border/40 h-1 rounded-full overflow-hidden">
                    <div className="h-full bg-primary" style={{ width: `${uploadProgress}%` }} />
                  </div>
                </div>
              )}

              <Button type="submit" disabled={loading || !file} className="w-full text-xs font-bold h-10">
                {loading ? 'Uploading directly to S3...' : 'Generate Pre-signed URL & Upload'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Right Side: Uploaded Media List */}
        <Card className="bg-card/85 border-border/40 shadow-lg lg:col-span-7 flex flex-col justify-between">
          <CardHeader className="border-b border-border/20 pb-4">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <HardDrive className="h-4.5 w-4.5 text-primary" />
              Object Directory (Public Assets)
            </CardTitle>
            <CardDescription className="text-xs">Browse and copy links for uploaded S3 objects</CardDescription>
          </CardHeader>
          <CardContent className="pt-6 flex-1">
            <div className="space-y-3 max-h-[350px] overflow-y-auto pr-1">
              {mediaList.length === 0 ? (
                <div className="text-center py-12 text-xs text-muted-foreground space-y-2">
                  <FileText className="h-8 w-8 mx-auto text-muted-foreground/50" />
                  <span className="block font-bold">No public assets uploaded yet</span>
                  <span>Upload a file on the left panel to populate your S3 directory</span>
                </div>
              ) : (
                mediaList.map((m, idx) => (
                  <div key={idx} className="flex justify-between items-center p-3 rounded-xl bg-background/40 border border-border/30 hover:border-primary/25 transition-all">
                    <div className="flex items-center gap-3 overflow-hidden">
                      <div className="h-8 w-8 bg-muted border border-border/40 rounded-lg flex items-center justify-center shrink-0">
                        <FileText className="h-4 w-4 text-zinc-400" />
                      </div>
                      <div className="overflow-hidden">
                        <span className="text-xs font-bold text-foreground block truncate">{m.name}</span>
                        <span className="text-[9px] text-muted-foreground block">{m.size} · Uploaded: {m.uploadedAt}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => copyToClipboard(m.url)}
                        className="h-7 w-7 text-muted-foreground hover:text-foreground hover:bg-muted/30 rounded-lg"
                        title="Copy Public URL"
                      >
                        {copiedUrl === m.url ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => handleDeleteMedia(idx)}
                        className="h-7 w-7 text-rose-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg"
                        title="Delete asset from history"
                      >
                        <AlertCircle className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Dynamic Confirmation Dialog Modal */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogHeader>
          <DialogTitle className="text-foreground flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-rose-500" />
            {confirmTitle}
          </DialogTitle>
          <DialogDescription className="text-muted-foreground text-xs leading-relaxed mt-2">
            {confirmDesc}
          </DialogDescription>
        </DialogHeader>
        <DialogContent className="space-y-0 flex justify-end gap-3 pt-4 border-t border-border/20">
          <Button
            variant="outline"
            onClick={() => setConfirmOpen(false)}
            className="text-xs font-semibold hover:bg-muted/10 text-foreground"
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (confirmAction) confirmAction();
              setConfirmOpen(false);
            }}
            className="text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white"
          >
            Confirm
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
