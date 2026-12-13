import fs from 'fs';
import path from 'path';
import pkg from '../../package.json';

export type DiscordBotConfig = {
  enabled: boolean;
  botToken: string;
  channelId: string;
  lastAnnouncedBuild?: string;
  lastAnnouncedVersion?: string;
  lastAlertAt?: string;
  lastAlertStatus?: string;
};

export type BuildInfo = {
  version: string;
  buildSha: string;
  buildMessage: string;
  buildId: string;
};

function getConfigPath(): string {
  // Inside Docker container, /data is the persistent mounted volume next to /data/dev.db
  if (fs.existsSync('/data')) {
    return '/data/discord-bot.json';
  }
  return path.join(process.cwd(), 'data', 'discord-bot.json');
}

export function getCurrentBuildInfo(): BuildInfo {
  const rawVersion = (pkg as { version?: string }).version || '0.0.0';
  const version = rawVersion.startsWith('v') ? rawVersion : `v${rawVersion}`;
  const buildSha = (process.env.HEALTHHUD_BUILD_SHA || '').trim().slice(0, 7);
  const buildMessage = (process.env.HEALTHHUD_BUILD_MESSAGE || '').trim().split('\n')[0].slice(0, 240);
  const buildId = buildSha ? `${version}+${buildSha}` : version;
  return { version, buildSha, buildMessage, buildId };
}

export function readDiscordConfig(): DiscordBotConfig {
  const envToken = (process.env.DISCORD_BOT_TOKEN || '').trim();
  const envChannel = (process.env.DISCORD_CHANNEL_ID || '').trim();

  const defaults: DiscordBotConfig = {
    enabled: Boolean(envToken && envChannel),
    botToken: envToken,
    channelId: envChannel,
  };

  try {
    const filePath = getConfigPath();
    if (!fs.existsSync(filePath)) {
      return defaults;
    }
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<DiscordBotConfig>;
    return {
      enabled: parsed.enabled !== undefined ? Boolean(parsed.enabled) : defaults.enabled,
      botToken: (parsed.botToken ?? envToken).trim(),
      channelId: (parsed.channelId ?? envChannel).trim(),
      lastAnnouncedBuild: parsed.lastAnnouncedBuild,
      lastAnnouncedVersion: parsed.lastAnnouncedVersion,
      lastAlertAt: parsed.lastAlertAt,
      lastAlertStatus: parsed.lastAlertStatus,
    };
  } catch (err) {
    console.error('[DiscordNotifier] Failed reading config:', err);
    return defaults;
  }
}

export function writeDiscordConfig(config: DiscordBotConfig): void {
  const filePath = getConfigPath();
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(filePath, JSON.stringify(config, null, 2), 'utf-8');
}

export function maskToken(token: string): string {
  if (!token) return '';
  if (token.length <= 10) return '••••••••';
  return `${token.slice(0, 4)}••••••••${token.slice(-4)}`;
}

type DiscordEmbed = {
  title: string;
  description?: string;
  color: number;
  fields?: Array<{ name: string; value: string; inline?: boolean }>;
  footer?: { text: string };
  timestamp?: string;
};

async function postDiscordEmbed(
  botToken: string,
  channelId: string,
  embed: DiscordEmbed
): Promise<{ ok: boolean; error?: string }> {
  const cleanToken = botToken.trim().replace(/^Bot\s+/i, '');
  const cleanChannel = channelId.trim();

  if (!cleanToken) {
    return { ok: false, error: 'Missing Discord Bot Token.' };
  }
  if (!/^\d{15,22}$/.test(cleanChannel)) {
    return { ok: false, error: 'Channel ID should be a 17–20 digit number (right-click channel -> Copy Channel ID).' };
  }

  try {
    const res = await fetch(`https://discord.com/api/v10/channels/${cleanChannel}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bot ${cleanToken}`,
        'Content-Type': 'application/json',
        'User-Agent': 'HealthHUD-Bot (https://github.com/ProdeaGG/HealthHUD, 1.0)',
      },
      body: JSON.stringify({ embeds: [embed] }),
    });

    if (res.ok) {
      return { ok: true };
    }

    let detail = '';
    try {
      const errJson = (await res.json()) as { message?: string; code?: number };
      detail = errJson.message ? `${errJson.message} (code ${errJson.code ?? res.status})` : `HTTP ${res.status}`;
    } catch {
      detail = `HTTP ${res.status}`;
    }

    if (res.status === 401) {
      return { ok: false, error: `Invalid Bot Token (${detail}). Reset & re-copy from Discord Developer Portal -> Bot.` };
    }
    if (res.status === 403) {
      return { ok: false, error: `Missing Permissions (${detail}). Ensure the bot has View Channel, Send Messages, and Embed Links in that channel.` };
    }
    if (res.status === 404) {
      return { ok: false, error: `Channel not found (${detail}). Double-check the Channel ID and confirm the bot is in that server.` };
    }

    return { ok: false, error: `Discord API error: ${detail}` };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: `Network error reaching Discord: ${msg}` };
  }
}

