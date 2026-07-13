'use server';

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8610';

export async function getDevices() {
  try {
    const res = await fetch(`${BACKEND_URL}/devices`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
    const data = await res.json();
    return { success: true, data: data.results || [] };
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
    return { success: true, data: data.results };
  } catch (error: any) {
    console.error('createDevice error:', error);
    return { success: false, error: error.message };
  }
}

export async function deleteDevice(deviceId: string) {
  try {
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
