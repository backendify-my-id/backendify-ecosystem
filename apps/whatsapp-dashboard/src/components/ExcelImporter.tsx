'use client';

import React, { useState, useRef } from 'react';
import { Button, Input, Card, Label, useToast } from '@monorepo/ui';
import { Upload, FileSpreadsheet, AlertCircle, CheckCircle, HelpCircle } from 'lucide-react';
import * as XLSX from 'xlsx';
import { bulkCreateContacts } from '@/actions/contacts';

interface ParsedRow {
  name: string;
  phone: string;
  tags: string[];
}

interface ExcelImporterProps {
  onSuccess: () => void;
  onCancel: () => void;
}

export function ExcelImporter({ onSuccess, onCancel }: ExcelImporterProps) {
  const [file, setFile] = useState<File | null>(null);
  const [parsedData, setParsedData] = useState<ParsedRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  const processFile = (selectedFile: File) => {
    const fileExt = selectedFile.name.split('.').pop()?.toLowerCase();
    if (fileExt !== 'xlsx' && fileExt !== 'xls' && fileExt !== 'csv') {
      toast({
        title: 'Unsupported file type',
        description: 'Please upload only Excel (.xlsx, .xls) or CSV files',
        variant: 'destructive',
      });
      return;
    }

    setFile(selectedFile);
    setLoading(true);

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const jsonData = XLSX.utils.sheet_to_json<any>(worksheet, { header: 1 });

        if (jsonData.length < 2) {
          throw new Error('File appears to be empty or missing headers');
        }

        // Get headers (first row) and lowercase them for fuzzy matching
        const headers: string[] = jsonData[0].map((h: any) => String(h).trim().toLowerCase());

        // Find best column index matches
        const nameIdx = headers.findIndex((h) => h.includes('name') || h.includes('nama'));
        const phoneIdx = headers.findIndex(
          (h) =>
            h.includes('phone') ||
            h.includes('telp') ||
            h.includes('hp') ||
            h.includes('nomor') ||
            h.includes('contact') ||
            h.includes('wa')
        );
        const tagIdx = headers.findIndex((h) => h.includes('tag') || h.includes('label'));

        if (nameIdx === -1 || phoneIdx === -1) {
          throw new Error(
            'Could not find columns for Name and Phone Number. Please ensure your sheet headers contain words like "Name/Nama" and "Phone/Nomor/HP".'
          );
        }

        const rows: ParsedRow[] = [];
        for (let i = 1; i < jsonData.length; i++) {
          const rowData = jsonData[i];
          if (!rowData || rowData.length === 0) continue;

          const nameVal = String(rowData[nameIdx] || '').trim();
          const phoneVal = String(rowData[phoneIdx] || '').trim();

          // Skip rows with missing key data
          if (!nameVal || !phoneVal) continue;

          // Parse tags if present
          let rowTags: string[] = [];
          if (tagIdx !== -1 && rowData[tagIdx]) {
            rowTags = String(rowData[tagIdx])
              .split(',')
              .map((t) => t.trim())
              .filter((t) => t.length > 0);
          }

          rows.push({
            name: nameVal,
            phone: phoneVal,
            tags: rowTags,
          });
        }

        setParsedData(rows);
        toast({
          title: 'File parsed successfully',
          description: `Found ${rows.length} valid contacts. Check the preview below.`,
          variant: 'success',
        });
      } catch (err: any) {
        toast({
          title: 'Parsing error',
          description: err.message || 'Failed to read data sheet structure',
          variant: 'destructive',
        });
        setFile(null);
        setParsedData([]);
      } finally {
        setLoading(false);
      }
    };

    reader.onerror = () => {
      toast({
        title: 'Error reading file',
        description: 'Failed to access file contents',
        variant: 'destructive',
      });
      setFile(null);
      setLoading(false);
    };

    reader.readAsArrayBuffer(selectedFile);
  };

  const handleUpload = async () => {
    if (parsedData.length === 0) return;

    setLoading(true);
    const res = await bulkCreateContacts(parsedData);
    if (res.success) {
      toast({
        title: 'Impor Sukses!',
        description: `Berhasil menambahkan ${res.createdCount} kontak baru dan memperbarui ${res.updatedCount} kontak lama.`,
        variant: 'success',
      });
      onSuccess();
    } else {
      toast({
        title: 'Impor Gagal',
        description: res.error || 'Terjadi kesalahan saat menyimpan kontak',
        variant: 'destructive',
      });
    }
    setLoading(false);
  };

  return (
    <div className="space-y-6">
      {/* File uploader drag & drop zone */}
      {!file ? (
        <div
          onDragEnter={handleDrag}
          onDragOver={handleDrag}
          onDragLeave={handleDrag}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-xl p-10 flex flex-col items-center justify-center cursor-pointer transition-[border-color,background-color] duration-150 ${
            dragActive
              ? 'border-primary bg-primary/5'
              : 'border-border hover:border-primary/60 hover:bg-card/50'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleFileChange}
            className="hidden"
          />
          <Upload className="h-10 w-10 text-muted-foreground mb-4 opacity-75" />
          <h3 className="text-xs font-bold text-foreground">Upload Contact Registry File</h3>
          <p className="text-[10px] text-muted-foreground mt-1.5 max-w-xs text-center leading-normal">
            Drag & drop or click to upload Excel (.xlsx, .xls) or CSV files.
          </p>
          <div className="mt-4 flex gap-4 text-[9px] text-muted-foreground bg-card border border-border/40 py-1.5 px-3 rounded-lg">
            <span>Required: <strong>Name</strong> & <strong>Phone</strong> columns</span>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* File Selected Card */}
          <div className="flex justify-between items-center bg-card border border-border/40 p-4 rounded-xl">
            <div className="flex items-center gap-3">
              <FileSpreadsheet className="h-8 w-8 text-primary" />
              <div>
                <h4 className="text-xs font-bold text-foreground truncate max-w-[200px]">
                  {file.name}
                </h4>
                <p className="text-[10px] text-muted-foreground">
                  {(file.size / 1024).toFixed(1)} KB · Found {parsedData.length} contacts
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="text-[10px] font-bold h-8"
              onClick={() => {
                setFile(null);
                setParsedData([]);
              }}
              disabled={loading}
            >
              Change File
            </Button>
          </div>

          {/* Parsed Preview Table */}
          {parsedData.length > 0 && (
            <Card className="bg-card border-border/40 overflow-hidden">
              <div className="p-3 border-b border-border/40 bg-muted/40 flex justify-between items-center">
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                  Preview (First 5 Rows)
                </span>
                <span className="text-[10px] text-emerald-400 font-bold flex items-center gap-1">
                  <CheckCircle className="h-3 w-3" /> Auto Sanitize Ready
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-border/40 text-muted-foreground text-[10px] uppercase font-bold bg-muted/20">
                      <th className="p-3">Name</th>
                      <th className="p-3">Uploaded Phone</th>
                      <th className="p-3">Label Tags</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsedData.slice(0, 5).map((row, idx) => (
                      <tr key={idx} className="border-b border-border/10">
                        <td className="p-3 font-semibold text-foreground">{row.name}</td>
                        <td className="p-3 font-mono text-[11px] text-muted-foreground">
                          {row.phone}
                        </td>
                        <td className="p-3">
                          {row.tags.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {row.tags.map((t) => (
                                <span
                                  key={t}
                                  className="text-[9px] font-bold uppercase bg-primary/10 text-primary border border-primary/20 px-1.5 py-0.5 rounded-full"
                                >
                                  {t}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-muted-foreground/40 font-mono text-[10px]">-</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* Action Buttons */}
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={loading}
              className="text-xs font-bold"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleUpload}
              disabled={loading || parsedData.length === 0}
              className="text-xs font-bold"
            >
              {loading ? 'Importing...' : `Import ${parsedData.length} Contacts`}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
