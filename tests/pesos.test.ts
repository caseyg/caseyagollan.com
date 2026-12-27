import { test, expect, spyOn } from 'bun:test';
import { identity, indexIdentities, alreadyRepresented, activityDocument, processPesos } from '../src/lib/server/publishing/pesos/importer';
import { mastodonActivity, importedContent, blueskyActivity, mastodonPage, blueskyPage, type Activity } from '../src/lib/server/publishing/pesos/providers';
import { readDocument } from '../src/lib/server/publishing/document';
import type { PesosEnvironment } from '../src/lib/server/publishing/pesos/importer';

const did = 'did:plc:abcdef';
const url = `https://bsky.app/profile/${did}/post/abc123`;
const activity: Activity = {id:`at://${did}/app.bsky.feed.like/xyz`,service:'bluesky',kind:'like',url,target:url,published:'2026-11-07T01:00:00Z',properties:{}};
const mastodon = {account:{locked:false},id:'123',url:'https://social.coop/@caseyg/123',created_at:'2026-11-07T01:00:00Z',visibility:'public',content:'<p>Hello<script>alert(1)</script></p>',media_attachments:[{type:'image',url:'https://social.coop/image.jpg',description:'An image'}]};

test('deduplication checks all existing site content, normalizes aliases, and keeps action identities separate',()=>{
 const actors = {'caseyagollan.com':did};
 const keys = indexIdentities([{properties:{'like-of':['https://bsky.app/profile/caseyagollan.com/post/abc123/']}}],actors);
 expect(alreadyRepresented(activity,keys,actors)).toBe(true);
 expect(alreadyRepresented({...activity,kind:'repost'},keys,actors)).toBe(false);
 expect(alreadyRepresented({...activity,kind:'post'},keys,actors)).toBe(false);
 const postKeys = indexIdentities([{properties:{syndication:[url]}}]);
 expect(alreadyRepresented({...activity,kind:'post'},postKeys)).toBe(true);
 expect(alreadyRepresented(activity,postKeys)).toBe(true);
 expect(alreadyRepresented({...activity,kind:'repost'},postKeys)).toBe(true);
 expect(identity('like','https://social.coop/users/caseyg/statuses/123?x=y')).toBe(identity('like',mastodon.url));
 expect(identity('like',`at://${did}/app.bsky.feed.post/abc123`)).toBe(identity('like',url));
});
test('self-likes match site permalinks and federated aliases without suppressing unrelated likes',()=>{
 const permalink = 'https://caseyagollan.com/2025/09/07/indiekit-progress/';
 const canonical = 'https://social.coop/@caseyg/115164254382519869';
 const alias = 'https://other.example/@caseyg@social.coop/456';
 const actors = {[alias]:canonical};
 const keys = indexIdentities([{permalink,properties:{syndication:[canonical]}}],actors);
 for (const target of [permalink.slice(0,-1),canonical,alias]) {
  expect(alreadyRepresented({...activity,target},keys,actors)).toBe(true);
 }
 expect(alreadyRepresented(activity,keys,actors)).toBe(false);
});
test('consolidated cross-network originals retain every source identity',()=>{
 const keys = indexIdentities([{properties:{
  syndication:[url,mastodon.url],
  'pesos-source':['mastodon:post:123',`at://${did}/app.bsky.feed.post/abc123`]
 }}]);
 expect(alreadyRepresented({...activity,kind:'post'},keys)).toBe(true);
 expect(alreadyRepresented({...activity,kind:'post',id:'mastodon:post:123',url:mastodon.url,target:undefined},keys)).toBe(true);
 expect(alreadyRepresented({...activity,target:mastodon.url},keys)).toBe(true);
});
test('source record identity survives changes to target URLs and deleted site entries remain represented',()=>{
 expect(alreadyRepresented(activity,indexIdentities([{properties:{'pesos-source':[activity.id],deleted:['true']}}]))).toBe(true);
});
test('imported files use current document conventions, local dates, stable slugs, and no outbound syndication request',async()=>{
 const first = await activityDocument(activity,'America/New_York');
 expect(first.path).toBe('likes/2026-11-06-abc123.md');
 expect(await activityDocument(activity,'America/New_York')).toEqual(first);
 const p = readDocument(first.content).properties;
 expect(p.published).toEqual(['2026-11-06T20:00:00-05:00']);
 expect(p['like-of']).toEqual([url]);
 expect(p['mp-syndicate-to']).toBeUndefined();
 expect(p.syndicationTargets).toBeUndefined();
 expect(p['pesos-source']).toEqual([activity.id]);
});
test('Mastodon filters non-public originals and boosts, sanitizes HTML, and preserves media alt text',()=>{
 const post = mastodonActivity(mastodon,'post','2026-11-07T00:00:00Z')!;
 expect(JSON.stringify(post.properties.content)).not.toContain('<script>');
 expect(post.properties.photo).toEqual([{url:'https://social.coop/image.jpg',alt:'An image'}]);
 expect(mastodonActivity({...mastodon,visibility:'private'},'post','now')).toBeUndefined();
 expect(mastodonActivity({...mastodon,reblog:{...mastodon,visibility:'unlisted'}},'post','now')).toBeUndefined();
 const boost = mastodonActivity({...mastodon,id:'456',reblog:mastodon},'post','now')!;
 expect(boost.kind).toBe('repost'); expect(boost.target).toBe(mastodon.url);
 expect(mastodonActivity(mastodon,'like','2026-11-08T00:00:00Z')!.published).toBe(mastodon.created_at);
});
test('Bluesky reads distinct post/like/repost records and preserves facets, replies, and media',()=>{
 const record = {uri:`at://${did}/app.bsky.feed.post/abc123`,value:{createdAt:activity.published,text:'a link',facets:[{features:[{$type:'app.bsky.richtext.facet#link',uri:'https://example.com/full-link'}]}],reply:{parent:{uri:`at://${did}/app.bsky.feed.post/parent`}},embed:{$type:'app.bsky.embed.images',images:[{alt:'Alt',image:{ref:{$link:'cid'}}}]}}};
 const post = blueskyActivity(record,'post')!;
 expect(post.properties.content).toEqual(['a link\n\nhttps://example.com/full-link']);
 expect(post.properties['p3k-content-type']).toEqual(['text/markdown']);
 expect(post.properties['in-reply-to']).toEqual([`https://bsky.app/profile/${did}/post/parent`]);
 expect(post.properties.photo?.[0]).toMatchObject({alt:'Alt'});
 expect(blueskyActivity({uri:activity.id,value:{createdAt:activity.published,subject:{uri:record.uri}}},'like')!.target).toBe(url);
});
// The post at https://caseyagollan.com/2026/11/14/3n2cde25cgc2m/, as listRecords returns it.
const linkCardPost = {"uri": "at://did:plc:s3fw2giksymfvruno3tvem4k/app.bsky.feed.post/3n2cde25cgc2m", "value": {"$type": "app.bsky.feed.post", "createdAt": "2026-11-14T20:24:13.765Z", "embed": {"$type": "app.bsky.embed.external", "external": {"description": "Words in Space is the work of Shannon Mattern.", "thumb": {"$type": "blob", "ref": {"$link": "bafkreib2k675zsf3mxoo2yi3i3mylwq3m7jknze7id6hilsszt3c3tamg4"}, "mimeType": "image/jpeg", "size": 567763}, "title": "It Just Keeps Happening", "uri": "https://wordsinspace.net/2026/11/13/it-just-keeps-happening/"}}, "facets": [{"$type": "app.bsky.richtext.facet", "features": [{"$type": "app.bsky.richtext.facet#mention", "did": "did:plc:jtzxnbwxwbywld23yvnyokzf"}], "index": {"byteEnd": 49, "byteStart": 22}}, {"features": [{"$type": "app.bsky.richtext.facet#link", "uri": "https://wordsinspace.net/2026/11/13/it-just-keeps-happening/"}], "index": {"byteEnd": 273, "byteStart": 241}}], "langs": ["en"], "text": "Happy belated bday to @shannonmattern.bsky.social 🎈 and thank you for being a beacon of light (and carrier of the \"small, weird, local, public, and principled\") as \"so many systems fail and bodies break and lives dissipate\" 🫶 god damn wordsinspace.net/2026/11/13/i..."}};
test('Bluesky posts apply facets to shortened links and mentions and keep the external embed as a card',()=>{
 const post = blueskyActivity(linkCardPost,'post')!;
 const markdown = post.properties.content![0] as string;
 // Imported posts are stored as Markdown.
 expect(markdown).toContain('[@shannonmattern.bsky.social](https://bsky.app/profile/did:plc:jtzxnbwxwbywld23yvnyokzf) 🎈');
 expect(markdown).toContain('the "small, weird, local, public, and principled"');
 expect(markdown).toMatch(/god damn \[wordsinspace\.net\/2026\/11\/13\/i\.\.\.\]\(https:\/\/wordsinspace\.net\/2026\/11\/13\/it-just-keeps-happening\/\)$/);
 // The full URL is not repeated after the text.
 expect(markdown.split('wordsinspace.net').length).toBe(3);
 expect(post.properties._micropubLinkPreviews).toEqual([{url:'https://wordsinspace.net/2026/11/13/it-just-keeps-happening/',title:'It Just Keeps Happening',description:'Words in Space is the work of Shannon Mattern.',
  image:'https://cdn.bsky.app/img/feed_thumbnail/plain/did:plc:s3fw2giksymfvruno3tvem4k/bafkreib2k675zsf3mxoo2yi3i3mylwq3m7jknze7id6hilsszt3c3tamg4@jpeg'}]);
});
test('Bluesky external embeds without a facet in the text become a card, not an appended URL',()=>{
 const record = {uri:`at://${did}/app.bsky.feed.post/abc123`,value:{createdAt:activity.published,text:'Read this\n\ntwice',embed:{$type:'app.bsky.embed.external',external:{uri:'https://example.com/a',title:'A',description:''}}}};
 const post = blueskyActivity(record,'post')!;
 expect(post.properties.content).toEqual(['Read this\n\ntwice']);
 expect(post.properties._micropubLinkPreviews).toEqual([{url:'https://example.com/a',title:'A',description:''}]);
});
test('pagination keeps opaque Mastodon favourite IDs and traverses pages containing only non-public posts',async()=>{
 const get = async()=>({data:[{...mastodon,visibility:'private'}],link:'<https://social.coop/api/v1/favourites?max_id=999>; rel="next"'});
 const page = await mastodonPage(get,'https://social.coop','token','1','like');
 expect(page.activities).toEqual([]); expect(page.ids).toEqual(['mastodon:like:123']); expect(page.cursor).toBe('999');
 let requested = '';
 await blueskyPage(async u=>{requested=u;return {data:{records:[],cursor:'opaque'}};},'https://bsky.social',did,'repost','before');
 expect(requested).toContain('collection=app.bsky.feed.repost'); expect(requested).toContain('cursor=before');
});

