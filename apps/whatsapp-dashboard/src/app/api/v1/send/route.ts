import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

const ENGINE_URL = 'http://localhost:8610';

export async function POST(request: Request) {
  try {
    // 1. Extract User ID (Consumer ID) sent by the API Gateway
    const userId = request.headers.get('x-consumer-id');
    if (!userId) {
      return NextResponse.json(
        { error: 'Unauthorized: Missing Consumer User ID header' },
        { status: 401 }
      );
    }

    // 2. Parse payload body
    const body = await request.json();
    const { phone, message } = body;
    if (!phone || !message) {
      return NextResponse.json(
        { error: 'Bad Request: Both phone and message fields are required' },
        { status: 400 }
      );
    }

    // 3. Find connected device mapping for this user
    const mapping = await prisma.whatsappDeviceMapping.findUnique({
      where: { userId },
    });

    if (!mapping || !mapping.deviceId) {
      return NextResponse.json(
        { error: 'Not Found: No WhatsApp session device linked to this account' },
        { status: 404 }
      );
    }

    // 4. Send request to Go-WhatsApp engine directly
    const engineRes = await fetch(
      `${ENGINE_URL}/send/message?device_id=${encodeURIComponent(mapping.deviceId)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, message }),
      }
    );

    const data = await engineRes.json().catch(() => ({}));
    return NextResponse.json(data, { status: engineRes.status });

  } catch (error: any) {
    console.error('Next.js API V1 Send error:', error);
    return NextResponse.json(
      { error: error.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}
