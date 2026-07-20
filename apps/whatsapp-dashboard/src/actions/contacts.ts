'use server';

import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { getUserIdFromCookie } from '@/lib/auth';

const BACKEND_URL = 'http://localhost:8610';

// Helper to sanitize phone numbers into JID format: 628xxxxxxx@s.whatsapp.net
function sanitizePhoneNumber(phone: string): string {
  let cleaned = phone.replace(/\D/g, '');
  if (cleaned.startsWith('0')) {
    cleaned = '62' + cleaned.slice(1);
  } else if (cleaned.startsWith('8')) {
    cleaned = '62' + cleaned;
  }
  if (!cleaned.endsWith('@s.whatsapp.net')) {
    cleaned = cleaned + '@s.whatsapp.net';
  }
  return cleaned;
}

export async function getContacts(options?: {
  search?: string;
  tagId?: string;
  page?: number;
  limit?: number;
}) {
  try {
    const userId = getUserIdFromCookie();
    if (!userId) return { success: true, contacts: [], total: 0, pages: 1 };

    const search = options?.search || '';
    const tagId = options?.tagId || 'all';
    const page = options?.page || 1;
    const limit = options?.limit || 10;
    const skip = (page - 1) * limit;

    const where: any = { userId };

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search } },
      ];
    }

    if (tagId && tagId !== 'all') {
      where.tags = {
        some: { tagId },
      };
    }

    const [contacts, total] = await Promise.all([
      prisma.contact.findMany({
        where,
        skip,
        take: limit,
        orderBy: { name: 'asc' },
        include: {
          tags: {
            include: { tag: true },
          },
        },
      }),
      prisma.contact.count({ where }),
    ]);

    return {
      success: true,
      contacts: contacts.map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.phone,
        createdAt: c.createdAt.toISOString(),
        tags: c.tags.map((t) => ({ id: t.tag.id, name: t.tag.name })),
      })),
      total,
      pages: Math.ceil(total / limit),
    };
  } catch (error: any) {
    console.error('getContacts error:', error);
    return { success: false, error: error.message, contacts: [], total: 0, pages: 1 };
  }
}

export async function bulkCreateContacts(
  rawContacts: { name: string; phone: string; tags?: string[] }[]
) {
  try {
    const userId = getUserIdFromCookie();
    if (!userId) throw new Error('Unauthorized: You must be logged in');

    let createdCount = 0;
    let updatedCount = 0;

    for (const raw of rawContacts) {
      if (!raw.name || !raw.phone) continue;

      const jid = sanitizePhoneNumber(raw.phone);

      // Create/find tag per user
      const tagConnections = [];
      if (raw.tags && raw.tags.length > 0) {
        for (const tagName of raw.tags) {
          const trimmed = tagName.trim();
          if (!trimmed) continue;

          const tag = await prisma.tag.upsert({
            where: { userId_name: { userId, name: trimmed } },
            update: {},
            create: { userId, name: trimmed },
          });

          tagConnections.push({ tagId: tag.id });
        }
      }

      // Upsert contact per user (unique by userId + phone)
      const existing = await prisma.contact.findUnique({
        where: { userId_phone: { userId, phone: jid } },
      });

      if (existing) {
        await prisma.contact.update({
          where: { id: existing.id },
          data: {
            name: raw.name.trim(),
            tags: {
              deleteMany: {},
              create: tagConnections,
            },
          },
        });
        updatedCount++;
      } else {
        await prisma.contact.create({
          data: {
            userId,
            name: raw.name.trim(),
            phone: jid,
            tags: {
              create: tagConnections,
            },
          },
        });
        createdCount++;
      }
    }

    revalidatePath('/contacts');
    return { success: true, createdCount, updatedCount };
  } catch (error: any) {
    console.error('bulkCreateContacts error:', error);
    return { success: false, error: error.message };
  }
}

export async function deleteContact(id: string) {
  try {
    const userId = getUserIdFromCookie();
    if (!userId) throw new Error('Unauthorized');

    // Pastikan contact ini milik user yang login
    const contact = await prisma.contact.findFirst({
      where: { id, userId },
    });
    if (!contact) throw new Error('Forbidden: Contact not found or not owned by you');

    await prisma.contact.delete({ where: { id } });
    revalidatePath('/contacts');
    return { success: true };
  } catch (error: any) {
    console.error('deleteContact error:', error);
    return { success: false, error: error.message };
  }
}