function harness(options: {existing?: string; conflict?: boolean; pendingSend?: boolean; failState?: boolean} = {}) {
 const files = new Map<string,{value:string;etag:string}>(); let revision = 0;
 const bucket = {
  async get(key:string) {const file=files.get(key);return file ? {etag:file.etag,json:async()=>JSON.parse(file.value)} : null;},
  // Two a page, so every listing is read past its first page.
  async list({prefix='',cursor}:{prefix?:string;cursor?:string}) {
   const keys=[...files.keys()].filter(key=>key.startsWith(prefix)).sort(),start=Number(cursor ?? 0);
   return {objects:keys.slice(start,start+2).map(key=>({key})),...(start+2<keys.length ? {truncated:true,cursor:String(start+2)} : {truncated:false})};
  },
  async put(key:string,value:string,opts?:{onlyIf?:{etagMatches?:string;etagDoesNotMatch?:string}}) {
   if(options.failState && key === 'private/pesos/state.json') throw new Error('state unavailable');
   const old = files.get(key); const c=opts?.onlyIf;
   if((c?.etagMatches && old?.etag !== c.etagMatches) || (c?.etagDoesNotMatch === '*' && old)) return null;
   const etag = String(++revision); files.set(key,{value,etag});return {etag};
  }
 } as unknown as R2Bucket;
 const env: PesosEnvironment = {PESOS_ENABLED:'true',PUBLISHING_ENABLED:'true',PUBLISHING_ME:'https://caseyagollan.com/',PUBLISHING_INTROSPECTION_ENDPOINT:'https://example.com/introspect',PUBLISHING_GITHUB_OWNER:'caseyg',PUBLISHING_GITHUB_REPO:'caseyagollan-content',PUBLISHING_GITHUB_BRANCH:'main',PUBLISHING_GITHUB_TOKEN:'git-secret',PUBLISHING_STATE:bucket,PUBLISHING_MASTODON_TOKEN:'mastodon-secret'};
 const writes: any[] = [];
 const blobs = new Map<string,string>();
 if (options.existing) blobs.set('initial',options.existing);
 let committed = false;
 const fetcher = (async(input: string | URL | Request,init?:RequestInit)=>{
  const u=String(input);
  if(u.includes('/git/ref/')) return Response.json({object:{sha:committed?'newhead':'head'}});
  if(u.includes('/git/trees/')) return Response.json({tree:[...blobs].map(([sha],i)=>({type:'blob',path:`notes/2026-11-06-${i}.md`,sha}))});
  if(u.includes('/git/blobs/')) {const content=blobs.get(u.split('/').pop()!)!;return Response.json({encoding:'base64',size:content.length,content:btoa(content)});}
  if(u.includes('/api/v1/statuses/')) return Response.json(mastodon);
  if(u.endsWith('/verify_credentials')) return Response.json({id:'1'});
  if(u.includes('/accounts/1/statuses')) return Response.json([mastodon]);
  if(u.includes('/favourites')) return Response.json([]);
  if(u === 'https://api.github.com/graphql') {
   const body=JSON.parse(String(init?.body)); writes.push(body);
   if(options.conflict) return Response.json({errors:[{type:'STALE_DATA'}]});
   for(const addition of body.variables.input.fileChanges.additions) blobs.set(`import${blobs.size}`,atob(addition.contents));
   committed=true;return Response.json({data:{createCommitOnBranch:{commit:{oid:'newhead'}}}});
  }
  throw new Error(`Unexpected URL ${u}`);
 }) as typeof fetch;
 return {env,bucket,files,writes,fetcher};
}
test('full import batches an atomic commit, then a retry deduplicates from live Git even after checkpoint failure',async()=>{
 const h=harness({failState:true});
 await expect(processPesos(h.env,{fetcher:h.fetcher})).rejects.toThrow('state unavailable');
 expect(h.writes).toHaveLength(1);
 expect(h.writes[0].variables.input.expectedHeadOid).toBe('head');
 await expect(processPesos(h.env,{fetcher:h.fetcher})).rejects.toThrow('state unavailable');
 expect(h.writes).toHaveLength(1);
});
test('site-originated social posts are skipped before any commit',async()=>{
 const h=harness({existing:`---\ndate: 2026-11-06T20:00:00-05:00\nsyndication:\n  - ${mastodon.url}\n---\nSite original`});
 const result=await processPesos(h.env,{fetcher:h.fetcher});
 expect(result.imported).toBe(0); expect(result.skipped).toBe(1);expect(h.writes).toHaveLength(0);
});
test('polling consolidates a cross-network original atomically and records new identities before checkpointing',async()=>{
 const text='to play in a place where there is resonance';
 const h=harness({existing:`---\n_micropubContentFormat: text\ndate: 2026-11-06T20:00:00-05:00\npesos-source: [at://did:plc:casey/app.bsky.feed.post/abc]\nsyndication: [https://bsky.app/profile/did:plc:casey/post/abc]\n---\n${text}`});
 const fetcher=(async(input,init)=>String(input).includes('/accounts/1/statuses') ? Response.json([{...mastodon,content:`<p>${text}</p>`,media_attachments:[]}]) : h.fetcher(input,init)) as typeof fetch;
 const result=await processPesos(h.env,{fetcher});
 expect(result.imported).toBe(0);expect(result.merged).toBe(1);
 expect(h.writes).toHaveLength(1);
 const commit=h.writes[0].variables.input;
 expect(commit.expectedHeadOid).toBe('head');
 expect(commit.fileChanges.additions).toHaveLength(1);
 const file=commit.fileChanges.additions[0];
 expect(file.path).toBe('notes/2026-11-06-0.md');
 const saved=readDocument(atob(file.contents));
 expect(saved.body).toBe(text);
 expect(saved.properties['pesos-source']).toEqual(['at://did:plc:casey/app.bsky.feed.post/abc','mastodon:post:123']);
 expect(saved.properties.syndication).toContain(mastodon.url);
 expect(h.files.has('private/pesos/state.json')).toBe(true);
});
test.each(['dry-run','conflict','checkpoint-retry'])('cross-network merge handles %s safely',async(mode)=>{
 const text='to play in a place where there is resonance';
 const h=harness({existing:`---\n_micropubContentFormat: text\ndate: 2026-11-06T20:00:00-05:00\npesos-source: [at://did:plc:casey/app.bsky.feed.post/abc]\n---\n${text}`,conflict:mode==='conflict',failState:mode==='checkpoint-retry'});
 const fetcher=(async(input,init)=>String(input).includes('/accounts/1/statuses') ? Response.json([{...mastodon,content:`<p>${text}</p>`,media_attachments:[]}]) : h.fetcher(input,init)) as typeof fetch;
 if (mode==='dry-run') {
  expect((await processPesos(h.env,{fetcher,dryRun:true})).merged).toBe(1);
  expect(h.writes).toHaveLength(0);expect(h.files.has('private/pesos/state.json')).toBe(false);
 } else {
  await expect(processPesos(h.env,{fetcher})).rejects.toThrow(mode==='conflict'?'conflicted':'state unavailable');
  expect(h.files.has('private/pesos/state.json')).toBe(false);
  if (mode==='checkpoint-retry') {
   await expect(processPesos(h.env,{fetcher})).rejects.toThrow('state unavailable');
   expect(h.writes).toHaveLength(1);
  }
 }
});
test('self-likes are skipped by live syndication metadata and outbound receipts',async()=>{
 for (const receipt of [false,true]) {
  const h=harness({existing:`---\ndate: 2026-11-06T20:00:00-05:00\n${receipt ? '' : `syndication: [${mastodon.url}]\n`}---\nSite original`});
  if (receipt) {
   const source='https://caseyagollan.com/2026/11/06/0/';
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`${source}\0mastodon`))),b=>b.toString(16).padStart(2,'0')).join('');
   h.files.set(`private/syndication/${hash}.json`,{etag:'receipt',value:JSON.stringify({status:'sent',url:mastodon.url})});
  }
  const fetcher = (async(input,init)=>String(input).includes('/favourites') ? Response.json([mastodon]) : h.fetcher(input,init)) as typeof fetch;
  const result=await processPesos(h.env,{fetcher});
  expect(result.imported).toBe(0);
  expect(result.skipped).toBe(2);
  expect(h.writes).toHaveLength(0);
 }
});
test('a concurrent site write fails closed and leaves scan cursors unadvanced',async()=>{
 const h=harness({conflict:true});
 await expect(processPesos(h.env,{fetcher:h.fetcher})).rejects.toThrow('conflicted');
 expect(h.files.has('private/pesos/state.json')).toBe(false);
});
test('dry run previews imports without content writes or advancing source cursors',async()=>{
 const h=harness(); const result=await processPesos(h.env,{fetcher:h.fetcher,dryRun:true});
 expect(result.imported).toBe(1);expect(h.writes).toHaveLength(0);expect(h.files.has('private/pesos/state.json')).toBe(false);
});
test('disabled importer performs no network requests',async()=>{
 expect((await processPesos({}, {fetcher:async()=>{throw new Error('unexpected');}})).imported).toBe(0);
});

