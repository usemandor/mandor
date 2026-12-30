import { errorCodeSchema } from '@mandor/ipc';
import {
    chainLogSchema,
    httpResponseSchema,
    scriptTestSchema,
    skippedScriptSchema,
} from '@mandor/schema';
import { z } from 'zod';

import { responseContractSchema } from '../request/response-contract.js';
import { WITHHELD_CAUSES } from '../request/withheld-causes.js';
import { STEP_FAILURES } from './step-verdict.js';

/** Why a request of a run did not answer, or what ended the scripts of its answer. */
const stepErrorSchema = z.object({ code: errorCodeSchema, message: z.string() }).strict();

/**
 * One request of a run, told by names and never by a path of the disk: what a terminal prints, a
 * CI file keeps and an agent reads. `id` is where it lives in its collection, the handle to run it
 * again.
 */
export const collectionRunStepSchema = z
    .object({
        id: z.string(),
        name: z.string(),
        /** The names from the collection down to the request, the request last. */
        trail: z.array(z.string()),
        /** The method the request wears in its collection; null when the tree shows it none. */
        method: z.string().nullable(),
        /** The status the server answered with; null when no answer came. */
        status: z.number().int().nullable(),
        /** From the first script before it to the last one of its answer, in whole milliseconds. */
        durationMs: z.number().int().nonnegative(),
        /** From the request leaving to its answer read, redirects included; absent with no answer. */
        serverMs: z.number().int().nonnegative().optional(),
        /** The redirects it went through, each with the method the next hop went with. */
        redirects: z
            .array(
                z
                    .object({
                        status: z.number().int(),
                        from: z.string(),
                        to: z.string(),
                        method: z.string().optional(),
                    })
                    .strict(),
            )
            .optional(),
        tests: z.array(scriptTestSchema),
        /** What its scripts wrote to the console, and what the run said of them, in order. */
        logs: z.array(chainLogSchema),
        error: stepErrorSchema.nullable(),
        /** A test of it ran. A request no test checked is not verified, however it answered. */
        verified: z.boolean(),
        /** Why it did not pass; null when it did. */
        failure: z.enum(STEP_FAILURES).nullable(),
        /** The operation a GraphQL request ran, as its history names it; absent for any other request. */
        operationName: z.string().optional(),
        /** The answer against what the request documents; only in a run asked to check it. */
        contract: responseContractSchema.optional(),
        /** The run sent without scripts, so no test of it ran. */
        scriptsSkipped: z.boolean(),
        /** The secrets that went as `{{name}}`, by their names; absent when none did. */
        secretsWithheld: z.array(z.string()).optional(),
        /** Why each of them stayed. */
        withheldCauses: z.record(z.string(), z.enum(WITHHELD_CAUSES)).optional(),
        /** The names it left written for want of a value, `:name` params too; absent when none. */
        undefinedVariables: z.array(z.string()).optional(),
        /** Where its 3xx led that is not http(s), and so was not followed; absent for any other. */
        redirectNotFollowed: z.string().optional(),
        /** It has no failure: the verdict a terminal, a JSON, a JUnit and an agent all tell. */
        passed: z.boolean(),
    })
    .strict();

export type CollectionRunStep = z.infer<typeof collectionRunStepSchema>;

/**
 * A file under the target that could not be read: what it held is not known, it never ran, and so
 * the run cannot pass. Named by its place in the collection and the name it carries.
 */
const unreadableSchema = z
    .object({ id: z.string(), name: z.string(), message: z.string() })
    .strict();

export const collectionRunSchema = z
    .object({
        steps: z.array(collectionRunStepSchema),
        unreadable: z.array(unreadableSchema),
        totals: z
            .object({
                requests: z.number().int().nonnegative(),
                failed: z.number().int().nonnegative(),
                tests: z.number().int().nonnegative(),
                testsFailed: z.number().int().nonnegative(),
                /**
                 * The requests no test checked, passed or failed: one of them that passed rests on
                 * nothing but having been sent.
                 */
                unverified: z.number().int().nonnegative(),
                /** The answers that differ from what is documented; only in a run that checks it. */
                differs: z.number().int().nonnegative().optional(),
            })
            .strict(),
        /** In whole milliseconds: a fraction of one is noise a report only carries. */
        durationMs: z.number().int().nonnegative(),
        /** What ended the run before its last request: the first failure, or a cancel. */
        stopped: z.enum(['bail', 'cancelled']).nullable(),
        /** Every request ran and passed, and none was left unread. */
        passed: z.boolean(),
    })
    .strict();

export type CollectionRun = z.infer<typeof collectionRunSchema>;

/**
 * What came back for one request beside its step, for whoever reads the answer itself, as an
 * agent does: the answer as the transport gave it, and the scripts that were not let run.
 */
export const requestAnswerSchema = z
    .object({
        /** Null when no answer came. A body over the size kept in memory is a reference, never text. */
        response: httpResponseSchema.nullable(),
        skippedScripts: z.array(skippedScriptSchema),
    })
    .strict();

export type RequestAnswer = z.infer<typeof requestAnswerSchema>;

/** What a run tells as it goes, so a terminal can draw it live and an agent can read the answer. */
export type CollectionRunEvent =
    | {
          kind: 'started';
          id: string;
          name: string;
          trail: string[];
          method: string | null;
          /** Zero based, out of `total`. */
          index: number;
          total: number;
      }
    | ({ kind: 'finished'; step: CollectionRunStep } & RequestAnswer);
