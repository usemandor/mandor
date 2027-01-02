import {
    createSendableItem,
    freeName,
    GRAPHQL_REQUEST_ITEM_KIND,
    GRPC_REQUEST_ITEM_KIND,
    REQUEST_ITEM_KIND,
    type SendableBase,
    type SendableItem,
    type SendableKind,
    type SendableOf,
} from '@mandor/schema';
import { selectSection, shellStore } from '@mandor/shell';

import { requestsStore } from '../requests-store.js';
import { looseNames } from './open-loose-request.js';
import { editRequest } from './pending-request-write.js';
import { defaultSectionOf } from './request-section.js';

/** The word each kind names a request saved nowhere after, in the language on screen. */
type KindWords = Readonly<Record<SendableKind, string>>;

/** A copy of the item without the fields named, in the order the rest already had. */
function without<T extends object, K extends keyof T>(item: T, keys: readonly K[]): Omit<T, K> {
    const copy = { ...item };

    for (const key of keys) {
        Reflect.deleteProperty(copy, key);
    }

    return copy;
}

/** What a request keeps whatever kind it speaks: all but how it sends, which is the kind's own. */
const SHARED_OF: { [K in SendableKind]: (item: SendableOf<K>) => SendableBase } = {
    [REQUEST_ITEM_KIND]: (item) =>
        without(item, ['kind', 'method', 'body', 'bodySchema', 'bodyRequired']),
    [GRAPHQL_REQUEST_ITEM_KIND]: (item) => without(item, ['kind', 'graphql', 'schema']),
    [GRPC_REQUEST_ITEM_KIND]: (item) => without(item, ['kind', 'grpc']),
};

function sharedOfKind<K extends SendableKind>(item: SendableOf<K>): SendableBase {
    return SHARED_OF[item.kind](item);
}

/**
 * The request set aside for a kind, with everything shared taken from the one on screen, what it
 * no longer has included: a credential taken off since would otherwise come back and be sent.
 */
function withShared(aside: SendableItem, current: SendableItem): SendableItem {
    const shared = sharedOfKind(current);
    const request = { ...aside };

    for (const key of Object.keys(sharedOfKind(aside))) {
        if (!Object.hasOwn(shared, key)) {
            Reflect.deleteProperty(request, key);
        }
    }

    // Over the keys it had, so an untouched request reads as the one the file holds.
    return { ...request, ...shared };
}

/** Whether the name is the word itself, or the word numbered the way a new request is. */
function wears(name: string, word: string): boolean {
    const rest = name.slice(word.length + 1);

    return name === word || (name.startsWith(`${word} `) && /^\d+$/u.test(rest));
}

/**
 * The name the request takes in the kind it turns into: one still wearing the word of the kind it
 * leaves takes the word of the new one, since that word would now say the wrong thing; one the
 * person named keeps its name.
 */
function nameIn(current: SendableItem, to: SendableKind, words: KindWords): string {
    if (!wears(current.name, words[current.kind])) {
        return current.name;
    }

    return freeName(words[to], looseNames());
}

/**
 * A request still on the section its kind opens on goes to the one the new kind opens on: GraphQL
 * is turned into to write its query. A section the person went to stays open if both kinds have it.
 */
function followFirstSection(resource: string, from: SendableItem, to: SendableItem): void {
    const shell = shellStore.getState();

    if (selectSection(shell, resource) === defaultSectionOf(from)) {
        shell.setSection(resource, defaultSectionOf(to));
    }
}

/**
 * Turns a request saved nowhere into the other kind. Name, url, parameters, headers, auth,
 * settings, scripts and description stay, and so does a name the person gave it; how it sent is set aside in the window and comes back
 * if the kind does, and a kind never written starts blank. What was set aside never reaches the
 * file: saving writes the kind on screen. Going back to the kind it started as, untouched, leaves
 * nothing to save.
 */
export function changeRequestKind(resource: string, to: SendableKind, words: KindWords): void {
    const state = requestsStore.getState();
    const current = state.requests[resource];

    if (current === undefined || current.kind === to) {
        return;
    }

    const target: SendableItem =
        state.asides[resource]?.[to] ?? createSendableItem({ kind: to, name: current.name });

    state.setAside(resource, current);
    followFirstSection(resource, current, target);
    editRequest(resource, { ...withShared(target, current), name: nameIn(current, to, words) });
}