test('an unrecorded outbound receipt prevents a second copy of a site post',async()=>{
 const h=harness({existing:'---\ndate: 2026-11-06T20:00:00-05:00\n---\nSite original'});
 const source='https://caseyagollan.com/2026/11/06/0/';
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`${source}\0mastodon`))),b=>b.toString(16).padStart(2,'0')).join('');
 h.files.set(`private/syndication/${hash}.json`,{etag:'receipt',value:JSON.stringify({status:'sent',url:mastodon.url})});
 expect((await processPesos(h.env,{fetcher:h.fetcher})).imported).toBe(0);
 expect(h.writes).toHaveLength(0);
});
test('an ambiguous outbound send blocks imports until reconciled',async()=>{
 const h=harness({existing:'---\ndate: 2026-11-06T20:00:00-05:00\n---\nSite original'});
 const source='https://caseyagollan.com/2026/11/06/0/';
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`${source}\0mastodon`))),b=>b.toString(16).padStart(2,'0')).join('');
 h.files.set(`private/syndication/${hash}.json`,{etag:'receipt',value:JSON.stringify({status:'sending'})});
 await expect(processPesos(h.env,{fetcher:h.fetcher})).rejects.toThrow('pending reconciliation');
 expect(h.writes).toHaveLength(0);
});
test('overlapping scheduled invocations respect the conditional lease',async()=>{
 const h=harness();
 h.files.set('private/pesos/lease.json',{etag:'other',value:JSON.stringify({until:Date.now()+60_000})});
 expect((await processPesos(h.env,{fetcher:async()=>{throw new Error('must not fetch');}})).imported).toBe(0);
});
test('older-page cursors survive restarts and new pages continue to be checked during backfill',async()=>{
 const h=harness(); const cursors:string[]=[];
 const fetcher=(async(input:string|URL|Request,init?:RequestInit)=>{
  const u=String(input);
  if(u.includes('/accounts/1/statuses')) {
   const cursor=new URL(u).searchParams.get('max_id') ?? 'head';cursors.push(cursor);
   return Response.json(cursor === 'head' ? [mastodon] : [],{headers:cursor === 'head' ? {link:'<https://social.coop/api/v1/accounts/1/statuses?max_id=100>; rel="next"'} : {}});
  }
  return h.fetcher(input,init);
 }) as typeof fetch;
 await processPesos(h.env,{fetcher});
 expect(JSON.parse(h.files.get('private/pesos/state.json')!.value).feeds['mastodon:post'].pending).toEqual(['100']);
 await processPesos(h.env,{fetcher});
 expect(cursors).toEqual(['head','head','100']);expect(h.writes).toHaveLength(1);
});
test('one unavailable provider feed leaves other feeds and their imports operational',async()=>{
 const h=harness();
 const fetcher=(async(input:string|URL|Request,init?:RequestInit)=>String(input).includes('/favourites') ? new Response(null,{status:401}) : h.fetcher(input,init)) as typeof fetch;
 const result=await processPesos(h.env,{fetcher});
 expect(result.imported).toBe(1);expect(result.failedFeeds).toBe(1);expect(h.writes).toHaveLength(1);
 expect(JSON.parse(h.files.get('private/pesos/state.json')!.value).feeds['mastodon:like']).toBeUndefined();
});

