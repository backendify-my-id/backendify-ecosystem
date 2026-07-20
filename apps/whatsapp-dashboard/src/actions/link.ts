'use server';

export async function fetchLinkMetadata(urlStr: string) {
  try {
    let cleanUrl = urlStr.trim();
    if (!/^https?:\/\//i.test(cleanUrl)) {
      cleanUrl = 'http://' + cleanUrl;
    }

    const parsedUrl = new URL(cleanUrl);
    
    const res = await fetch(parsedUrl.toString(), {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/100.0.0.0 Safari/537.36',
      },
      next: { revalidate: 600 } // Cache results for 10 minutes
    });

    if (!res.ok) {
      throw new Error(`Failed to fetch URL: HTTP ${res.status}`);
    }

    const html = await res.text();

    const getMetaTag = (property: string): string => {
      // RegEx checks matching either property="..." or name="..." with content="..." inside meta tags
      const match = html.match(new RegExp(`<meta[^>]*(?:property|name)=["']${property}["'][^>]*content=["']([^"']+)["']`, 'i'))
        || html.match(new RegExp(`<meta[^>*]*content=["']([^"']+)["'][^>]*(?:property|name)=["']${property}["']`, 'i'));
      return match ? match[1] : '';
    };

    const getTitle = (): string => {
      const match = html.match(/<title[^>]*>([^<]+)<\/title>/i);
      return match ? match[1] : '';
    };

    const title = getMetaTag('og:title') || getTitle() || parsedUrl.hostname;
    const description = getMetaTag('og:description') || getMetaTag('description') || 'No description available';
    const image = getMetaTag('og:image') || '';
    const siteName = getMetaTag('og:site_name') || parsedUrl.hostname;

    return {
      success: true,
      metadata: {
        title: title.trim(),
        description: description.trim(),
        image: image.trim(),
        siteName: siteName.trim(),
        url: parsedUrl.toString(),
      }
    };
  } catch (err: any) {
    console.error('fetchLinkMetadata error:', err.message);
    return { success: false, error: err.message };
  }
}
