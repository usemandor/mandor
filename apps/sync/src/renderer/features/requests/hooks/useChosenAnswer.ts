import { useCalledSchemas } from '@mandor/models';
import {
    type AnsweringExample,
    arrivedType,
    competingExamples,
    judgementRank,
} from '@mandor/schema';
import { useSchemaChecker } from '@mandor/ui';
import { useMemo } from 'react';

import { answeredOf } from '../lib/answered.js';
import { answerJudgement } from '../lib/compare/answer-judgement.js';
import type { SendEntry } from '../responses.slice.js';

/**
 * The example the answer stands for among all that cover its status: the one the person picked,
 * else the one it keeps among those it competes for. Nothing is judged once one was picked.
 */
export function useChosenAnswer<Answer extends AnsweringExample>(
    answers: readonly Answer[],
    entry: SendEntry,
    picked: string,
): Answer | undefined {
    const checked = useSchemaChecker();
    const own = answers.find((answer) => answer.key === picked);
    const fixed = own !== undefined;
    const competing = useMemo(() => {
        const last = answeredOf(entry);

        if (fixed || last === undefined) {
            return [];
        }

        return competingExamples(answers, {
            status: last.response.status,
            sent: last.query,
            type: arrivedType(last.response),
        });
    }, [answers, entry, fixed]);
    // One alone needs no judging, and so no schema of it is read.
    const texts = useMemo(
        () => (competing.length < 2 ? [] : competing.map(({ example }) => example.schema ?? '')),
        [competing],
    );
    const called = useCalledSchemas(texts);
    const response = answeredOf(entry)?.response;
    const fitting = useMemo(() => {
        if (!checked || response === undefined || called.length === 0) {
            return competing[0]?.key;
        }

        const ranks = competing.map(({ example }, at) =>
            judgementRank(answerJudgement(example, called[at], response)),
        );

        return competing[ranks.indexOf(Math.min(...ranks))]?.key;
    }, [called, checked, competing, response]);

    return own ?? answers.find((answer) => answer.key === fitting) ?? answers[0];
}