test('federated Mastodon target aliases match existing likes made through the site',async()=>{
 const h=harness({existing:'---\ndate: 2026-11-06T20:00:00-05:00\nlike-of:\n - https://social.coop/@someone@remote.example.org/999\n---\n'});
 const target={...mastodon,url:'https://remote.example.org/@someone/123'};
 const fetcher=(async(input:string|URL|Request,init?:RequestInit)=>{
  const u=String(input);
  if(u.includes('/api/v1/statuses/999')) return Response.json(target);
  if(u.includes('/accounts/1/statuses')) return Response.json([]);
  if(u.includes('/favourites')) return Response.json([target]);
  return h.fetcher(input,init);
 }) as typeof fetch;
 const result=await processPesos(h.env,{fetcher});
 expect(result.imported).toBe(0);expect(result.skipped).toBe(1);expect(h.writes).toHaveLength(0);
});
test('a social caption syndicated from a site like is not imported as a new note',()=>{
 const keys=indexIdentities([{properties:{'like-of':['https://example.org/original'],syndication:[mastodon.url]}}]);
 expect(alreadyRepresented(mastodonActivity(mastodon,'post','now')!,keys)).toBe(true);
});
test('imported likes retain the target relationship without claiming its URL as our syndicated copy',async()=>{
 const file=await activityDocument(activity,'America/New_York');
 expect(readDocument(file.content).properties.syndication).toBeUndefined();
});
test('Bluesky imports public repository records without a password or authenticated session',async()=>{
 const h=harness();h.env.PUBLISHING_MASTODON_TOKEN=undefined;h.env.PUBLISHING_BLUESKY_IDENTIFIER='caseyagollan.com';
 const fetcher=(async(input:string|URL|Request,init?:RequestInit)=>{
  const u=String(input);
  if(u.includes('resolveHandle')) return Response.json({did});
  if(u.includes('getPostThread')) return Response.json({thread:{$type:'app.bsky.feed.defs#threadViewPost',post:{uri:new URL(u).searchParams.get('uri'),record:{text:'Public post'},author:{did}}}});
  if(u.includes('getProfile')) return Response.json({did,handle:'caseyagollan.com'});
  if(u.includes('listRecords')) {
   expect(init?.headers).not.toHaveProperty('Authorization');
   const collection=new URL(u).searchParams.get('collection');
   return Response.json({records:collection === 'app.bsky.feed.post' ? [{uri:`at://${did}/app.bsky.feed.post/abc123`,value:{createdAt:activity.published,text:'Public post'}}] : []});
  }
  return h.fetcher(input,init);
 }) as typeof fetch;
 expect((await processPesos(h.env,{fetcher})).imported).toBe(1);expect(h.writes).toHaveLength(1);
 expect(readDocument(atob(h.writes[0].variables.input.fileChanges.additions[0].contents)).properties.syndication).toEqual(['https://bsky.app/profile/caseyagollan.com/post/abc123']);
});
test('a large post backfill leaves capacity for new activity in other feeds',async()=>{
 const h=harness();h.env.PUBLISHING_BLUESKY_IDENTIFIER='caseyagollan.com';
 const fetcher=(async(input:string|URL|Request,init?:RequestInit)=>{
  const u=String(input);
  if(u.includes('/accounts/1/statuses')) return Response.json(Array.from({length:40},(_,i)=>({...mastodon,id:String(1000+i),url:`https://social.coop/@caseyg/${1000+i}`})));
  if(u.includes('resolveHandle')) return Response.json({did});
  if(u.includes('getPostThread')) return Response.json({thread:{$type:'app.bsky.feed.defs#threadViewPost',post:{uri:new URL(u).searchParams.get('uri'),record:{text:'Public post'},author:{did}}}});
  if(u.includes('getProfile')) return Response.json({did,handle:'caseyagollan.com'});
  if(u.includes('listRecords')) return Response.json({records:new URL(u).searchParams.get('collection') === 'app.bsky.feed.post' ? [{uri:`at://${did}/app.bsky.feed.post/newest`,value:{createdAt:activity.published,text:'New Bluesky post'}}] : []});
  return h.fetcher(input,init);
 }) as typeof fetch;
 const result=await processPesos(h.env,{fetcher});
 // Ten of the past from the long feed, and the newest of the other one.
 expect(result.imported).toBe(11);
 const additions=h.writes[0].variables.input.fileChanges.additions;
 expect(additions.some((a:any)=>atob(a.contents).includes('New Bluesky post'))).toBe(true);
});

 test('slugs use original post IDs for Mastodon likes and reposts and avoid cross-folder collisions',async()=>{
 const like = {...activity,service:'mastodon' as const,url:mastodon.url,target:mastodon.url};
 expect((await activityDocument(like,'America/New_York')).path).toBe('likes/2026-11-06-123.md');
 expect((await activityDocument({...like,kind:'repost'},'America/New_York',['likes/2026-11-06-123.md'])).path).toBe('reposts/2026-11-06-123-repost.md');
 expect((await activityDocument(activity,'America/New_York',['notes/2026-11-06-abc123.md'])).path).toBe('likes/2026-11-06-abc123-like.md');
 });

