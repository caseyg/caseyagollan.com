# Social activity imports (PESOS)

The production Worker imports public posts, replies, likes/favourites, and
reposts/boosts from the owner's configured Mastodon and Bluesky accounts into the
canonical Git content repository. It uses the current publishing document format
and saved social snapshots, with no Indiekit dependency.

## Schedule and activation

`PESOS_ENABLED=true` enables importing. The existing five-minute publishing cron
remains in place; `worker.mjs` invokes imports only at UTC minutes divisible by ten
(:00, :10, :20, :30, :40, :50). Set `PESOS_ENABLED=false` and deploy to pause imports.
Deployment of this change activates both ongoing imports and historical backfill.
A branch version upload alone does not activate the cron in production.

The importer reuses these existing bindings:

- `PUBLISHING_GITHUB_*`: the canonical content repository and write credential.
- `PUBLISHING_MASTODON_INSTANCE` and `PUBLISHING_MASTODON_TOKEN`: account lookup,
  public status history, and authenticated favourites. The token needs permission
  to read the authenticated account and its favourites.
  When Mastodon is connected with OAuth on `/account`, the importer uses that
  connection (its scope covers these reads) and the token is only the fallback.
- `PUBLISHING_BLUESKY_SERVICE` and `PUBLISHING_BLUESKY_IDENTIFIER`: public account
  repository records. Bluesky import does not require a password or session;
  outbound syndication still uses the existing password configuration.
- `PUBLISHING_STATE`: private R2 leases, checkpoints, cached Git metadata, and
  canonical URL aliases. No new storage resource is required.
- `PUBLISHING_MEDIA` and `PUBLISHING_MEDIA_BASE_URL`: existing image storage for
  saved like/repost snapshots.

GitHub credentials need to read content and create commits on the configured
branch. Imports use one batch commit per run, with at most two new files per
feed so a large historical backfill cannot consume another feed's capacity.
The existing content sync workflow advances the site's submodule and rebuilds
it; importing to Git and seeing it on the public site are separate steps.

## Identity and retries

Every run indexes the latest content repository revision, including existing
site-authored content, rather than using the site's potentially older build.
Immutable Git blob metadata is cached by SHA; source content remains authoritative.

Posts match existing syndication URLs. Likes and reposts match their original
post's URL **and action type**, so liking and reposting one post stay separate.
Bluesky handles resolve to DIDs. Mastodon local federated URLs resolve to their
original canonical URLs. Unavailable alias resolution retries rather than
assuming two URLs identify different posts.

Outbound delivery receipts cover the interval between a successful syndication
and recording its URL in Git. Ambiguous sends pause imports until reconciled.
The Git batch uses `expectedHeadOid` from the indexed revision: concurrent site
publishing makes the batch fail and retry against the new content. R2's conditional
lease prevents overlapping import scans. Checkpoints advance only after the Git
commit succeeds; an ambiguous response or failed checkpoint is recovered by
reindexing Git, including each import's `pesos-source` record ID.

Imports do not set `syndicationTargets` and therefore are not sent back to the
source networks. Likes preserve `like-of`; reposts preserve `repost-of`. Posts
preserve syndication URLs, source text/HTML, reply targets, and supported media
URLs and alt text. Like/repost previews use the same saved snapshot mechanism as
the publishing endpoint. Original post media remains referenced by source URL;
it is not copied into permanent storage by this importer.

## Source tags

Every import is tagged with the network it came from, after any tags of its own: `bluesky`,
`mastodon`, `twitter`, `arena`, `tumblr` (`src/lib/source-tag.ts`, read from `pesos-source`). A post
consolidated from two networks has both. `bun utils/tag-sources.ts --write` tags posts imported
before this. `publicationRevision` leaves the source tag out, so tagging a post never sends its
Webmentions again.

## Are.na

Casey's public Are.na profile is imported too (`pesos/arena.ts`), as far as it can be read by anyone:
open and closed items, never private ones, whoever's token the request carries.

| On Are.na | On the site |
| --- | --- |
| A block Casey made | A bookmark of its source, or of the block when it has none, dated by the block |
| Someone else's block or channel Casey connected | A bookmark, dated by the connection |
| Casey's own channel | A collection; `children` lists what Casey put in it, newest at the top |
| A connection | `collected-in` on the item's post: h-cites with the channel's name, address and the time |

`syndication` is the item's Are.na address and `pesos-source` is `arena:block:<id>` or
`arena:channel:<id>`. An image block keeps its picture as `photo`; `featured` is a small copy that
collections show. What other people add to Casey's channels is left out, and a group's channel is only
named as where a block was put. Are.na has no list of the connections Casey makes in other people's
channels, so those are not imported.

Each run reads the newest hundred blocks and up to ten channels whose `updated_at` changed, works out
what every post should say, and writes only what differs, at most 20 files. Connecting an old block
changes its post and the collection rather than adding a post, and neither sends Webmentions again. A
new bookmark is delivered like any other. A post already on the site keeps its title and words.

- `PESOS_ARENA_SINCE`: items from before it are never created by the cron, so an old item can't arrive
  as news. Unset, nothing is imported from Are.na.
- `ARENA_CLIENT_ID`: the app Casey signs in to on `/account`, under Saves (`arena-oauth.ts`; PKCE, no
  secret, scope `read`). Without it the import reads as a guest, at 30 requests a minute.

`bun utils/import-arena.ts --root <content checkout>` is the backfill: everything the site has no post
for, marked `_pesosArchive` (below). It counts first and writes with `--write`, copying pictures to the
media bucket. It can be run again; a finished one has nothing to do.

Site search has one result for an item: its post when there is one, else its Are.na address
(`utils/arena-search.ts`). Both are the type `arena`.

