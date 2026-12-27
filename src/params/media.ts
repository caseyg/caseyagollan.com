import type { ParamMatcher } from '@sveltejs/kit';
import { isMediaKind } from '$lib/media-gallery';

export const match: ParamMatcher = isMediaKind;
