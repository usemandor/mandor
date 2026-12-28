import { docsOfTree, type FiledDoc } from '@mandor/schema';
import { bridge, originName, shellStore } from '@mandor/shell';

import { docsStore } from '../docs-store.js';
import { docResource } from './doc-resource.js';
import { openDoc } from './open-doc.js';
import type { LinkRefusal } from './open-resource-link.js';

/** What stands before the first colon, when nothing that ends a scheme got there first. */
const SCHEME = /^[^/?#:]+:/u;

/** The two ways a doc written outside the app spells the file of another one. */
const PATH_DRESSING = /^\.\/|\.md$/giu;

function decoded(href: string): string {
    try {
        return decodeURIComponent(href);
    } catch {
        return href;
    }
}

/** A name as a doc is titled: read out of the URL it was written in, without the path around it. */
function titled(name: string): string {
    return decoded(name).replace(PATH_DRESSING, '');
}

/**
 * The title a link of a doc names, or `null` for a link that names something else. The file of a
 * doc is an id nobody can write, so a link with no scheme and no anchor is read as the title.
 * `./Guía.md` is how the same link reads in a doc that came from outside, and it names the same.
 */
export function titleOfLink(href: string): string | null {
    if (href.startsWith('#') || href.startsWith('//') || SCHEME.test(href)) {
        return null;
    }

    return titled(href);
}

/** A title a link may name, and the section of that doc it goes on to. */
type Reading = { title: string; section: string | null };

/**
 * The ways a link reads, the first one that names a doc wins: the whole of it, for a title that
 * holds a `#`, and then cut at each `#`, the last first, into a title and a section of it.
 */
function readingsOf(href: string): Reading[] {
    const cuts = [...href.matchAll(/#/gu)].reverse();

    return [
        { title: titled(href), section: null },
        ...cuts.map((cut) => ({
            title: titled(href.slice(0, cut.index)),
            section: decoded(href.slice(cut.index + 1)),
        })),
    ];
}

function sameTitle(left: string, right: string): boolean {
    return left.localeCompare(right, undefined, { sensitivity: 'accent' }) === 0;
}

/** The first reading of a link that names a doc of the list. */
function namedIn(
    docs: readonly FiledDoc[],
    href: string,
): { name: string; section: string | null } | undefined {
    for (const { title, section } of readingsOf(href)) {
        const doc = docs.find((listed) => sameTitle(listed.title, title));

        if (doc !== undefined) {
            return { name: doc.name, section };
        }
    }

    return undefined;
}

/**
 * Opens the doc of the workspace a link names by its title, at the section it names when it does,
 * and answers with the reason it did not. Two docs can share a title, and then the first of the
 * list, which is the one the reader sees first.
 */
export async function openDocLinked(href: string, aside: boolean): Promise<LinkRefusal | null> {
    const workspaceId = shellStore.getState().activeWorkspaceId;

    if (workspaceId === null) {
        return 'linkMissing';
    }

    const docs = await bridge.doc.list({ workspaceId });
    const named = docs.ok ? namedIn(docsOfTree(docs.value), href) : undefined;

    if (named === undefined) {
        return 'linkMissing';
    }

    openDoc(workspaceId, named.name, { aside });
    docsStore
        .getState()
        .seekSection(docResource(originName(), workspaceId, named.name), named.section);

    return null;
}