test('renamed captured posts refresh cached paths and permalinks without importing again',async()=>{
 const existing = `---\ndate: 2026-11-06T20:00:00-05:00\npesos-source: [mastodon:post:123]\nsyndication: [${mastodon.url}]\n---\nSaved`;
 const h = harness({existing});
 const old = {path:'notes/2026-11-06-pesos-old.md',sha:'initial',properties:readDocument(existing).properties,permalink:'https://caseyagollan.com/2026/11/06/pesos-old/'};
 await h.bucket.put('private/pesos/index/initial.json',JSON.stringify(old));
 const result = await processPesos(h.env,{fetcher:h.fetcher});
 expect(result.imported).toBe(0);
 expect(h.writes).toHaveLength(0);
 const cached = JSON.parse(h.files.get('private/pesos/index/initial.json')!.value);
 expect(cached.path).toBe('notes/2026-11-06-0.md');
 expect(cached.permalink).toBe('https://caseyagollan.com/2026/11/06/0/');
 expect(cached.properties['pesos-source']).toEqual(['mastodon:post:123']);
});

test('a later scan reads the index from its shards, not a file per post',async()=>{
 const h = harness({existing:'---\ndate: 2020-01-01\n---\nExisting note'});
 await processPesos(h.env,{fetcher:h.fetcher});
 const shard = JSON.parse(h.files.get('private/pesos/index-shards/i.json')!.value);
 expect(shard.initial.path).toBe('notes/2026-11-06-0.md');
 const get = h.bucket.get.bind(h.bucket);
 const reads: string[] = [];
 h.bucket.get = (async(key:string)=>{reads.push(key);return get(key);}) as typeof h.bucket.get;
 h.files.delete('private/pesos/lease.json');
 await processPesos(h.env,{fetcher:h.fetcher});
 expect(reads).toContain('private/pesos/index-shards/i.json');
 expect(reads.filter(key=>key === 'private/pesos/index/initial.json')).toEqual([]);
});

test('Mastodon interactions require public visibility and an explicitly unlocked original author',()=>{
 for (const kind of ['like','post'] as const) for (const visibility of ['public','unlisted','private','direct',undefined]) for (const locked of [true,false,undefined]) {
  const original = {...mastodon,visibility,account:locked === undefined ? undefined : {locked}};
  const status = kind === 'post' ? {...mastodon,id:'boost',reblog:original} : original;
  expect(!!mastodonActivity(status,kind,activity.published)).toBe(visibility === 'public' && locked === false);
 }
});

