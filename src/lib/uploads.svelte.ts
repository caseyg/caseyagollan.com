import type { Sending, WatchSending } from './media-pieces';

/** The large uploads a page has under way, for `composer/UploadProgress`. Give `watch` to `mediaUpload`. */
export class Uploads {
	list = $state<Sending[]>([]);

	watch: WatchSending = (sending, over) => {
		const at = this.list.findIndex(one => one.id === sending.id);
		if (over) { if (at >= 0) this.list.splice(at, 1); }
		else if (at >= 0) this.list[at] = sending;
		else this.list.push(sending);
	};
}
