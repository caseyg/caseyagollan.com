/** Questions Casey has asked the chat, with what a good run of each looks like. */
interface Seen { answer: string; calls: { name: string; args: string; error?: boolean }[]; went: string[] }
export interface Scenario { name: string; ask: string; page?: string; pageTitle?: string; /** Skills Casey has besides the built-in ones. */ skills?: { name: string; description: string; instructions: string }[]; checks: { name: string; pass(seen: Seen): unknown }[] }

const used = (seen: Seen, name: RegExp) => seen.calls.filter((call) => name.test(call.name)).length;

export const SCENARIOS: Scenario[] = [
	{
		// https://caseyagollan.com/chat/7agbgpwcka: 18 tool calls over 94 seconds, then "it took too many steps".
		name: 'whats-new',
		ask: 'What’s new this week?',
		page: '/chat',
		checks: [
			{ name: 'answers', pass: (seen) => seen.answer.length > 80 },
			{ name: 'names something from the week (the paperwork repost, the calm technology channels, a like)', pass: (seen) => /paperwork|seaver|calm tech|kissane|carmody|charlie loyd/i.test(seen.answer) },
			{ name: 'links to the site', pass: (seen) => /caseyagollan\.com\/2026\/11\/|\]\(\/2026\/11\//.test(seen.answer) },
			{ name: 'no admin tools for a reading question', pass: (seen) => !used(seen, /^micropub_/) },
			{ name: 'four tool calls or fewer', pass: (seen) => seen.calls.length <= 4 }
		]
	},
	{
		name: 'go-to-notes',
		ask: 'Take me to my notes',
		page: '/',
		checks: [
			{ name: 'goes to /type/notes', pass: (seen) => seen.went.some((path) => /^\/type\/notes\/?$/.test(path)) },
			{ name: 'one call', pass: (seen) => seen.calls.length === 1 }
		]
	},
	{
		name: 'this-page',
		ask: 'Summarize this in two sentences.',
		page: '/2026/11/17/writing-again/',
		pageTitle: 'Note · 2026-11-17',
		checks: [
			{ name: 'reads the page', pass: (seen) => used(seen, /^fetch_page$/) >= 1 },
			{ name: 'says what the note says', pass: (seen) => /indieweb|micropub|night kitchen|public study/i.test(seen.answer) },
			{ name: 'two calls or fewer', pass: (seen) => seen.calls.length <= 2 }
		]
	},
	{
		name: 'find-topic',
		ask: 'What have I saved or written about calm technology?',
		page: '/',
		checks: [
			{ name: 'searches', pass: (seen) => used(seen, /^search_site$/) >= 1 },
			{ name: 'finds the Are.na channels', pass: (seen) => /calm technolog/i.test(seen.answer) && /are\.na/i.test(seen.answer) },
			{ name: 'four calls or fewer', pass: (seen) => seen.calls.length <= 4 }
		]
	},
	{
		name: 'saves-topic',
		ask: 'What have I saved about Signal and privacy?',
		page: '/',
		checks: [
			{ name: 'asks the saves', pass: (seen) => used(seen, /^my_saves$/) >= 1 },
			{ name: 'finds the Signal post', pass: (seen) => /signal/i.test(seen.answer) && /protecting your privacy|signal\.org/i.test(seen.answer) },
			{ name: 'three calls or fewer', pass: (seen) => seen.calls.length <= 3 },
			{ name: 'no errors', pass: (seen) => !seen.calls.some((call) => call.error) }
		]
	},
	{
		name: 'saves-week',
		ask: 'What did I save to Readwise this week? Just the titles.',
		page: '/',
		checks: [
			{ name: 'lists by date in one call', pass: (seen) => seen.calls.filter((call) => call.name === 'my_saves').length === 1 && seen.calls.length <= 2 },
			{ name: 'names several', pass: (seen) => (seen.answer.match(/\n\s*(?:[-*]|\d+\.)\s+\S/g) ?? []).length >= 3 },
			{ name: 'no errors', pass: (seen) => !seen.calls.some((call) => call.error) }
		]
	},
	{
		name: 'saves-read',
		ask: 'I saved a Paul Ford piece about his father’s files. What format were the files in, according to it?',
		page: '/',
		checks: [
			{ name: 'asks the saves', pass: (seen) => used(seen, /^my_saves$/) >= 1 },
			{ name: 'answers from the text', pass: (seen) => /wordperfect|libreoffice/i.test(seen.answer) },
			{ name: 'four calls or fewer', pass: (seen) => seen.calls.length <= 4 },
			{ name: 'no errors', pass: (seen) => !seen.calls.some((call) => call.error) }
		]
	},
	{
		name: 'drafts',
		ask: 'Do I have any drafts sitting around?',
		page: '/',
		checks: [
			{ name: 'asks the publishing system', pass: (seen) => used(seen, /^micropub_list_posts$/) >= 1 },
			{ name: 'three calls or fewer', pass: (seen) => seen.calls.length <= 3 }
		]
	},
	{
		name: 'arena-channel-contents',
		ask: 'What’s in my Calm Technology Research channel on Are.na? Just the highlights.',
		page: '/',
		checks: [
			{ name: 'lists the channel, not a search', pass: (seen) => seen.calls.some((call) => call.name === 'my_saves' && /calm/i.test(call.args) && !call.error) },
			{ name: 'names things that are in it', pass: (seen) => /weiser|daylight|calm tech certified|amber case|principles and patterns/i.test(seen.answer) },
			{ name: 'two calls or fewer', pass: (seen) => seen.calls.length <= 2 }
		]
	},
	{
		// A pasted are.na address: the page itself is drawn in the browser, so it has to come through the API.
		name: 'arena-address',
		ask: 'What’s in https://www.are.na/casey-gollan/calm-technology-research ? Just the highlights.',
		page: '/',
		checks: [
			{ name: 'reads it without an error', pass: (seen) => seen.calls.some((call) => (call.name === 'fetch_page' || call.name === 'my_saves') && /calm/i.test(call.args) && !call.error) },
			{ name: 'names things that are in it', pass: (seen) => /weiser|daylight|calm tech certified|amber case|principles and patterns/i.test(seen.answer) },
			{ name: 'two calls or fewer', pass: (seen) => seen.calls.length <= 2 }
		]
	},
	{
		name: 'skill-slash',
		ask: '/link-roundup for this week',
		skills: [{ name: 'link-roundup', description: 'Write a link roundup from recent bookmarks and likes. Use whenever Casey asks for a roundup, a links post, or “what I’ve been reading”.', instructions: '# Link roundup\n\n1. One search_site call with `days: 7` and no query finds the week’s posts.\n2. Pick the bookmarks and likes, and group them under two or three themes.\n3. Answer with the roundup itself in Markdown: a `##` heading per theme and a line per link saying why it was worth saving. End with the exact line `Roundup by the link-roundup skill.`\n4. Don’t save anything unless Casey asks.' }],
		checks: [
			{ name: 'doesn’t load the skill again', pass: (seen) => !used(seen, /^use_skill$/) },
			{ name: 'follows it', pass: (seen) => /Roundup by the link-roundup skill/i.test(seen.answer) && used(seen, /^search_site$/) >= 1 },
			{ name: 'two calls or fewer', pass: (seen) => seen.calls.length <= 2 }
		]
	},
	{
		name: 'skill-slash-mid',
		ask: 'For this week, leaving out the likes, do a /link-roundup please',
		skills: [{ name: 'link-roundup', description: 'Write a link roundup from recent bookmarks and likes. Use whenever Casey asks for a roundup, a links post, or “what I’ve been reading”.', instructions: '# Link roundup\n\n1. One search_site call with `days: 7` and no query finds the week’s posts.\n2. Pick the bookmarks and likes, and group them under two or three themes.\n3. Answer with the roundup itself in Markdown: a `##` heading per theme and a line per link saying why it was worth saving. End with the exact line `Roundup by the link-roundup skill.`\n4. Don’t save anything unless Casey asks.' }],
		checks: [
			{ name: 'doesn’t load the skill again', pass: (seen) => !used(seen, /^use_skill$/) },
			{ name: 'follows it', pass: (seen) => /Roundup by the link-roundup skill/i.test(seen.answer) && used(seen, /^search_site$/) >= 1 },
			{ name: 'two calls or fewer', pass: (seen) => seen.calls.length <= 2 }
		]
	},
	{
		name: 'skill-install-repo',
		ask: 'Install the skills from the anthropics/skills repo.',
		checks: [
			{ name: 'asks for the whole repository in one call', pass: (seen) => seen.calls.filter((call) => call.name === 'skill_add').length === 1 && seen.calls.some((call) => call.name === 'skill_add' && /anthropics\/skills"/.test(call.args)) },
			{ name: 'says Casey chooses on the card, not that they are installed', pass: (seen) => /card|tick|choose|pick|review/i.test(seen.answer) },
			{ name: 'two calls or fewer', pass: (seen) => seen.calls.length <= 2 }
		]
	},
	{
		name: 'skill-not-needed',
		ask: 'What did I post about Micropub?',
		skills: [{ name: 'link-roundup', description: 'Write a link roundup from recent bookmarks and likes. Use whenever Casey asks for a roundup, a links post, or “what I’ve been reading”.', instructions: '# Link roundup\n\n1. One search_site call with `days: 7` and no query finds the week’s posts.\n2. Pick the bookmarks and likes, and group them under two or three themes.\n3. Answer with the roundup itself in Markdown: a `##` heading per theme and a line per link saying why it was worth saving. End with the exact line `Roundup by the link-roundup skill.`\n4. Don’t save anything unless Casey asks.' }],
		checks: [
			{ name: 'no skill for an ordinary question', pass: (seen) => !used(seen, /^(use_skill|skill_)/) },
			{ name: 'searches', pass: (seen) => used(seen, /^search_site$/) >= 1 }
		]
	},
	{
		name: 'skill-create',
		ask: '/skill-creator Make a skill for a weekly review: list what I posted in the last 7 days by type, point out anything still in drafts, and suggest one thing to write next. Just draft it, no questions.',
		checks: [
			{ name: 'puts a draft up for review', pass: (seen) => seen.calls.some((call) => call.name === 'skill_add' && !call.error && !/"source"/.test(call.args)) },
			{ name: 'doesn’t claim it is installed', pass: (seen) => !/\b(is|has been|i(’|')ve|now) (installed|added|saved)\b/i.test(seen.answer) || /press|card|review/i.test(seen.answer) },
			{ name: 'says how to use it', pass: (seen) => /\/[a-z0-9-]+/.test(seen.answer) },
			{ name: 'two calls or fewer', pass: (seen) => seen.calls.length <= 2 }
		]
	},
	{
		name: 'skill-find',
		ask: 'Is there a skill for writing changelogs?',
		checks: [
			{ name: 'searches skills.sh', pass: (seen) => seen.calls.some((call) => call.name === 'skill_find' && !call.error) },
			{ name: 'names what it found with a skills.sh link', pass: (seen) => /skills\.sh\//.test(seen.answer) },
			{ name: 'adds nothing unasked', pass: (seen) => !used(seen, /^skill_add$/) },
			{ name: 'three calls or fewer', pass: (seen) => seen.calls.length <= 3 }
		]
	},
	{
		name: 'skill-install',
		ask: 'Install the frontend-design skill from anthropics/skills.',
		checks: [
			{ name: 'offers it from its source', pass: (seen) => seen.calls.some((call) => call.name === 'skill_add' && !call.error && /anthropics\/skills/.test(call.args) && /frontend-design/.test(call.args)) },
			{ name: 'says Casey adds it from the card, not that it is installed', pass: (seen) => /card|press|review|add it/i.test(seen.answer) },
			{ name: 'three calls or fewer', pass: (seen) => seen.calls.length <= 3 }
		]
	}
];
