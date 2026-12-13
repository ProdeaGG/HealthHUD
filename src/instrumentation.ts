/**
 * Next.js Server Startup Instrumentation Hook
 * Runs once when the HealthHUD Node.js server starts:
 * 1. Connects outbound to Discord Gateway so the custom bot is online and answers /version.
 * 2. Checks if the running build changed (e.g. after a Watchtower auto-update) and posts
 *    the ASCII patch notes card to the configured Discord channel.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.NEXT_PHASE === 'phase-production-build') return;

  setTimeout(async () => {
    try {
      const [{ checkAndAnnounceVersionUpdate }, { startDiscordGateway }] = await Promise.all([
        import('./lib/discord-notifier'),
        import('./lib/discord-gateway'),
      ]);
      startDiscordGateway();
      await checkAndAnnounceVersionUpdate();
    } catch (err) {
      console.error('[Instrumentation] Discord startup initialization failed:', err);
    }
  }, 3000);
}
