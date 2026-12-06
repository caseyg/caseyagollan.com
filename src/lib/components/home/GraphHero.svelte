<script lang="ts">
    /*
     * The homepage's graph with the bio that rewrites itself beside it and the insight cards under
     * both, as one piece that can sit anywhere on a page. For now a copy of that part of
     * `src/routes/+page.svelte` (without the owner's graph menu), made to try homepage layouts;
     * the layout that is chosen should move the homepage onto this component instead of keeping both.
     */
    import { onMount } from "svelte";
    import { browser } from "$app/environment";
    import SkillsGraph from "$lib/components/SkillsGraph.svelte";
    import PersistentDocument from "$lib/components/PersistentDocument.svelte";
    import InsightCard from "$lib/components/InsightCard.svelte";
    import { cue } from "$lib/sound.svelte";
    import { curateInsights, emptyCuration, parseCuration, type GraphCuration } from "$lib/graph-curation";
    import { wikiSourcesFor } from "$lib/wiki-sources";
    import type { InsightResponse, InsightSource } from "$lib/insight-types";
    import { cleanSources, HOME_BIO } from "$lib/home-insights";

    interface Props {
        /** `screen` fills the window, as the homepage's first screen does; `band` is a shorter strip further down a page. */
        size?: "screen" | "band";
    }

    let { size = "screen" }: Props = $props();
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

    // Owner choices of which sources the graph shows; read here, changed on the homepage.
    let curation: GraphCuration = $state(emptyCuration());
    // Casey's own wiki pages that the site search finds for a topic always show, ahead of web results.
    let wikiByTopic: Map<string, InsightSource[]> = $state(new Map());
    let graphInsights = $derived(curateInsights(insightsByTopic, curation, wikiByTopic));

    $effect(() => {
        const topic = graphFocusNodeId;
        // Every wiki page is about Casey, so the center node would match them all.
        if (!browser || !topic || topic === "Casey" || wikiByTopic.has(topic)) return;
        void wikiSourcesFor(topic).then((pages) => {
            if (pages.length) wikiByTopic = new Map(wikiByTopic).set(topic, pages);
        });
    });

    onMount(() => {
        void fetch("/api/graph-curation").then(async (response) => {
            if (response.ok) curation = parseCuration(((await response.json()) as { curation?: unknown }).curation);
        }).catch(() => { /* The graph shows what it finds. */ });
    });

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

<section class="graph-hero graph-hero--{size}" bind:this={root}>
    <div class="panes">
        <div class="pane-graph">
            <SkillsGraph onTopicClick={handleTopicClick} bind:focusNodeId={graphFocusNodeId} insightsData={graphInsights} {loadingTopics} />
        </div>
        <div class="pane-bio" class:updating={isDocumentUpdating}>
            <PersistentDocument content={documentContent} isUpdating={isDocumentUpdating} editEvent={currentEditEvent} onAnimationStateChange={handleAnimationStateChange} />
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

    .panes {
        display: grid;
        grid-template-columns: 2fr 1fr;
        flex: 1;
        min-height: 0;
    }

    .pane-graph {
        min-width: 0;
        min-height: 0;
        overflow: hidden;
        border-right: 1px solid var(--border);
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
