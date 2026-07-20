'use server';

import { prisma } from '@/lib/prisma';
import { getUserIdFromCookie, getOwnedDeviceId } from '@/lib/auth';

const BACKEND_URL = 'http://localhost:8610';

export async function getOverviewStats() {
  try {
    const userId = getUserIdFromCookie();
    if (!userId) {
      return {
        success: false,
        error: 'Unauthorized',
      };
    }

    const ownedDeviceId = await getOwnedDeviceId(userId);

    // 1. Check device status
    let deviceStatus = 'disconnected';
    let isConnected = false;
    if (ownedDeviceId) {
      try {
        const res = await fetch(`${BACKEND_URL}/devices`, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          const allDevices: any[] = data.results || [];
          const matched = allDevices.find((d) => d.id === ownedDeviceId);
          if (matched) {
            isConnected = matched.connected;
            deviceStatus = matched.connected ? 'connected' : 'disconnected';
          }
        }
      } catch (err) {
        console.error('Failed to fetch devices from engine:', err);
      }
    }

    // 2. Count contacts
    const contactsCount = await prisma.contact.count({
      where: { userId },
    });

    // 3. Count pending/sent in queue for this device
    let pendingQueueCount = 0;
    let sentQueueCount = 0;
    if (ownedDeviceId) {
      pendingQueueCount = await prisma.broadcastQueue.count({
        where: {
          deviceId: ownedDeviceId,
          status: 'PENDING',
        },
      });

      sentQueueCount = await prisma.broadcastQueue.count({
        where: {
          deviceId: ownedDeviceId,
          status: 'SENT',
        },
      });
    }

    return {
      success: true,
      stats: {
        activeChannels: isConnected ? 1 : 0,
        deviceStatus,
        contactsCount,
        pendingQueueCount,
        sentQueueCount,
        deviceId: ownedDeviceId || 'None',
      },
    };
  } catch (error: any) {
    console.error('getOverviewStats error:', error);
    return { success: false, error: error.message };
  }
}
