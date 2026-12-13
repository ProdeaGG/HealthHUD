import WebSocket from 'ws';
import { PrismaClient } from '@prisma/client';
import {
  buildTerminalPatchDescription,
  getCurrentBuildInfo,
  readDiscordConfig,
} from './discord-notifier';

const GATEWAY_URL = 'wss://gateway.discord.gg/?v=10&encoding=json';
const SERVER_STARTED_AT = Date.now();
const prisma = new PrismaClient();

const SLASH_COMMANDS = [
  {
    name: 'version',
    description: 'Check live HealthHUD server version, uptime, sync status & patch notes',
    type: 1,
  },
];

type GatewayState = {
  ws: WebSocket | null;
  heartbeatTimer: ReturnType<typeof setInterval> | null;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  seq: number | null;
  ackReceived: boolean;
  running: boolean;
  connected: boolean;
  botTag: string;
  applicationId: string;
  registeredGuilds: Set<string>;
  reconnectAttempts: number;
  activeToken: string;
  lastError: string | null;
};

declare global {
  // eslint-disable-next-line no-var
  var __healthhudDiscordGateway: GatewayState | undefined;
}

function getState(): GatewayState {
  if (!globalThis.__healthhudDiscordGateway) {
    globalThis.__healthhudDiscordGateway = {
      ws: null,
      heartbeatTimer: null,
      reconnectTimer: null,
      seq: null,
      ackReceived: true,
      running: false,
      connected: false,
      botTag: '',
      applicationId: '',
      registeredGuilds: new Set<string>(),
      reconnectAttempts: 0,
      activeToken: '',
      lastError: null,
    };
  }
  return globalThis.__healthhudDiscordGateway;
}

function formatUptime(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function fmtShortDate(dt: Date | null | undefined): string {
  if (!dt) return 'Never';
  try {
    return new Date(dt).toLocaleString('en-US', {
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return 'Never';
  }
}

async function registerSlashCommands(
  token: string,
  applicationId: string,
  guildIds: string[]
): Promise<void> {
  if (!applicationId || !token) return;
  const headers = {
    Authorization: `Bot ${token}`,
    'Content-Type': 'application/json',
    'User-Agent': 'HealthHUD-Bot (https://github.com/ProdeaGG/HealthHUD, 1.0)',
  };

  // Register guild commands for instant availability in the user's server
  for (const guildId of guildIds) {
    if (!guildId || getState().registeredGuilds.has(guildId)) continue;
    try {
      const res = await fetch(
        `https://discord.com/api/v10/applications/${applicationId}/guilds/${guildId}/commands`,
        {
          method: 'PUT',
          headers,
          body: JSON.stringify(SLASH_COMMANDS),
        }
      );
      if (res.ok) {
        getState().registeredGuilds.add(guildId);
        console.log(`[DiscordGateway] Registered /version slash command in guild ${guildId}`);
      } else {
        const txt = await res.text().catch(() => '');
        console.warn(`[DiscordGateway] Guild command registration (${guildId}) HTTP ${res.status}: ${txt}`);
      }
    } catch (err) {
      console.warn(`[DiscordGateway] Failed registering guild commands for ${guildId}:`, err);
    }
  }

  // Also register globally as a fallback
  try {
    await fetch(`https://discord.com/api/v10/applications/${applicationId}/commands`, {
      method: 'PUT',
      headers,
      body: JSON.stringify(SLASH_COMMANDS),
    });
  } catch {
    // Non-fatal
  }
}

async function handleVersionCommand(interactionId: string, interactionToken: string): Promise<void> {
  const build = getCurrentBuildInfo();
  const uptime = formatUptime(Date.now() - SERVER_STARTED_AT);

  let appleSync = 'Never';
  let withingsSync = 'Never';
  try {
    const settings = await prisma.settings.findUnique({ where: { id: 'global' } });
    appleSync = fmtShortDate(settings?.lastAppleSyncAt);
    withingsSync = fmtShortDate(settings?.lastWithingsDataAt || settings?.lastWithingsSyncAt);
  } catch {
    // Keep defaults if DB query fails
  }

  const extraStatusLine = `\`UPTIME\` ⏱️ ${uptime}  •  \`APPLE\` ${appleSync}  •  \`SCALE\` ${withingsSync}`;
  const description = buildTerminalPatchDescription({
    bannerText: `HEALTHHUD LIVE :: ${build.version}`,
    build,
    isTest: false,
    extraStatusLine,
  });

  const payload = {
    type: 4, // CHANNEL_MESSAGE_WITH_SOURCE
    data: {
      embeds: [
        {
          title: `⚡ HealthHUD Server Status (${build.version})`,
          description,
          color: 0x38bdf8,
          footer: { text: `HealthHUD Live Check • Uptime ${uptime}` },
          timestamp: new Date().toISOString(),
        },
      ],
    },
  };

  try {
    const res = await fetch(
      `https://discord.com/api/v10/interactions/${interactionId}/${interactionToken}/callback`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'HealthHUD-Bot (https://github.com/ProdeaGG/HealthHUD, 1.0)',
        },
        body: JSON.stringify(payload),
      }
    );
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      console.error(`[DiscordGateway] Failed replying to /version: HTTP ${res.status} ${txt}`);
    }
  } catch (err) {
    console.error('[DiscordGateway] Error replying to /version:', err);
  }
}

function cleanupTimers(state: GatewayState) {
  if (state.heartbeatTimer) {
    clearInterval(state.heartbeatTimer);
    state.heartbeatTimer = null;
  }
  if (state.reconnectTimer) {
    clearTimeout(state.reconnectTimer);
    state.reconnectTimer = null;
  }
}

