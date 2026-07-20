import { cookies } from 'next/headers';
import { prisma } from '@/lib/prisma';

/**
 * Decode JWT token dari cookie dan kembalikan `sub` (user ID).
 * Mengembalikan string kosong jika tidak terautentikasi.
 */
export function getUserIdFromCookie(): string {
  try {
    const cookieStore = cookies();
    const token = cookieStore.get('token')?.value;
    if (!token) return '';

    const parts = token.split('.');
    if (parts.length !== 3) return '';
    const payloadDecoded = Buffer.from(parts[1], 'base64').toString('utf-8');
    const claims = JSON.parse(payloadDecoded);
    return claims.sub || '';
  } catch (e) {
    console.error('Failed to parse JWT payload from cookie:', e);
    return '';
  }
}

/**
 * Ambil deviceId yang terhubung ke user yang sedang login.
 * Mengembalikan null jika user belum memetakan device.
 */
export async function getOwnedDeviceId(userId: string): Promise<string | null> {
  if (!userId) return null;
  const mapping = await prisma.whatsappDeviceMapping.findUnique({
    where: { userId },
  });
  return mapping?.deviceId ?? null;
}
