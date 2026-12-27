import { readDocument, createDocument, updateDocument, type Properties } from '../document';
import { duplicateOriginal } from './duplicates';
import { withSourceTags } from '../../../source-tag';
import { getPostPermalink, POST_TYPE_PLURALS } from '../../../posts-types';
import { parsePost } from '../../parse-post';
import { DeliveryError, publicUrl, safePublicFetch, safePublicTreeFetch, type PublicFetcher } from '../public-fetch';
import { enrichSocialSnapshots } from '../social-snapshots';
import { archivePicture, socialImageStore, socialVideoStore, archivePhotoProperties, archiveLinkPreviewProperties } from '../social-media';
import { publishingConfig, type PublishingEnvironment } from '../config';
import { mastodonCredentials } from '../mastodon-oauth';
import { localTimestamp } from './timestamp';
import { arenaOAuthConfig, arenaToken, noteRefused } from '../arena-oauth';
import { arenaChanges, arenaFile, type ArenaPost, type ArenaState } from './arena';
import { mastodonPage, blueskyPage, blueskyPublic, blueskySyndicationUrls, type Activity, type GetJson, type Page } from './providers';

export type PesosEnvironment = PublishingEnvironment;
interface IndexEntry { path: string; sha: string; properties: Properties; permalink: string }
interface FeedState { pending: string[]; seen: string[] }
interface State { feeds: Record<string,FeedState>; arena?: ArenaState }
class UpstreamError extends Error {
 constructor(readonly status: number) { super(`PESOS upstream status ${status}`); }
}
interface Dependencies { fetcher?: PublicFetcher; now?: () => number; dryRun?: boolean }
const digest = async (text: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),b=>b.toString(16).padStart(2,'0')).join('');
const strings = (values: unknown) => (Array.isArray(values) ? values : typeof values === 'string' ? [values] : []).filter((v):v is string=>typeof v === 'string');

