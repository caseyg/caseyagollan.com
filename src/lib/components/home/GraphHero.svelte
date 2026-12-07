<script lang="ts">
    /*
     * The homepage's graph with the bio that rewrites itself beside it and the insight cards under
     * both, with the owner's graph menus and the bio's Edit.
     */
    import { onMount, untrack } from "svelte";
    import { browser } from "$app/environment";
    import { replaceState } from "$app/navigation";
    import { page } from "$app/state";
    import SkillsGraph from "$lib/components/SkillsGraph.svelte";
    import PersistentDocument from "$lib/components/PersistentDocument.svelte";
    import InsightCard from "$lib/components/InsightCard.svelte";
    import { cue } from "$lib/sound.svelte";
    import GraphNodeMenu from "$lib/components/GraphNodeMenu.svelte";
    import { applyAction, withoutOthersPosts, curateInsights, emptyCuration, isPinned, parseCuration, urlKey, type CurationAction, type GraphCuration } from "$lib/graph-curation";
    import { ownerHint } from "$lib/owner";
    import { GRAPH_MARKDOWN, type Node as GraphNode } from "$lib/data/graph-data";
    import { CENTER, cleanGraph, currentGraph, editGraph, graphHash, graphView, parseGraph, topicName, type GraphEdit, type SavedGraph } from "$lib/graph-markdown";
    import { HOME_GRAPH_API, readDemoGraph, writeDemoGraph } from "$lib/home-graph";
    import { Button, ContextMenu, FloatingBar, Icon, Notice, Popover, Row, RowList } from "$lib/components/ui";
    import { displayUrl } from "$lib/components/ui/LinkPreviewCard.svelte";
    import { wikiSourcesFor } from "$lib/wiki-sources";
    import type { InsightResponse, InsightSource } from "$lib/insight-types";
    import { cleanSources, HOME_BIO } from "$lib/home-insights";

    interface Props {
        /** `screen` fills the window, as the homepage's first screen does; `band` is a shorter strip further down a page; `tile` fills the box it is given, as one piece among others, the graph over the bio where the box is narrow. */
        size?: "screen" | "band" | "tile";
        /** The text the bio starts from, before topics rewrite it. */
        intro?: string;
        /** Lets the owner edit the bio from a right-click or a held finger. */
        editable?: boolean;
        /** Keeps a new starting text. Throws with what to tell the owner when it couldn't. */
        onsave?: (text: string) => Promise<void>;
        /** Paths of Casey's own posts: the only post pages of this site that search results may link. */
        ownPosts?: string[];
        /** Told each topic pressed, so a page sorted by topic can go to it. */
        ontopic?: (topic: string) => void;
        /** A topic to bring into focus from outside, such as the section being read. */
        focus?: string | null;
    }

    let { size = "screen", intro = HOME_BIO, editable = false, onsave, ownPosts = [], ontopic, focus = null }: Props = $props();
    let root: HTMLElement | undefined = $state();

    interface Insight {
        topic: string;
        insight: string;
        timestamp: number;
        isStreaming?: boolean;
        isThinking?: boolean;
        sources?: Array<{ url: string; title: string; page_age: string | null; cited_text: string | null }>;
        recommendedTopics?: string[];
    }

    let documentContent: string = $state(untrack(() => intro));
    // A starting text saved since the build takes over until a topic has rewritten the bio.
    let shownIntro = untrack(() => intro);
    $effect(() => {
        const next = intro;
        if (next === shownIntro) return;
        if (untrack(() => documentContent === shownIntro)) documentContent = next;
        shownIntro = next;
    });

    /** The owner's new starting text: saved, and the bio starts over from it. */
    async function saveIntro(text: string) {
        const before = intro;
        try {
            await onsave?.(text);
        } finally {
            if (intro !== before) {
                shownIntro = intro;
                documentContent = shownIntro;
                clickedTopics = new Set();
            }
        }
    }
    let isDocumentUpdating: boolean = $state(false);
    let isDocumentAnimating: boolean = $state(false);
    let currentEditEvent: { old_text: string; new_text: string } | undefined =
        $state(undefined);
    // Casey's starter bio for the initial insight card
    const caseyBio = "Casey is a Senior Manager of Engineering in IBM's Product Excellence Office, leading a team that builds AI productivity platforms for hundreds of product teams across one of the largest and oldest technology companies.";

    // Initialize with Casey insight
    const caseyInsight: Insight = {
        topic: 'Casey',
        insight: caseyBio,
        timestamp: Date.now(),
        isStreaming: false,
        isThinking: false,
        sources: [],
        recommendedTopics: []
    };

    let insights: Insight[] = $state([caseyInsight]);
    let insightsByTopic: Map<string, Insight> = $state(new Map([['Casey', caseyInsight]]));
    let activeInsightTopic: string | null = $state('Casey');
    let graphFocusNodeId: string | null = $state('Casey');
    $effect(() => {
        if (focus) untrack(() => (graphFocusNodeId = focus));
    });
    let clickedTopics: Set<string> = $state(new Set());

    // Owner choices of which sources the graph shows. Everyone sees them; only the owner changes them.
    let curation: GraphCuration = $state(emptyCuration());
    let curationCsrf: string | null = $state(null);
    // "demo" lets the menu be tried where sign-in is off, such as branch previews; nothing is saved.
    let curationMode: "off" | "owner" | "demo" = $state("off");
    let graphMenu: GraphNodeMenu | undefined = $state();
    // Casey's own wiki pages that the site search finds for a topic always show, ahead of web results.
    let wikiByTopic: Map<string, InsightSource[]> = $state(new Map());
    // The graph itself: the build's file, or one the owner saved since.
    let graphMarkdown: string = $state(GRAPH_MARKDOWN);
    const graph = $derived(graphView(parseGraph(graphMarkdown)));
    /** Pages the graph file sets under a topic count as always shown, ahead of the menu's own pins. */
    const shown: GraphCuration = $derived({
        ...curation,
        pinned: Object.fromEntries([...new Set([...Object.keys(graph.sources), ...Object.keys(curation.pinned)])].map((topic) => [topic, [...(graph.sources[topic] ?? []), ...(curation.pinned[topic] ?? [])]])),
    });
    let graphInsights = $derived(curateInsights(insightsByTopic, shown, wikiByTopic));

    async function loadGraph() {
        if (location.hostname !== "caseyagollan.com" && new URLSearchParams(location.search).get("owner") === "demo") {
            const demo = cleanGraph(readDemoGraph());
            if (demo) graphMarkdown = savedMarkdown = demo;
            return;
        }
        try {
            const response = await fetch(ownerHint() ? `${HOME_GRAPH_API}?owner` : HOME_GRAPH_API);
            if (!response.ok) return;
            const next = currentGraph(GRAPH_MARKDOWN, ((await response.json()) as { graph?: SavedGraph | null }).graph);
            if (next !== graphMarkdown) graphMarkdown = savedMarkdown = next;
        } catch { /* The graph from the build stays. */ }
    }
    /*
     * The owner changes the graph where it stands, from its own menu: a right-click (or a held
     * finger) on a topic, a link or a connection. Every change rewrites the Markdown the graph is
     * drawn from, so undo and redo are whole files; nothing is saved until Save. Changes not yet
     * saved are kept in this browser against the graph they began from, and come back.
     */
    const DRAFT = "home-graph-draft";
    let savedMarkdown: string = $state(GRAPH_MARKDOWN);
    let past: string[] = $state([]);
    let future: string[] = $state([]);
    let saving = $state(false);
    let failure = $state("");
    /** The site has the last save but GitHub refused it, so Save stays to try again. */
    let uncommitted = $state(false);
    let restored = $state(false);
    const changed = $derived(graphMarkdown !== savedMarkdown || uncommitted);
    const doc = $derived(parseGraph(graphMarkdown));
    const inGraph = (id: string) => id === CENTER || doc.topics.includes(id);

    function change(...edits: GraphEdit[]): boolean {
        const next = editGraph(graphMarkdown, ...edits);
        if (next === graphMarkdown) return false;
        past = [...past.slice(-99), graphMarkdown];
        future = [];
        graphMarkdown = next;
        return true;
    }
    function undo() {
        const last = past.at(-1);
        if (last === undefined) return;
        future = [graphMarkdown, ...future];
        past = past.slice(0, -1);
        graphMarkdown = last;
    }
    function redo() {
        const [next, ...rest] = future;
        if (next === undefined) return;
        past = [...past, graphMarkdown];
        future = rest;
        graphMarkdown = next;
    }
    function discard() {
        if (graphMarkdown !== savedMarkdown) {
            past = [...past.slice(-99), graphMarkdown];
            future = [];
            graphMarkdown = savedMarkdown;
        }
        failure = "";
    }
    $effect(() => {
        const draft = graphMarkdown !== savedMarkdown ? JSON.stringify({ base: savedMarkdown, text: graphMarkdown }) : null;
        if (!restored) return;
        try { if (draft) localStorage.setItem(DRAFT, draft); else localStorage.removeItem(DRAFT); } catch { /* Kept on the page only. */ }
    });
    function restoreDraft() {
        if (curationMode === "off") return;
        try {
            const kept = JSON.parse(localStorage.getItem(DRAFT) ?? "null") as { base?: string; text?: string } | null;
            const draft = kept?.base === savedMarkdown ? cleanGraph(kept.text) : null;
            if (draft) graphMarkdown = draft;
        } catch { /* Nothing kept. */ }
        restored = true;
    }

    const ownerPost = (address: string, body: unknown) => fetch(address, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "x-csrf-token": curationCsrf ?? "" }, body: JSON.stringify(body) });

    async function saveGraph() {
        if (saving || !changed) return;
        failure = "";
        const file = cleanGraph(graphMarkdown);
        if (!file) { failure = "The graph needs at least one topic, and can’t be longer than 64 KB."; return; }
        if (curationMode === "demo") { writeDemoGraph(file); savedMarkdown = graphMarkdown; return; }
        saving = true;
        try {
            const response = await ownerPost(HOME_GRAPH_API, { markdown: file, base: graphHash(GRAPH_MARKDOWN) });
            const answer = (await response.json().catch(() => ({}))) as { error?: string; github?: string };
            if (!response.ok) throw new Error(answer.error ?? "The graph wasn’t saved. Try again in a moment.");
            savedMarkdown = graphMarkdown;
            uncommitted = answer.github === "failed";
            if (uncommitted) failure = "The site has this graph, but GitHub didn’t take it. Save again in a moment.";
            // Saving drops the pins the file now holds.
            void loadCuration();
        } catch (cause) {
            failure = cause instanceof Error ? cause.message : "The graph wasn’t saved. Try again in a moment.";
        } finally { saving = false; }
    }

    // Unfolded, the graph shows every topic at once; folded, only what is around the focused one.
    let showAll = $state(false);

    // The address names the topic in focus and whether everything is unfolded, so coming back finds the graph as it was left.
    let addressRead = $state(false);
    function readAddress() {
        const params = new URL(location.href).searchParams;
        const topic = params.get("topic");
        showAll = params.has("unfolded");
        if (topic && topic !== CENTER && graph.nodes.some((node) => node.id === topic)) {
            graphFocusNodeId = topic;
            void handleTopicClick(topic);
        }
        addressRead = true;
    }
    $effect(() => {
        if (!addressRead) return;
        const topic = graphFocusNodeId;
        const unfolded = showAll;
        untrack(() => {
            const address = new URL(location.href);
            if (topic && topic !== CENTER) address.searchParams.set("topic", topic);
            else address.searchParams.delete("topic");
            if (unfolded) address.searchParams.set("unfolded", "");
            else address.searchParams.delete("unfolded");
            const next = address.href.replace(/=(?=&|$)/g, "");
            if (next !== location.href) try { replaceState(next, page.state); } catch { /* The router isn't up yet: the next change writes it. */ }
        });
    });
    function foldAll() {
        showAll = false;
        if (graphFocusNodeId !== CENTER) {
            graphFocusNodeId = CENTER;
            void handleTopicClick(CENTER);
        }
    }

    // A connection being drawn from a topic to the next one pressed. Escape, or a press on nothing, drops it.
    let connecting: string | null = $state(null);
    function connectTo(id: string | null) {
        const from = connecting;
        connecting = null;
        if (from && id && id !== from && inGraph(id)) change({ edit: "connect", source: from, target: id });
    }

    function onGraphKey(event: KeyboardEvent) {
        if (curationMode === "off") return;
        if (event.key === "Escape" && connecting) { connecting = null; return; }
        const typing = (event.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]");
        if (typing || !(event.metaKey || event.ctrlKey)) return;
        const key = event.key.toLowerCase();
        if (key === "z" && (past.length || future.length)) { event.preventDefault(); if (event.shiftKey) redo(); else undo(); }
        else if (key === "s" && changed) { event.preventDefault(); void saveGraph(); }
    }

    const hiddenCount = $derived(curation.blockedUrls.length + curation.blockedDomains.length + curation.blockedTopics.length);

    // The graph reads as it does for everyone until the owner asks: a right-click, or a held finger, on
    // the space between topics has what the bar has, and the bar itself shows once there is something to undo or save.
    let backgroundMenu: ContextMenu | undefined = $state();
    let barOpen = $state(false);
    const barShown = $derived(barOpen || past.length > 0 || future.length > 0 || changed || !!failure);
    const backgroundItems = $derived([
        { value: "unfold", label: "Unfold everything", icon: "layout-web" as const, disabled: showAll },
        { value: "fold", label: "Fold everything", icon: "circle" as const, disabled: !showAll && graphFocusNodeId === CENTER },
        ...(hiddenCount ? [{ value: "hidden", label: "Never shown…", icon: "eye-off" as const, group: "hidden" }] : []),
    ]);
    function onBackgroundAction(value: string) {
        if (value === "unfold") showAll = true;
        else if (value === "fold") foldAll();
        else barOpen = true;
    }


    $effect(() => {
        const topic = graphFocusNodeId;
        // Every wiki page is about Casey, so the center node would match them all.
        if (!browser || !topic || topic === "Casey" || wikiByTopic.has(topic)) return;
        void wikiSourcesFor(topic).then((pages) => {
            if (pages.length) wikiByTopic = new Map(wikiByTopic).set(topic, pages);
        });
    });

    onMount(() => {
        void Promise.all([loadGraph().then(readAddress), loadCuration()]).then(restoreDraft);
    });

    async function loadCuration() {
        const owner = ownerHint();
        try {
            const response = await fetch(owner ? "/api/graph-curation?owner" : "/api/graph-curation", { credentials: "same-origin" });
            if (response.ok) {
                const data = (await response.json()) as { curation?: unknown; owner?: boolean; csrf?: string };
                curation = parseCuration(data.curation);
                if (data.owner && data.csrf) {
                    curationCsrf = data.csrf;
                    curationMode = "owner";
                }
            }
        } catch (error) {
            console.error("Failed to load graph curation:", error);
        }
        if (curationMode === "off" && location.hostname !== "caseyagollan.com" && new URLSearchParams(location.search).get("owner") === "demo") {
            curationMode = "demo";
        }
    }

    async function curate(action: CurationAction) {
        if (curationMode === "demo") {
            curation = applyAction(curation, action.action === "attach"
                ? { action: "pin", topic: action.topic, source: { url: action.url, title: new URL(action.url).hostname, page_age: null, cited_text: null } }
                : action);
            return;
        }
        const response = await fetch("/api/graph-curation", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json", "x-csrf-token": curationCsrf ?? "" },
            body: JSON.stringify(action),
        });
        const data = (await response.json().catch(() => ({}))) as { curation?: unknown; error?: string };
        if (!response.ok) throw new Error(data.error ?? "That change wasn’t saved.");
        curation = parseCuration(data.curation);
    }

    function sourceFor(topic: string, url: string) {
        return graphInsights.get(topic)?.sources?.find((source) => source.url === url);
    }

    function handleNodeContextMenu(node: GraphNode, event: Pick<MouseEvent, "clientX" | "clientY">) {
        const at = { x: event.clientX, y: event.clientY };
        if (node.type === "citation" && node.url && node.parent) {
            const inFile = (graph.sources[node.parent] ?? []).some((source) => urlKey(source.url) === urlKey(node.url!));
            graphMenu?.open({ kind: "url", topic: node.parent, url: node.url, title: node.title, pinned: isPinned(node.parent, node.url, curation), inFile }, at);
        } else if (node.type !== "loading" && node.type !== "citation") {
            graphMenu?.open({ kind: "topic", topic: node.id, center: node.id === CENTER, suggestedUnder: inGraph(node.id) ? undefined : node.parent ?? CENTER }, at);
        }
    }

    const graphMenuHandlers = {
        onPin: (topic: string, url: string) => {
            const found = sourceFor(topic, url);
            const source = { url, title: found?.title || new URL(url).hostname, page_age: found?.page_age ?? null, cited_text: found?.cited_text ?? null };
            return curate({ action: "pin", topic, source });
        },
        onUnpin: (topic: string, url: string) => curate({ action: "unpin", topic, url }),
        onBlockUrl: (url: string) => curate({ action: "block-url", url }),
        onBlockDomain: (url: string) => curate({ action: "block-domain", url }),
        // A link added to a topic is written into the graph, named by its page where that can be read.
        onAttach: async (topic: string, url: string) => {
            let source: InsightSource = { url, title: new URL(url).hostname, page_age: null, cited_text: null };
            if (curationMode === "owner") {
                const response = await ownerPost(HOME_GRAPH_API, { url }).catch(() => null);
                const answer = response?.ok ? ((await response.json().catch(() => ({}))) as { source?: InsightSource }) : {};
                if (answer.source) source = answer.source;
            }
            if (!change({ edit: "add-source", topic, source })) throw new Error(`${topic} already has that link.`);
            if (graphFocusNodeId !== topic) {
                graphFocusNodeId = topic;
                void handleTopicClick(topic);
            }
        },
        onAddTopic: (parent: string, name: string) => {
            const clean = topicName(name);
            if (!clean) throw new Error("Enter a name.");
            if (!change({ edit: "add-topic", name: clean, parent })) throw new Error(`${parent} already has ${clean}.`);
        },
        onRename: (topic: string, name: string) => {
            const clean = topicName(name);
            if (!clean) throw new Error("Enter a name.");
            if (clean === topic) return;
            if (!change({ edit: "rename-topic", id: topic, name: clean })) throw new Error(`There is already a ${clean}.`);
            if (graphFocusNodeId === topic) graphFocusNodeId = clean;
        },
        onMoveTopic: (topic: string, to: string) => {
            if (!change({ edit: "move-topic", id: topic, parent: to })) throw new Error(`${topic} can’t go under ${to}.`);
        },
        onRemoveTopic: (topic: string) => { change({ edit: "remove-topic", id: topic }); },
        onConnect: (topic: string) => { connecting = topic; },
        onDisconnect: (source: string, target: string) => { change({ edit: "disconnect", source, target }); },
        // A link shown under another topic: written into the graph there, and taken from where it was kept.
        onConnectTo: (topic: string, to: string) => {
            if (!change({ edit: "connect", source: topic, target: to })) throw new Error(`${topic} and ${to} are already connected.`);
        },
        // A link under a second topic: written into the graph there, and left where it is.
        onConnectLink: (from: string, url: string, to: string) => {
            const found = (graph.sources[from] ?? []).find((source) => urlKey(source.url) === urlKey(url)) ?? sourceFor(from, url);
            const source: InsightSource = { url, title: found?.title || new URL(url).hostname, page_age: found?.page_age ?? null, cited_text: found?.cited_text ?? null };
            if (!change({ edit: "add-source", topic: to, source })) throw new Error(`${to} already has that link.`);
        },
        onMoveLink: async (from: string, url: string, to: string) => {
            const kept = (graph.sources[from] ?? []).find((source) => urlKey(source.url) === urlKey(url));
            const found = kept ?? sourceFor(from, url);
            const source: InsightSource = { url, title: found?.title || new URL(url).hostname, page_age: found?.page_age ?? null, cited_text: found?.cited_text ?? null };
            if (!change({ edit: "add-source", topic: to, source }, { edit: "remove-source", topic: from, url })) throw new Error(`${to} already has that link.`);
            if (isPinned(from, url, curation)) await curate({ action: "unpin", topic: from, url });
            if (graphFocusNodeId !== to) {
                graphFocusNodeId = to;
                void handleTopicClick(to);
            }
        },
        onRemoveLink: (topic: string, url: string) => { change({ edit: "remove-source", topic, url }); },
        onKeepTopic: (parent: string, name: string) => { change({ edit: "add-topic", name, parent }); },
        onHideTopic: (name: string) => curate({ action: "block-topic", topic: name }),
    };

    // Derive loading topics from insights that are currently streaming
    let loadingTopics: string[] = $derived(
        insights
            .filter(i => i.isStreaming && i.topic !== 'Casey')
            .map(i => i.topic)
    );

    // Document update queue
    interface QueuedUpdate {
        topic: string;
        insight: string;
    }
    let updateQueue: QueuedUpdate[] = [];
    let isProcessingQueue = false;

    async function processDocumentUpdateQueue() {
        if (isProcessingQueue || updateQueue.length === 0) {
            return;
        }

        isProcessingQueue = true;
        isDocumentUpdating = true;

        // Collect all queued updates and clear the queue
        const updates = [...updateQueue];
        updateQueue = [];

        try {
            // Combine all insights into a single update request
            const combinedInsight = updates
                .map((u) => `${u.topic}: ${u.insight}`)
                .join("\n\n");
            const topics = updates.map((u) => u.topic).join(", ");

            // Add new topics to clicked topics set
            updates.forEach((u) => clickedTopics.add(u.topic));

            const docResponse = await fetch("/api/update-document", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    topic: topics,
                    topics: updates.map((u) => u.topic),
                    insight: combinedInsight,
                    currentDocument: documentContent,
                    clickedTopics: Array.from(clickedTopics),
                }),
            });

            if (!docResponse.ok) {
                const errorData = await docResponse.json();
                console.error("Failed to update document:", errorData);
                // Re-queue failed updates
                updateQueue.push(...updates);
                isDocumentUpdating = false;
                isProcessingQueue = false;
                return;
            }

            // Handle streaming document updates (both cached and fresh)
            const docReader = docResponse.body?.getReader();
            const docDecoder = new TextDecoder();

            if (docReader) {
                let buffer = "";
                while (true) {
                    const { done, value } = await docReader.read();
                    if (done) break;

                    buffer += docDecoder.decode(value, { stream: true });
                    const lines = buffer.split("\n");

                    // Keep last incomplete line in buffer
                    buffer = lines.pop() || "";

                    for (const line of lines) {
                        if (line.startsWith("data: ")) {
                            try {
                                const docData = JSON.parse(line.slice(6));

                                if (docData.type === "edit") {
                                    // Trigger diff animation if this is a str_replace command
                                    if (
                                        docData.command === "str_replace" &&
                                        docData.old_text &&
                                        docData.new_text
                                    ) {
                                        currentEditEvent = {
                                            old_text: docData.old_text,
                                            new_text: docData.new_text,
                                        };
                                        // Clear the edit event after a short delay to allow animation to start
                                        setTimeout(() => {
                                            currentEditEvent = undefined;
                                        }, 100);
                                    }
                                } else if (docData.type === "document_update") {
                                    // Don't update documentContent here - let the animation handle it
                                    // We'll update it in the 'done' event instead
                                } else if (docData.type === "done") {
                                    documentContent = docData.document;
                                    // Only clear updating flag if animation is complete
                                    if (!isDocumentAnimating) {
                                        isDocumentUpdating = false;
                                    }
                                } else if (docData.type === "error") {
                                    console.error(
                                        "Document update error:",
                                        docData.error,
                                    );
                                    isDocumentUpdating = false;
                                }
                            } catch (e) {
                                console.error(
                                    "Error parsing document update:",
                                    e,
                                );
                            }
                        }
                    }
                }
            }
        } catch (error) {
            console.error("Error processing document update queue:", error);
            // Re-queue failed updates
            updateQueue.push(...updates);
            isDocumentUpdating = false;
        } finally {
            isProcessingQueue = false;

            // Process next batch if more updates were queued
            if (updateQueue.length > 0) {
                setTimeout(() => processDocumentUpdateQueue(), 100);
            }
        }
    }

    function queueDocumentUpdate(topic: string, insight: string) {
        updateQueue.push({ topic, insight });

        // Start processing if not already in progress
        if (!isProcessingQueue) {
            processDocumentUpdateQueue();
        }
    }

    function handleAnimationStateChange(animating: boolean) {
        isDocumentAnimating = animating;
        // When animation completes, clear the updating flag
        if (!animating) {
            isDocumentUpdating = false;
        }
    }

    async function handleTopicClick(topic: string | null) {
        if (topic) ontopic?.(topic);
        if (!topic) {
            // Clear selection
            activeInsightTopic = null;
            return;
        }

        // Special handling for Casey - just show the existing bio, don't generate
        if (topic === 'Casey') {
            activeInsightTopic = 'Casey';
            scrollToInsightCard('Casey');
            return;
        }

        // Check if we already have an insight for this topic
        const existingInsight = insightsByTopic.get(topic);

        if (existingInsight && !existingInsight.isStreaming) {
            activeInsightTopic = topic;
            // Scroll to the insight card
            scrollToInsightCard(topic);
            return;
        }

        try {
            // Create placeholder insight card immediately
            const placeholderInsight: Insight = {
                topic,
                insight: "",
                timestamp: Date.now(),
                isStreaming: true,
                isThinking: true,
            };

            // Add to insights list and cache
            insightsByTopic.set(topic, placeholderInsight);
            // Add new insight at the beginning, keep first 10
            insights = [
                placeholderInsight,
                ...insights.filter((i) => i.topic !== topic),
            ].slice(0, 10);
            activeInsightTopic = topic;

            // Scroll to the new insight card after it's added to DOM
            setTimeout(() => scrollToInsightCard(topic), 100);

            // Generate new insight (non-streaming)
            const insightResponse = await fetch("/api/generate-insight", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ topic }),
            });

            if (!insightResponse.ok) {
                console.error(
                    "Insight response not ok:",
                    insightResponse.status,
                    insightResponse.statusText,
                );
                try {
                    const errorData = await insightResponse.json() as { error?: string };
                    console.error("Error data:", errorData);
                    if (errorData.error === "AI inference API key not configured" || errorData.error === "Search API key not configured") {
                        // Show helpful message about the topic without AI
                        if (!documentContent.includes("**Note:**")) {
                            documentContent = `# Casey Gollan\n\n*An AI-generated profile emerging from interactive exploration of his work and interests.*\n\n**Note:** To enable AI-generated insights, add your API keys to \`.env\`:\n\n- \`INFERENCE_COOP_API_KEY\` — from [dashboard.inference.coop](https://dashboard.inference.coop)\n- \`KAGI_API_KEY\` — from [kagi.com/settings](https://kagi.com/settings)\n\n## Recently explored:\n- ${topic}\n`;
                        } else if (!documentContent.includes(`- ${topic}`)) {
                            documentContent += `- ${topic}\n`;
                        }
                    }
                } catch (e) {
                    console.error("Failed to parse error response:", e);
                }
                // Remove placeholder on error
                insights = insights.filter((i) => i.topic !== topic);
                insightsByTopic.delete(topic);
                // The click asked for it, however long ago, so its answer may sound.
                cue("error", { force: true });
                return;
            }

            // Parse JSON response
            const data = await insightResponse.json() as InsightResponse;
            console.log('📦 Received insight data:', data);

            // Update insight with the results
            const currentInsight = insightsByTopic.get(topic);
            if (currentInsight) {
                currentInsight.isStreaming = false;
                currentInsight.isThinking = false;
                currentInsight.insight = data.insight || "";
                // Web addresses only: these become links and open in a new tab.
                currentInsight.sources = withoutOthersPosts(cleanSources(data.sources), ownPosts);
                currentInsight.recommendedTopics = data.recommendedTopics || [];

                // Update the insight in the array to trigger reactivity
                const index = insights.findIndex((i) => i.topic === topic);
                if (index !== -1) {
                    insights[index] = { ...currentInsight };
                    insights = insights;
                }

                // Trigger reactivity for the Map by creating a new instance
                insightsByTopic = new Map(insightsByTopic);
                cue("ready", { force: true });

                // Only rewrite the bio if the insight actually produced text
                if (data.insight) {
                    queueDocumentUpdate(topic, data.insight);
                }
            }
        } catch (error) {
            console.error("Error handling topic click:", error);
            // Remove placeholder on error
            insights = insights.filter((i) => i.topic !== topic);
            insightsByTopic.delete(topic);
            isDocumentUpdating = false;
        }
    }

    // Handle clicking on an insight card
    function handleInsightCardClick(topic: string) {
        if (topic !== activeInsightTopic) cue("select");
        activeInsightTopic = topic;
        // Focus the graph on this node
        graphFocusNodeId = topic;
        // Scroll to the insight card
        scrollToInsightCard(topic);
    }

    // Scroll the insights container to show the card for a given topic
    function scrollToInsightCard(topic: string) {
        if (browser) {
            // Find the insight card element by its topic
            const insightIndex = insights.findIndex((i) => i.topic === topic);
            if (insightIndex !== -1) {
                const container = root?.querySelector(".pane-insights") as HTMLElement;
                const cards = container?.querySelectorAll(".insight-item");
                const card = cards?.[insightIndex] as HTMLElement;

                if (card && container) {
                    // Calculate the scroll position to center the card
                    const containerRect = container.getBoundingClientRect();
                    const cardRect = card.getBoundingClientRect();
                    const scrollLeft =
                        card.offsetLeft -
                        containerRect.width / 2 +
                        cardRect.width / 2;

                    // Scroll only the container, not the page
                    container.scrollTo({
                        left: scrollLeft,
                        behavior: "smooth",
                    });
                }
            }
        }
    }
