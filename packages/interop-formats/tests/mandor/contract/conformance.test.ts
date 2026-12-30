import { readdirSync, readFileSync } from 'node:fs';

import { documentRootOf } from '@mandor/interop-core';
import { FormatVersionError, type WorkspaceKind } from '@mandor/schema';
import { Ajv, type AnySchemaObject } from 'ajv';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { z } from 'zod';

import { MandorParseError } from '../../../src/mandor/document/mandor-parse-error.js';
import { parseMandorDocument } from '../../../src/mandor/document/parse-mandor-document.js';
import { contractFile } from '../support/contract-file.js';

const CasesFile = z.array(
    z.object({
        file: z.string(),
        valid: z.boolean(),
        problemAt: z.string().optional(),
        schemaCannotSay: z.literal(true).optional(),
    }),
);

/**
 * The files Ajv cannot judge, and why. A schema judges a value, and these files have none; the
 * test below makes sure that is so, or the file would be skipped for nothing.
 */
const NO_VALUE: Record<string, string> = {
    'invalid/yaml-unreadable.mandor.yaml': 'the YAML does not read and there is no value to judge',
};

const CASES = CasesFile.parse(
    JSON.parse(readFileSync(contractFile('conformance', 'cases.json'), 'utf8')),
);

const validates = new Ajv({ strict: true, allErrors: false }).compile(
    JSON.parse(readFileSync(contractFile('workspace.schema.json'), 'utf8')) as AnySchemaObject,
);

function textOf(file: string): string {
    return readFileSync(contractFile('conformance', file), 'utf8');
}

/** The value a YAML text holds, for a validator that judges values and knows no text. */
function yamlValueOf(file: string): unknown {
    return parse(textOf(file)) as unknown;
}

/** What Mandor says of a text: that it reads, or where the first thing it found wrong is. */
type Verdict = { valid: true } | { valid: false; problemAt: string };

/** The reader is asked as the app the file says it is of, as `mandor validate` asks it. */
function appOf(text: string): WorkspaceKind {
    return documentRootOf(text)?.['app'] === 'async' ? 'async' : 'sync';
}

function problemAtOf(error: unknown): string {
    if (error instanceof FormatVersionError) {
        return 'formatVersion';
    }

    if (error instanceof MandorParseError) {
        return error.located[0]?.path ?? '';
    }

    throw error;
}

function readerVerdict(text: string): Verdict {
    try {
        parseMandorDocument(text, appOf(text));

        return { valid: true };
    } catch (error) {
        return { valid: false, problemAt: problemAtOf(error) };
    }
}

describe('the cases of the corpus', () => {
    it('lists every file of valid/ and invalid/, and none that is not there', () => {
        const folders = ['valid', 'invalid'];
        const onDisk = folders.flatMap((folder) =>
            readdirSync(contractFile('conformance', folder)).map((name) => `${folder}/${name}`),
        );

        expect(CASES.map(({ file }) => file).toSorted()).toEqual(onDisk.toSorted());
    });

    it('has a case for every rule a schema cannot say', () => {
        const cannotSay = CASES.filter(({ schemaCannotSay }) => schemaCannotSay === true);

        expect(cannotSay.map(({ file }) => file).toSorted()).toEqual([
            'invalid/connection-id-repeated.mandor.yaml',
            'invalid/connection-url-of-other-transport.mandor.yaml',
            'invalid/connection-url-unreadable.mandor.yaml',
            'invalid/doc-name-not-a-file-name.mandor.yaml',
            'invalid/doc-name-repeated.mandor.yaml',
            'invalid/environment-id-repeated.mandor.yaml',
            'invalid/graphql-schema-id-repeated.mandor.yaml',
            'invalid/model-name-repeated.mandor.yaml',
            'invalid/response-name-repeated.mandor.yaml',
            'invalid/retry-ceiling-below-first-wait.mandor.yaml',
        ]);
    });

    it('keeps each case in the folder of its verdict, and says where each refusal starts', () => {
        for (const { file, valid, problemAt } of CASES) {
            expect(file.startsWith(valid ? 'valid/' : 'invalid/')).toBe(true);
            expect(problemAt === undefined).toBe(valid);
        }
    });

    it('covers each app with its smallest file and its complete one', () => {
        const valid = CASES.filter((each) => each.valid).map(({ file }) => file);

        expect(valid).toEqual(
            expect.arrayContaining([
                'valid/minimal-sync.mandor.yaml',
                'valid/minimal-async.mandor.yaml',
                'valid/complete-sync.mandor.yaml',
                'valid/complete-async.mandor.yaml',
            ]),
        );
    });
});

describe.each(CASES)('$file', (given) => {
    it('is read by Mandor as the corpus says, and a refusal starts where it says', () => {
        const expected: Verdict = given.valid
            ? { valid: true }
            : { valid: false, problemAt: given.problemAt ?? '' };

        expect(readerVerdict(textOf(given.file))).toEqual(expected);
    });
});

const JUDGED = CASES.filter(({ file }) => !(file in NO_VALUE));

describe.each(JUDGED.filter(({ schemaCannotSay }) => schemaCannotSay !== true))(
    '$file',
    (given) => {
        it('is judged the same by an independent validator over the published schema', () => {
            expect(validates(yamlValueOf(given.file))).toBe(given.valid);
        });
    },
);

/**
 * A rule about a value that a JSON Schema cannot say: the description of the schema names it,
 * the reader checks it, and an independent validator lets the file through.
 */
describe.each(JUDGED.filter(({ schemaCannotSay }) => schemaCannotSay === true))(
    '$file',
    (given) => {
        it('is refused by Mandor alone: the rule is one a schema cannot say', () => {
            expect(given.valid).toBe(false);
            expect(validates(yamlValueOf(given.file))).toBe(true);
        });
    },
);

describe('the files an independent validator is not given', () => {
    it.each(Object.entries(NO_VALUE))('leaves %s to Mandor alone, since %s', (file) => {
        expect(() => yamlValueOf(file)).toThrow();
    });
});
