import { NextResponse } from 'next/server';
import { getChatbotRules } from '@/actions/chatbot';
import { getDevices } from '@/actions/devices';

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8610';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    
    // Check if the event is a message, incoming (not from me), and contains body text
    if (body.event === 'message' && body.payload && !body.payload.is_from_me) {
      const incomingText = (body.payload.body || '').trim().toLowerCase();
      const sender = body.payload.from;
      const deviceId = body.device_id;

      if (incomingText && sender && deviceId) {
        const [rules, devicesRes] = await Promise.all([
          getChatbotRules(),
          getDevices(),
        ]);
        
        let targetSlotId = deviceId;
        if (devicesRes.success && devicesRes.data) {
          const matchedDevice = devicesRes.data.find(
            (d: any) => d.jid === deviceId || d.id === deviceId
          );
          if (matchedDevice) {
            targetSlotId = matchedDevice.id;
          }
        }

        // Find matching rule (case-insensitive keyword matching and deviceId matching)
        const matchedRule = rules.find((rule) => {
          const deviceMatch = !rule.deviceId || rule.deviceId === 'all' || rule.deviceId === targetSlotId;
          if (!deviceMatch) return false;
          
          const kw = rule.keyword.trim().toLowerCase();
          return incomingText.includes(kw);
        });

        if (matchedRule) {
          console.log(`Webhook matched keyword "${matchedRule.keyword}" from "${sender}". Dispatching reply...`);
          
          const res = await fetch(`${BACKEND_URL}/send/message?device_id=${encodeURIComponent(deviceId)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              phone: sender,
              message: matchedRule.replyText,
            }),
          });
          
          if (!res.ok) {
            console.error('Failed to send chatbot reply. HTTP status:', res.status);
          } else {
            console.log('Chatbot auto-reply successfully sent');
          }
        }
      }
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Webhook route error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
