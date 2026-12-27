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
| the site (`h-card` + feeds) | `site.standard.publication` | One record, fixed key: `url` (no trailing slash), `name`, `description` (the h-card note), `icon` (the author photo, under 1 MB), `basicTheme` (the site's gray, white and blue; accent contrast 8.6:1), `preferences.showInDiscover`. `/.well-known/site.standard.publication` returns its AT-URI; every page has `<link rel="site.standard.publication">`. |
| article (`h-entry` with `p-name`) | `site.standard.document` | `path`, `title`, `description` (summary or opening), `coverImage` (the article's main picture, `featured` else its first photo, shrunk under 1 MB like a Bluesky photo and uploaded once), `content` (the Markdown as written, links made absolute, as `at.markpub.markdown`), `textContent` (plain words: no quote, code, strike or rule marks; bullets as "•"), `tags` (categories), `publishedAt`, `updatedAt`, `bskyPostRef` once syndicated. `title`, `description` and each tag are cut to the lexicon's 500, 3,000 and 128 graphemes. The article page has `<link rel="site.standard.document">`. |
| bookmark (`u-bookmark-of`) | `community.lexicon.bookmarks.bookmark` | `subject` is the bookmarked address, `tags` the categories. A page already bookmarked from another app (kipclip etc.) is left alone. |
| event (`h-event`) | `community.lexicon.calendar.event` | `name`, `description`, `startsAt`/`endsAt` (only when the stored time has an offset), `locations` from `p-location` (`location.address` when the country is a code, `location.geo` for coordinates, an `#uri` for an online place), `mode` (`#inperson` for an address or point, `#virtual` for a link only, `#hybrid` for both), `status` (`#scheduled` with a start, `#planned` without), and `uris` back to the post, slides and video. |
| RSVP (`p-rsvp` + `u-in-reply-to`) | `community.lexicon.calendar.rsvp` | Only when the event is itself a record: one of the site's own events, an `at://` event, or a Smoke Signal page. `yes` → `#going`, `no` → `#notgoing`, `maybe`/`interested` → `#interested`. `createdAt` is written too, as atmo.rsvp and Smoke Signal do, though the lexicon doesn't list it. An RSVP to an ordinary web page stays a Webmention, since the lexicon's `subject` must be a strong reference. |
| note, photo, reply, quote… | `app.bsky.feed.post` | Unchanged: syndication ("Also post to"), one new post as it is published. Nothing is backfilled to anyone's timeline. Articles' Bluesky posts always get an `app.bsky.embed.external` card with the title, description and main picture as `thumb`; with records on, its `associatedRefs` also name the document and publication. |

Not mapped, on purpose:

- Document `labels`: self-labels are Bluesky's fixed set about adult and graphic media; the site's
  AI-authorship warning has no label, so it stays in the text and on Mastodon's content warning.
- Document `links` and `contributors`: no link types are defined yet, and contributors are people
  other than the repository's owner; every article is Casey's.
- `content`: the union is open and no Markdown type is standard yet. `at.markpub.markdown`
  (markpub.at) is the one Standard.site's discussion points to; readers that don't know it fall back
  to `textContent`. Leaflet, pckt and Offprint each use their own block types instead.
- Event `rsvpExpected`: the site's event posts don't say.
- Event `fsq` and `hthree` locations: the site stores addresses and coordinates, not Foursquare ids
  or H3 cells.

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
The scope names each collection (`repo:site.standard.document` and so on) rather than the
permission sets `include:site.standard.authFull` and
`include:community.lexicon.bookmarks.authManageBookmarks`: those would also grant Standard.site
subscriptions and recommends, which the site never writes to its own repo, and depend on the PDS resolving each
set's lexicon over DNS.
It refuses to write to any DID but the site's.

`bun utils/atproto-records.ts [--summary]` prints every record it would write from `content/`,
without signing in or writing.

## Following the site

The Subscribe field takes an email address or a handle (an @ after the first character makes it an
email address). A handle goes to its own account's sign-in page, and on return the Worker creates
one `site.standard.graph.subscription` record in the reader's repo, with the site's publication as
its `publication`, unless they already have one. This is a second OAuth client
(`/oauth/subscribe/client-metadata.json`, `src/lib/server/standard-subscribe.ts`) whose scope is
`atproto repo:site.standard.graph.subscription?action=create` and nothing more. The token is used
once and revoked; the site stores nothing about the reader. Unfollowing is done in any Standard.site
app, by deleting the record. Afterwards the field offers whichever way is left.

Readers such as Leaflet show a post by putting its page in a frame, so post pages (and only those)
allow other sites to frame them: `_headers` and `src/lib/server/security-headers.ts`.

Replies to Bluesky copies keep coming back through Bridgy webmentions and the site's own backfeed.
Constellation backlinks (who links to a document record) are a possible later addition.