</script>

<svelte:window onkeydown={onGraphKey} />

<section class="graph-hero graph-hero--{size}" bind:this={root}>
    <div class="panes">
        <div class="pane-graph" class:connecting={!!connecting}>
            <SkillsGraph
                onTopicClick={handleTopicClick}
                bind:focusNodeId={graphFocusNodeId}
                insightsData={graphInsights}
                graph={graphMarkdown === GRAPH_MARKDOWN ? undefined : graph}
                {loadingTopics}
                {showAll}
                {connecting}
                onConnectTo={connectTo}
                onNodeContextMenu={curationMode === "off" ? undefined : handleNodeContextMenu}
                onLinkContextMenu={curationMode === "off" ? undefined : (source, target, event) => graphMenu?.open({ kind: "edge", source, target }, { x: event.clientX, y: event.clientY })}
                onBackgroundContextMenu={curationMode === "off" ? undefined : (event) => void backgroundMenu?.openAt({ x: event.clientX, y: event.clientY })}
            />
            {#if curationMode !== "off"}<ContextMenu bind:this={backgroundMenu} items={backgroundItems} title="Graph" onAction={onBackgroundAction} />{/if}
            {#if curationMode !== "off" && barShown}
                <div class="graph-bar">
                    <FloatingBar label="Graph" size="sm">
                        <Button variant="icon" icon="layout-web" label="Unfold everything" disabled={showAll} onclick={() => (showAll = true)} />
                        <Button variant="icon" icon="circle" label="Fold everything" disabled={!showAll && graphFocusNodeId === CENTER} onclick={foldAll} />
                        {#if past.length || future.length}
                            <span class="floating-bar-divider" aria-hidden="true"></span>
                            <Button variant="icon" icon="undo" label="Undo" disabled={!past.length} onclick={undo} />
                            <Button variant="icon" icon="redo" label="Redo" disabled={!future.length} onclick={redo} />
                        {/if}
                        {#if hiddenCount}
                            <span class="floating-bar-divider" aria-hidden="true"></span>
                            <Popover label="Never shown" hideTitle={false} panelClass="graph-hidden">
                                {#snippet trigger()}<Icon name="eye-off" size={16} />{/snippet}
                                <RowList flush>
                                    {#each curation.blockedTopics as topic (topic)}
                                        <Row title={topic}>
                                            {#snippet action()}<Button variant="icon" size="sm" icon="close" label="Show {topic} again" onclick={() => curate({ action: "unblock-topic", topic }).catch((cause) => (failure = cause instanceof Error ? cause.message : "That change wasn’t saved."))} />{/snippet}
                                        </Row>
                                    {/each}
                                    {#each curation.blockedDomains as domain (domain)}
                                        <Row title={domain}>
                                            {#snippet action()}<Button variant="icon" size="sm" icon="close" label="Show {domain} again" onclick={() => curate({ action: "unblock-domain", domain }).catch((cause) => (failure = cause instanceof Error ? cause.message : "That change wasn’t saved."))} />{/snippet}
                                        </Row>
                                    {/each}
                                    {#each curation.blockedUrls as url (url)}
                                        <Row title={displayUrl(url)}>
                                            {#snippet action()}<Button variant="icon" size="sm" icon="close" label="Show this link again" onclick={() => curate({ action: "unblock-url", url }).catch((cause) => (failure = cause instanceof Error ? cause.message : "That change wasn’t saved."))} />{/snippet}
                                        </Row>
                                    {/each}
                                </RowList>
                            </Popover>
                        {/if}
                        {#if changed}
                            <span class="floating-bar-divider" aria-hidden="true"></span>
                            <Button variant="primary" size="sm" disabled={saving} onclick={saveGraph}>{saving ? "Saving…" : "Save"}</Button>
                            {#if graphMarkdown !== savedMarkdown}<Button variant="quiet" size="sm" disabled={saving} onclick={discard}>Cancel</Button>{/if}
                        {/if}
                        {#if barOpen}
                            <span class="floating-bar-divider" aria-hidden="true"></span>
                            <Button variant="icon" icon="close" label="Hide graph controls" onclick={() => (barOpen = false)} />
                        {/if}
                    </FloatingBar>
                    {#if failure}<Notice tone="error">{failure}</Notice>{/if}
                </div>
            {/if}
        </div>
        {#if curationMode !== "off"}
            <GraphNodeMenu bind:this={graphMenu} {...graphMenuHandlers} topics={[CENTER, ...doc.topics]} note={curationMode === "demo" ? "Preview only: not saved." : undefined} />
        {/if}
        <div class="pane-bio" class:updating={isDocumentUpdating}>
            <PersistentDocument content={documentContent} isUpdating={isDocumentUpdating} editEvent={currentEditEvent} onAnimationStateChange={handleAnimationStateChange} {editable} start={intro} onsave={saveIntro} />
        </div>
    </div>
    {#if insights.length > 0}
        <div class="pane-insights">
            {#each insights as insight (insight.timestamp)}
                <InsightCard
                    topic={insight.topic}
                    insight={insight.insight}
                    active={activeInsightTopic === insight.topic}
                    isStreaming={insight.isStreaming}
                    isThinking={insight.isThinking}
                    sources={insight.sources}
                    onclick={() => handleInsightCardClick(insight.topic)}
                />
            {/each}
        </div>
    {/if}
</section>

<style>
    .graph-hero {
        display: flex;
        flex-direction: column;
        height: 100dvh;
        min-height: 500px;
        border-block: 1px solid var(--border);
        font-size: var(--fs-base);
    }

    .graph-hero--band {
        height: 80dvh;
    }

    .graph-hero--tile {
        height: 100%;
        min-height: 26rem;
        border-block: 0;
        container-type: inline-size;
    }

    .graph-hero--tile .pane-bio {
        font-size: var(--fs-sm);
    }

    .graph-hero--tile .pane-insights {
        padding: var(--space-3);
    }

    @container (max-width: 44rem) {
        .graph-hero--tile .panes {
            grid-template-columns: 1fr;
            grid-template-rows: minmax(16rem, 1fr) auto;
        }

        .graph-hero--tile .pane-graph {
            border-right: 0;
            border-bottom: 1px solid var(--border);
        }

        .graph-hero--tile .pane-bio {
            max-height: 14rem;
        }
    }

    .panes {
        display: grid;
        grid-template-columns: 2fr 1fr;
        flex: 1;
        min-height: 0;
    }

    .pane-graph {
        position: relative;
        min-width: 0;
        min-height: 0;
        overflow: hidden;
        border-right: 1px solid var(--border);
    }

    /* The owner's controls, in the graph's corner. */
    .graph-bar {
        position: absolute;
        bottom: var(--space-2);
        left: var(--space-2);
        display: grid;
        gap: var(--space-2);
        justify-items: start;
        max-width: calc(100% - 2 * var(--space-2));
    }

    .graph-bar :global(.notice) {
        margin: 0;
        background: var(--bg-primary);
    }

    .pane-graph.connecting {
        cursor: crosshair;
    }

    :global(.graph-hidden) {
        width: min(20rem, calc(100vw - 2 * var(--space-4)));
        max-height: 60vh;
        overflow-y: auto;
    }

    .pane-bio {
        padding: var(--spacing-md);
        overflow-y: auto;
        transition: box-shadow 0.6s ease;
    }

    .graph-hero--screen .pane-bio {
        padding-top: calc(var(--nav-lane) + var(--space-4));
    }

    .pane-bio.updating {
        box-shadow: inset 0 0 30px rgba(73, 73, 255, 0.3);
        animation: glowPulse 2s ease-in-out infinite;
    }

    @keyframes glowPulse {
        0%, 100% { box-shadow: inset 0 0 30px rgba(73, 73, 255, 0.2); }
        50% { box-shadow: inset 0 0 50px rgba(73, 73, 255, 0.5); }
    }

    .pane-insights {
        display: flex;
        gap: var(--spacing-sm);
        padding: var(--spacing-md);
        overflow-x: auto;
        scroll-behavior: smooth;
        border-top: 1px solid var(--border);
    }

    .pane-insights :global(.insight-item) {
        flex: 0 0 200px;
        min-width: 200px;
        height: 120px;
    }

    @media (max-width: 900px) {
        .graph-hero,
        .graph-hero--band {
            height: auto;
        }

        .panes {
            grid-template-columns: 1fr;
        }

        .pane-graph {
            height: 55dvh;
            border-right: 0;
            border-bottom: 1px solid var(--border);
        }

        .graph-hero--screen .pane-bio {
            padding-top: var(--spacing-md);
        }
    }
</style>
