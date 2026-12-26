import { failure, type ErrorCode, type GraphqlSchemaKept, type Result } from '@mandor/ipc';
import { fireAndForget } from '@mandor/shell';
import { useEffect, useEffectEvent } from 'react';
import { useRemembered, useRememberedRef } from '@mandor/ui';

import type { GraphqlSchemaAsk, GraphqlSchemaFacts } from '../lib/graphql-schema-view.js';
import { sharedAnswer } from '../lib/schema-memo.js';

/** What a server said of its schema. */
type IntrospectedFacts = GraphqlSchemaFacts & { source: 'introspection' };

/** What was learned of the schema, with the server it was learned for. */
type PlacedFacts = IntrospectedFacts & { place: string };

type IntrospectedSchemaOptions = {
    /**
     * Whether the server can be asked right now: `false` while the socket that asks it is shut.
     * When it turns true, the error that said to connect first is gone; nothing is asked. Left out
     * it is always true, as for the request, whose ask does not wait on a connection.
     */
    askable?: boolean;
    /** Off for what reads a schema of the workspace instead: nothing is read and nothing asked. */
    asking: boolean;
    /** Asks the server for its schema, the way the app asks. */
    introspect: () => Promise<Result<GraphqlSchemaKept>>;
    /**
     * The server on screen, said in a key that changes whenever what is read or asked changes: the
     * url, the environment, the query. `null` when there is no server to read from yet.
     */
    place: string | null;
    /** The schema kept for that server, or `null` when none was ever fetched. */
    read: () => Promise<Result<GraphqlSchemaKept | null>>;
};

/** Nothing kept and nothing asked: a server that was never looked at. */
const NO_FACTS: IntrospectedFacts = {
    cache: null,
    error: null,
    loading: false,
    source: 'introspection',
    version: 'none',
};

/** The schema kept for the server on screen is being read: nothing is known of it yet. */
const READING: IntrospectedFacts = { ...NO_FACTS, loading: true, version: 'reading' };

/**
 * What is known of the schema of the server on screen. What was learned for another server is
 * never shown; while the one kept for this server is read, it is being read, so whoever waits on
 * the first answer does not take "nothing yet" for "nothing kept".
 */
function factsAt(learned: PlacedFacts | null, place: string | null): IntrospectedFacts {
    if (place === null) {
        return NO_FACTS;
    }

    return learned?.place === place ? learned : READING;
}

/**
 * What was learned of a server on screen: the schema kept for it, or nothing. Its version is the
 * key the schema is kept under and the hour of the answer, so the requests and connections that
 * reach the same server in the same environment share the schema built from it, and one copy of
 * what it answered. With nothing kept, the version is the place on screen.
 */
function learnedAt(place: string, kept: GraphqlSchemaKept | null): PlacedFacts {
    if (kept === null) {
        return { ...NO_FACTS, place, version: `introspection:${place}@none` };
    }

    const version = `introspection:${kept.key}@${kept.cache.fetchedAt}`;

    return { ...NO_FACTS, cache: sharedAnswer(version, kept.cache), place, version };
}

/** The schema the server answers with, or the code of why it gave none. */
function introspected(
    introspect: () => Promise<Result<GraphqlSchemaKept>>,
): Promise<GraphqlSchemaKept | ErrorCode> {
    return introspect()
        .catch(() => failure('unknown', 'The schema could not be asked for'))
        .then((result) => (result.ok ? result.value : result.error.code));
}

/** A failed ask leaves the schema that was kept; a schema answered replaces it. */
function answered(learned: PlacedFacts, answer: GraphqlSchemaKept | ErrorCode): PlacedFacts {
    if (typeof answer === 'string') {
        return { ...learned, error: answer, loading: false };
    }

    return learnedAt(learned.place, answer);
}

/**
 * The schema the server of a GraphQL request or connection answers with: the one kept for the
 * server it points at, read when it is first looked at and again whenever that server changes.
 * Asking the server is manual, never a side effect of opening or typing. What was learned for
 * another server is never shown, and a later answer to an earlier ask is dropped. How the schema
 * is read and asked for is of each app: the request goes out over HTTP, the connection over its
 * socket.
 */
export function useIntrospectedSchema({
    askable = true,
    asking,
    introspect,
    place,
    read,
}: IntrospectedSchemaOptions): GraphqlSchemaAsk & { facts: IntrospectedFacts } {
    // The tab keeps what was learned while another one covers it: coming back reads nothing.
    const [learned, setLearned] = useRemembered<PlacedFacts | null>('schema-learned', null);
    const [wasAskable, setWasAskable] = useRemembered('schema-askable', askable);
    /** Which ask is the current one: a later answer to an earlier one is dropped. */
    const turnRef = useRememberedRef('schema-turn', 0);
    /** The server that turn is for: its answer is kept, or still on its way. */
    const askedRef = useRememberedRef<string | null>('schema-asked', null);

    // The answer «connect first» is true only while the socket is shut: the render that finds it
    // open drops it, so it is never seen beside an open connection.
    if (askable !== wasAskable) {
        setWasAskable(askable);

        if (askable && learned?.error === 'graphql-schema-closed') {
            setLearned({ ...learned, error: null });
        }
    }

    // Off, nothing is asked of any server: what was learned for it is not shown either.
    const at = asking ? place : null;
    const facts = factsAt(learned, at);
    // The schema kept is read for what is on screen; a key typed in it is no reason to read.
    const readKept = useEffectEvent(read);

    useEffect(() => {
        const next = asking ? place : null;

        if (next === askedRef.current) {
            return;
        }

        askedRef.current = next;

        const mine = ++turnRef.current;

        if (next === null) {
            return;
        }

        fireAndForget(
            readKept()
                // A kept schema that cannot be read is no schema: the server can still be asked.
                .catch(() => failure('unknown', 'The kept schema could not be read'))
                .then((result) => {
                    if (turnRef.current === mine) {
                        setLearned(learnedAt(next, result.ok ? result.value : null));
                    }
                }),
        );
    }, [askedRef, asking, place, setLearned, turnRef]);

    function refresh(): void {
        if (place === null) {
            return;
        }

        const mine = ++turnRef.current;

        setLearned({ ...facts, error: null, loading: true, place });
        fireAndForget(
            introspected(introspect).then((answer) => {
                if (turnRef.current === mine) {
                    setLearned((now) => answered(now ?? learnedAt(place, null), answer));
                }
            }),
        );
    }

    return { facts, refresh };
}
