<script lang="ts">
    import { onMount } from "svelte";
    import { browser } from "$app/environment";
    import Nav from "$lib/components/Nav.svelte";
    import HCard from "$lib/components/HCard.svelte";
    import { homeJsonLd, jsonLdScript } from "$lib/json-ld";
    import { Button, Corner, SegmentedPill } from "$lib/components/ui";
    import TelescopicText from "$lib/components/ui/TelescopicText.svelte";
    import { HOME_TEXT_API, HOME_TEXT_EDIT, readDemoText } from "$lib/home-text";
    import { cleanTelescope } from "$lib/telescope";
    import { wikiHref } from "$lib/wiki/links";
    import type { PageData } from "./$types";
    import SkillsGraph from "$lib/components/SkillsGraph.svelte";
    import PersistentDocument from "$lib/components/PersistentDocument.svelte";
    import InsightCard from "$lib/components/InsightCard.svelte";
    import GraphNodeMenu from "$lib/components/GraphNodeMenu.svelte";
    import SoundToggle from "$lib/components/SoundToggle.svelte";
    import { cue } from "$lib/sound.svelte";
    import { applyAction, curateInsights, emptyCuration, isPinned, parseCuration, urlKey, type CurationAction, type GraphCuration } from "$lib/graph-curation";
    import { ownerHint } from "$lib/owner";
    import { wikiSourcesFor } from "$lib/wiki-sources";
    import { GRAPH_MARKDOWN, type Node as GraphNode } from "$lib/data/graph-data";
    import { currentGraph, graphView, parseGraph, type SavedGraph } from "$lib/graph-markdown";
    import { HOME_GRAPH_API, HOME_GRAPH_EDIT, readDemoGraph } from "$lib/home-graph";
    import { goto } from "$app/navigation";

    import type { InsightResponse, InsightSource } from "$lib/insight-types";
    import { cleanSources, HOME_BIO } from "$lib/home-insights";
    import { usePageCommands } from "$lib/page-commands.svelte";


    interface Insight {
        topic: string;
        insight: string;
        timestamp: number;
        isStreaming?: boolean;
        isThinking?: boolean;
        sources?: Array<{ url: string; title: string; page_age: string | null; cited_text: string | null }>;
        recommendedTopics?: string[];
    }

    // The top-left chip names the section in view and jumps between them.
    const sections = [
        { value: 'top', label: 'Casey Gollan', href: '#top', icon: '👋' },
        { value: 'currently', label: 'Currently', href: '#currently', icon: '📍' },
        { value: 'exploring', label: 'Exploring', href: '#exploring', icon: '🧭' }
    ];
    let section = $state(sections[0]);
    // The same sections in the command palette.
    usePageCommands(() => [{ label: 'On this page', items: sections.map(({ href, label, icon }) => ({ value: `go:${href}`, label, icon })) }]);

    onMount(() => {
        let frame = 0;
        // The section in view is the last one whose top has passed a third of the way down the window,
        // or the last of all at the end of the page. Sections that sit side by side pass together:
        // the one just chosen from the menu wins, otherwise the first.
        const update = () => {
            frame = 0;
            const line = window.innerHeight / 3;
            const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
            const tops = sections.map((item) => document.getElementById(item.value)?.getBoundingClientRect().top ?? Infinity);
            let found = atEnd ? sections.length - 1 : 0;
            if (!atEnd) tops.forEach((top, i) => { if (top <= line) found = i; });
            const row = sections.filter((_, i) => Math.abs(tops[i] - tops[found]) < 8);
            section = row.find((item) => item.href === location.hash) ?? row[0];
        };
        const onScroll = () => { frame ||= requestAnimationFrame(update); };
        update();
        window.addEventListener('scroll', onScroll, { passive: true, capture: true });
        window.addEventListener('resize', onScroll);
        window.addEventListener('hashchange', onScroll);
        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener('scroll', onScroll, { capture: true });
            window.removeEventListener('resize', onScroll);
            window.removeEventListener('hashchange', onScroll);
        };
    });

    let { data }: { data: PageData } = $props();
    /** The telescopic text: as the build had it, then as saved since, if that differs. */
    let homeText = $state(data.homeText);
    let documentContent: string = $state(HOME_BIO);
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
    let clickedTopics: Set<string> = $state(new Set());

    // Owner choices of which sources the graph shows. Everyone sees them; only the owner changes them.
    let curation: GraphCuration = $state(emptyCuration());
    let curationCsrf: string | null = null;
    // "demo" lets the menu be tried where sign-in is off, such as branch previews; nothing is saved.
    let curationMode: "off" | "owner" | "demo" = $state("off");
    let graphMenu: GraphNodeMenu | undefined = $state();
    // Casey's own wiki pages that the site search finds for a topic always show, ahead of web results.
    let wikiByTopic: Map<string, InsightSource[]> = $state(new Map());
    // The graph itself: the build's file, or one saved at /home/graph since.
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
            const demo = readDemoGraph();
            if (demo) graphMarkdown = demo;
            return;
        }
        try {
            const response = await fetch(ownerHint() ? `${HOME_GRAPH_API}?owner` : HOME_GRAPH_API);
            if (!response.ok) return;
            const next = currentGraph(GRAPH_MARKDOWN, ((await response.json()) as { graph?: SavedGraph | null }).graph);
            if (next !== graphMarkdown) graphMarkdown = next;
        } catch { /* The graph from the build stays. */ }
    }
    const editGraphHref = (topic: string) => `${HOME_GRAPH_EDIT}?${(curationMode as string) === "demo" ? "owner=demo&" : ""}focus=${encodeURIComponent(topic)}`;

    $effect(() => {
        const topic = graphFocusNodeId;
        // Every wiki page is about Casey, so the center node would match them all.
        if (!browser || !topic || topic === "Casey" || wikiByTopic.has(topic)) return;
        void wikiSourcesFor(topic).then((pages) => {
            if (pages.length) wikiByTopic = new Map(wikiByTopic).set(topic, pages);
        });
    });

    /** The text may have been saved again since the build; the owner's demo keeps its own in the browser. */
    async function loadHomeText() {
        if (location.hostname !== "caseyagollan.com" && new URLSearchParams(location.search).get("owner") === "demo") {
            const demo = cleanTelescope(readDemoText());
            if (demo) homeText = demo;
            return;
        }
        try {
            const response = await fetch(HOME_TEXT_API);
            if (!response.ok) return;
            const saved = cleanTelescope(((await response.json()) as { text?: unknown }).text);
            if (saved && saved !== homeText) homeText = saved;
        } catch { /* The text from the build stays. */ }
    }

    const canEditText = $derived(curationMode !== "off");
    const editTextHref = $derived((curationMode as string) === "demo" ? `${HOME_TEXT_EDIT}?owner=demo` : HOME_TEXT_EDIT);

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

    function handleNodeContextMenu(node: GraphNode, event: MouseEvent) {
        const at = { x: event.clientX, y: event.clientY };
        if (node.type === "citation" && node.url && node.parent) {
            const inFile = (graph.sources[node.parent] ?? []).some((source) => urlKey(source.url) === urlKey(node.url!));
            graphMenu?.open({ kind: "url", topic: node.parent, url: node.url, title: node.title, pinned: isPinned(node.parent, node.url, curation), inFile }, at);
        } else if (node.type !== "loading" && node.type !== "citation") {
            graphMenu?.open({ kind: "topic", topic: node.id }, at);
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
        onEdit: (topic: string) => goto(editGraphHref(topic)),
        onAttach: async (topic: string, url: string) => {
            await curate({ action: "attach", topic, url });
            if (graphFocusNodeId !== topic) {
                graphFocusNodeId = topic;
                void handleTopicClick(topic);
            }
        },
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


    onMount(() => {
        if (browser) {
            void loadCuration();
            void loadGraph();
            loadAnalyticsWhenIdle();
            void loadHomeText();
        }
    });

    /**
     * Google Analytics, once the page has loaded and gone quiet: gtag.js is a big script that would
     * otherwise run while a phone is still drawing the page.
     */
    function loadAnalyticsWhenIdle() {
        // Once a visit, as the tag in the page's head was before.
        if ("gtag" in window) return;
        const start = () => {
            const w = window as unknown as { dataLayer: unknown[]; gtag: (...args: unknown[]) => void };
            w.dataLayer = w.dataLayer || [];
            w.gtag = function () { w.dataLayer.push(arguments); };
            w.gtag("js", new Date());
            w.gtag("config", "G-YX0XVKSRCH");
            const tag = document.createElement("script");
            tag.async = true;
            tag.src = "https://www.googletagmanager.com/gtag/js?id=G-YX0XVKSRCH";
            document.head.appendChild(tag);
        };
        const idle = () => ("requestIdleCallback" in window ? requestIdleCallback(start, { timeout: 5000 }) : setTimeout(start, 2000));
        if (document.readyState === "complete") idle();
        else addEventListener("load", idle, { once: true });
    }

    async function handleTopicClick(topic: string | null) {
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
                currentInsight.sources = cleanSources(data.sources);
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
                const container = document.querySelector(
                    ".pane-insights",
                ) as HTMLElement;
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

<svelte:head>
    <title>👋 Hi, I'm Casey Gollan!</title>
    {@html jsonLdScript(homeJsonLd())}
    <meta
        name="description"
        content="Senior Manager of Engineering at IBM, building AI productivity platforms. Previously co-founded the School for Poetic Computation."
    />
    <meta property="og:title" content="👋 Hi, I'm Casey Gollan!" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="https://caseyagollan.com" />
    <meta property="og:image" content="https://caseyagollan.com/sisu.gif" />
    <meta name="theme-color" content="#0000ff" />
    <link rel="feed" href="/posts/" type="text/html" title="All Posts" />
</svelte:head>

<!-- Full-viewport 3-pane interface -->
<Nav currentPage="home" />
<!-- The same top-left title every other page pins, so the corner reads alike across the site. -->
<Corner as="nav" side="start" aria-label="On this page">
    <SegmentedPill size="md" tone="quiet" compact segments={[{ label: section.label, href: '#top', icon: section.icon, current: true, menu: sections, menuActive: section.value }]} />
</Corner>
<SoundToggle />

<section class="hero-container" id="top">
    <div class="three-pane">
        <!-- Left: Graph -->
        <div class="pane-graph">
            <SkillsGraph
                onTopicClick={handleTopicClick}
                bind:focusNodeId={graphFocusNodeId}
                insightsData={graphInsights}
                graph={graphMarkdown === GRAPH_MARKDOWN ? undefined : graph}
                {loadingTopics}
                onNodeContextMenu={curationMode === "off" ? undefined : handleNodeContextMenu}
            />
        </div>
        {#if curationMode !== "off"}
            <GraphNodeMenu bind:this={graphMenu} {...graphMenuHandlers} note={curationMode === "demo" ? "Preview only: not saved." : undefined} />
        {/if}

        <!-- Right: Bio -->
        <div class="pane-bio" class:updating={isDocumentUpdating}>
            <PersistentDocument
                content={documentContent}
                isUpdating={isDocumentUpdating}
                editEvent={currentEditEvent}
                onAnimationStateChange={handleAnimationStateChange}
            />
        </div>
    </div>

    <!-- Bottom: Insight cards -->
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

    <!-- Scroll indicator -->
    <div class="scroll-hint">
        <span>scroll</span>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M8 3v10M4 9l4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
    </div>
</section>

<!-- Expandable telescopic bio -->
<section class="telescopic-section">
    <main>
        <TelescopicText source={homeText} localHref={wikiHref} />
        {#if canEditText}<p class="edit-text"><Button size="sm" icon="pencil" href={editTextHref}>Edit</Button></p>{/if}
    </main>
</section>

<!-- Info sections below the fold -->
<div class="info-sections">
    <div class="two-column-section">
        <section class="info-section" id="currently">
            <h2>Currently</h2>
            <p>
                I'm a Senior Manager of Engineering in IBM's Product Excellence
                Office, leading a team that builds AI productivity platforms for
                hundreds of product teams across one of the largest and oldest
                technology companies. Our focus: helping PMs and designers
                spend less time on synthesis work and more time on strategy.
                Recently shipped: agents for product teams, a dashboard tracking
                70+ product strategy metrics, and a research library connecting
                1,000+ UX insights to roadmaps.
            </p>
            <p>
                I serve on the board of the global ResearchOps Community
                (18,000+ practitioners) and am a member of ChaCha Club. Before
                IBM, I co-founded the School for Poetic Computation and led
                operations at NYU's AI Now Institute.
            </p>
            <p>
                Outside work: knowledge gardening in Obsidian, writing personal
                software, reading about alternative organizing and technology
                critique.
            </p>
        </section>

        <section class="info-section" id="exploring">
            <h2>Exploring</h2>
            <ul>
                <li>
                    <strong>Enterprise-scale AI design and deployment</strong> —
                    Shipping agents, dashboards, and integrations within IBM. Building
                    a deeper understanding of the unique affordances, possibilities,
                    and limitations of applied AI with each release.
                </li>
                <li>
                    <strong>Open platforms</strong> — Writing and speaking about
                    the need for interoperable systems in enterprise product development.
                    Keeping an eye on platforms that prioritize data ownership, integration,
                    and extensibility over vendor lock-in.
                </li>
                <li>
                    <strong>Local-first, decentralized, and indieweb software</strong> —
                    Using Obsidian for local-first knowledge mangement and IndieKit
                    for social publishing and catchement. Prototyping Otso, a set
                    of tools for greater data ownership and agency. Always interested
                    in trying opinionated new software.
                </li>
                <li>
                    <strong>Operations as design</strong> — Advocating for the (often)
                    invisible "work behind the work": building the systems, culture,
                    and practices that set teams up for success at scale. Researching
                    organizational design and politics across large and old institutions.
                </li>
            </ul>
        </section>
    </div>
    <!-- The representative h-card: who this site belongs to, and the profiles that link back (rel=me). -->
    <div class="profile-card">
        <HCard />
    </div>
</div>

<img
    src="/sisu.gif"
    alt="Monument to Finnish Sisu. Rocks are arranged into a large mound at the edge of a grassy plateau, overlooking fields, forests, and lakes, under a bright cloudy sky."
    class="sisu-image"
/>


<style>
    /* ==========================================
       HERO - Full viewport 3-pane interface
       ========================================== */
    .hero-container {
        position: relative;
        height: 100vh;
        height: 100dvh;
        min-height: 500px;
        display: flex;
        flex-direction: column;
        border-bottom: 1px solid var(--border);
    }

    .three-pane {
        display: grid;
        grid-template-columns: 2fr 1fr;
        flex: 1;
        min-height: 0;
    }

    .pane-graph {
        border-right: 1px solid var(--border);
        min-width: 0;
        min-height: 0;
        overflow: hidden;
    }

    .pane-bio {
        padding: var(--spacing-md);
        /* Start the bio beneath the corner navigation it shares this column with. */
        padding-top: calc(var(--nav-lane) + var(--space-4));
        overflow-y: auto;
        transition: box-shadow 0.6s ease;
    }

    .pane-bio.updating {
        box-shadow: inset 0 0 30px rgba(73, 73, 255, 0.3);
        animation: glowPulse 2s ease-in-out infinite;
    }

    @keyframes glowPulse {
        0%, 100% {
            box-shadow: inset 0 0 30px rgba(73, 73, 255, 0.2);
        }
        50% {
            box-shadow: inset 0 0 50px rgba(73, 73, 255, 0.5);
        }
    }

    /* Insight cards - horizontal scroll at bottom */
    .pane-insights {
        display: flex;
        gap: var(--spacing-sm);
        padding: var(--spacing-md);
        overflow-x: auto;
        scroll-behavior: smooth;
        border-top: 1px solid var(--border);
        -webkit-overflow-scrolling: touch;
    }

    .pane-insights :global(.insight-item) {
        flex: 0 0 200px;
        min-width: 200px;
        height: 120px;
        animation: slideInFromLeft 0.4s ease;
    }

    @keyframes slideInFromLeft {
        from {
            opacity: 0;
            transform: translateX(-20px);
        }
        to {
            opacity: 1;
            transform: translateX(0);
        }
    }

    /* Scroll indicator */
    .scroll-hint {
        position: absolute;
        bottom: var(--spacing-md);
        left: 50%;
        transform: translateX(-50%);
        z-index: 10;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.25rem;
        color: var(--text-muted);
        font-size: 0.75rem;
        font-weight: 300;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        opacity: 0.6;
        transition: opacity 0.3s ease;
        animation: bobble 2s ease-in-out infinite;
    }

    .scroll-hint::before {
        content: '';
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -30%);
        width: 120px;
        height: 80px;
        background: radial-gradient(
            ellipse 60px 50px at center top,
            var(--background) 0%,
            var(--background) 30%,
            transparent 70%
        );
        z-index: -1;
        pointer-events: none;
    }

    .scroll-hint:hover {
        opacity: 1;
    }

    @keyframes bobble {
        0%, 100% { transform: translateX(-50%) translateY(0); }
        50% { transform: translateX(-50%) translateY(4px); }
    }

    /* ==========================================
       TELESCOPIC TEXT SECTION
       ========================================== */
    .telescopic-section {
        padding: var(--spacing-lg) var(--spacing-md);
    }

    .telescopic-section main {
        max-width: var(--content-max-width);
        margin: 0 auto;
    }

    .edit-text {
        display: flex;
        margin: var(--space-4) 0 0;
    }

    /* ==========================================
       INFO SECTIONS
       ========================================== */
    .info-sections {
        max-width: var(--content-max-width);
        margin: 0 auto;
        padding: var(--spacing-lg) var(--spacing-md);
        font-size: var(--fs-md);
        font-weight: var(--fw-light);
        line-height: 1.6;
        text-wrap: pretty;
    }

    .two-column-section {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: var(--spacing-lg);
    }

    /* Clear of the pinned navigation when jumped to from the menu. */
    .info-section {
        scroll-margin-top: calc(var(--nav-lane) + var(--space-4));
    }

    .info-section h2 {
        font-size: var(--fs-2xl);
        font-weight: var(--fw-regular);
        margin-bottom: 1rem;
        color: var(--text-primary);
        line-height: 1.3;
        letter-spacing: var(--tracking-tight);
    }

    .info-section p {
        margin-bottom: 1rem;
    }

    .info-section ul {
        list-style: none;
        padding: 0;
        margin: 0;
    }

    .info-section li {
        margin-bottom: 0.5rem;
    }

    .info-section li strong {
        font-variant: small-caps;
        text-transform: lowercase;
        font-weight: var(--fw-semibold);
        letter-spacing: 0.02em;
    }

    .profile-card {
        margin-top: var(--spacing-lg);
        padding-top: var(--spacing-md);
        border-top: 1px solid var(--border-subtle);
    }

    /* Sisu image */
    .sisu-image {
        width: 50vw;
        max-width: var(--content-max-width);
        margin: var(--spacing-lg) auto;
        padding: 0 var(--spacing-md);
        display: block;
    }

    /* ==========================================
       RESPONSIVE - TABLET
       ========================================== */
    @media (max-width: 1024px) {
        .three-pane {
            grid-template-columns: 1fr 1fr;
        }

        .two-column-section {
            gap: var(--spacing-md);
        }
    }

    /* ==========================================
       RESPONSIVE - MOBILE
       ========================================== */
    @media (max-width: 768px) {
        .hero-container {
            height: auto;
            min-height: 100vh;
            min-height: 100dvh;
            margin: var(--spacing-sm);
        }

        .three-pane {
            grid-template-columns: 1fr;
        }

        .pane-graph {
            border-right: none;
            border-bottom: 1px solid var(--border);
            min-height: 50vh;
        }

        .pane-bio {
            max-height: 40vh;
            padding-top: var(--spacing-md);
        }

        .scroll-hint {
            display: none;
        }

        .two-column-section {
            grid-template-columns: 1fr;
        }

        .info-sections {
            font-size: 1rem;
            padding: var(--spacing-md);
        }

        .info-section h2 {
            font-size: 1.5rem;
        }
    }

    /* ==========================================
       SMALL MOBILE
       ========================================== */
    @media (max-width: 480px) {
        .pane-insights :global(.insight-item) {
            flex: 0 0 180px;
            min-width: 180px;
        }
    }
</style>
