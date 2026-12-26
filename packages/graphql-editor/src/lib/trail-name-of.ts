import type { DocsPage } from './live-pages-of.js';

/** The way walked through the documentation, as one name: the root of the schema is ''. */
export function trailNameOf(pages: readonly DocsPage[]): string {
    return pages.map(({ field, type }) => `${type}.${field ?? ''}`).join('/');
}