## Imported URLs and migration

New imports use the original social post ID as their slug, including likes and
reposts. There is no `pesos-` prefix. If another post on the same date already
uses that ID, a readable action/host suffix distinguishes the URL.

To rename existing imports without redirects, run
`bun utils/rename-social-imports.ts` to review, then repeat with `--write`.
The script changes filenames only, preserving dates, source IDs, snapshots and
capture checkpoints. Commit the renamed files in the content repository and
rebuild the site to regenerate archive pages, feeds and permalink listings.
The importer reads the current Git tree on every scan and updates cached paths
and permalinks even when a rename leaves the blob SHA unchanged; source IDs
continue to prevent duplicate imports.

Mastodon `card` and Bluesky external embeds are saved with their title,
description, site name (when supplied), and archived preview image. Existing
snapshots can be refreshed with
`bun run backfill-social-snapshots --refresh --write --remote-media`.
A quoted post whose author opts out of public display (Bluesky's
`!no-unauthenticated` label, a locked or non-public Mastodon account) is not
requested or saved: the snapshot keeps only its address as `quoteLink`, drawn
as a card that links to the post where it lives.
Videos in liked, reposted and quoted posts are saved with their poster frame:
Bluesky videos (up to 100 MB) stream from the author's PDS straight into R2,
which checks the bytes against the blob CID's SHA-256, and Mastodon videos and
GIFs (up to 40 MB) are read whole and hashed. A video that is too large keeps
its poster frame, linked to the original post; a temporary failure keeps the
last saved snapshot, and a later `--refresh` saves the video.
No metadata or image requests are made during page rendering.

## Backfill and archive behavior

Every feed checks its newest page on each run. A durable queue also drains one
older page per feed per run, so historical backfill resumes after interruptions.
Partly processed pages retry on the next run. Source IDs from filtered non-public
pages are tracked too, allowing the scan to reach older public activity.

Only public Mastodon originals are imported, including for likes and boosts.
Private, followers-only, and unlisted posts are excluded. Mastodon favourites do
not expose their action timestamp: `date` records first observation, marked with
`pesos-date-source: [first-observed]`. Other activity uses its supplied action
creation timestamp, formatted in `PUBLISHING_TIMEZONE`.

The archive is additive. Unlikes, undone reposts, and deleted source posts do not
remove imported files. Existing files are not overwritten to reflect remote edits.
Manual deletion without retaining source metadata can allow an item to be imported
again if it has not already been checkpointed. Retain a tombstone when suppressing
an import permanently.

Worker logs include `pesos_scan` counts, `pesos_scan_failed`, and
`pesos_provider_failed` with a feed name. Provider feed failures preserve their
checkpoints and allow other feeds to proceed. A missing/invalid Mastodon token
therefore need not stop Bluesky.

Mastodon posts already on the site are looked up at their own server once, to learn
the author's address for them. When a server doesn't answer, its posts keep the address
they have, the rest of the import goes on, and the server is asked again next run
(`pesos_alias_skipped` in the logs). Only Casey's own instance can pause the Mastodon
feeds this way, with their checkpoints intact: that is where one post has two addresses.

The first read of a feed, and every page behind its newest, is the past. Those posts
carry `_pesosArchive: true` (see Archive imports), so catching up after a long pause
sends no Webmentions or social copies, and up to ten a feed are added in a run instead
of two.
What each post says is kept in sixteen files (`private/pesos/index-shards/`, by the first letter of
its blob hash), so a run doesn't read one per post; a new or changed post is read from GitHub once.
Known Mastodon addresses are kept the same way in `private/pesos/aliases.json`, and delivery
receipts are listed first so only existing ones are read.

Content index and delivery receipt reads use at most four concurrent operations;
in-flight reads finish before a failed scan releases its lease. Credentials and upstream response bodies are
never logged. Structured `pesos_stage` and `pesos_progress` events identify the
current phase, elapsed milliseconds, request count, and indexed file count.
`pesos_request_failed` adds the destination hostname and HTTP status when available;
`pesos_failed` and `pesos_feed_failed` retain the phase and a fixed error category.
Only explicitly allowed internal failure reasons are logged; arbitrary exception
messages, full URLs, headers, and response bodies are omitted.
`processPesos(env, {dryRun: true})` runs the same planning and identity
checks without committing, advancing checkpoints, or uploading snapshot images;
it can populate private index caches and acquire/release the scan lease.

## Validation

`bun test tests/pesos.test.ts` covers site-origin deduplication, action separation,
federated aliases, delivery receipts, privacy filtering, stable source identity,
local dates, feed pagination, dry runs, checkpoint failure recovery, concurrent
Git changes, and overlapping leases. Run `bun test`, `bun run check`,
`bun run build`, and `bun run wrangler deploy --dry-run` before deployment.

## Archive imports

Some posts are brought in once from an old archive: Casey's Tumblr blog (2008 to
2020), and the backfill of older Are.na blocks. Each such file carries
`_pesosArchive: true` in its front matter (read as `post.archive`; the leading
underscore keeps it out of the post's properties), its `pesos-source`, the
original address in `syndication`, and its original date. `isArchiveImport` in
`publication.ts` keeps them out of `/publishing.json`, and `deliverPublication`
drops any job for one, so no Webmentions, Mastodon or Bluesky copies or AT
Protocol records are ever sent for them. The mark is per post: a source can
backfill its past this way and still send what it imports later. They still
appear in archives, tags, search and stats like any post. The main feeds hold
the latest 50 posts, so old dates never reach them, and their WebSub
fingerprint does not change. The PESOS importer reads up to 20,000 content
files (it was 5,000), and GitHub's list of them may be up to 16 MB (it was 1 MB).
