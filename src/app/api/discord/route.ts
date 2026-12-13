import { NextResponse } from 'next/server';
import {
  getCurrentBuildInfo,
  maskToken,
  readDiscordConfig,
  sendTestDiscordPing,
  writeDiscordConfig,
} from '@/lib/discord-notifier';
import {
  getDiscordGatewayStatus,
  restartDiscordGateway,
  stopDiscordGateway,
} from '@/lib/discord-gateway';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const config = readDiscordConfig();
    const build = getCurrentBuildInfo();
    const gw = getDiscordGatewayStatus();
    return NextResponse.json({
      enabled: config.enabled,
      hasToken: Boolean(config.botToken),
      tokenPreview: maskToken(config.botToken),
      channelId: config.channelId || '',
      currentVersion: build.version,
      buildSha: build.buildSha,
      lastAnnouncedVersion: config.lastAnnouncedVersion || null,
      lastAlertAt: config.lastAlertAt || null,
      lastAlertStatus: config.lastAlertStatus || null,
      botOnline: gw.botOnline,
      botTag: gw.botTag,
      gatewayError: gw.gatewayError,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const action = body?.action || 'save';
    const existing = readDiscordConfig();
    const build = getCurrentBuildInfo();

    if (action === 'clear') {
      writeDiscordConfig({
        enabled: false,
        botToken: '',
        channelId: '',
      });
      stopDiscordGateway();
      return NextResponse.json({ ok: true, message: 'Discord bot configuration cleared.' });
    }

    const incomingToken = typeof body?.botToken === 'string' ? body.botToken.trim() : '';
    const incomingChannel = typeof body?.channelId === 'string' ? body.channelId.trim() : existing.channelId;
    const enabled = body?.enabled !== undefined ? Boolean(body.enabled) : true;
    const finalToken = incomingToken || existing.botToken;

    if (action === 'save') {
      writeDiscordConfig({
        ...existing,
        enabled,
        botToken: finalToken,
        channelId: incomingChannel,
        // Seed current build ID on initial configuration so the *next* Watchtower deploy fires the alert
        lastAnnouncedBuild: existing.lastAnnouncedBuild || build.buildId,
        lastAnnouncedVersion: existing.lastAnnouncedVersion || build.version,
      });

      restartDiscordGateway();
      const updated = readDiscordConfig();
      const gw = getDiscordGatewayStatus();
      return NextResponse.json({
        ok: true,
        message: 'Discord bot settings saved. Connecting bot for /version command...',
        config: {
          enabled: updated.enabled,
          hasToken: Boolean(updated.botToken),
          tokenPreview: maskToken(updated.botToken),
          channelId: updated.channelId,
          currentVersion: build.version,
          buildSha: build.buildSha,
          lastAlertAt: updated.lastAlertAt || null,
          lastAlertStatus: updated.lastAlertStatus || null,
          botOnline: gw.botOnline,
          botTag: gw.botTag,
          gatewayError: gw.gatewayError,
        },
      });
    }

    if (action === 'test') {
      // Persist any newly typed credentials before testing
      writeDiscordConfig({
        ...existing,
        enabled,
        botToken: finalToken,
        channelId: incomingChannel,
        lastAnnouncedBuild: existing.lastAnnouncedBuild || build.buildId,
        lastAnnouncedVersion: existing.lastAnnouncedVersion || build.version,
      });

      restartDiscordGateway();
      const result = await sendTestDiscordPing(finalToken, incomingChannel);
      const refreshed = readDiscordConfig();
      const gw = getDiscordGatewayStatus();
      return NextResponse.json(
        {
          ok: result.ok,
          message: result.ok
            ? `Test alert sent to Discord (${result.version})! /version slash command is also active.`
            : result.error || 'Failed to send test ping.',
          config: {
            enabled: refreshed.enabled,
            hasToken: Boolean(refreshed.botToken),
            tokenPreview: maskToken(refreshed.botToken),
            channelId: refreshed.channelId,
            currentVersion: build.version,
            buildSha: build.buildSha,
            lastAlertAt: refreshed.lastAlertAt || null,
            lastAlertStatus: refreshed.lastAlertStatus || null,
            botOnline: gw.botOnline,
            botTag: gw.botTag,
            gatewayError: gw.gatewayError,
          },
        },
        { status: result.ok ? 200 : 400 }
      );
    }

    return NextResponse.json({ ok: false, message: 'Unknown action.' }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}