test('Bluesky interactions validate public target and author before importing, retaining pagination for skipped records',async()=>{
 for (const kind of ['like','repost'] as const) for (const restriction of ['none','missing','blocked','post-label','author-label','profile-label','private','deleted','unavailable']) {
  const record = {uri:`at://${did}/app.bsky.feed.${kind}/xyz`,value:{createdAt:activity.published,subject:{uri:`at://${did}/app.bsky.feed.post/abc123`}}};
  const post:any = {uri:record.value.subject.uri,record:{text:'Target'},author:{did}};
  const profile:any = {did};
  if(restriction === 'post-label') post.labels = [{val:'!no-unauthenticated'}];
  if(restriction === 'author-label') post.author.labels = [{val:'!no-unauthenticated'}];
  if(restriction === 'profile-label') profile.labels = [{val:'!no-unauthenticated'}];
  if(restriction === 'private') profile.private = true;
  const get = async(u:string,headers?:Record<string,string>)=>{
   expect(headers).toBeUndefined();
   if(u.includes('listRecords')) return {data:{records:[record],cursor:'next'}};
   if(restriction === 'unavailable') throw new Error('Unavailable');
   if(restriction === 'deleted') throw Object.assign(new Error('Deleted'),{status:404});
   if(u.includes('getProfile')) return {data:profile};
   return {data:{thread:restriction === 'missing' ? {$type:'app.bsky.feed.defs#notFoundPost'} : restriction === 'blocked' ? {$type:'app.bsky.feed.defs#blockedPost'} : {$type:'app.bsky.feed.defs#threadViewPost',post}}};
  };
  if(restriction === 'unavailable') {
   await expect(blueskyPage(get,'https://bsky.social',did,kind)).rejects.toThrow('Unavailable');
  } else {
   const page = await blueskyPage(get,'https://bsky.social',did,kind);
   expect(page.activities).toHaveLength(restriction === 'none' ? 1 : 0);
   expect(page.ids).toEqual([record.uri]);
   expect(page.cursor).toBe('next');
  }
 }
});

test('future authored Bluesky quote posts save quoted content with their original body',async()=>{
 const h=harness();h.env.PUBLISHING_MASTODON_TOKEN=undefined;h.env.PUBLISHING_BLUESKY_IDENTIFIER='caseyagollan.com';
 const ownUri=`at://${did}/app.bsky.feed.post/ownquote`;
 const quotedUri=`at://${did}/app.bsky.feed.post/quoted1`;
 const fetcher=(async(input:string|URL|Request,init?:RequestInit)=>{
  const u=String(input);
  if(u.includes('resolveHandle'))return Response.json({did});
  if(u.includes('getProfile'))return Response.json({did,handle:'caseyagollan.com'});
  if(u.includes('getPostThread'))return Response.json({thread:{$type:'app.bsky.feed.defs#threadViewPost',post:{uri:new URL(u).searchParams.get('uri'),author:{did,handle:'writer.example'},record:{text:'Quoted original',createdAt:activity.published}}}});
  if(u.includes('listRecords'))return Response.json({records:new URL(u).searchParams.get('collection')==='app.bsky.feed.post'?[{uri:ownUri,value:{text:'My response',createdAt:activity.published,embed:{$type:'app.bsky.embed.record',record:{uri:quotedUri}}}}]:[]});
  return h.fetcher(input,init);
 }) as typeof fetch;
 expect((await processPesos(h.env,{fetcher})).imported).toBe(1);
 const content=atob(h.writes[0].variables.input.fileChanges.additions[0].contents);
 expect(content).toContain('quotation-of:');expect(content).toContain('My response');expect(content).toContain('Quoted original');
});

test('scan diagnostics identify failing stage and HTTP status without logging secrets or arbitrary errors',async()=>{
 const h=harness();
 const logs:string[]=[];
 const info=spyOn(console,'log').mockImplementation(value=>{logs.push(String(value));});
 const errors=spyOn(console,'error').mockImplementation(value=>{logs.push(String(value));});
 try {
  await expect(processPesos(h.env,{fetcher:async()=>new Response('sensitive upstream body',{status:401})})).rejects.toThrow();
  expect(logs.map(line=>JSON.parse(line))).toContainEqual(expect.objectContaining({event:'pesos_request_failed',stage:'content_head',status:401,host:'api.github.com'}));
  logs.length=0;
  await expect(processPesos(h.env,{fetcher:async()=>{throw new Error('secret-token-and-url');}})).rejects.toThrow();
  expect(logs.join(' ')).not.toMatch(/secret-token-and-url|git-secret|mastodon-secret|sensitive upstream body/);
  expect(logs.map(line=>JSON.parse(line))).toContainEqual(expect.objectContaining({event:'pesos_failed',stage:'content_head',code:'internal'}));
 } finally {info.mockRestore();errors.mockRestore();}
});

test('an alias outage at Casey’s own Mastodon server preserves its checkpoints and still imports a new Bluesky like',async()=>{
 const h=harness({existing:'---\ndate: 2020-01-01\nlike-of: [https://social.coop/@someone@tilde.zone/123]\n---\n'});
 h.env.PUBLISHING_BLUESKY_IDENTIFIER='caseyagollan.com';
 const checkpoint={pending:['older'],seen:['mastodon:post:old']};
 h.files.set('private/pesos/state.json',{etag:'old',value:JSON.stringify({feeds:{'mastodon:post':checkpoint}})});
 const fetcher=(async(input:string|URL|Request,init?:RequestInit)=>{
  const u=String(input);
  if(u.includes('social.coop/api/v1/statuses/')) return new Response(null,{status:525});
  if(u.includes('verify_credentials')) throw new Error('Mastodon must remain paused until aliases resolve');
  if(u.includes('resolveHandle')) return Response.json({did});
  if(u.includes('listRecords')) return Response.json({records:new URL(u).searchParams.get('collection') === 'app.bsky.feed.like' ? [{uri:activity.id,value:{createdAt:activity.published,subject:{uri:`at://${did}/app.bsky.feed.post/abc123`}}}] : []});
  if(u.includes('getPostThread')) return Response.json({thread:{$type:'app.bsky.feed.defs#threadViewPost',post:{uri:`at://${did}/app.bsky.feed.post/abc123`,record:{text:'New public like',createdAt:activity.published},author:{did,handle:'someone.example'}}}});
  if(u.includes('getProfile')) return Response.json({did,handle:'caseyagollan.com'});
  return h.fetcher(input,init);
 }) as typeof fetch;
 const result=await processPesos(h.env,{fetcher});
 expect(result.imported).toBe(1);expect(result.failedFeeds).toBe(1);
 const additions=h.writes[0].variables.input.fileChanges.additions;
 expect(additions[0].path).toStartWith('likes/');
 expect(atob(additions[0].contents)).toContain(activity.id);
 const state=JSON.parse(h.files.get('private/pesos/state.json')!.value);
 expect(state.feeds['mastodon:post']).toEqual(checkpoint);
 expect(state.feeds['bluesky:like'].seen).toContain(activity.id);
});

