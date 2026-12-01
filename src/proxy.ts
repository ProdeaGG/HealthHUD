import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * Automatically route legacy browsers (such as Amazon Fire Tablet System WebView
 * running Chromium < 111, older iPads on Safari < 16.4, or Firefox < 111) from `/`
 * to `/kiosk`, which uses server-rendered classic HTML/CSS instead of Tailwind v4
 * (`@layer`/`oklch()`) and Next.js 16 Chrome 111+ client bundles.
 */
function isLegacyBrowser(ua: string): boolean {
  if (!ua) return false;

  // Chromium / Android WebView / Amazon Silk / Fully Kiosk / Edge
  const chromeMatch = ua.match(/Chrome\/(\d+)/i);
  if (chromeMatch) {
    const major = parseInt(chromeMatch[1], 10);
    if (!isNaN(major) && major < 111) {
      return true;
    }
    return false;
  }

  // Very old Amazon Silk without Chrome token
  if (/Silk\//i.test(ua)) {
    return true;
  }

  // Firefox < 111
  const ffMatch = ua.match(/Firefox\/(\d+)/i);
  if (ffMatch) {
    const major = parseInt(ffMatch[1], 10);
    if (!isNaN(major) && major < 111) {
      return true;
    }
    return false;
  }

  // Safari < 16.4 (older iPads / iOS wall tablets)
  if (/Safari\//i.test(ua) && !/Chrome|Chromium|Android/i.test(ua)) {
    const verMatch = ua.match(/Version\/(\d+)(?:\.(\d+))?/i);
    if (verMatch) {
      const major = parseInt(verMatch[1], 10);
      const minor = parseInt(verMatch[2] || '0', 10);
      if (!isNaN(major) && (major < 16 || (major === 16 && minor < 4))) {
        return true;
      }
    }
  }

  return false;
}

export function proxy(request: NextRequest) {
  if (request.nextUrl.searchParams.get('full') === '1') {
    return NextResponse.next();
  }

  const ua = request.headers.get('user-agent') || '';
  if (isLegacyBrowser(ua)) {
    const kioskUrl = new URL('/kiosk', request.url);
    return NextResponse.redirect(kioskUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: '/',
};
