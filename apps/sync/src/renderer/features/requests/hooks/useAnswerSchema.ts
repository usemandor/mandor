import { exampleResource, itemPartsOf } from '@mandor/collections';
import { useFolderChain } from '@mandor/env';
import { useOffReasons } from '@mandor/i18n';
import { useCalledSchema, useModelNote } from '@mandor/models';
import {
    answeringExamples,
    type AnsweringExample,
    exampleKeys,
    type HttpResponse,
    itemParentOf,
    type SendableBase,
} from '@mandor/schema';
import { originName, useKeepTab, useResourceSection } from '@mandor/shell';
import { useDraftState, useSchemaChecker } from '@mandor/ui';
import { keepingStrictness, payloadState } from '@mandor/validate';
import { useMemo } from 'react';
import { useStore } from 'zustand';

import type { AnswerSchema } from '../../../response/ResponseSchema.js';
import { answerVerdict } from '../lib/compare/answer-verdict.js';
import { answeredOf } from '../lib/answered.js';
import { editExampleSchema } from '../lib/example-draft-write.js';
import { bodyUnread, textOfResponse } from '../lib/example-of.js';
import { generatedSchema } from '../lib/example-schema.js';
import { inheritedAnswers } from '../lib/inherited-answers.js';
import { requestsStore } from '../requests-store.js';
import type { SendEntry } from '../responses.slice.js';
import { useWriteOwn } from './useWriteOwn.js';

const NOTHING_FOUND: { issues: AnswerSchema['issues']; unapplied?: boolean } = { issues: [] };

/**
 * An example the answer may stand for: one of the request, with the resource its draft is filed
 * under, or one taken from a level above, with the name of that level.
 */
type Answer = AnsweringExample & { level?: string; resource: string | null };

type Drafts = ReturnType<typeof requestsStore.getState>['exampleDrafts'];

/** The examples of a request as the window has them: each its draft, else what the file holds. */
function shownAnswers(itemResource: string, request: SendableBase, drafts: Drafts): Answer[] {
    const parts = itemPartsOf(itemResource);

    if (parts === null) {
        return [];
    }

    const keys = exampleKeys(request.examples);

    return request.examples.map((saved, at) => {
        const key = keys[at] ?? '';
        const resource = exampleResource(originName(), parts.workspaceId, parts.path, key);

        return { example: drafts[resource]?.example ?? saved, key, resource };
    });
}

/** The examples the answer of the last send may stand for, best fit first; none before it came. */
function useAnswers(
    resource: string,
    request: SendableBase | undefined,
    entry: SendEntry,
): Answer[] {
    const drafts = useStore(requestsStore, (state) => state.exampleDrafts);
    const parts = itemPartsOf(resource);
    const chain = useFolderChain(parts?.workspaceId ?? null, itemParentOf(parts?.path ?? null));

    return useMemo(() => {
        const answered = answeredOf(entry);

        if (request === undefined || answered === undefined) {
            return [];
        }

        const own = shownAnswers(resource, request, drafts);
        const inherited = inheritedAnswers(chain, {
            examples: own.map(({ example }) => example),
            notInheritedResponses: request.notInheritedResponses,
        }).map((found) => ({ ...found, resource: null }));

        return answeringExamples<Answer>(
            [...own, ...inherited],
            answered.response.status,
            answered.query,
        );
    }, [chain, drafts, entry, request, resource]);
}

/** How the one in sight is read when it is written on a level above; nothing for one of its own. */
function lentOf(level: string | undefined, onWriteOwn: () => void): AnswerSchema['lent'] {
    return level === undefined ? undefined : { level, onWriteOwn };
}

/** What the schema says of the answer, once the checker has loaded. */
function useVerdict(response: HttpResponse | undefined, text: string) {
    const checked = useSchemaChecker();

    return useMemo(() => {
        const found =
            response === undefined || !checked ? undefined : answerVerdict(text, response);

        return found ?? NOTHING_FOUND;
    }, [checked, response, text]);
}

/**
 * The Schema section of the answer of a request: the schema of the example the answer stands
 * for, found by its status and the params sent, or the one the person chose among those of the
 * status. Typing writes the draft of that example, and Ctrl+S on the request puts it on the file.
 * A request with no example of the status that came has no section.
 */
export function useAnswerSchema(
    resource: string,
    request: SendableBase | undefined,
    entry: SendEntry,
): AnswerSchema | undefined {
    const off = useOffReasons();
    const { write } = useWriteOwn(resource);
    const keep = useKeepTab();
    const [picked, pick] = useResourceSection(resource, '', 'response-example');
    const answers = useAnswers(resource, request, entry);
    const chosen = answers.find((answer) => answer.key === picked) ?? answers[0];
    const response = answeredOf(entry)?.response;
    const text = chosen?.example.schema ?? '';
    const called = useCalledSchema(text);
    const modelNote = useModelNote(called.unchecked);
    const { issues, unapplied } = useVerdict(response, called.text);
    // Only an answer an example stands for is read: the body of any other is never parsed.
    const judged = chosen === undefined || response === undefined ? '' : textOfResponse(response);
    const bodyRead = useDraftState(payloadState, judged, resource);

    if (chosen === undefined || response === undefined) {
        return undefined;
    }

    const { example: standing, key, level, resource: target } = chosen;
    const unread = bodyUnread(response);
    const missed = [!called.whole, response.incomplete, unapplied, unread];

    function change(next: string): void {
        // One read from above is not typed: it is rewritten on the request first.
        if (target === null) {
            return;
        }

        // A schema typed is no longer a look the next click replaces.
        keep();
        editExampleSchema(target, next);
    }

    return {
        chosen: key,
        examples: answers.map((answer) => ({
            key: answer.key,
            level: answer.level,
            name: answer.example.name,
        })),
        lent: lentOf(level, () => {
            write(standing);
        }),
        generateOff: off.body[bodyRead],
        incomplete: response.incomplete,
        issues,
        judged,
        modelKey: `${target ?? `${resource}#${key}`}#schema`,
        modelNote,
        onChange: change,
        onChoose: pick,
        onGenerate: () => {
            const generated = generatedSchema(judged);

            // An answer that is not JSON has its button off.
            if (generated !== null) {
                change(keepingStrictness(text, generated));
            }
        },
        text,
        unapplied,
        unproven: missed.includes(true),
        unread,
    };
}