export async function sendTestDiscordPing(
  overrideToken?: string,
  overrideChannelId?: string
): Promise<{ ok: boolean; error?: string; version: string }> {
  const config = readDiscordConfig();
  const build = getCurrentBuildInfo();
  const token = (overrideToken || config.botToken || '').trim();
  const channelId = (overrideChannelId || config.channelId || '').trim();

  const fields: Array<{ name: string; value: string; inline?: boolean }> = [
    { name: 'Live Version', value: `\`${build.version}\``, inline: true },
    { name: 'Status', value: 'Online & Watching', inline: true },
  ];
  if (build.buildSha) {
    fields.push({ name: 'Build Commit', value: `\`${build.buildSha}\``, inline: true });
  }

  const result = await postDiscordEmbed(token, channelId, {
    title: 'HealthHUD Bot Connected',
    description:
      'Your custom Discord bot is linked to HealthHUD! You will automatically get a ping in this channel whenever Watchtower deploys a new build.',
    color: 0x60a5fa,
    fields,
    footer: { text: 'HealthHUD Auto-Update Notifier • Test Ping' },
    timestamp: new Date().toISOString(),
  });

  const nowIso = new Date().toISOString();
  writeDiscordConfig({
    ...config,
    botToken: token || config.botToken,
    channelId: channelId || config.channelId,
    lastAlertAt: nowIso,
    lastAlertStatus: result.ok ? `OK: Test ping sent (${build.version})` : `ERR: ${result.error}`,
  });

  return { ...result, version: build.version };
}

export async function checkAndAnnounceVersionUpdate(): Promise<void> {
  const config = readDiscordConfig();
  if (!config.enabled || !config.botToken || !config.channelId) {
    return;
  }

  const build = getCurrentBuildInfo();
  if (config.lastAnnouncedBuild === build.buildId) {
    return;
  }

  const prevLabel = config.lastAnnouncedVersion || 'Initial Setup';
  const title =
    config.lastAnnouncedVersion && config.lastAnnouncedVersion !== build.version
      ? `HealthHUD Updated: ${config.lastAnnouncedVersion} -> ${build.version}`
      : `HealthHUD Deployed (${build.version})`;

  const fields: Array<{ name: string; value: string; inline?: boolean }> = [
    { name: 'Previous', value: `\`${prevLabel}\``, inline: true },
    { name: 'Live Version', value: `\`${build.version}\``, inline: true },
    { name: 'Status', value: 'Online & Ready', inline: true },
  ];
  if (build.buildSha) {
    fields.push({ name: 'Commit', value: `\`${build.buildSha}\``, inline: true });
  }

  const result = await postDiscordEmbed(config.botToken, config.channelId, {
    title,
    description:
      build.buildMessage ||
      'A new HealthHUD container image has started up and is live on your server.',
    color: 0x4ade80,
    fields,
    footer: { text: 'HealthHUD Auto-Update Notifier' },
    timestamp: new Date().toISOString(),
  });

  const nowIso = new Date().toISOString();
  if (result.ok) {
    console.log(`[DiscordNotifier] Announced update ${build.buildId} to channel ${config.channelId}`);
    writeDiscordConfig({
      ...config,
      lastAnnouncedBuild: build.buildId,
      lastAnnouncedVersion: build.version,
      lastAlertAt: nowIso,
      lastAlertStatus: `OK: Announced ${build.version}`,
    });
  } else {
    console.error(`[DiscordNotifier] Failed to announce update ${build.buildId}: ${result.error}`);
    writeDiscordConfig({
      ...config,
      lastAlertAt: nowIso,
      lastAlertStatus: `ERR: ${result.error}`,
    });
  }
}