function connect(token: string) {
  const state = getState();
  if (!state.running) return;

  cleanupTimers(state);
  if (state.ws) {
    try {
      state.ws.removeAllListeners();
      state.ws.terminate();
    } catch {
      // ignore
    }
    state.ws = null;
  }

  const cleanToken = token.trim().replace(/^Bot\s+/i, '');
  if (!cleanToken) {
    state.running = false;
    state.connected = false;
    return;
  }

  state.activeToken = cleanToken;
  state.seq = null;
  state.ackReceived = true;

  const ws = new WebSocket(GATEWAY_URL);
  state.ws = ws;

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString()) as {
        op: number;
        t?: string | null;
        s?: number | null;
        d?: any;
      };

      if (typeof msg.s === 'number') {
        state.seq = msg.s;
      }

      switch (msg.op) {
        case 10: {
          // HELLO
          const intervalMs = Number(msg.d?.heartbeat_interval) || 41250;
          state.ackReceived = true;

          // Send initial heartbeat after jitter, then every intervalMs
          const sendHeartbeat = () => {
            if (!state.ws || state.ws.readyState !== WebSocket.OPEN) return;
            if (!state.ackReceived) {
              console.warn('[DiscordGateway] Heartbeat ACK missed; reconnecting...');
              ws.terminate();
              return;
            }
            state.ackReceived = false;
            state.ws.send(JSON.stringify({ op: 1, d: state.seq }));
          };

          state.heartbeatTimer = setInterval(sendHeartbeat, intervalMs);

          const build = getCurrentBuildInfo();
          // IDENTIFY with intents: 0 (slash commands require zero privileged intents!)
          ws.send(
            JSON.stringify({
              op: 2,
              d: {
                token: cleanToken,
                intents: 0,
                properties: {
                  os: 'linux',
                  browser: 'HealthHUD',
                  device: 'HealthHUD',
                },
                presence: {
                  status: 'online',
                  activities: [
                    {
                      name: `HealthHUD ${build.version}`,
                      type: 3, // Watching
                    },
                  ],
                },
              },
            })
          );
          break;
        }
        case 11: {
          // HEARTBEAT ACK
          state.ackReceived = true;
          break;
        }
        case 1: {
          // Server requested immediate heartbeat
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ op: 1, d: state.seq }));
          }
          break;
        }
        case 7:
        case 9: {
          // Reconnect / Invalid Session
          ws.close();
          break;
        }
        case 0: {
          // DISPATCH
          if (msg.t === 'READY') {
            state.connected = true;
            state.reconnectAttempts = 0;
            state.lastError = null;
            state.applicationId = msg.d?.application?.id || '';
            const user = msg.d?.user;
            state.botTag = user?.username ? `@${user.username}` : 'Bot';
            const guildIds: string[] = Array.isArray(msg.d?.guilds)
              ? msg.d.guilds.map((g: { id?: string }) => g?.id).filter(Boolean)
              : [];
            console.log(
              `[DiscordGateway] Connected as ${state.botTag} (${guildIds.length} server(s))`
            );
            void registerSlashCommands(cleanToken, state.applicationId, guildIds);
          } else if (msg.t === 'GUILD_CREATE') {
            const guildId = msg.d?.id;
            if (guildId && state.applicationId) {
              void registerSlashCommands(cleanToken, state.applicationId, [guildId]);
            }
          } else if (msg.t === 'INTERACTION_CREATE') {
            const d = msg.d;
            if (d?.type === 2 && d?.data?.name === 'version' && d?.id && d?.token) {
              void handleVersionCommand(d.id, d.token);
            }
          }
          break;
        }
      }
    } catch (err) {
      console.error('[DiscordGateway] Message parse error:', err);
    }
  });

  ws.on('close', (code) => {
    state.connected = false;
    cleanupTimers(state);

    // Fatal auth/intent errors: stop retrying until user updates token
    if (code === 4004 || code === 4010 || code === 4011 || code === 4013 || code === 4014) {
      state.running = false;
      state.lastError = code === 4004 ? 'Authentication failed (check Bot Token)' : `Gateway closed (${code})`;
      console.error(`[DiscordGateway] Stopped due to fatal close code ${code}`);
      return;
    }

    if (state.running) {
      state.reconnectAttempts += 1;
      const delayMs = Math.min(60000, 5000 * Math.pow(1.5, Math.min(state.reconnectAttempts, 6)));
      console.log(`[DiscordGateway] Disconnected (${code}). Reconnecting in ${Math.round(delayMs / 1000)}s...`);
      state.reconnectTimer = setTimeout(() => connect(cleanToken), delayMs);
    }
  });

  ws.on('error', (err) => {
    state.lastError = err.message;
    console.error('[DiscordGateway] WebSocket error:', err.message);
  });
}

export function startDiscordGateway(): void {
  const config = readDiscordConfig();
  if (!config.botToken) {
    stopDiscordGateway();
    return;
  }

  const state = getState();
  const cleanToken = config.botToken.trim().replace(/^Bot\s+/i, '');
  if (state.running && state.activeToken === cleanToken && state.ws) {
    return;
  }

  state.running = true;
  state.reconnectAttempts = 0;
  state.registeredGuilds.clear();
  connect(cleanToken);
}

export function stopDiscordGateway(): void {
  const state = getState();
  state.running = false;
  state.connected = false;
  state.botTag = '';
  state.activeToken = '';
  cleanupTimers(state);
  if (state.ws) {
    try {
      state.ws.removeAllListeners();
      state.ws.close(1000);
    } catch {
      // ignore
    }
    state.ws = null;
  }
}

export function restartDiscordGateway(): void {
  stopDiscordGateway();
  startDiscordGateway();
}

export function getDiscordGatewayStatus() {
  const state = getState();
  return {
    botOnline: state.connected,
    botTag: state.botTag || null,
    gatewayError: state.lastError,
  };
}