/** The action forms part of identity: liking and reposting one URL are different actions. */
export function identity(kind: Activity['kind'], value: string, actors: Record<string,string> = {}): string {
 try {
  if (value.startsWith('at://')) value = value.replace(/^at:\/\/([^/]+)\/app.bsky.feed.post\/(.+)$/, 'https://bsky.app/profile/$1/post/$2');
  let url = new URL(value);
  const alias = actors[url.origin + url.pathname.replace(/\/$/,'')];
  if (alias) url = new URL(alias);
  const blue = url.hostname === 'bsky.app' && url.pathname.match(/^\/profile\/([^/]+)\/post\/([^/]+)\/?$/);
  if (blue) return `${kind}:bsky:${actors[blue[1].toLowerCase()] ?? blue[1].toLowerCase()}:${blue[2]}`;
  const mastodon = url.pathname.match(/^\/(?:@[^/]+\/|users\/[^/]+\/statuses\/|web\/statuses\/)(\d+)\/?$/);
  if (mastodon) return `${kind}:mastodon:${url.hostname}:${mastodon[1]}`;
  // A post at the root of its site (`/?p=12`) is told apart only by its query.
  url.hash = ''; if (url.pathname !== '/') url.search = ''; url.pathname = url.pathname.replace(/\/$/,'');
  return `${kind}:${url.href}`;
 } catch { return `${kind}:${value}`; }
}
export function indexIdentities(entries: (Pick<IndexEntry,'properties'> & Partial<Pick<IndexEntry,'permalink'>>)[], actors: Record<string,string> = {}): Set<string> {
 const result = new Set<string>();
 for (const {properties:p,permalink} of entries) {
  if (permalink) result.add(identity('post',permalink,actors));
  const kind = p['like-of']?.length ? 'like' : p['repost-of']?.length ? 'repost' : 'post';
  for (const url of strings(p.syndication)) {
   result.add(identity('post',url,actors));
   result.add(identity(kind,url,actors));
  }
  for (const url of strings(p['pesos-source'])) result.add(`source:${url}`);
  for (const url of strings(p['like-of'])) result.add(identity('like',url,actors));
  for (const url of strings(p['repost-of'])) result.add(identity('repost',url,actors));
 }
 return result;
}
export function alreadyRepresented(activity: Activity, keys: Set<string>, actors: Record<string,string> = {}): boolean {
 // Likes and reposts of a site's own post (including its syndicated copies)
 // must not create another site entry. Other actions keep separate identities.
 if (activity.kind !== 'post' && keys.has(identity('post',activity.target ?? activity.url,actors))) return true;
 return keys.has(`source:${activity.id}`) || keys.has(identity(activity.kind,activity.target ?? activity.url,actors)) || keys.has(identity(activity.kind,activity.url,actors));
}
export async function activityDocument(activity: Activity, timeZone: string, occupied: Iterable<string> = []): Promise<{path:string;content:string}> {
 const date = localTimestamp(activity.published,timeZone);
 const folder = activity.kind === 'like' ? 'likes' : activity.kind === 'repost' ? 'reposts' : activity.properties['in-reply-to'] ? 'replies' : activity.properties.photo ? 'photos' : activity.properties.video ? 'videos' : 'notes';
 const properties: Properties = {...activity.properties,published:[date],'pesos-source':[activity.id]};
 if (activity.kind === 'post' || (activity.kind === 'repost' && activity.url !== activity.target)) properties.syndication = [activity.url];
 properties.category = withSourceTags(strings(properties.category),[activity.id]);
 if (!properties.category.length) delete properties.category;
 if (activity.dateSource) properties['pesos-date-source'] = [activity.dateSource];
 if (activity.target) properties[activity.kind === 'like' ? 'like-of' : 'repost-of'] = [activity.target];
 // Deliberately omit mp-syndicate-to: imports must never be syndicated back out.
 const target = new URL(activity.target ?? activity.url);
 // Not every server ends an address in an ID (WordPress has `/?p=12`): then the activity's own ID names the file.
 const last = target.pathname.replace(/\/$/,'').split('/').pop() ?? '';
 const id = /^[a-zA-Z0-9_-]+$/.test(last) ? last : activity.id.split(/[:/]/).pop() ?? '';
 if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error('Invalid social post ID');
 // Permalinks omit folders, so detect collisions across every post type.
 const used = new Set([...occupied].map(path=>path.split('/').pop()));
 let slug = id;
 const prefix = date.slice(0,10);
 if (used.has(`${prefix}-${slug}.md`)) slug = `${id}-${activity.kind}`;
 if (used.has(`${prefix}-${slug}.md`)) slug = `${id}-${activity.kind}-${target.hostname.replace(/[^a-zA-Z0-9-]/g,'-')}`;
 const base = slug;
 for(let n=2;used.has(`${prefix}-${slug}.md`);n++) slug = `${base}-${n}`;
 return {path:`${folder}/${date.slice(0,10)}-${slug}.md`,content:createDocument(properties)};
}

/** Posts a social feed adds in one run: a few as they happen, more while it catches up on its past. */
const FEED_FILES = 2, CATCH_UP_FILES = 10;
/** Mark a file as history (`post.archive`): nothing is ever sent for it. */
const asArchive = (content: string) => content.replace(/^---\n/,'---\n_pesosArchive: true\n');

/** Files the Are.na import writes in one run. */
const ARENA_FILES = 20;

/** Every key under a prefix, so a run only reads what is there. */
async function storedKeys(bucket: R2Bucket, prefix: string): Promise<Set<string>> {
 const keys = new Set<string>();
 let cursor: string | undefined;
 do {
  const page: R2Objects = await bucket.list({prefix,...(cursor ? {cursor} : {})});
  for (const object of page.objects) keys.add(object.key);
  cursor = page.truncated ? page.cursor : undefined;
 } while (cursor);
 return keys;
}

