import type { CalledSchema } from '@mandor/models';
import {
    exampleType,
    type HttpResponse,
    type Judgement,
    type RequestExample,
} from '@mandor/schema';
import { compileSchema, uncheckedPatterns } from '@mandor/validate';

import { answerVerdict } from './answer-verdict.js';

/** What the schema of an example says of the answer, `declared` being the type it says it is. */
function bySchema(called: CalledSchema, response: HttpResponse, declared: string): Judgement {
    const verdict = answerVerdict(called.text, response, declared);

    if (verdict === undefined || verdict.unapplied || !compileSchema(called.text).ok) {
        return 'unchecked';
    }

    if (verdict.issues.length > 0) {
        return verdict.issues.length;
    }

    return called.whole && uncheckedPatterns(called.text).length === 0 ? 'kept' : 'unchecked';
}

/**
 * How the answer stands against one of the examples it competes for, `called` being its schema
 * with the models it calls inside: what the choice among them is made by, as the CLI makes it.
 */
export function answerJudgement(
    example: RequestExample,
    called: CalledSchema | undefined,
    response: HttpResponse,
): Judgement {
    if ((example.schema ?? '').trim() === '') {
        return 'kept';
    }

    return called === undefined ? 'unchecked' : bySchema(called, response, exampleType(example));
}
