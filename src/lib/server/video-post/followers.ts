import type { VideoPostNews } from '../../video-post';

/** Pages watching a job: each is sent every piece of news as a line of JSON, as it happens. */
export class Followers {
	private readonly pages = new Set<ReadableByteStreamController>();
	private readonly encoder = new TextEncoder();

	/** A stream that begins with `first` and goes on until `close`, or until the page is gone. */
	join(first: VideoPostNews): ReadableStream<Uint8Array> {
		let page: ReadableByteStreamController;
		return new ReadableStream({
			// Only streams of bytes can leave a Durable Object.
			type: 'bytes',
			start: (controller) => { page = controller; this.pages.add(page); this.send(page, first); },
			cancel: () => { this.pages.delete(page); }
		});
	}

	tell(news: VideoPostNews): void {
		for (const page of this.pages) this.send(page, news);
	}

	close(): void {
		for (const page of this.pages) { try { page.close(); } catch { /* Gone already. */ } }
		this.pages.clear();
	}

	private send(page: ReadableByteStreamController, news: VideoPostNews) {
		try { page.enqueue(this.encoder.encode(`${JSON.stringify(news)}\n`)); } catch { this.pages.delete(page); }
	}
}
