# AT Protocol records for IndieWeb posts

Status: built, off until `PUBLISHING_ATPROTO=true`.

The site stays the canonical copy of every post (Micropub, microformats, Webmention, Bridgy and
the Mastodon copies are unchanged). Alongside them it writes records to Casey's existing AT
Protocol repository, the Bluesky account `caseyagollan.com` (`did:plc:s3fw2giksymfvruno3tvem4k`),
so the posts are first-class on the Atmosphere without a second account. Bridgy Fed's
site-to-Bluesky bridge is not used: it would make a separate `caseyagollan.com.web.brid.gy`-style
account beside the real one.

## What maps to what

| Site post (microformats) | AT Protocol record | Notes |
| --- | --- | --- |
| the site (`h-card` + feeds) | `site.standard.publication` | One record, fixed key. `/.well-known/site.standard.publication` returns its AT-URI; every page has `<link rel="site.standard.publication">`. |
| article (`h-entry` with `p-name`) | `site.standard.document` | `path`, `title`, `description` (summary or opening), `textContent`, `tags` (categories), `publishedAt`, `updatedAt`, `bskyPostRef` once syndicated. The article page has `<link rel="site.standard.document">`. |
| bookmark (`u-bookmark-of`) | `community.lexicon.bookmarks.bookmark` | `subject` is the bookmarked address, `tags` the categories. A page already bookmarked from another app (kipclip etc.) is left alone. |
| event (`h-event`) | `community.lexicon.calendar.event` | `name`, `description`, `startsAt`/`endsAt` (only when the stored time has an offset), `locations` from `p-location` (`location.address` when the country is a code, `location.geo` for coordinates, an `#uri` for an online place), `mode`, and `uris` back to the post, slides and video. |
| RSVP (`p-rsvp` + `u-in-reply-to`) | `community.lexicon.calendar.rsvp` | Only when the event is itself a record: one of the site's own events, an `at://` event, or a Smoke Signal page. `yes` → `#going`, `no` → `#notgoing`, `maybe`/`interested` → `#interested`. An RSVP to an ordinary web page stays a Webmention, since the lexicon's `subject` must be a strong reference. |
| note, photo, reply, quote… | `app.bsky.feed.post` | Unchanged: syndication ("Also post to"), one new post as it is published. Nothing is backfilled to anyone's timeline. Articles' Bluesky posts get an `app.bsky.embed.external` card whose `associatedRefs` name the document and publication. |

Not mapped, on purpose:

- Likes and reposts: Casey's are of Bluesky and Mastodon posts, and the Bluesky ones already exist
  natively as `app.bsky.feed.like`/`repost` (PESOS imports them from there).
  `community.lexicon.interaction.like` only points at AT Protocol records, so it would duplicate them.
- Checkins, reads, watches, listens, reviews, recipes: Lexicon Community has no record type for
  them yet (its `location.*` objects are parts of an event, not records).
- `community.lexicon.preference.ai` and `payments.webMonetization`: the site states neither today.

## How it runs

`processAtproto` (`src/lib/server/publishing/delivery.ts`) runs on the Worker's five-minute cron,
reading the `/publishing.json` each build writes, and `syncAtprotoRecords`
(`src/lib/server/publishing/atproto-records.ts`) writes what is new or changed, at most ten
writes a run, deleting records whose post is gone. Record keys are TIDs worked out from the post's
date and first address (`src/lib/atproto.ts`), so pages can name their record at build time and a
renamed post keeps its record. State is `private/atproto-records.json` in `PUBLISHING_STATE`.

Writes use the Bluesky agent: OAuth when connected and its scope covers the collections (the
scope now asks for them; reconnect on `/account#bluesky` to grant it), otherwise the app password.
It refuses to write to any DID but the site's.

`bun utils/atproto-records.ts [--summary]` prints every record it would write from `content/`,
without signing in or writing.

Replies to Bluesky copies keep coming back through Bridgy webmentions and the site's own backfeed.
Constellation backlinks (who links to a document record) are a possible later addition.