export async function updateContact(
  id: string,
  data: { name: string; phone: string; tags: string[] }
) {
  try {
    const userId = getUserIdFromCookie();
    if (!userId) throw new Error('Unauthorized');
    if (!id) throw new Error('Contact ID is required');
    if (!data.name.trim()) throw new Error('Name cannot be empty');
    if (!data.phone.trim()) throw new Error('Phone number cannot be empty');

    // Pastikan contact ini milik user yang login
    const existing = await prisma.contact.findFirst({ where: { id, userId } });
    if (!existing) throw new Error('Forbidden: Contact not found or not owned by you');

    const sanitizedPhone = sanitizePhoneNumber(data.phone.trim());

    // Resolve tag IDs per user (upsert setiap tag dengan userId)
    const tagRecords = await Promise.all(
      data.tags.map((name) =>
        prisma.tag.upsert({
          where: { userId_name: { userId, name: name.trim() } },
          update: {},
          create: { userId, name: name.trim() },
        })
      )
    );

    await prisma.contact.update({
      where: { id },
      data: {
        name: data.name.trim(),
        phone: sanitizedPhone,
        tags: {
          deleteMany: {},
          create: tagRecords.map((t) => ({ tagId: t.id })),
        },
      },
    });

    revalidatePath('/contacts');
    return { success: true };
  } catch (error: any) {
    console.error('updateContact error:', error);
    return { success: false, error: error.message };
  }
}

export async function getTags() {
  try {
    const userId = getUserIdFromCookie();
    if (!userId) return { success: true, tags: [] };

    const tags = await prisma.tag.findMany({
      where: { userId },
      orderBy: { name: 'asc' },
    });
    return { success: true, tags: tags.map((t) => ({ id: t.id, name: t.name })) };
  } catch (error: any) {
    console.error('getTags error:', error);
    return { success: false, error: error.message, tags: [] };
  }
}

export async function createTag(name: string) {
  try {
    const userId = getUserIdFromCookie();
    if (!userId) throw new Error('Unauthorized');

    const trimmed = name.trim();
    if (!trimmed) throw new Error('Tag name cannot be empty');

    const tag = await prisma.tag.upsert({
      where: { userId_name: { userId, name: trimmed } },
      update: {},
      create: { userId, name: trimmed },
    });

    revalidatePath('/contacts');
    return { success: true, tag: { id: tag.id, name: tag.name } };
  } catch (error: any) {
    console.error('createTag error:', error);
    return { success: false, error: error.message };
  }
}

export async function deleteTag(id: string) {
  try {
    const userId = getUserIdFromCookie();
    if (!userId) throw new Error('Unauthorized');

    // Pastikan tag milik user yang login
    const tag = await prisma.tag.findFirst({ where: { id, userId } });
    if (!tag) throw new Error('Forbidden: Tag not found or not owned by you');

    await prisma.tag.delete({ where: { id } });
    revalidatePath('/contacts');
    return { success: true };
  } catch (error: any) {
    console.error('deleteTag error:', error);
    return { success: false, error: error.message };
  }
}

export type WaContact = {
  jid: string;
  name: string;
  type: 'contact' | 'group';
};

// Only fetches — does NOT write to database. Returns raw preview list.
export async function fetchWhatsAppContacts(deviceId: string): Promise<{
  success: boolean;
  contacts?: WaContact[];
  error?: string;
}> {
  try {
    if (!deviceId) throw new Error('Device ID is required');

    const [contactsRes, groupsRes] = await Promise.all([
      fetch(`${BACKEND_URL}/user/my/contacts?device_id=${encodeURIComponent(deviceId)}`, { cache: 'no-store' }),
      fetch(`${BACKEND_URL}/user/my/groups?device_id=${encodeURIComponent(deviceId)}`, { cache: 'no-store' }),
    ]);

    const combined: WaContact[] = [];

    if (contactsRes.ok) {
      const data = await contactsRes.json();
      const items: any[] = data?.results?.data ?? [];
      for (const c of items) {
        if (!c.jid) continue;
        const jid = typeof c.jid === 'string' ? c.jid : String(c.jid);
        combined.push({ jid, name: c.name || '', type: 'contact' });
      }
    }

    if (groupsRes.ok) {
      const data = await groupsRes.json();
      const items: any[] = data?.results?.data ?? [];
      for (const g of items) {
        if (!g.jid) continue;
        const jid = typeof g.jid === 'string' ? g.jid : String(g.jid);
        combined.push({ jid, name: g.name || '', type: 'group' });
      }
    }

    return { success: true, contacts: combined };
  } catch (error: any) {
    console.error('fetchWhatsAppContacts error:', error);
    return { success: false, error: error.message };
  }
}

