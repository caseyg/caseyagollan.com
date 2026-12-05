/**
 * Turns the JSON drafts the composer used to save into Markdown files with YAML front matter,
 * named for the day each was created: `bun utils/migrate-drafts.ts <drafts folder> [time zone]`.
 * Run it in a checkout of the drafts repository, then commit. Files other apps wrote are left alone.
 */
import { readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { draftFileId, draftFromLegacyJson, draftToMarkdown } from '../src/lib/server/publishing/draft-file';

const [folder, timeZone = 'America/New_York'] = process.argv.slice(2);
if (!folder) { console.error('Give the drafts folder.'); process.exit(1); }

for (const name of readdirSync(folder).sort()) {
	const legacy = name.match(/^\d{8}-([a-z0-9]{8})\.json$/);
	if (!legacy) continue;
	const draft = draftFromLegacyJson(name.slice(0, -5), readFileSync(join(folder, name), 'utf8'));
	const id = draftFileId(draft.kind, draft.fields, new Date(draft.created), timeZone, legacy[1]);
	// Renamed first, so git sees one file changing rather than one gone and one new.
	renameSync(join(folder, name), join(folder, `${id}.md`));
	writeFileSync(join(folder, `${id}.md`), draftToMarkdown({ ...draft, id }));
	console.log(`${name} -> ${id}.md`);
}
