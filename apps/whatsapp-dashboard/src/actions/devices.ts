'use server';

import { prisma } from '@/lib/prisma';
import { getUserIdFromCookie, getOwnedDeviceId } from '@/lib/auth';

const BACKEND_URL = 'http://localhost:8610';


export async function getDevices() {
  try {
    const userId = getUserIdFromCookie();
    if (!userId) {
      return { success: true, data: [] };
    }

    // Ambil device ID yang dimiliki user ini dari Prisma
    const mapping = await prisma.whatsappDeviceMapping.findUnique({
      where: { userId },
    });

    // Jika tidak ada mapping, user belum punya device
    if (!mapping) {
      return { success: true, data: [] };
    }

    // Ambil semua device dari engine, lalu filter hanya milik user ini
    const res = await fetch(`${BACKEND_URL}/devices`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
    const data = await res.json();

    const allDevices: any[] = data.results || [];
    const ownedDevices = allDevices.filter((d) => d.id === mapping.deviceId);

    return { success: true, data: ownedDevices };
  } catch (error: any) {
    console.error('getDevices error:', error);
    return { success: false, error: error.message };
  }
}


export async function registerDeviceWebhook(deviceId: string) {
  try {
    const webhookUrl = 'http://host.docker.internal:7502/api/webhook';
    const res = await fetch(`${BACKEND_URL}/devices/${encodeURIComponent(deviceId)}/webhook`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        webhook_url: webhookUrl,
        webhook_events: 'message',
        webhook_insecure_skip_verify: true,
      }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.message || `HTTP error! status: ${res.status}`);
    }
    return { success: true };
  } catch (error: any) {
    console.error(`Failed to register webhook for device ${deviceId}:`, error.message);
    return { success: false, error: error.message };
  }
}

export async function createDevice(deviceId: string) {
  try {
    const userId = getUserIdFromCookie();
    if (!userId) {
      throw new Error('Unauthorized: Session has expired or is invalid');
    }

    const res = await fetch(`${BACKEND_URL}/devices`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ device_id: deviceId }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.message || `HTTP error! status: ${res.status}`);
    }
    const data = await res.json();

    // Map this device to the logged-in user in Prisma database
    await prisma.whatsappDeviceMapping.upsert({
      where: { userId },
      update: { deviceId },
      create: { userId, deviceId },
    });

    return { success: true, data: data.results };
  } catch (error: any) {
    console.error('createDevice error:', error);
    return { success: false, error: error.message };
  }
}

export async function deleteDevice(deviceId: string) {
  try {
    const userId = getUserIdFromCookie();
    if (!userId) {
      throw new Error('Unauthorized: Session has expired or is invalid');
    }

    // Verify ownership first
    const mapping = await prisma.whatsappDeviceMapping.findUnique({
      where: { userId },
    });

    if (mapping && mapping.deviceId === deviceId) {
      // Remove from prisma
      await prisma.whatsappDeviceMapping.delete({
        where: { userId },
      });
    }

    const res = await fetch(`${BACKEND_URL}/devices/${encodeURIComponent(deviceId)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.message || `HTTP error! status: ${res.status}`);
    }
    return { success: true };
  } catch (error: any) {
    console.error('deleteDevice error:', error);
    return { success: false, error: error.message };
  }
}

export async function getDeviceLogin(deviceId: string) {
  try {
    const res = await fetch(`${BACKEND_URL}/devices/${encodeURIComponent(deviceId)}/login`, {
      cache: 'no-store',
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.message || `HTTP error! status: ${res.status}`);
    }
    const data = await res.json();
    return { success: true, data: data.results };
  } catch (error: any) {
    console.error('getDeviceLogin error:', error);
    return { success: false, error: error.message };
  }
}

export async function logoutDevice(deviceId: string) {
  try {
    const res = await fetch(`${BACKEND_URL}/devices/${encodeURIComponent(deviceId)}/logout`, {
      method: 'POST',
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.message || `HTTP error! status: ${res.status}`);
    }
    return { success: true };
  } catch (error: any) {
    console.error('logoutDevice error:', error);
    return { success: false, error: error.message };
  }
}