test('a post at another server that won’t load is skipped, asked about once a run, and tried again next run',async()=>{
 const h=harness({existing:'---\ndate: 2020-01-01\nlike-of: [https://tilde.zone/@someone/456, https://tilde.zone/@someone/789]\n---\n'});
 let asked=0,down=true;
 const fetcher=(async(input:string|URL|Request,init?:RequestInit)=>{
  const u=String(input);
  if(u.includes('tilde.zone/api/v1/statuses/')) {asked++;return down ? new Response(null,{status:525}) : Response.json({...mastodon,url:`https://tilde.zone/@someone/${u.split('/').pop()}`});}
  return h.fetcher(input,init);
 }) as typeof fetch;
 const result=await processPesos(h.env,{fetcher});
 expect(result.imported).toBe(1);expect(result.failedFeeds).toBe(0);expect(asked).toBe(1);
 down=false;
 await processPesos(h.env,{fetcher});
 expect(asked).toBe(3);
 await processPesos(h.env,{fetcher});
 expect(asked).toBe(3);
});

test('a feed’s first read and its older pages are kept as history, and what comes later is not',async()=>{
 const h=harness();
 const status=(id:string)=>({...mastodon,id,url:mastodon.url.replace(/\d+$/,id),content:`<p>Post ${id}</p>`,media_attachments:[]});
 let newest=[status('300')];
 const fetcher=(async(input:string|URL|Request,init?:RequestInit)=>{
  const u=String(input);
  if(u.includes('/accounts/1/statuses')) return u.includes('max_id=') ? Response.json([status('200')]) : Response.json(newest,{headers:{link:'<https://social.coop/api/v1/accounts/1/statuses?max_id=300>; rel="next"'}});
  return h.fetcher(input,init);
 }) as typeof fetch;
 await processPesos(h.env,{fetcher});
 newest=[status('400'),...newest];
 await processPesos(h.env,{fetcher});
 const files=h.writes.flatMap(write=>write.variables.input.fileChanges.additions).map((file:{contents:string})=>atob(file.contents));
 const archived=(id:string)=>files.find((file:string)=>file.includes(`mastodon:post:${id}`))!.includes('_pesosArchive: true');
 expect(files).toHaveLength(3);
 expect(archived('300')).toBe(true);expect(archived('200')).toBe(true);expect(archived('400')).toBe(false);
});

test('a run reads only the receipts there are, and one file of known addresses',async()=>{
 const h=harness({existing:'---\ndate: 2020-01-01\nlike-of: [https://tilde.zone/@someone/456]\n---\n'});
 for(const n of [1,2,3]) h.files.set(`private/syndication/${n}.json`,{etag:'r',value:'{}'});
 let asked=0;const read:string[]=[];
 const get=h.bucket.get.bind(h.bucket);
 h.bucket.get=(async(key:string)=>{read.push(key);return get(key);}) as typeof h.bucket.get;
 const fetcher=(async(input:string|URL|Request,init?:RequestInit)=>{
  if(String(input).includes('tilde.zone/api/v1/statuses/')) {asked++;return Response.json({...mastodon,url:'https://tilde.zone/@someone/456'});}
  return h.fetcher(input,init);
 }) as typeof fetch;
 await processPesos(h.env,{fetcher});
 // Learns the address of the post the first run added.
 await processPesos(h.env,{fetcher});
 read.length=0;
 await processPesos(h.env,{fetcher});
 expect(asked).toBe(1);
 expect(read.filter(key=>key.startsWith('private/syndication/'))).toEqual([]);
 expect(read.filter(key=>key.startsWith('private/pesos/aliases/'))).toEqual([]);
 expect(read).toContain('private/pesos/aliases.json');
});

test('a liked post whose address has no ID at its end is named after the like',async()=>{
 const like=(n:number,target:string):Activity=>({id:`mastodon:like:${n}`,service:'mastodon',kind:'like',url:target,target,published:'2023-01-10T21:20:55Z',properties:{}});
 const one=like(41,'https://blog.example/?p=12'),two=like(42,'https://blog.example/?p=13');
 expect((await activityDocument(one,'America/New_York')).path).toBe('likes/2023-01-10-41.md');
 expect((await activityDocument(like(43,'https://blog.example/2023/caf%C3%A9'),'America/New_York')).path).toBe('likes/2023-01-10-43.md');
 // Two posts told apart only by their query are two likes.
 const keys=indexIdentities([{properties:{'like-of':[one.target!]}}]);
 expect(alreadyRepresented(like(44,one.target!),keys)).toBe(true);
 expect(alreadyRepresented(two,keys)).toBe(false);
});

test('content and receipt reads use bounded concurrency while preserving imports',async()=>{
 const h=harness({existing:'---\ndate: 2020-01-01\n---\nExisting note'});
 let active=0,maximum=0;
 const original=h.bucket.get.bind(h.bucket);
 h.bucket.get=(async(key:string)=>{
  active++;maximum=Math.max(maximum,active);
  try {await new Promise(resolve=>setTimeout(resolve,1));return await original(key);}
  finally {active--;}
 }) as typeof h.bucket.get;
 const fetcher=(async(input:string|URL|Request,init?:RequestInit)=>{
  if(String(input).includes('/git/trees/'))return Response.json({tree:Array.from({length:12},(_,i)=>({type:'blob',path:`notes/2020-01-01-existing-${i}.md`,sha:'initial'}))});
  return h.fetcher(input,init);
 }) as typeof fetch;
 expect((await processPesos(h.env,{fetcher})).imported).toBe(1);
 expect(maximum).toBe(4);expect(active).toBe(0);expect(h.writes).toHaveLength(1);
});

test('a failed concurrent index read drains remaining reads before releasing the scan lease',async()=>{
 const h=harness();let active=0,reads=0,releasedWhileReading=false;
 const get=h.bucket.get.bind(h.bucket),put=h.bucket.put.bind(h.bucket);
 h.bucket.get=(async(key:string)=>{
  if(!key.startsWith('private/pesos/index/'))return get(key);
  const number=++reads;active++;
  try {
   await new Promise(resolve=>setTimeout(resolve,number===1?1:10));
   if(number===1)throw new Error('index unavailable');
   return null;
  } finally {active--;}
 }) as typeof h.bucket.get;
 h.bucket.put=(async(key:string,value:string,options:any)=>{
  if(key==='private/pesos/lease.json'&&JSON.parse(value).until===0)releasedWhileReading=active>0;
  return put(key,value,options);
 }) as typeof h.bucket.put;
 const fetcher=(async(input:string|URL|Request,init?:RequestInit)=>String(input).includes('/git/trees/') ? Response.json({tree:Array.from({length:8},(_,i)=>({type:'blob',path:`notes/2020-01-01-${i}.md`,sha:String(i)}))}) : h.fetcher(input,init)) as typeof fetch;
 await expect(processPesos(h.env,{fetcher})).rejects.toThrow('index unavailable');
 expect(reads).toBe(4);expect(active).toBe(0);expect(releasedWhileReading).toBe(false);expect(h.writes).toHaveLength(0);
});

