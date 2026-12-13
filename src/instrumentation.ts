/**
 * Next.js Server Startup Instrumentation Hook
 * Runs once when the HealthHUD Node.js server starts.
 * Checks if the running build version changed (e.g. after a Watchtower auto-update)
 * and sends a Discord alert from the user's custom bot if configured.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.NEXT_PHASE === 'phase-production-build') return;

  setTimeout(async () => {
    try {
      const { checkAndAnnounceVersionUpdate } = await import('./lib/discord-notifier');
      await checkAndAnnounceVersionUpdate();
    } catch (err) {
      console.error('[Instrumentation] Discord update check failed:', err);
    }
  }, 3000);
}