/** Bound concurrent reads and finish in-flight work before releasing the scan lease. */
async function mapReads<T,R>(items: T[], read: (item:T)=>Promise<R>): Promise<R[]> {
 const results = new Array<R>(items.length);
 let next = 0;
 let failure: {error:unknown} | undefined;
 await Promise.all(Array.from({length:Math.min(4,items.length)},async()=>{
  while (!failure && next < items.length) {
   const index = next++;
   try { results[index] = await read(items[index]); }
   catch (error) { failure ??= {error}; }
  }
 }));
 if (failure) throw failure.error;
 return results;
}

export async function processPesos(env: PesosEnvironment, dependencies: Dependencies = {}) {
 const result = {imported:0,merged:0,skipped:0,feeds:0,failedFeeds:0,dryRun:!!dependencies.dryRun};
 if (env.PESOS_ENABLED !== 'true') return result;
 const config = publishingConfig(env);
 if (!config?.state) throw new Error('PESOS requires publishing configuration and state');
 const bucket = config.state;
 const now = dependencies.now ?? Date.now;
 const fetcher = dependencies.fetcher ?? safePublicFetch;
 const started = now();
 let stage = 'lease';
 let requests = 0;
 let indexed = 0;
 const diagnostic = (event: string, error?: unknown, extra: Record<string,unknown> = {}) => {
  // Never log arbitrary exception text, URLs, headers, or upstream response bodies.
  const code = error instanceof UpstreamError ? 'upstream_status' : error instanceof DeliveryError ? 'public_fetch' : error instanceof Error && error.name === 'TimeoutError' ? 'timeout' : error ? 'internal' : undefined;
  const reasons = ['Public DNS lookup failed','Public DNS has no addresses','DNS destination is not public','Public fetch timed out','Public fetch failed','Response exceeds body limit','Syndication outcome pending reconciliation','PESOS checkpoint raced','PESOS commit conflicted or outcome unknown','PESOS commit unavailable','Incomplete content tree','Content index exceeds safety limit','Invalid content blob','Invalid social post ID','Unable to resolve Bluesky identity'];
  const reason = error instanceof Error && reasons.includes(error.message) ? error.message : undefined;
  const log = error ? console.error : console.log;
  log(JSON.stringify({event,stage,elapsedMs:now()-started,requests,indexed,...(code ? {code} : {}),...(reason ? {reason} : {}),...(error instanceof UpstreamError ? {status:error.status} : {}),...extra}));
 };
 const progress = (next: string) => { stage = next; diagnostic('pesos_stage'); };
 const deadline = AbortSignal.timeout(7 * 60_000);
 const requestWith = (read: PublicFetcher): GetJson => async (url,headers = {}) => {
  const target = publicUrl(url);
  requests++;
  try {
   const response = await read(url,{headers:{Accept:'application/json',...headers},cache:'no-store',redirect:'error',signal:AbortSignal.any([deadline,AbortSignal.timeout(15_000)])});
   if (!response.ok) throw new UpstreamError(response.status);
   return {data:await response.json(),link:response.headers.get('link') ?? undefined};
  } catch (error) { diagnostic('pesos_request_failed',error,{host:target.hostname}); throw error; }
 };
 const request = requestWith(fetcher);
 const leaseKey = 'private/pesos/lease.json';
 const previous = await bucket.get(leaseKey);
 if (previous && (await previous.json<{until:number}>()).until > now()) return result;
 const lease = await bucket.put(leaseKey,JSON.stringify({until:now()+8*60_000}),{onlyIf:previous ? {etagMatches:previous.etag} : {etagDoesNotMatch:'*'}});
 if (!lease) return result;
 try {
  progress('content_head');
  const githubHeaders = {Authorization:`Bearer ${config.token}`,'User-Agent':'caseyagollan-pesos','X-GitHub-Api-Version':'2022-11-28'};
  const repo = `https://api.github.com/repos/${config.owner}/${config.repo}`;
  const head = (await request(`${repo}/git/ref/heads/${encodeURIComponent(config.branch)}`,githubHeaders)).data.object.sha as string;
  progress('content_tree');
  const tree = (await requestWith(dependencies.fetcher ?? safePublicTreeFetch)(`${repo}/git/trees/${head}?recursive=1`,githubHeaders)).data;
  if (tree.truncated || !Array.isArray(tree.tree)) throw new Error('Incomplete content tree');
  const folders = new Set(Object.values(POST_TYPE_PLURALS));
  const files = tree.tree.filter((f:any)=>f.type === 'blob' && folders.has(f.path.split('/')[0]) && /^[^/]+\/[^/]+\.md$/.test(f.path));
  if (files.length > 20000) throw new Error('Content index exceeds safety limit');
  const readBlob = async (sha: string): Promise<string> => {
   const blob = (await request(`${repo}/git/blobs/${sha}`,githubHeaders)).data;
   if (blob.encoding !== 'base64' || typeof blob.content !== 'string' || blob.size > 1024*1024) throw new Error('Invalid content blob');
   return new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(blob.content.replace(/\s/g,'')),c=>c.charCodeAt(0)));
  };
  progress('content_index');
  // A read per post took most of a run's seven minutes, so what every post says is also kept in a few files
  // by the first letter of its blob hash. A post's own file holds what a run cut short had already read.
  const shardKey = (shard:string) => `private/pesos/index-shards/${shard}.json`;
  const shards = [...new Set<string>(files.map((file:{sha:string})=>file.sha[0]))];
  const kept = new Map<string,Record<string,IndexEntry>>(await mapReads(shards,async shard => {
   const saved = await bucket.get(shardKey(shard));
   return [shard,saved ? await saved.json<Record<string,IndexEntry>>() : {}] as const;
  }));
  const stale = new Set<string>();
  const entries: IndexEntry[] = await mapReads(files,async (file: {path:string;sha:string}) => {
   const key = `private/pesos/index/${file.sha}.json`;
   const sharded = kept.get(file.sha[0])?.[file.sha];
   if (!sharded) stale.add(file.sha[0]);
   const cached = sharded ? undefined : await bucket.get(key);
   let entry: IndexEntry;
   if (sharded || cached) {
    const cachedEntry = sharded ?? await cached!.json<IndexEntry>();
    entry = {...cachedEntry,path:file.path,sha:file.sha};
    const name = file.path.split('/')[1];
    entry.permalink = new URL(getPostPermalink({date:strings(entry.properties.published)[0] ?? '',slug:name.replace(/\.md$/,'').replace(/^\d{4}-\d{2}-\d{2}-/,'')}),config.me).href;
    // Blob hashes survive renames; refresh cached locations from the current tree.
    if(cached && (cachedEntry.path !== entry.path || cachedEntry.permalink !== entry.permalink)) await bucket.put(key,JSON.stringify(entry));
   }
   else {
    const content = await readBlob(file.sha);
    const [folder,name] = file.path.split('/');
    const post = parsePost(content,folder,name);
    entry = {path:file.path,sha:file.sha,properties:readDocument(content).properties,permalink:new URL(getPostPermalink(post),config.me).href};
    await bucket.put(key,JSON.stringify(entry));
   }
   indexed++;
   if (indexed % 200 === 0) diagnostic('pesos_progress');
   return entry;
  });
  // Rewritten whole, so posts that changed or went away drop out.
  for (const shard of stale) await bucket.put(shardKey(shard),JSON.stringify(Object.fromEntries(entries.filter(entry=>entry.sha[0] === shard).map(entry=>[entry.sha,entry]))));
  kept.clear();
  progress('bluesky_handles');
  const actors: Record<string,string> = {};
  const handles = new Set<string>();
  for (const entry of entries) for (const values of Object.values(entry.properties)) for (const url of strings(values)) {
   const handle = url.match(/^https:\/\/bsky.app\/profile\/([^/]+)\/post\//)?.[1];
   if (handle && !handle.startsWith('did:')) handles.add(handle.toLowerCase());
  }
  const blue = env.PUBLISHING_BLUESKY_IDENTIFIER?.trim() ? {identifier:env.PUBLISHING_BLUESKY_IDENTIFIER,service:env.PUBLISHING_BLUESKY_SERVICE ?? 'https://bsky.social'} : undefined;
  if (blue) handles.add(blue.identifier.toLowerCase());
  for (const handle of handles) {
   if (handle.startsWith('did:')) { actors[handle] = handle; continue; }
   const {data} = await request(`https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(handle)}`);
   if (typeof data.did !== 'string') throw new Error('Unable to resolve Bluesky identity');
   actors[handle] = data.did;
  }
  progress('mastodon_aliases');
  let mastodonAliasesReady = true;
  const ownMastodon = config.syndication?.mastodon ? publicUrl(config.syndication.mastodon.instance).host : undefined;
  // Servers that didn't answer in this run. Their posts keep their own address, and are asked about again next run.
  const silent = new Set<string>();
  // Like the posts, what every address turned out to be is kept in one file; an address's own file
  // holds what a run cut short had already asked.
  const aliasesKey = 'private/pesos/aliases.json';
  let aliases: Record<string,string> = {};
  let aliasesChanged = false;
  try {
  const savedAliases = await bucket.get(aliasesKey);
  if (savedAliases) aliases = await savedAliases.json<Record<string,string>>();
  // Mastodon local URLs for federated posts carry a different status ID from
  // the author's canonical URL. Resolve those aliases before comparing likes/reposts.
  for (const entry of entries) for (const url of [...strings(entry.properties['like-of']),...strings(entry.properties['repost-of']),...strings(entry.properties.syndication)]) {
   let parsed: URL;
   try { parsed = publicUrl(url); } catch { continue; }
   const match = parsed.pathname.match(/^\/(?:@[^/]+\/|users\/[^/]+\/statuses\/|web\/statuses\/)(\d+)\/?$/);
   if (!match || silent.has(parsed.host)) continue;
   const alias = parsed.origin + parsed.pathname.replace(/\/$/,'');
   if (Object.hasOwn(aliases,alias)) { actors[alias] = aliases[alias]; continue; }
   const key = `private/pesos/aliases/${await digest(alias)}.json`;
   const cached = await bucket.get(key);
   if (cached) { actors[alias] = aliases[alias] = (await cached.json<{url:string}>()).url; aliasesChanged = true; continue; }
   try {
    const {data} = await request(`${parsed.origin}/api/v1/statuses/${match[1]}`);
    const canonical = publicUrl(data.url).href;
    actors[alias] = aliases[alias] = canonical;
    aliasesChanged = true;
    await bucket.put(key,JSON.stringify({url:canonical}));
   } catch (error) {
    // A deleted original cannot appear in a current activity feed.
    if (error instanceof UpstreamError && [404,410].includes(error.status)) continue;
    // Casey's own server is where a post has a second, local address: without its answer
    // two addresses may be one post, so its feeds wait. Any other server only confirms
    // its own post's address, so one that is down must not hold up everything else.
    if (parsed.host === ownMastodon) throw error;
    silent.add(parsed.host);
    diagnostic('pesos_alias_skipped',error);
   }
  }
  if (aliasesChanged) await bucket.put(aliasesKey,JSON.stringify(aliases));
  } catch (error) {
   // Unresolved Mastodon identities must pause that provider, not Bluesky.
   // Leave its checkpoints unchanged rather than risk duplicate imports.
   mastodonAliasesReady = false;
   result.failedFeeds++;
   diagnostic('pesos_feed_failed',error,{feed:'mastodon:aliases'});
  }
  progress('syndication_receipts');
  const keys = indexIdentities(entries,actors);
  // An outbound send can succeed before its Git bookkeeping lands. Never import in that gap.
  // Few posts were ever sent anywhere, so the receipts are listed first and only those there are read.
  const receipts = await storedKeys(bucket,'private/syndication/');
  await mapReads(entries.flatMap(entry=>(['mastodon','bluesky'] as const).map(service=>({entry,service}))),async ({entry,service}) => {
   const key = `private/syndication/${await digest(`${entry.permalink}\0${service}`)}.json`;
   if (!receipts.has(key)) return;
   const receipt = await bucket.get(key);
   if (!receipt) return;
   const data = await receipt.json<{status:string;url?:string;parts?:{url?:unknown}[]}>();
   if (data.status === 'sending') throw new Error('Syndication outcome pending reconciliation');
   if (data.url) {
    const kind = entry.properties['like-of']?.length ? 'like' : entry.properties['repost-of']?.length ? 'repost' : 'post';
    keys.add(identity('post',data.url,actors));
    keys.add(identity(kind,data.url,actors));
   }
   // Every post of a syndicated thread is this entry, not a new note of its own.
   for (const part of data.parts ?? []) if (typeof part.url === 'string') keys.add(identity('post',part.url,actors));
  });
  progress('feed_setup');
  const stored = await bucket.get('private/pesos/state.json');
  const state: State = stored ? await stored.json<State>() : {feeds:{}};
  const feeds: {name:string;page:(cursor?:string)=>Promise<Page>}[] = [];
  const mastodonAccount = config.syndication?.mastodon;
  if (mastodonAccount && mastodonAliasesReady) {
   try {
   // The OAuth connection when there is one, otherwise the static token.
   const mastodon = await mastodonCredentials(mastodonAccount);
   const base = publicUrl(mastodon.instance).origin;
   const account = (await request(`${base}/api/v1/accounts/verify_credentials`,{Authorization:`Bearer ${mastodon.token}`})).data;
   if (typeof account.id !== 'string') throw new Error('Invalid Mastodon identity');
   for (const kind of ['post','like'] as const) feeds.push({name:`mastodon:${kind}`,page:cursor=>mastodonPage(request,base,mastodon.token,account.id,kind,cursor,new Date(now()).toISOString())});
   } catch (error) {
    diagnostic('pesos_feed_failed',error);
    result.failedFeeds++;
    console.warn(JSON.stringify({event:'pesos_provider_failed',feed:'mastodon:identity'}));
   }
  }
  const arenaSince = env.PESOS_ARENA_SINCE?.trim();
  if (blue) for (const kind of ['post','like','repost'] as const) feeds.push({name:`bluesky:${kind}`,page:cursor=>blueskyPage(request,publicUrl(blue.service).origin,actors[blue.identifier.toLowerCase()],kind,cursor)});
  if (!feeds.length && !arenaSince) throw new Error('No PESOS providers configured');
  const setBlueskySyndicationUrl = blueskySyndicationUrls(request);
  const additions: {path:string;content:string}[] = [];
  const updates = new Map<string,{path:string;content:string}>();
  let live = 0;
  for (const feed of feeds) {
   progress(feed.name);
   try {
   let full = false;
   let feedImports = 0;
   const known = state.feeds[feed.name];
   const checkpoint = known ?? {pending:[],seen:[]};
   const seen = new Set(checkpoint.seen);
   const pending = [...checkpoint.pending];
   // Check the newest page every run, while draining durable older page cursors.
   const cursors: (string|undefined)[] = [undefined,...(pending.length ? [pending.shift()!] : [])];
   for (const cursor of cursors) {
    // A feed read for the first time, and the pages behind its newest, are the past: they get
    // their pages on the site, but no Webmentions or social copies.
    const past = !known || cursor !== undefined;
    const page = await feed.page(cursor);
    const fresh = page.ids.some(id=>!seen.has(id));
    for (const activity of page.activities) {
     if (seen.has(activity.id)) continue;
     if (alreadyRepresented(activity,keys,actors)) { result.skipped++; seen.add(activity.id); continue; }
     // Give every feed capacity during a large historical backfill.
     if (feedImports >= (past ? CATCH_UP_FILES : FEED_FILES) || (!past && live >= 12)) { full = true; break; }
     if (activity.service === 'bluesky' && activity.kind === 'post') {
      const uri = activity.kind === 'post' ? activity.id : activity.target!.replace(/^https:\/\/bsky.app\/profile\/([^/]+)\/post\/(.+)$/, 'at://$1/app.bsky.feed.post/$2');
      if (!await blueskyPublic(request,uri)) { result.skipped++; seen.add(activity.id); continue; }
     }
     await setBlueskySyndicationUrl(activity);
     const match = duplicateOriginal(activity,[...entries,...additions.map(file=>({path:file.path,sha:'',permalink:'',properties:readDocument(file.content).properties}))]);
     if (match) {
      const staged = additions.find(file=>file.path === match.path);
      let content = staged?.content ?? updates.get(match.path)?.content;
      if (content === undefined) {
       content = await readBlob(match.sha);
      }
      content = updateDocument(content,{add:{'pesos-source':[activity.id],syndication:[activity.url]}});
      if (staged) staged.content = content;
      else { updates.set(match.path,{path:match.path,content}); match.properties = readDocument(content).properties; }
      keys.add(`source:${activity.id}`);
      keys.add(identity('post',activity.url,actors));
      seen.add(activity.id);
      feedImports++; result.merged++; if (!past) live++;
      continue;
     }
     if(activity.kind==='post'&&!dependencies.dryRun)activity.properties=await archivePhotoProperties(activity.properties,socialImageStore(config.mediaBucket,config.me,config.mediaBaseUrl),dependencies.fetcher);
     // Link card thumbnails are only ever served from saved copies; dry runs keep the card text.
     if(activity.kind==='post')activity.properties=await archiveLinkPreviewProperties(activity.properties,dependencies.dryRun?undefined:socialImageStore(config.mediaBucket,config.me,config.mediaBaseUrl),dependencies.fetcher);
     let file = await activityDocument(activity,config.timeZone,[...entries,...additions].map(file=>file.path));
     if (activity.kind !== 'post' || activity.properties['in-reply-to']?.length || activity.properties['quotation-of']?.length) file.content = await enrichSocialSnapshots(file.content,fetcher,{storeImage:dependencies.dryRun ? undefined : socialImageStore(config.mediaBucket,config.me,config.mediaBaseUrl),storeVideo:dependencies.dryRun ? undefined : socialVideoStore(config.mediaBucket,config.me,config.mediaBaseUrl),timeoutMs:10_000,mastodonInstance:mastodonAccount?.instance});
     if (past) file.content = asArchive(file.content);
     additions.push(file);
     feedImports++; if (!past) live++;
     keys.add(`source:${activity.id}`);
     keys.add(identity(activity.kind,activity.target ?? activity.url,actors));
     seen.add(activity.id);
    }
    if (full) break;
    for (const id of page.ids) seen.add(id);
    if (page.cursor && fresh && page.cursor !== cursor && !pending.includes(page.cursor)) pending.push(page.cursor);
   }
   // If a page was only partly imported, retry it next time; Git identities make this safe.
   if (full) continue;
   state.feeds[feed.name] = {pending,seen:[...seen]};
   result.feeds++;
   } catch (error) {
    diagnostic('pesos_feed_failed',error);
    result.failedFeeds++;
    console.warn(JSON.stringify({event:'pesos_provider_failed',feed:feed.name}));
   }
  }
  if (arenaSince) {
   progress('arena');
   try {
    const posts = new Map<string,ArenaPost>();
    for (const entry of entries) for (const id of strings(entry.properties['pesos-source'])) if (id.startsWith('arena:')) posts.set(id,entry);
    const options = {posts,occupied:[...entries,...additions].map(file=>file.path),timeZone:config.timeZone,origin:config.me,since:arenaSince};
    const oauth = arenaOAuthConfig(config.me,config.state,env.ARENA_CLIENT_ID);
    const token = await arenaToken(oauth);
    const {plan,state:read} = await arenaChanges(request,options,state.arena,token,now()).catch(async error => {
     if (!token || !(error instanceof UpstreamError) || error.status !== 401) throw error;
     // Are.na no longer takes the token: read as a guest, and let /account ask for a new connection.
     await noteRefused(oauth!,now());
     return arenaChanges(request,options,state.arena,undefined,now());
    });
    const store = dependencies.dryRun ? undefined : archivePicture(socialImageStore(config.mediaBucket,config.me,config.mediaBaseUrl),dependencies.fetcher);
    const create = plan.create.slice(0,ARENA_FILES), update = plan.update.slice(0,ARENA_FILES-create.length);
    const files = [];
    for (const post of create) files.push(await arenaFile(post,store));
    const edits = [];
    for (const change of update) edits.push({path:change.path,content:updateDocument(updates.get(change.path)?.content ?? await readBlob(entries.find(entry=>entry.path === change.path)!.sha),{replace:change.replace})});
    additions.push(...files);
    for (const file of edits) updates.set(file.path,file);
    result.merged += edits.length;
    // What didn't fit is worked out again next time, from the same channels.
    if (create.length + update.length === plan.create.length + plan.update.length) { state.arena = read; result.feeds++; }
   } catch (error) {
    diagnostic('pesos_feed_failed',error);
    result.failedFeeds++;
    console.warn(JSON.stringify({event:'pesos_provider_failed',feed:'arena'}));
   }
  }
  progress('content_commit');
  const changes = [...updates.values(),...additions];
  if (changes.length && !dependencies.dryRun) {
   // Compare-and-swap against the exact Git revision used for deduplication.
   // A concurrent site post forces the entire scan to retry with a fresh index.
   const response = await fetcher('https://api.github.com/graphql',{method:'POST',headers:{...githubHeaders,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.any([deadline,AbortSignal.timeout(15_000)]),body:JSON.stringify({query:'mutation Import($input: CreateCommitOnBranchInput!) { createCommitOnBranch(input: $input) { commit { oid } } }',variables:{input:{branch:{repositoryNameWithOwner:`${config.owner}/${config.repo}`,branchName:config.branch},expectedHeadOid:head,message:{headline:`Import ${additions.length} and consolidate ${result.merged} social activities (PESOS)`},fileChanges:{additions:changes.map(file=>({path:file.path,contents:btoa(Array.from(new TextEncoder().encode(file.content),b=>String.fromCharCode(b)).join(''))}))}}}})});
   if (!response.ok) throw new Error('PESOS commit unavailable');
   const data = await response.json() as {errors?:unknown[];data?:{createCommitOnBranch?:{commit?:{oid?:string}}}};
   if (data.errors?.length || !data.data?.createCommitOnBranch?.commit?.oid) throw new Error('PESOS commit conflicted or outcome unknown');
  }
  progress('checkpoint');
  if (!dependencies.dryRun) {
   const saved = await bucket.put('private/pesos/state.json',JSON.stringify(state),{onlyIf:stored ? {etagMatches:stored.etag} : {etagDoesNotMatch:'*'}});
   if (!saved) throw new Error('PESOS checkpoint raced');
  }
  result.imported = additions.length;
  diagnostic('pesos_complete',undefined,result);
  return result;
 } catch (error) {
  diagnostic('pesos_failed',error);
  throw error;
 } finally {
  // Keep the lease object and conditionally expire it; never delete a successor's lease.
  await bucket.put(leaseKey,JSON.stringify({until:0}),{onlyIf:{etagMatches:lease.etag}});
 }
}
