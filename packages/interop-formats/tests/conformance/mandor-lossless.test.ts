import type { InteropFormat, WorkspaceData } from '@mandor/interop-core';
import type { Variable, WorkspaceKind } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { mandorFormatFor } from '../../src/index.js';
import { SECRET } from './all-formats.js';
import { FULL_ASYNC_WORKSPACE } from './full-async-workspace.js';
import { FULL_SYNC_WORKSPACE } from './full-sync-workspace.js';
import { leafDifferences } from './support/leaf-differences.js';
import { readBack } from './support/read-back.js';

const SAMPLES: readonly { app: WorkspaceKind; data: WorkspaceData }[] = [
    { app: 'sync', data: FULL_SYNC_WORKSPACE },
    { app: 'async', data: FULL_ASYNC_WORKSPACE },
];

/** Every variable the workspace holds, where it holds it. */
function variablesOf(data: WorkspaceData): { path: string; variable: Variable }[] {
    return [
        ...data.environments.flatMap((environment, e) =>
            environment.variables.map((variable, v) => ({
                path: `environments[${String(e)}].variables[${String(v)}].value`,
                variable,
            })),
        ),
        ...data.globals.map((variable, v) => ({
            path: `globals[${String(v)}].value`,
            variable,
        })),
    ];
}

/** The same format, writing documents without their notes: what a lossy writer would do. */
function withoutNotes(format: InteropFormat): InteropFormat {
    return {
        ...format,
        load: async () => {
            const codec = await format.load();

            return {
                ...codec,
                documentsOf: (data) =>
                    codec.documentsOf(data).map(({ document, ...file }) => ({
                        ...file,
                        document: { ...document, docs: [] },
                    })),
            };
        },
    };
}

/** The leaves that hold the value of a secret somebody filled in. */
function secretValuePaths(data: WorkspaceData): string[] {
    return variablesOf(data)
        .filter(({ variable }) => variable.secret && variable.value !== '')
        .map(({ path }) => path);
}

describe.each(SAMPLES)('the own format of $app', ({ app, data }) => {
    const format = mandorFormatFor(app);

    it('holds a secret with a value in its sample, or the rest of this proves nothing', () => {
        expect(variablesOf(data).some(({ variable }) => variable.value === SECRET)).toBe(true);
    });

    it('gives back the workspace it was given, leaf by leaf, but for the value of a secret', async () => {
        const back = await readBack(format, app, data);

        expect(leafDifferences(data, back)).toEqual(secretValuePaths(data));
    });

    it('gives a secret back with its name and its mark, and no value', async () => {
        const back = await readBack(format, app, data);
        const secrets = variablesOf(back).filter(({ variable }) => variable.secret);

        expect(secrets.length).toBe(
            variablesOf(data).filter(({ variable }) => variable.secret).length,
        );
        expect(secrets.map(({ variable }) => variable.value)).toEqual(secrets.map(() => ''));
    });

    it('reads what the document says and not what it was given: a note left out is named', async () => {
        const back = await readBack(withoutNotes(format), app, data);
        const lost = leafDifferences(data, back).filter((path) => path.startsWith('docs'));

        expect(lost).toEqual([
            'docs',
            ...data.docs.flatMap((_, d) =>
                ['body', 'name', 'text', 'title'].map((key) => `docs[${String(d)}].${key}`),
            ),
        ]);
    });
});