export async function syncContactsFromWhatsApp(deviceId: string) {
  try {
    const userId = getUserIdFromCookie();
    if (!userId) throw new Error('Unauthorized: You must be logged in');
    if (!deviceId) throw new Error('Device ID is required');

    // 1. Fetch contacts from WhatsApp backend
    const contactsRes = await fetch(
      `${BACKEND_URL}/user/my/contacts?device_id=${encodeURIComponent(deviceId)}`,
      { cache: 'no-store' }
    );

    let whatsappContacts: { jid: string; name: string }[] = [];
    if (contactsRes.ok) {
      const data = await contactsRes.json();
      if (data.results && data.results.data) {
        whatsappContacts = data.results.data;
      }
    }

    // 2. Fetch groups from WhatsApp backend
    const groupsRes = await fetch(
      `${BACKEND_URL}/user/my/groups?device_id=${encodeURIComponent(deviceId)}`,
      { cache: 'no-store' }
    );

    let whatsappGroups: any[] = [];
    if (groupsRes.ok) {
      const data = await groupsRes.json();
      if (data.results && data.results.data) {
        whatsappGroups = data.results.data;
      }
    }

    // 3. Upsert tags per user
    const tagSynced = await prisma.tag.upsert({
      where: { userId_name: { userId, name: 'Synced (WhatsApp)' } },
      update: {},
      create: { userId, name: 'Synced (WhatsApp)' },
    });

    const tagGroup = await prisma.tag.upsert({
      where: { userId_name: { userId, name: 'Group (WhatsApp)' } },
      update: {},
      create: { userId, name: 'Group (WhatsApp)' },
    });

    let syncedContactsCount = 0;
    let syncedGroupsCount = 0;

    // Process contacts
    for (const c of whatsappContacts) {
      if (!c.jid) continue;
      const phoneJid = typeof c.jid === 'string' ? c.jid : (c.jid as any).toString();
      const displayName = c.name || phoneJid.split('@')[0];

      const contact = await prisma.contact.upsert({
        where: { userId_phone: { userId, phone: phoneJid } },
        update: { name: displayName },
        create: { userId, phone: phoneJid, name: displayName },
      });

      await prisma.contactTag.upsert({
        where: { contactId_tagId: { contactId: contact.id, tagId: tagSynced.id } },
        update: {},
        create: { contactId: contact.id, tagId: tagSynced.id },
      });

      syncedContactsCount++;
    }

    // Process groups
    for (const g of whatsappGroups) {
      if (!g.jid) continue;
      const groupJid = typeof g.jid === 'string' ? g.jid : (g.jid as any).toString();
      const groupName = g.name || 'Group ' + groupJid.split('@')[0];

      const contact = await prisma.contact.upsert({
        where: { userId_phone: { userId, phone: groupJid } },
        update: { name: groupName },
        create: { userId, phone: groupJid, name: groupName },
      });

      await prisma.contactTag.upsert({
        where: { contactId_tagId: { contactId: contact.id, tagId: tagGroup.id } },
        update: {},
        create: { contactId: contact.id, tagId: tagGroup.id },
      });

      syncedGroupsCount++;
    }

    revalidatePath('/contacts');
    return {
      success: true,
      syncedContacts: syncedContactsCount,
      syncedGroups: syncedGroupsCount,
    };
  } catch (error: any) {
    console.error('syncContactsFromWhatsApp error:', error);
    return { success: false, error: error.message };
  }
}

export async function deleteAllContacts() {
  try {
    const userId = getUserIdFromCookie();
    if (!userId) throw new Error('Unauthorized');

    // Hanya hapus contacts milik user yang login
    await prisma.contact.deleteMany({ where: { userId } });
    revalidatePath('/contacts');
    return { success: true };
  } catch (error: any) {
    console.error('deleteAllContacts error:', error);
    return { success: false, error: error.message };
  }
}
