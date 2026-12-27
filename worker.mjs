// Source entrypoint: keep SvelteKit's fetch handler and add background publishing work.
import application from './.svelte-kit/cloudflare/_worker.js';
import { publishingConfig } from './src/lib/server/publishing/config.ts';
import { processAtproto, processPublishing } from './src/lib/server/publishing/delivery.ts';
import { processPesos } from './src/lib/server/publishing/pesos/importer.ts';
import { syncWebmentions } from './src/lib/server/webmentions.ts';
import { publishFeedUpdates } from './src/lib/server/websub.ts';
import { syncBackfeed } from './src/lib/server/backfeed.ts';
import { syncFollows } from './src/lib/server/people-follows.ts';
import { syncFollowingFeeds } from './src/lib/server/following-feeds.ts';

import { withPreviewOrigin } from './src/lib/server/indieauth/contracts.ts';
import { draftLiveSocket, isLiveDraftPath } from './src/lib/server/publishing/drafts-live.ts';

export { IndieAuthStore } from './src/lib/server/indieauth/store.ts';
export { ChatThread } from './src/lib/server/chat-thread.ts';
export { SourceStore } from './src/lib/server/sources/store.ts';
export { VideoPostJob } from './src/lib/server/video-post/store.ts';

export default {
  fetch(request, workerEnv, context) {
    // On branch previews, owner sign-in is bound to the host this request came in on.
    const env = withPreviewOrigin(workerEnv, request);
    // Storybook is deployed separately (wrangler.storybook.jsonc) under the same /storybook/ path.
    const { pathname } = new URL(request.url);
    if (env.STORYBOOK && (pathname === '/storybook' || pathname.startsWith('/storybook/'))) return env.STORYBOOK.fetch(request);
    // Writing a draft on the Otso drafts hub live: the owner's socket, passed to the hub signed in as the site.
    if (isLiveDraftPath(pathname)) return draftLiveSocket(request, env);
    return application.fetch(request, env, context);
  },
  async scheduled(event, env, _context) {
    let failed = false;
    try {
      const result = await processPublishing(publishingConfig(env));
      console.log(JSON.stringify({ event: 'publishing_delivery_scan', ...result }));
    } catch {
      // Provider/network errors and credentials must not enter Worker logs.
      console.error(JSON.stringify({ event: 'publishing_delivery_scan_failed' }));
      failed = true;
    }
    // Keep the site's AT Protocol records (Standard.site, bookmarks) in step with the posts; off
    // until PUBLISHING_ATPROTO is "true".
    try {
      const result = await processAtproto(publishingConfig(env));
      if (!result.skipped) console.log(JSON.stringify({ event: 'atproto_records_sync', ...result }));
    } catch (error) {
      console.error(JSON.stringify({ event: 'atproto_records_sync_failed', reason: error instanceof Error ? error.message : 'unknown' }));
      failed = true;
    }
    // Tell the WebSub hub when this deploy changed the feeds, so readers get new posts pushed.
    try {
      const result = await publishFeedUpdates(env);
      if (result.status === 'pinged') console.log(JSON.stringify({ event: 'websub_ping', ...result }));
    } catch {
      console.error(JSON.stringify({ event: 'websub_ping_failed' }));
      failed = true;
    }
    // Preserve delivery's five-minute schedule; import at :00, :10, :20, etc.
    if (Math.floor(event.scheduledTime / 60_000) % 10 === 0) {
      try {
        const result = await processPesos(env);
        console.log(JSON.stringify({ event: 'pesos_scan', ...result }));
      } catch {
        console.error(JSON.stringify({ event: 'pesos_scan_failed' }));
        failed = true;
      }
    }
    // Keep the site's own copy of incoming Webmentions; previews have no token and skip it.
    try {
      const result = await syncWebmentions(env);
      if (!result.skipped) console.log(JSON.stringify({ event: 'webmention_sync', ...result }));
    } catch {
      console.error(JSON.stringify({ event: 'webmention_sync_failed' }));
      failed = true;
    }
    // Read replies, favorites and reposts straight from the posts' Mastodon and Bluesky copies,
    // at :05, :15, :25, etc., away from the import.
    if (Math.floor(event.scheduledTime / 60_000) % 10 === 5) {
      try {
        const result = await syncBackfeed(env);
        if (!result.skipped) console.log(JSON.stringify({ event: 'backfeed_sync', ...result }));
      } catch {
        console.error(JSON.stringify({ event: 'backfeed_sync_failed' }));
        failed = true;
      }
    }
    // Who Casey follows on Mastodon and Bluesky, for the people editor and the Following list: looked at once an hour, read again once a day.
    if (Math.floor(event.scheduledTime / 60_000) % 60 === 35) {
      try {
        const result = await syncFollows(env);
        if (!result.skipped) console.log(JSON.stringify({ event: 'follows_sync', mastodon: result.mastodon, bluesky: result.bluesky, failed: result.failed }));
      } catch {
        console.error(JSON.stringify({ event: 'follows_sync_failed' }));
        failed = true;
      }
    }
    // The feeds of their websites, for /.well-known/following.opml: a few websites each run until all are looked at.
    try {
      const result = await syncFollowingFeeds(env);
      if (result.looked) console.log(JSON.stringify({ event: 'following_feeds_sync', ...result }));
    } catch {
      console.error(JSON.stringify({ event: 'following_feeds_sync_failed' }));
      failed = true;
    }
    // Bring the site's own copy of Casey's Readwise, Raindrop and Are.na up to date. The store decides
    // what is due, logs its own counts, and wakes itself to carry on a long first sync.
    if (env.SOURCES && env.SOURCES_SYNC === 'true') {
      try {
        await env.SOURCES.get(env.SOURCES.idFromName('main')).tick();
      } catch {
        console.error(JSON.stringify({ event: 'source_sync_failed' }));
        failed = true;
      }
    }
    if (failed) throw new Error('Background publishing work failed');
  }
};
