export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8600';
export const PORTAL_URL = process.env.NEXT_PUBLIC_PORTAL_URL || 'http://localhost:8601';

// Global fetch hook to automatically clean double /api segments from gateway URLs
const g = globalThis as any;
if (g && g.fetch) {
  const originalFetch = g.fetch;
  g.fetch = async function (input: any, init: any) {
    let urlStr = '';
    if (typeof input === 'string') {
      urlStr = input;
    } else if (input instanceof URL) {
      urlStr = input.toString();
    } else if (input && input.url) {
      urlStr = input.url;
    }

    if (urlStr && urlStr.includes('/api/auth/api/')) {
      const cleanUrl = urlStr.replace('/api/auth/api/', '/api/auth/');
      if (typeof input === 'string') {
        input = cleanUrl;
      } else if (input instanceof URL) {
        input = new URL(cleanUrl);
      } else {
        input = new Request(cleanUrl, input);
      }
    }
    return originalFetch(input, init);
  };
}
