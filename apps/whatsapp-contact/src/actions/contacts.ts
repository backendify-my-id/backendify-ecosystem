'use server';

import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8610';

// Helper to sanitize phone numbers into JID format: 628xxxxxxx@s.whatsapp.net
function sanitizePhoneNumber(phone: string): string {
  // Remove all non-digits
  let cleaned = phone.replace(/\D/g, '');

  // Handle typical Indonesian prefix replacements
  if (cleaned.startsWith('0')) {
    cleaned = '62' + cleaned.slice(1);
  } else if (cleaned.startsWith('8')) {
    cleaned = '62' + cleaned;
  }

  // Ensure it has @s.whatsapp.net JID suffix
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
    const search = options?.search || '';
    const tagId = options?.tagId || 'all';
    const page = options?.page || 1;
    const limit = options?.limit || 10;
    const skip = (page - 1) * limit;

    const where: any = {};

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search } },
      ];
    }

    if (tagId && tagId !== 'all') {
      where.tags = {
        some: {
          tagId: tagId,
        },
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
            include: {
              tag: true,
            },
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
    let createdCount = 0;
    let updatedCount = 0;

    for (const raw of rawContacts) {
      if (!raw.name || !raw.phone) continue;

      const jid = sanitizePhoneNumber(raw.phone);

      // Create tag linkages
      const tagConnections = [];
      if (raw.tags && raw.tags.length > 0) {
        for (const tagName of raw.tags) {
          const trimmed = tagName.trim();
          if (!trimmed) continue;

          // Find or create Tag
          const tag = await prisma.tag.upsert({
            where: { name: trimmed },
            update: {},
            create: { name: trimmed },
          });

          tagConnections.push({
            tagId: tag.id,
          });
        }
      }

      // Upsert contact record
      const existing = await prisma.contact.findUnique({
        where: { phone: jid },
      });

      if (existing) {
        // Update contact details and tags
        await prisma.contact.update({
          where: { id: existing.id },
          data: {
            name: raw.name.trim(),
            tags: {
              deleteMany: {}, // Clear current tags first
              create: tagConnections,
            },
          },
        });
        updatedCount++;
      } else {
        // Create new contact
        await prisma.contact.create({
          data: {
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
    await prisma.contact.delete({
      where: { id },
    });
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
    if (!id) throw new Error('Contact ID is required');
    if (!data.name.trim()) throw new Error('Name cannot be empty');
    if (!data.phone.trim()) throw new Error('Phone number cannot be empty');

    const sanitizedPhone = sanitizePhoneNumber(data.phone.trim());

    // Resolve tag IDs from tag names (upsert each tag)
    const tagRecords = await Promise.all(
      data.tags.map((name) =>
        prisma.tag.upsert({
          where: { name: name.trim() },
          update: {},
          create: { name: name.trim() },
        })
      )
    );

    // Update name + phone; replace all tag links atomically
    await prisma.contact.update({
      where: { id },
      data: {
        name: data.name.trim(),
        phone: sanitizedPhone,
        tags: {
          // Delete all existing ContactTag rows then reconnect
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
    const tags = await prisma.tag.findMany({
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
    const trimmed = name.trim();
    if (!trimmed) throw new Error('Tag name cannot be empty');

    const tag = await prisma.tag.upsert({
      where: { name: trimmed },
      update: {},
      create: { name: trimmed },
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
    await prisma.tag.delete({
      where: { id },
    });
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

    // 3. Upsert into database with appropriate tags
    const tagSynced = await prisma.tag.upsert({
      where: { name: 'Synced (WhatsApp)' },
      update: {},
      create: { name: 'Synced (WhatsApp)' },
    });

    const tagGroup = await prisma.tag.upsert({
      where: { name: 'Group (WhatsApp)' },
      update: {},
      create: { name: 'Group (WhatsApp)' },
    });

    let syncedContactsCount = 0;
    let syncedGroupsCount = 0;

    // Process contacts
    for (const c of whatsappContacts) {
      if (!c.jid) continue;
      const phoneJid = typeof c.jid === 'string' ? c.jid : (c.jid as any).toString();
      const displayName = c.name || phoneJid.split('@')[0];

      // Upsert contact
      const contact = await prisma.contact.upsert({
        where: { phone: phoneJid },
        update: { name: displayName },
        create: {
          phone: phoneJid,
          name: displayName,
        },
      });

      // Link tag
      await prisma.contactTag.upsert({
        where: {
          contactId_tagId: {
            contactId: contact.id,
            tagId: tagSynced.id,
          },
        },
        update: {},
        create: {
          contactId: contact.id,
          tagId: tagSynced.id,
        },
      });

      syncedContactsCount++;
    }

    // Process groups
    for (const g of whatsappGroups) {
      if (!g.jid) continue;
      const groupJid = typeof g.jid === 'string' ? g.jid : (g.jid as any).toString();
      const groupName = g.name || 'Group ' + groupJid.split('@')[0];

      // Upsert group contact
      const contact = await prisma.contact.upsert({
        where: { phone: groupJid },
        update: { name: groupName },
        create: {
          phone: groupJid,
          name: groupName,
        },
      });

      // Link tag
      await prisma.contactTag.upsert({
        where: {
          contactId_tagId: {
            contactId: contact.id,
            tagId: tagGroup.id,
          },
        },
        update: {},
        create: {
          contactId: contact.id,
          tagId: tagGroup.id,
        },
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
    await prisma.contact.deleteMany();
    revalidatePath('/contacts');
    return { success: true };
  } catch (error: any) {
    console.error('deleteAllContacts error:', error);
    return { success: false, error: error.message };
  }
}
