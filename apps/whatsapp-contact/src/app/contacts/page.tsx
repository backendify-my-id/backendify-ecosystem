'use client';

import React, { useEffect, useState } from 'react';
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  useToast,
} from '@monorepo/ui';
import {
  Users,
  Search,
  Plus,
  Trash2,
  Tags,
  FileSpreadsheet,
  ArrowLeft,
  X,
  PlusCircle,
  Tag,
  CheckCircle2,
  RefreshCw,
  Pencil,
} from 'lucide-react';
import Link from 'next/link';
import {
  getContacts,
  bulkCreateContacts,
  deleteContact,
  updateContact,
  getTags,
  createTag,
  deleteTag,
  deleteAllContacts,
} from '@/actions/contacts';
import { getDevices } from '@/actions/devices';
import { ExcelImporter } from '@/components/ExcelImporter';
import { SyncContactsModal } from '@/components/SyncContactsModal';

interface Contact {
  id: string;
  name: string;
  phone: string;
  createdAt: string;
  tags: { id: string; name: string }[];
}

interface TagData {
  id: string;
  name: string;
}

export default function ContactsPage() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [tags, setTags] = useState<TagData[]>([]);
  const [loading, setLoading] = useState(true);

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTagId, setSelectedTagId] = useState('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalContacts, setTotalContacts] = useState(0);

  // Import Dialog State
  const [importOpen, setImportOpen] = useState(false);

  // Manage Tags Dialog State
  const [tagsOpen, setTagsOpen] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [creatingTag, setCreatingTag] = useState(false);

  // Single Contact Dialog State
  const [contactOpen, setContactOpen] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactTags, setContactTags] = useState<string[]>([]);
  const [savingContact, setSavingContact] = useState(false);

  // Edit Contact Dialog State
  const [editOpen, setEditOpen] = useState(false);
  const [editContact, setEditContact] = useState<Contact | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editTags, setEditTags] = useState<string[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  // Sync Modal State
  const [syncOpen, setSyncOpen] = useState(false);
  const [syncDevices, setSyncDevices] = useState<any[]>([]);

  const { toast } = useToast();

  const loadSyncDevices = async () => {
    const res = await getDevices();
    if (res.success && res.data) {
      const loggedIn = res.data.filter((d: any) => d.state === 'logged_in');
      setSyncDevices(loggedIn);
    }
  };

  useEffect(() => {
    if (syncOpen) loadSyncDevices();
  }, [syncOpen]);

  const handleDeleteAllContacts = async () => {
    if (!confirm('WARNING: Are you absolutely sure you want to delete ALL contacts? This action is permanent and cannot be undone.')) return;
    if (!confirm('FINAL CONFIRMATION: Type OK to confirm deletion.')) return; // Double protection

    setLoading(true);
    const res = await deleteAllContacts();
    if (res.success) {
      toast({
        title: 'Contacts database cleared',
        description: 'All contacts have been successfully removed.',
        variant: 'success',
      });
      setPage(1);
      loadContacts();
      loadTags();
    } else {
      toast({
        title: 'Clear failed',
        description: res.error,
        variant: 'destructive',
      });
    }
    setLoading(false);
  };

  const loadTags = async () => {
    const res = await getTags();
    if (res.success && res.tags) {
      setTags(res.tags);
    }
  };

  const loadContacts = async () => {
    setLoading(true);
    const res = await getContacts({
      search: searchQuery,
      tagId: selectedTagId,
      page: page,
      limit: 10,
    });
    if (res.success && res.contacts) {
      setContacts(res.contacts);
      setTotalPages(res.pages || 1);
      setTotalContacts(res.total || 0);
    } else {
      toast({
        title: 'Error loading contacts',
        description: res.error || 'Failed to fetch contact registry',
        variant: 'destructive',
      });
    }
    setLoading(false);
  };

  // Re-load contacts when query, tag, or page changes
  useEffect(() => {
    loadContacts();
  }, [selectedTagId, page]);

  useEffect(() => {
    loadTags();
  }, []);

  // Handle search with keyboard enter or button click
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    loadContacts();
  };

  const handleDeleteContact = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete contact "${name}"?`)) return;

    const res = await deleteContact(id);
    if (res.success) {
      toast({
        title: 'Contact deleted',
        description: `Successfully removed "${name}".`,
        variant: 'success',
      });
      loadContacts();
    } else {
      toast({
        title: 'Delete failed',
        description: res.error,
        variant: 'destructive',
      });
    }
  };

  const openEditDialog = (contact: Contact) => {
    setEditContact(contact);
    setEditName(contact.name);
    // Show raw number (strip JID suffix for display)
    setEditPhone(contact.phone.replace('@s.whatsapp.net', '').replace('@g.us', ''));
    setEditTags(contact.tags.map((t) => t.name));
    setEditOpen(true);
  };

  const toggleEditTag = (tagName: string) => {
    setEditTags((prev) =>
      prev.includes(tagName) ? prev.filter((t) => t !== tagName) : [...prev, tagName]
    );
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editContact) return;

    setSavingEdit(true);
    const res = await updateContact(editContact.id, {
      name: editName,
      phone: editPhone,
      tags: editTags,
    });

    if (res.success) {
      toast({
        title: 'Contact updated',
        description: `"${editName}" has been saved successfully.`,
        variant: 'success',
      });
      setEditOpen(false);
      setEditContact(null);
      loadContacts();
      loadTags();
    } else {
      toast({
        title: 'Update failed',
        description: res.error,
        variant: 'destructive',
      });
    }
    setSavingEdit(false);
  };

  const handleCreateTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTagName.trim()) return;

    setCreatingTag(true);
    const res = await createTag(newTagName.trim());
    if (res.success) {
      toast({
        title: 'Tag created',
        description: `Tag "${newTagName}" created successfully.`,
        variant: 'success',
      });
      setNewTagName('');
      loadTags();
      loadContacts();
    } else {
      toast({
        title: 'Failed to create tag',
        description: res.error,
        variant: 'destructive',
      });
    }
    setCreatingTag(false);
  };

  const handleDeleteTag = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete label "${name}"? This won't delete the contacts.`)) return;

    const res = await deleteTag(id);
    if (res.success) {
      toast({
        title: 'Tag deleted',
        description: `Tag "${name}" removed.`,
        variant: 'success',
      });
      loadTags();
      loadContacts();
    } else {
      toast({
        title: 'Failed to delete tag',
        description: res.error,
        variant: 'destructive',
      });
    }
  };

  const handleAddContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactPhone.trim()) return;

    setSavingContact(true);
    const res = await bulkCreateContacts([
      {
        name: contactName.trim(),
        phone: contactPhone.trim(),
        tags: contactTags,
      },
    ]);

    if (res.success) {
      toast({
        title: 'Contact saved',
        description: `"${contactName}" added to the database.`,
        variant: 'success',
      });
      setContactName('');
      setContactPhone('');
      setContactTags([]);
      setContactOpen(false);
      loadContacts();
      loadTags();
    } else {
      toast({
        title: 'Save failed',
        description: res.error,
        variant: 'destructive',
      });
    }
    setSavingContact(false);
  };

  const toggleContactTagSelection = (tagName: string) => {
    setContactTags((prev) =>
      prev.includes(tagName) ? prev.filter((t) => t !== tagName) : [...prev, tagName]
    );
  };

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
              Contact Registry Database
            </h1>
            <p className="text-xs text-muted-foreground mt-1">
              Manage WhatsApp numbers, segmentation labels, and bulk file imports
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            className="font-bold gap-2 text-xs border-border/60"
            onClick={() => setTagsOpen(true)}
          >
            <Tags className="h-4 w-4 text-primary" />
            Manage Tags
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="font-bold gap-2 text-xs border-border/60"
            onClick={() => setSyncOpen(true)}
          >
            <RefreshCw className="h-4 w-4 text-primary" />
            Sync from WhatsApp
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="font-bold gap-2 text-xs border-border/60"
            onClick={() => setImportOpen(true)}
          >
            <FileSpreadsheet className="h-4 w-4 text-primary" />
            Import CSV/Excel
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="font-bold gap-2 text-xs border-destructive/20 text-destructive hover:bg-destructive/10 hover:border-destructive/40"
            onClick={handleDeleteAllContacts}
          >
            <Trash2 className="h-4 w-4" />
            Delete All
          </Button>
          <Button size="sm" className="font-bold gap-2 text-xs" onClick={() => setContactOpen(true)}>
            <Plus className="h-4 w-4" />
            Add Contact
          </Button>
        </div>
      </header>

      {/* Search & Filter Row */}
      <form onSubmit={handleSearchSubmit} className="flex flex-col md:flex-row gap-4 items-end bg-card/40 border border-border/20 p-4 rounded-xl">
        <div className="flex-1 space-y-1.5 w-full">
          <Label htmlFor="search" className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">
            Search Contact Directory
          </Label>
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground/60" />
            <Input
              id="search"
              placeholder="Search by name or JID phone number..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 bg-card border-border/40"
            />
          </div>
        </div>

        <div className="w-full md:w-56 space-y-1.5">
          <Label htmlFor="tagFilter" className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">
            Filter by Label Segment
          </Label>
          <select
            id="tagFilter"
            value={selectedTagId}
            onChange={(e) => {
              setSelectedTagId(e.target.value);
              setPage(1);
            }}
            className="w-full h-10 px-3 rounded-lg border border-border/40 bg-card text-xs text-foreground font-semibold focus:outline-none focus:ring-1 focus:ring-primary"
          >
            <option value="all">All Labels (No Filter)</option>
            {tags.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex gap-2 w-full md:w-auto">
          <Button type="submit" size="sm" className="font-bold h-10 w-full md:w-28 text-xs gap-1.5">
            <Search className="h-3.5 w-3.5" />
            Query
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="font-bold h-10 w-full md:w-20 text-xs border-border/60"
            onClick={() => {
              setSearchQuery('');
              setSelectedTagId('all');
              setPage(1);
              // Proactively refresh contacts list after reset
              setTimeout(() => loadContacts(), 0);
            }}
          >
            Reset
          </Button>
        </div>
      </form>

      {/* Main Table view */}
      <Card className="bg-card border-border/40 overflow-hidden">
        <CardHeader className="pb-2 border-b border-border/10 bg-muted/20 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
              Directory Listing
            </CardTitle>
            <CardDescription className="text-[10px] text-muted-foreground mt-0.5">
              Found {totalContacts} registered contacts total
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-8 space-y-3 animate-pulse">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-10 bg-muted rounded-lg" />
              ))}
            </div>
          ) : contacts.length === 0 ? (
            <div className="py-16 text-center text-muted-foreground flex flex-col items-center">
              <Users className="h-10 w-10 opacity-30 mb-2" />
              <p className="text-xs">No contacts match the active filter criteria.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-64 font-bold text-[10px] uppercase">Name</TableHead>
                    <TableHead className="w-80 font-bold text-[10px] uppercase">JID Phone Identifier</TableHead>
                    <TableHead className="font-bold text-[10px] uppercase">Label segments</TableHead>
                    <TableHead className="w-28 text-right font-bold text-[10px] uppercase">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {contacts.map((contact) => (
                    <TableRow key={contact.id}>
                      <TableCell className="font-bold text-foreground">{contact.name}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {contact.phone}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {contact.tags.map((tag) => (
                            <Badge
                              key={tag.id}
                              variant="outline"
                              className="text-[9px] font-bold py-0.5 border-primary/20 bg-primary/5 text-primary"
                            >
                              {tag.name}
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 w-8 p-0 text-muted-foreground border-border/40 hover:text-primary hover:border-primary/40"
                            onClick={() => openEditDialog(contact)}
                            title="Edit contact"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 w-8 p-0 text-muted-foreground border-border/40 hover:text-destructive hover:border-destructive/40"
                            onClick={() => handleDeleteContact(contact.id, contact.name)}
                            title="Delete contact"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="flex justify-between items-center bg-card border border-border/40 p-4 rounded-xl text-xs">
          <span className="text-muted-foreground">
            Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({totalContacts} contacts)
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

      {/* dialog modal EXCEL IMPORTER */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Import Contacts from Excel/CSV</DialogTitle>
            <DialogDescription>
              Parsing contacts on the client browser. Normalizes number formatting automatically.
            </DialogDescription>
          </DialogHeader>
          <ExcelImporter
            onSuccess={() => {
              setImportOpen(false);
              loadContacts();
              loadTags();
            }}
            onCancel={() => setImportOpen(false)}
          />
        </DialogContent>
      </Dialog>

      {/* dialog modal MANAGE TAGS */}
      <Dialog open={tagsOpen} onOpenChange={setTagsOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Manage Label Segments</DialogTitle>
            <DialogDescription>
              Create or remove segment tag labels to organize broadcasts.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateTag} className="flex gap-2 items-end border-b border-border/40 pb-4">
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="newTag">New Tag Name</Label>
              <Input
                id="newTag"
                placeholder="e.g. VIP, Customer, Lead"
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                disabled={creatingTag}
                required
              />
            </div>
            <Button type="submit" size="sm" className="font-bold h-10 gap-1" disabled={creatingTag}>
              <PlusCircle className="h-4 w-4" />
              Add
            </Button>
          </form>

          <div className="pt-4 space-y-3">
            <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
              Available Labels
            </h3>
            {tags.length === 0 ? (
              <p className="text-xs text-muted-foreground/60 italic">No labels defined yet.</p>
            ) : (
              <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                {tags.map((tag) => (
                  <div
                    key={tag.id}
                    className="flex justify-between items-center bg-card border border-border/40 py-1.5 px-3 rounded-lg"
                  >
                    <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                      <Tag className="h-3.5 w-3.5 text-primary" />
                      {tag.name}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 w-7 p-0 text-muted-foreground border-border/20 hover:text-destructive hover:border-destructive/40"
                      onClick={() => handleDeleteTag(tag.id, tag.name)}
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* dialog modal SINGLE CONTACT (Add/Edit) */}
      <Dialog open={contactOpen} onOpenChange={setContactOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Single Contact</DialogTitle>
            <DialogDescription>
              Add a contact manually to the directory database. Numbers are sanitized automatically.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddContactSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="contactName">Contact Name</Label>
              <Input
                id="contactName"
                placeholder="e.g. John Doe"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                disabled={savingContact}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="contactPhone">Phone Number</Label>
              <Input
                id="contactPhone"
                placeholder="e.g. 08123456789 or +628..."
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                disabled={savingContact}
                required
              />
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-bold text-muted-foreground uppercase tracking-widest block mb-1">
                Select Label Segments
              </Label>
              {tags.length === 0 ? (
                <p className="text-[10px] text-muted-foreground/60 italic">
                  Create tags in &quot;Manage Tags&quot; first to organize contacts.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto border border-border/40 p-2.5 rounded-lg bg-card/50">
                  {tags.map((t) => {
                    const isSelected = contactTags.includes(t.name);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => toggleContactTagSelection(t.name)}
                        disabled={savingContact}
                        className={`text-[10px] font-bold px-2.5 py-1 rounded-full border transition-all flex items-center gap-1 cursor-pointer ${
                          isSelected
                            ? 'bg-primary/20 border-primary text-primary'
                            : 'bg-card border-border/60 text-muted-foreground hover:border-border'
                        }`}
                      >
                        {isSelected && <CheckCircle2 className="h-3 w-3" />}
                        {t.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setContactOpen(false)}
                disabled={savingContact}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingContact} className="font-bold">
                {savingContact ? 'Saving...' : 'Save Contact'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* SYNC CONTACTS MODAL */}
      <SyncContactsModal
        open={syncOpen}
        onOpenChange={setSyncOpen}
        devices={syncDevices}
        onSyncComplete={() => { loadContacts(); loadTags(); }}
      />

      {/* dialog modal EDIT CONTACT */}
      <Dialog open={editOpen} onOpenChange={(open) => { setEditOpen(open); if (!open) setEditContact(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Contact</DialogTitle>
            <DialogDescription>
              Update name, phone number, or label assignments. Number will be automatically formatted to WhatsApp JID.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleEditSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="editName">Contact Name</Label>
              <Input
                id="editName"
                placeholder="e.g. John Doe"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                disabled={savingEdit}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="editPhone">Phone Number</Label>
              <Input
                id="editPhone"
                placeholder="e.g. 08123456789 or +628..."
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                disabled={savingEdit}
                required
              />
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-bold text-muted-foreground uppercase tracking-widest block mb-1">
                Label Segments
              </Label>
              {tags.length === 0 ? (
                <p className="text-[10px] text-muted-foreground/60 italic">
                  No tags available. Create some in &quot;Manage Tags&quot; first.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto border border-border/40 p-2.5 rounded-lg bg-card/50">
                  {tags.map((t) => {
                    const isSelected = editTags.includes(t.name);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => toggleEditTag(t.name)}
                        disabled={savingEdit}
                        className={`text-[10px] font-bold px-2.5 py-1 rounded-full border transition-all flex items-center gap-1 cursor-pointer ${
                          isSelected
                            ? 'bg-primary/20 border-primary text-primary'
                            : 'bg-card border-border/60 text-muted-foreground hover:border-border'
                        }`}
                      >
                        {isSelected && <CheckCircle2 className="h-3 w-3" />}
                        {t.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => { setEditOpen(false); setEditContact(null); }}
                disabled={savingEdit}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingEdit} className="font-bold gap-2">
                <Pencil className="h-4 w-4" />
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
