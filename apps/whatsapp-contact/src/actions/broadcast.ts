'use server';

import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8610';

interface BroadcastOptions {
  deviceId: string;
  recipientMode: 'single' | 'tag' | 'group';
  recipientValue: string;
  messageText: string;
  mediaUrl?: string;
  mediaType?: string;
}

export async function addMessagesToQueue(options: BroadcastOptions) {
  try {
    const { deviceId, recipientMode, recipientValue, messageText, mediaUrl, mediaType } = options;

    if (!deviceId) throw new Error('Sender Device ID is required');
    if (!messageText.trim() && !mediaUrl) throw new Error('Message text or media is required');

    let recipients: { phone: string; name: string }[] = [];

    if (recipientMode === 'single') {
      // Single phone JID
      // Format number to JID first
      let cleaned = recipientValue.replace(/\D/g, '');
      if (cleaned.startsWith('0')) cleaned = '62' + cleaned.slice(1);
      else if (cleaned.startsWith('8')) cleaned = '62' + cleaned;
      if (!cleaned.endsWith('@s.whatsapp.net') && !cleaned.endsWith('@g.us')) {
        cleaned = cleaned + '@s.whatsapp.net';
      }

      // Check if we have their name in database, default to phone JID if missing
      const contact = await prisma.contact.findUnique({
        where: { phone: cleaned },
      });

      recipients.push({
        phone: cleaned,
        name: contact ? contact.name : cleaned.split('@')[0],
      });
    } else if (recipientMode === 'tag') {
      // Find all contacts linked to tagId
      const contacts = await prisma.contact.findMany({
        where: {
          tags: {
            some: {
              tagId: recipientValue,
            },
          },
        },
      });

      if (contacts.length === 0) {
        throw new Error('No contacts found under this label segment');
      }

      recipients = contacts.map((c) => ({
        phone: c.phone,
        name: c.name,
      }));
    } else if (recipientMode === 'group') {
      // Group JID
      recipients.push({
        phone: recipientValue, // e.g. 12036321321@g.us
        name: 'Group Broadcast',
      });
    }

    // Create BroadcastQueue records
    const queueData = recipients.map((r) => {
      // Replace placeholder immediately or save template
      let personalizedText = messageText;
      personalizedText = personalizedText.replace(/{{nama}}/gi, r.name);
      personalizedText = personalizedText.replace(/{{phone}}/gi, r.phone.split('@')[0]);

      return {
        deviceId,
        recipientPhone: r.phone,
        messageText: personalizedText,
        mediaUrl: mediaUrl || null,
        mediaType: mediaType || null,
        status: 'PENDING',
      };
    });

    await prisma.broadcastQueue.createMany({
      data: queueData,
    });

    revalidatePath('/broadcast');
    return { success: true, count: queueData.length };
  } catch (error: any) {
    console.error('addMessagesToQueue error:', error);
    return { success: false, error: error.message };
  }
}

export async function getQueue(options?: { status?: string; page?: number; limit?: number }) {
  try {
    const status = options?.status || 'all';
    const page = options?.page || 1;
    const limit = options?.limit || 10;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (status && status !== 'all') {
      where.status = status;
    }

    const [queue, total] = await Promise.all([
      prisma.broadcastQueue.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.broadcastQueue.count({ where }),
    ]);

    return {
      success: true,
      queue: queue.map((q) => ({
        id: q.id,
        deviceId: q.deviceId,
        recipientPhone: q.recipientPhone,
        messageText: q.messageText,
        mediaUrl: q.mediaUrl,
        mediaType: q.mediaType,
        status: q.status,
        errorMessage: q.errorMessage,
        scheduledAt: q.scheduledAt.toISOString(),
        sentAt: q.sentAt ? q.sentAt.toISOString() : null,
        createdAt: q.createdAt.toISOString(),
      })),
      total,
      pages: Math.ceil(total / limit),
    };
  } catch (error: any) {
    console.error('getQueue error:', error);
    return { success: false, error: error.message, queue: [], total: 0, pages: 1 };
  }
}

export async function clearQueue(status?: string) {
  try {
    const where: any = {};
    if (status && status !== 'all') {
      where.status = status;
    }

    await prisma.broadcastQueue.deleteMany({ where });
    revalidatePath('/broadcast');
    return { success: true };
  } catch (error: any) {
    console.error('clearQueue error:', error);
    return { success: false, error: error.message };
  }
}

// Safely dispatches a single queue item to Go-WhatsApp REST API
export async function processNextQueueItem(minDelay: number, maxDelay: number) {
  let item = null;
  try {
    // 1. Get next pending item
    item = await prisma.broadcastQueue.findFirst({
      where: { status: 'PENDING' },
      orderBy: { createdAt: 'asc' },
    });

    if (!item) {
      return { success: true, processed: false, message: 'Queue is empty' };
    }

    // 2. Mark as SENDING immediately to prevent duplicate runs
    await prisma.broadcastQueue.update({
      where: { id: item.id },
      data: { status: 'SENDING' },
    });

    // 3. Process dispatching based on media attachment
    let responseStatus = '';
    let isSuccess = false;
    let errorDetail = '';

    const queryParams = `?device_id=${encodeURIComponent(item.deviceId)}`;

    if (item.mediaUrl && item.mediaType) {
      // Media message dispatch
      const endpoint = item.mediaType === 'image' ? '/send/image' : '/send/file';
      const payloadKey = item.mediaType === 'image' ? 'image_url' : 'file_url';

      const res = await fetch(`${BACKEND_URL}${endpoint}${queryParams}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: item.recipientPhone,
          caption: item.messageText,
          [payloadKey]: item.mediaUrl,
        }),
      });

      const data = await res.json().catch(() => ({}));
      isSuccess = res.ok && data.code === 'SUCCESS';
      responseStatus = data.message || `HTTP ${res.status}`;
      errorDetail = isSuccess ? '' : data.message || `HTTP ${res.status}`;
    } else {
      // Plain text message dispatch
      const res = await fetch(`${BACKEND_URL}/send/message${queryParams}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: item.recipientPhone,
          message: item.messageText,
        }),
      });

      const data = await res.json().catch(() => ({}));
      isSuccess = res.ok && data.code === 'SUCCESS';
      responseStatus = data.message || `HTTP ${res.status}`;
      errorDetail = isSuccess ? '' : data.message || `HTTP ${res.status}`;
    }

    // 4. Update status based on delivery response
    await prisma.broadcastQueue.update({
      where: { id: item.id },
      data: {
        status: isSuccess ? 'SENT' : 'FAILED',
        sentAt: isSuccess ? new Date() : null,
        errorMessage: isSuccess ? null : errorDetail,
      },
    });

    // 5. Apply random sleep interval (anti-ban protection)
    const randomSec = Math.floor(Math.random() * (maxDelay - minDelay + 1)) + minDelay;
    await new Promise((resolve) => setTimeout(resolve, randomSec * 1000));

    return {
      success: true,
      processed: true,
      itemId: item.id,
      recipient: item.recipientPhone,
      status: isSuccess ? 'SENT' : 'FAILED',
      delayApplied: randomSec,
    };
  } catch (error: any) {
    console.error('processNextQueueItem error:', error);
    if (item) {
      // Reset status to FAILED
      await prisma.broadcastQueue.update({
        where: { id: item.id },
        data: { status: 'FAILED', errorMessage: error.message },
      }).catch(() => {});
    }
    return { success: false, error: error.message };
  }
}
