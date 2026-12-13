import { NextResponse } from 'next/server';
import { getCurrentBuildInfo } from '@/lib/discord-notifier';
import releaseNotes from '../../../../release-notes.json';

export const dynamic = 'force-dynamic';

const STARTED_AT = Date.now();

export async function GET() {
  const build = getCurrentBuildInfo();
  const uptimeSeconds = Math.floor((Date.now() - STARTED_AT) / 1000);

  return NextResponse.json({
    version: build.version,
    buildSha: build.buildSha || null,
    buildMessage: build.buildMessage || null,
    uptimeSeconds,
    startedAt: new Date(STARTED_AT).toISOString(),
    releaseNotes,
  });
}
