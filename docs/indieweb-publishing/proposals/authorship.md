# Proposal: marking AI-written words in a post

Status: draft, implemented on caseyagollan.com (2026-12). It documents how this site marks which words of a post an AI wrote, and how it states a post's overall AI involvement. Neither is part of Micropub or microformats2; both are marked **extension** so they can be proposed on the [Micropub extensions](https://indieweb.org/Micropub-extensions) page.

## Problem

A post can mix words its author wrote with words a model wrote. Disclosures such as "written with AI" say nothing about which words, and a reader cannot tell a pasted paragraph from the author's own. iA Writer tracks this while writing ([Authorship](https://ia.net/writer/support/editor/authorship)) and stores it as character ranges in a block at the end of the file ([Markdown Annotations](https://github.com/iainc/Markdown-Annotations)), which it strips on export, so none of it reaches a published page. IBM Research's [AI Attribution](https://aiattribution.github.io) statements describe a whole work but not its parts.

## Inline mark: `<ai>` (**extension**)

Words an AI wrote are wrapped in an `ai` element in the post's `content`, whether that content is Markdown or HTML:

```markdown
I wrote this sentence. <ai>A model wrote this one.</ai>

<ai by="Claude">

A model wrote this paragraph.

- and this list

</ai>
```

- Everything outside an `ai` element is the author's. An unmarked post makes no claim either way.
- `by` optionally names the model or application. The only other attribute kept is `ai-disclosure` (see below).
- Within a line the element wraps phrasing content, and Markdown inside it is read as usual. It may also sit within a link's text, where a writer changed some of a model's words: `[<ai>two </ai>and <ai>three</ai>](https://example.com/)`. On lines of its own, with blank lines inside, it wraps blocks, by CommonMark's ordinary HTML block rules. A passage that runs over several paragraphs or list items should be one element round all of them, not one in each, so that it reads as one run with one attribution. No Markdown parser change is needed, and software that doesn't know the element shows the words unmarked.
- Micropub: the element travels in `content` (a Markdown or plain string, or `content: [{ "html": … }]`). A server that sanitizes HTML needs to allow `ai` and `by`.
- Display is the publisher's choice. This site sets the words in iA Writer Duo in a quieter ink, and gives the models it knows their maker's colour and a model-specific face, matched on words in `by` (Claude, ChatGPT, Gemini, GLM, DeepSeek). Claude and ChatGPT use web fonts from R2 with bundled fallbacks.
- `by` may name a model as exactly as the writer likes ("Claude", "Claude Fable 5.2", "gpt-5"); it is shown to readers and sent on as written.
- Plain-text copies (social networks) carry the words with no mark, under a warning made from the marks: "Partly written by AI: Claude Fable 5.2", or "Written by AI" when every word is marked. On Mastodon it is the content warning (`spoiler_text`) of each post sent. Bluesky's self-labels are a fixed set about adult and graphic media, and its `bot` label is for automated accounts, so there the warning is the first line of the text. A copy the writer rewrote by hand is sent as written.

Ranges at the end of the file, as iA Writer keeps them, were not used: they break when the text is edited by hand or by a tool that doesn't know them, and a published page has no file to carry them.

## Statement: `ai-attribution` (**extension**)

A post may carry an [AI Attribution](https://aiattribution.github.io) statement as one string property:

```json
{ "type": ["h-entry"], "properties": { "content": ["…"], "ai-attribution": ["AIA Ph SeCe Hin R Claude v1.0"] } }
```

The value is the abbreviated statement: `AIA`, then the proportion (`EAI`, `PAI`, `HAb`, `Ph`, `Eh`), the contribution (`Se`, `Ce`, `Nc`), who initiated it (`Hin`, `Ain`), review (`R`, `Nr`), an optional model name, and the version.

When the property is absent and the content has `ai` elements, this site works the statement out: the share of words inside them gives the proportion (under 40% `Ph`, 40 to 60% `HAb`, above that `PAI`, all of them `EAI`), and the rest is `Nc Hin R` with the names from `by`. The property overrides this, for a post where the model edited rather than wrote, or was not reviewed. The statement is shown on the post's page, linked to the standard's reader.

When more words are marked after the property was written, this site's editor offers to bring it up to date: the proportion follows the marks but never goes down, the models marked are added, and the contributions, initiative and review stay as written.

This site's composers write the property from a form with the toolkit's five parts (proportion, contributions, initiative, review, model); a Micropub client may send the same string as `ai-attribution`.

The parts of one question are written as one word, as the toolkit writes them (`SeCe`, `HinAin`); a reader should accept them apart too. Feeds (RSS, Atom, JSON Feed) close an item's HTML with the statement in words, linked to the toolkit, because feed readers drop the `ai` element and keep only its words.

## Published HTML: W3C AI Content Disclosure

The W3C AI Content Disclosure Community Group's final report, [AI Content Disclosure for HTML](https://www.w3.org/community/reports/ai-content-disclosure/CG-FINAL-ai-content-disclosure-20261009/) (9 October 2026), proposes an `ai-disclosure` attribute and `<meta name="ai-disclosure">` with three values (`human-only`, `ai-assisted`, `ai-autonomous`) and optional `ai-model`, `ai-provider` and `ai-prompt-url`. It describes the IBM toolkit as complementary: the toolkit guides the author, the attribute is the machine-readable layer. This site keeps `<ai>` and `ai-attribution` as what the author writes and publishes the report's metadata from them:

```html
<meta name="ai-disclosure" content="ai-assisted" ai-model="Claude Fable 5.2" ai-provider="Anthropic">
<article class="h-entry" ai-disclosure="ai-assisted" ai-model="Claude Fable 5.2" ai-provider="Anthropic">
  <p>I wrote this. <ai by="Claude Fable 5.2" ai-disclosure="ai-assisted" ai-model="Claude Fable 5.2" ai-provider="Anthropic">A model wrote this.</ai></p>
</article>
```

| The post says | `ai-disclosure` |
| --- | --- |
| `ai-attribution` with `Eh` | `human-only` |
| `ai-attribution` with `R`, or `ai` elements and no statement | `ai-assisted` |
| `ai-attribution` with `Nr` | `ai-autonomous` |
| a statement that leaves review unsaid, or nothing at all | no declaration (the report's "unknown") |

- The value follows the report's two questions, AI involvement and human review. The toolkit's proportion plays no part, as the report declined to define a percentage.
- Every rendered `ai` element carries `ai-disclosure`, with `ai-model` from `by` and `ai-provider` when the maker is known, so a run says the same in a list or feed where the page's `meta` is absent.
- A mark may say for itself that nobody read it: `<ai by="…" ai-disclosure="ai-autonomous">` (**extension** to the mark; the only attribute besides `by` a server needs to keep). `ai-model` and `ai-provider` are never taken from the author's markup; they are derived from `by`.
- `ai-model` and `ai-provider` go on the page and article only when the post names exactly one model.
- The report's attributes are not part of HTML yet, and it suggests `data-` names for publishers who need valid markup meanwhile. This site uses the unprefixed names the report proposes.
- `ai-prompt-url` is not written.

## Open questions

- Whether the statement should be marked up in the page (a `p-ai-attribution` class) so parsers can read it back.
- Whether `ai` should carry a session or prompt reference, as iA's format plans to.
