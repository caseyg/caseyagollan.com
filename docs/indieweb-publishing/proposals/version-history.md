# Proposal: showing a post's earlier versions

Status: draft, implemented on caseyagollan.com (2026-12). It documents the per-post property this site uses to say whether readers may scrub through a post's earlier versions, and the endpoint that serves them. Neither is part of Micropub or microformats2; both are marked **extension** so they can be proposed on the [Micropub extensions](https://indieweb.org/Micropub-extensions) page.

## Problem

A post stored in Git already has its whole history, but readers only ever see the last version. Some writing is better read with its revisions visible (an essay that changed its mind, a list that grew), and some is not. Micropub has `updated` for when a post last changed, but no way for the author to say whether its earlier versions are the reader's business.

## Property: `version-history` (**extension**)

```json
{ "type": ["h-entry"], "properties": { "name": ["An essay"], "content": ["…"], "version-history": ["false"] } }
```

- `true`: readers may see the post's earlier versions. `false`: they may not.
- Absent: the publisher's default for the post type. This site shows articles' versions and no other type's, so the property is only stored when it differs from that default (an article set to `false`, a note set to `true`).
- Values are strings, as form-encoded Micropub sends them; a JSON boolean means the same.
- Create, update (`replace`, `delete`) and `q=source` treat it as any other property. The site's composers set it with a "Version history" switch in the post's options.
- It governs what readers are shown, not what is kept: the history stays in the repository, which on this site is public anyway.

## Which versions a reader sees

- A version is a commit that changed the post's file, followed back through renames (a slug change moves the file).
- Only versions in which the post was public (not a draft, not deleted, `visibility` public) are shown, so writing done before publication stays private even though the repository holds it.
- Versions that read the same as the one before (a commit that only added a `syndication` link) are left out.
- The decision is read from the post's latest version, so turning the property to `false` hides every earlier version at once.

## Endpoint (**extension**)

`GET /api/posts/history?path=<folder>/<file>.md` answers `{ "shown": true, "versions": [{ "id", "at", "title", "summary", "content", "format" }] }`, oldest first, the last being the post as published. `shown: false` comes with no versions. The signed-in owner may add `all=1` for every version, drafts included, and `pr=N` to read a draft on a pull request's branch.

A draft that is not yet a post has versions too, for its author only (`GET /api/drafts/history?id=`): on a collaborative store (an Automerge document on the Otso drafts hub) each sitting of writing, ended by five minutes without a change, is one version; in a Git drafts folder each commit is.

## Open questions

- A rel value (`rel="version-history"`) or a `u-version` link on the h-entry, so other readers could find the versions without knowing this endpoint.
- Whether `updated` should be shown beside the slider as the latest version's time.
