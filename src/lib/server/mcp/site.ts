/**
 * The site as an MCP server, at `/mcp`: what Casey adds to Claude as a custom connector.
 *
 * Its tools are the /chat assistant's own (`chatExtension` in `../chat/tools.ts`), taken as
 * they are: the same names, descriptions, schemas and code, so a change to a chat tool is a
 * change here. Only what a chat thread gives them is different:
 * - Everything is Casey's: the caller holds an IndieAuth token Casey approved, with `read`.
 * - Posts go through Micropub with the caller's own token, so its scopes decide what it may
 *   write (`create`, `draft`, `update`), exactly as for any Micropub client.
 */
import { chatExtension, type ToolDeps } from '../chat/tools';
import type { MicropubCall } from '../chat/micropub-mcp';
import { MCP_RESOURCE_PATH, MCP_SCOPES } from '../indieauth/contracts';
import { MCP_CORS, mcpUnauthorized, serveMcp, type McpContent, type McpServerInfo, type McpTool } from './server';

/** Where the server lives, and so the `resource` its tokens are for. */
export const SITE_MCP_PATH = MCP_RESOURCE_PATH;
/** The scope every call needs: the server reads Casey's drafts and private saves. */
export const SITE_MCP_SCOPE = 'read';
/** What a client is told it can ask for; Casey ticks which of them to grant when approving it. */
export const SITE_MCP_SCOPES: readonly string[] = MCP_SCOPES;

/** The chat tools offered, with the title a client shows and whether each only reads. */
const OFFERED: Record<string, { title: string; reads: boolean }> = {
	search_site: { title: 'Search the site', reads: true },
	fetch_page: { title: 'Read a page', reads: true },
	view_image: { title: 'Look at a picture', reads: true },
	my_saves: { title: 'Casey’s saves', reads: true },
	micropub_list_posts: { title: 'List posts and drafts', reads: true },
	micropub_get_post: { title: 'Read a post’s source', reads: true },
	micropub_create_post: { title: 'Create a post', reads: false },
	micropub_update_post: { title: 'Update a post', reads: false }
};

export interface SiteMcpDeps {
	env: ToolDeps['env'];
	origin: string;
	/** Micropub with the caller's own token. */
	micropub: MicropubCall;
	now?: () => Date;
	savesFetch?: typeof fetch;
}

const chatTools = (deps: SiteMcpDeps) => chatExtension({
	env: deps.env,
	origin: () => deps.origin,
	onlyOwner: () => true,
	now: deps.now,
	savesFetch: deps.savesFetch,
	thread: { navigate: async () => false },
	// A refusal from Micropub (a missing scope, an unknown post) is the tool's answer.
	micropub: async (query, init) => {
		const response = await deps.micropub(query, init);
		if (response.ok) return response;
		const body = await response.clone().json().catch(() => ({})) as { error?: string; error_description?: string };
		throw new Error(body.error === 'insufficient_scope'
			? 'Casey didn’t give this connection permission to do that. It can be reconnected with more permissions.'
			: [body.error, body.error_description].filter(Boolean).join(': ') || `Micropub answered ${response.status}.`);
	}
}).tools ?? [];

/** The site's MCP server for one request. */
export function siteMcpServer(deps: SiteMcpDeps): McpServerInfo {
	const tools = chatTools(deps).filter((tool) => Object.hasOwn(OFFERED, tool.name)).map((tool): McpTool => {
		const { title, reads } = OFFERED[tool.name];
		return {
			name: tool.name, title, description: tool.description,
			inputSchema: { ...(tool.parameters as Record<string, unknown>) },
			annotations: reads ? { readOnlyHint: true } : { readOnlyHint: false, destructiveHint: false },
			async call(args) {
				const result = await (tool.execute as (args: unknown, ...more: unknown[]) => Promise<{ output?: unknown }>)(args, undefined, undefined);
				const output = Array.isArray(result?.output) ? result.output as McpContent[] : [];
				return { content: output.length ? output.filter((part) => part.type === 'text' || part.type === 'image') : [{ type: 'text', text: 'Done.' }] };
			}
		};
	});
	return {
		name: 'caseyagollan', title: 'caseyagollan.com', version: '0.2.0',
		instructions: 'Casey Gollan’s website, caseyagollan.com, used as Casey: posts (notes, articles, photos, replies, bookmarks, likes), the library’s books, wiki pages, and saves on Are.na, Raindrop and Readwise. Find things with search_site and read them with fetch_page. Posts are Markdown; create drafts unless Casey asks to publish.',
		tools
	};
}

/**
 * One request to `/mcp`: only a live token Casey approved with `read` gets past this. Anyone
 * else is pointed at the protected resource metadata, which is how an MCP client learns to sign in.
 */
export async function handleSiteMcp(request: Request, deps: {
	origin: string;
	/** Looks a token up in the IndieAuth store; undefined where there is none (a preview without one). */
	introspect?: (token: string) => Promise<{ active: boolean; scope?: string }>;
	server: (token: string, scopes: string[]) => McpServerInfo;
}): Promise<Response> {
	if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: MCP_CORS });
	const metadata = `${deps.origin}/.well-known/oauth-protected-resource${SITE_MCP_PATH}`;
	const token = /^Bearer (\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1];
	if (!token) return mcpUnauthorized(metadata);
	if (!deps.introspect) return new Response('Not available here.', { status: 503, headers: MCP_CORS });
	const info = await deps.introspect(token);
	if (!info.active) return mcpUnauthorized(metadata, { error: 'invalid_token' });
	const scopes = (info.scope ?? '').split(/\s+/).filter(Boolean);
	if (!scopes.includes(SITE_MCP_SCOPE)) return mcpUnauthorized(metadata, { error: 'insufficient_scope', scope: SITE_MCP_SCOPE, status: 403 });
	return serveMcp(request, deps.server(token, scopes));
}