test('Bluesky syndication uses verified current handles and preserves stable source/target identities',async()=>{
 const {blueskySyndicationUrls} = await import('../src/lib/server/publishing/pesos/providers');
 let calls = 0;
 const normalize = blueskySyndicationUrls(async()=>{calls++;return {data:{did,handle:'caseyagollan.com'}};});
 const post: Activity = {...activity,id:`at://${did}/app.bsky.feed.post/abc123`,kind:'post',target:undefined};
 await normalize(post);
 expect(post.url).toBe('https://bsky.app/profile/caseyagollan.com/post/abc123');
 expect(post.id).toBe(`at://${did}/app.bsky.feed.post/abc123`);
 const second = {...post,id:`at://${did}/app.bsky.feed.post/next`};
 await normalize(second);
 expect(second.url).toBe('https://bsky.app/profile/caseyagollan.com/post/next');
 expect(calls).toBe(1);
 const like = {...activity};
 await normalize(like);
 expect(like.target).toBe(url);
 expect(like.url).toBe(url);
 for (const profile of [{did:'did:plc:someoneelse',handle:'caseyagollan.com'},{did,handle:'handle.invalid'}]) {
  const invalid = blueskySyndicationUrls(async()=>({data:profile}));
  await expect(invalid({...post})).rejects.toThrow('Unable to resolve');
 }
});
test('Bluesky quote posts keep the quoted post in quotation-of rather than repeating its URL in the text',async()=>{
 const quoted = `at://${did}/app.bsky.feed.post/quoted`;
 const post = blueskyActivity({uri:`at://${did}/app.bsky.feed.post/abc123`,value:{createdAt:activity.published,text:'a beautiful page',embed:{$type:'app.bsky.embed.record',record:{uri:quoted}}}},'post')!;
 expect(post.properties.content).toEqual(['a beautiful page']);
 expect(post.properties['quotation-of']).toEqual([`https://bsky.app/profile/${did}/post/quoted`]);
 const {renderPostQuotations} = await import('../src/lib/utils/post-details');
 expect(renderPostQuotations({properties:post.properties} as any)).toContain(`<a class="u-quotation-of" href="https://bsky.app/profile/${did}/post/quoted">`);
});

test('Imported posts are stored as Markdown unless Markdown would render them differently',()=>{
 const mastodon = mastodonActivity({id:'1',url:'https://social.coop/@caseyg/1',created_at:'2026-01-01T00:00:00Z',visibility:'public',account:{locked:false},
  content:'<p>Hi <span class="h-card"><a href="https://mas.to/@a" class="u-url mention">@<span>a</span></a></span> *really*<br>see <a href="https://example.com/x_y"><span class="invisible">https://</span><span>example.com/x_y</span></a></p>'},'post','2026-01-02T00:00:00Z')!;
 expect(mastodon.properties.content).toEqual(['Hi [@a](https://mas.to/@a) \\*really\\*\nsee https://example.com/x_y']);
 expect(mastodon.properties['p3k-content-type']).toEqual(['text/markdown']);
 expect(importedContent('<p>a video</p><iframe src="https://www.youtube.com/embed/D99nPVXWtPc"></iframe>').content).toEqual([{html:'<p>a video</p><iframe src="https://www.youtube.com/embed/D99nPVXWtPc"></iframe>'}]);
 // A bare YouTube link would become an embedded player in Markdown, so it stays HTML.
 expect(importedContent('<p><a href="https://www.youtube.com/watch?v=D99nPVXWtPc">https://www.youtube.com/watch?v=D99nPVXWtPc</a></p>').content![0]).toHaveProperty('html');
});
test('later posts of a syndicated thread are not imported as separate notes',async()=>{
 // From the receipt, before the links are saved on the post.
 const h=harness({existing:'---\ndate: 2026-11-06T20:00:00-05:00\n---\nSite original'});
 const source='https://caseyagollan.com/2026/11/06/0/';
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`${source}\0mastodon`))),b=>b.toString(16).padStart(2,'0')).join('');
 h.files.set(`private/syndication/${hash}.json`,{etag:'receipt',value:JSON.stringify({status:'sent',url:'https://social.coop/@caseyg/1',parts:[{url:'https://social.coop/@caseyg/1',id:'1'},{url:mastodon.url,id:'2'}]})});
 expect((await processPesos(h.env,{fetcher:h.fetcher})).imported).toBe(0);
 expect(h.writes).toHaveLength(0);
 // From the post's saved syndication links.
 const saved=harness({existing:`---\ndate: 2026-11-06T20:00:00-05:00\nsyndication:\n - https://social.coop/@caseyg/1\n - ${mastodon.url}\n---\nSite original`});
 expect((await processPesos(saved.env,{fetcher:saved.fetcher})).imported).toBe(0);
 expect(saved.writes).toHaveLength(0);
});

test('a content list past the ordinary 1 MB response limit is still read',async()=>{
 const h=harness();
 const network=spyOn(globalThis,'fetch').mockImplementation((async(input:string|URL|Request,init?:RequestInit)=>{
  const u=String(input);
  if(u.includes('dns-query')) return Response.json({Status:0,Answer:u.includes('AAAA') ? [] : [{type:1,data:'140.82.112.6'}]});
  if(u.includes('/git/trees/')) return Response.json({tree:[{type:'blob',path:`files/${'x'.repeat(2*1024*1024)}`,sha:'0'}]});
  return h.fetcher(input,init);
 }) as typeof fetch);
 try {
  const result=await processPesos(h.env,{dryRun:true});
  expect(result.failedFeeds).toBe(0);expect(result.feeds).toBe(2);
 } finally {network.mockRestore();}
});
