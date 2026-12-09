# Proposal: syndication threads in Micropub

Status: draft, implemented on caseyagollan.com (2026-11). Written as an extension proposal for the [Micropub extensions](https://indieweb.org/Micropub-extensions) list, in the style of `post-types` and `syndicate-to` additions.

## Problem

A long post often goes to Bluesky or Mastodon as a thread: several short posts, each a reply to the one before. Micropub has one way to ask for a social copy, `mp-syndicate-to`, which names *where* to send but not *what* to send. Today a server either cuts the text down to one post or invents its own split, and a client can't show, edit or store the thread the person wrote. When the site later imports its own social posts (PESOS, backfeed), the extra posts of the thread look like new notes.

## Summary

| Piece | Name | Where |
|---|---|---|
| The thread's text, one value per post, in order | `syndication-thread` | post property |
| One network's own copy, where it differs from the shared one | `syndication-thread-<network>` | post property |
| Which post each photo goes on, parallel to `photo` | `syndication-photo-post` | post property |
| One network's own photo placement, where it differs | `syndication-photo-post-<network>` | post property |
| Pictures from the post's text the copies carry, beside `photo` | `syndication-photo` | post property |
| The server stores threads, and the limits to split by | `syndication-thread` | `q=config` |
| Every post of a sent thread, first post first | `syndication` | post property (existing) |

Neither property starts with `mp-`: they describe the post's content and are stored with it, so `q=source` returns them and clients can edit them later with `replace`. Servers that don't support the extension keep or ignore them under §3.3.5, and still syndicate the post the way they do today.

## Changes to the Micropub spec

Diffs are against the [Micropub living standard](https://micropub.spec.indieweb.org/) text kept in `../specs/core/micropub-living.txt`.

### §3.3 Create: new properties

```diff
 3.3.5 Unrecognized Properties

 If the request includes properties that the server does not recognize, it MUST
           ignore unrecognized properties and create the post with the values that are recognized.
+
+3.3.7 Syndication Threads (extension)
+
+A client MAY include the text of the social copy as a thread, in a property called
+syndication-thread. Each value is the plain text of one post, in order. When the
+server syndicates the post (for example because of mp-syndicate-to), it SHOULD send
+the first value as a new post and each later value as a reply to the value before it,
+instead of text it would generate from the post.
+
+syndication-thread[]=Part one of a long post…&syndication-thread[]=…and part two. https://example.com/2026/11/17/post/
+
+A server MUST reject a syndication-thread whose values are not strings, are empty,
+or are more than the max-posts it advertises (see 3.7.1). It SHOULD NOT reject a value
+for being longer than one network's limit when the post is stored: the limit is checked
+when that network is sent to, since a thread may go to networks with different limits.
+
+A client MAY include syndication-photo-post, with one value per value of photo, in the
+same order. Each value is the number of the thread post that photo goes on, counting
+from 0. A missing value means the first post, and a number past the last post means
+the last post; a server with no thread sends every photo with the first post. A server
+MUST reject values that are not whole numbers from 0 to max-posts minus 1.
+
+A server SHOULD NOT treat a change to syndication-thread or syndication-photo-post as a
+change to the post's content: editing the thread of a post that was already syndicated
+does not send it again.
```

### §3.4 Update: nothing new

`replace`, `add` and `delete` work on both properties as on any other. Replacing `syndication-thread` with one value makes the social copy that single post, as written; deleting it turns the copy back into the one the server writes itself.

```diff
 3.4.1 Replace
 …
+Example: changing the syndication thread
+
+{
+  "action": "update",
+  "url": "https://example.com/2026/11/17/post/",
+  "replace": {
+    "syndication-thread": ["First post, edited", "Second post", "Third post"],
+    "syndication-photo-post": [0, 2]
+  }
+}
```

### §3.7.1 Configuration: advertising the extension

```diff
 The server SHOULD include the following information in the configuration response.

 The list of syndication endpoints supported, in a property called syndicate-to

 The Media Endpoint if supported, in a property called media-endpoint
+
+If the server sends syndication threads, an object in a property called
+syndication-thread, with:
+  property:             the post property that holds the thread (syndication-thread)
+  network-properties:   per network, the post property that holds that network's own
+                        copy (syndication-thread-bluesky, …)
+  photo-property:       the post property that places photos (syndication-photo-post)
+  copy-photo-property:  the post property that lists pictures from the text the copies
+                        carry (syndication-photo)
+  network-photo-properties:  per network, the post property that holds that network's
+                        own placement (syndication-photo-post-bluesky, …)
+  network-warning-properties:  per network that has content warnings, the post property
+                        that holds the warning its copy goes out under
+                        (syndication-content-warning-mastodon)
+  max-posts:            the most posts a thread can have
+  max-photos-per-post:  the most photos one post of the thread can carry
+  limits:               per network, characters per post, and how links are counted
+                        ("actual", or a fixed number of characters per link)
+
+A client SHOULD NOT send syndication-thread unless the server advertises it, and
+SHOULD use limits to split text and show counts as the networks will count them.
```

Example response from this site:

```json
{
  "syndicate-to": [
    { "uid": "https://caseyagollan.com/syndication/bluesky", "name": "Bluesky" },
    { "uid": "https://caseyagollan.com/syndication/mastodon", "name": "Mastodon" }
  ],
  "syndication-thread": {
    "property": "syndication-thread",
    "network-properties": { "bluesky": "syndication-thread-bluesky", "mastodon": "syndication-thread-mastodon" },
    "photo-property": "syndication-photo-post",
    "copy-photo-property": "syndication-photo",
    "network-photo-properties": { "bluesky": "syndication-photo-post-bluesky", "mastodon": "syndication-photo-post-mastodon" },
    "network-warning-properties": { "mastodon": "syndication-content-warning-mastodon" },
    "max-posts": 20,
    "max-photos-per-post": 4,
    "limits": {
      "bluesky": { "characters": 300, "link-length": "actual" },
      "mastodon": { "characters": 500, "link-length": 23 }
    }
  }
}
```

`limits` is keyed by network name for now. A future version could key it by `syndicate-to` uid instead, so it works for any target.

### §3.7.2 Source content: the sent thread

```diff
+After a thread is sent, the server SHOULD add the URL of every post of the thread to
+the post's syndication property, first post first, so q=source and the post's
+u-syndication links name the whole thread. Consumers that show one link per network
+SHOULD use the first.
```

## Backfeed and PESOS

A server that imports its own social posts SHOULD treat a social post as already on the site when its URL is any value of a post's `syndication`, including the later posts of a thread. Until the links are saved, this site also checks its private send records, which list every post of a thread as it goes out, so nothing is imported between the send and the commit that records it.

## Compatibility

- **Old clients:** they never send the properties, and posts syndicate as before.
- **Old servers:** they ignore or store the properties (§3.3.5) and send their usual single post.
- **Shared editing:** the site's own syndicate page reads and writes the same two properties ("Save thread"), so a thread started in an iOS client can be finished on the web, and the reverse.

## A copy per network

Networks differ: 300 characters against 500, and a person's handle on one is not their handle on another. A post can carry one network's own copy beside the shared one:

```
syndication-thread[]=Shared text, cc @someone.example
syndication-thread-mastodon[]=Shared text, cc @someone@social.example
syndication-thread-mastodon[]=…and a second post only Mastodon gets.
```

- The property is `syndication-thread-` followed by the last path segment of the network's `syndicate-to` uid (`https://example.com/syndication/mastodon` gives `syndication-thread-mastodon`). `q=config` lists them under `network-properties`.
- Values follow the rules of `syndication-thread`: plain text, one value per post, in order.
- When a network has its own copy the server sends that there; otherwise the shared `syndication-thread`; otherwise the copy it writes itself. A copy of one value is a single post, sent as written.
- Like the shared thread, a network's copy is not part of what makes a post new, so changing it never sends again.

On this site the `/new` composer writes these: Customize, beside the networks, opens the copy, shared by both networks or one each, and each can grow into a thread (`composer/SocialCopies`, `src/lib/social-copies.ts`). The syndicate page shows the two copies side by side and saves them the same way: one `syndication-thread` while they are the same, a property per network once they differ.

### Photos per network

Two threads of different lengths can't share one photo placement: the third post of a Bluesky thread may be the first post on Mastodon, and a photo may suit one copy and not the other. A network's own placement sits beside the shared one, as its own copy does:

```
photo[]=https://example.com/a.jpg
photo[]=https://example.com/b.jpg
photo[]=https://example.com/c.jpg
syndication-photo-post[]=0&syndication-photo-post[]=2&syndication-photo-post[]=0
syndication-photo-post-bluesky[]=0&syndication-photo-post-bluesky[]=2&syndication-photo-post-bluesky[]=-1
syndication-photo-post-mastodon[]=0&syndication-photo-post-mastodon[]=-1&syndication-photo-post-mastodon[]=-1
```

- The property is `syndication-photo-post-` followed by the same network name as the copy's. `q=config` lists them under `network-photo-properties`.
- Like `syndication-photo-post` it has one value per value of `photo`, the post of that network's thread the photo goes on, counted from 0. Here it may also be `-1`: that network's copy leaves the photo out. (The shared property has no way to leave a photo out, which is why a placement that does is always written per network.)
- A network with its own placement uses it; a network without one follows `syndication-photo-post`. A client that knows only the shared property still places every photo somewhere sensible, so a server SHOULD keep the shared property in step with one of the networks when it writes the others.
- A post number past the end of that network's thread means its last post, as for the shared property.
- It is not part of what makes a post new.

### Pictures from the text

An article's pictures usually sit in its text, not in `photo`, and adding them to `photo` would show them a second time on the post. `syndication-photo` lists the ones the social copies carry:

```
syndication-photo[]=https://example.com/stairwell.jpg
syndication-photo-post[]=0&syndication-photo-post[]=1
```

- Each value is an https URL, or in the JSON syntax `{ "value": "…", "alt": "…" }`; the alt text is the copy's, and the text's own alt is used when there is none.
- The placement properties (`syndication-photo-post` and each network's) run over `photo` and then `syndication-photo`, in that order. A client that knows only `photo` reads the first part of each list as before.
- It is not part of what makes a post new, and it never shows on the post itself.

It can also hold pictures that are nowhere in the post, made for the copies alone, such as a screenshot: the copies carry them, the post never shows them. This site takes those only from its own media host (uploaded through the media endpoint), so a value can't point a send at someone else's server.

On this site the syndicate page offers every picture of the post: its photos, its `featured` picture and the pictures in its text. A picture can also be dropped on a post of either thread, pasted into it, or added from its image button; it is uploaded and kept in `syndication-photo`. Those not in `photo` go on no post until one is chosen, and only the ones placed are written to `syndication-photo`.

On this site the syndicate page writes these: any of the post's photos can be dragged, or chosen with a post's image button, onto any post of either thread (`src/lib/thread-photos.ts`).

### Content warnings

Mastodon posts can go out under a content warning (`spoiler_text`); Bluesky has nothing like it. `syndication-content-warning-mastodon` holds the warning each post of Mastodon's copy goes out under, parallel to that copy's posts:

```
syndication-content-warning-mastodon[]=Spoilers: the ending&syndication-content-warning-mastodon[]=
```

- One line of text per post, up to `max-posts` values. A post past the end takes the last value, so one value covers the whole thread. An empty value sends that post with no warning, which is how a client turns off a warning the server would otherwise add.
- Without it the server chooses. This site adds one in the words of the post's AI label (“Some AI”, “Mostly AI”, “AI Slop”) when an AI wrote some of it; the post's own warnings replace that one on Mastodon, and Bluesky's copy still opens with the site's when nobody rewrote it.
- Mastodon counts a post's warning toward that post's characters, so a client measuring a post against `limits` subtracts its warning's length.
- It is not part of what makes a post new.
- The name follows the per-network pattern, so a network that gains content warnings later gets its own property; `q=config` lists them under `network-warning-properties`.

On this site every post of Mastodon's thread on the syndicate page has a button that opens its own warning over its text, starting as the site's wording; closing it sends that post with none. Warnings left as the site wrote them are not stored, and the same warning on every post is stored once.

## Implementation on this site

- `src/lib/server/publishing/syndication-thread.ts`: property names, validation, `q=config` entry.
- `src/lib/server/publishing/micropub.ts`: validates the properties on create and update, and advertises them in `q=config`.
- `src/lib/server/publishing/syndication.ts`: sends a thread as a reply chain (Bluesky `reply.root`/`reply.parent`, Mastodon `in_reply_to_id`), resuming after the last sent post.
- `src/lib/server/publishing/delivery.ts`: automatic sends use the stored thread and photo placement, and save every post's URL to `syndication`.
- `src/lib/server/publishing/syndication-extend.ts`: adds posts to a thread already sent (the syndicate page's Add to thread), as replies to its last post; their URLs join `syndication` like any other part. This is the site's own page for now, not something a Micropub client can ask for.
- `src/lib/server/publishing/pesos/importer.ts`: skips every post of a syndicated thread.

## Open questions

1. A copy per network is a property per network here (see above), because form-encoded clients can send it; `syndication-thread` keyed by uid in the JSON syntax would read better but they could not.
2. Should a server add numbering (“1/3”) itself, or leave that to the text the client writes? This proposal leaves it to the text.
3. `-1` for "this network leaves the photo out" is a number doing a flag's job. The alternative is a second parallel property of the photos each network takes, which is two lists to keep in step with `photo` instead of one.
4. Is `syndication-photo-post` better as a nested property on each photo object (`{ "value": "…", "alt": "…", "post": 1 }`)? That reads better in JSON, but form-encoded clients can't send it.
5. Should the content warning be shared, like the thread, for networks that may gain one? Only Mastodon has one now, so it is per network from the start.
