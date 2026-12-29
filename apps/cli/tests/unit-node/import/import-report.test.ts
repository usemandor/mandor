import {
    degradation,
    type ImportPlan,
    type ImportPlanEntry,
    type ImportResource,
} from '@mandor/interop-core';
import { createWorkspace } from '@mandor/schema';
import { holdSecrets, type HeldSecrets } from '@mandor/store-fs';
import { describe, expect, it } from 'vitest';

import { importReport, type ReportSource } from '../../../src/import/import-report.js';

const origin = { kind: 'openapi', sourceId: 'shop' } as const;

function entry(
    class_: ImportPlanEntry['class'],
    name: string,
    fields: Partial<ImportPlanEntry> = {},
): ImportPlanEntry {
    return {
        class: class_,
        place: 'item',
        route: `shop/${name}`,
        name,
        selected: true,
        resource: {
            place: 'item',
            itemKind: 'request',
            route: `shop/${name}`,
            name,
            fields: {},
            origin,
            degradations: [],
        },
        ...fields,
    };
}

const CREATED = entry('add', 'create', {
    resource: {
        place: 'item',
        itemKind: 'request',
        route: 'shop/create',
        name: 'create',
        fields: {},
        origin,
        degradations: [degradation('bodyModeUnsupported', { mode: 'graphql' })],
    },
});
const EDITED = entry('update', 'edited', { selected: false });
const GONE = entry('removal', 'gone', { selected: false, resource: null });
const SOCKET = entry('add', 'socket', {
    selected: false,
    leftOut: degradation('leftOutConnections'),
});
const BROKEN = entry('update', 'broken');

/** The resource of an entry as the document brought it, with a secret variable of its own. */
function withSecret(name: string, variable: string, value: string): ImportResource {
    return {
        place: 'item',
        itemKind: 'request',
        route: `shop/${name}`,
        name,
        fields: { variables: [{ name: variable, value, enabled: true, secret: true }] },
        origin,
        degradations: [],
    };
}

const PLAN: ImportPlan = { identity: origin, entries: [CREATED, EDITED, GONE, SOCKET, BROKEN] };

function source(fields: Partial<ReportSource> = {}): ReportSource {
    return {
        found: {
            repo: { origin: 'Local', id: 'local', root: 'repo', commits: true },
            workspace: createWorkspace({ id: 'payments', name: 'Payments', kind: 'sync' }),
        },
        document: 'Shop',
        format: 'OpenAPI',
        plan: PLAN,
        applied: [
            { place: 'item', route: 'shop/create', ok: true },
            { place: 'item', route: 'shop/broken', ok: false, reason: 'disk full' },
        ],
        held: new Map(),
        converted: false,
        commit: { committed: true },
        marks: new Map(),
        ...fields,
    };
}

describe('the account of an import', () => {
    it('names a request with its method, the one it brings or the one it had', () => {
        const fields = { kind: 'request', name: 'Create', method: 'POST' };
        const brought = entry('add', 'Create', {
            resource: { ...withSecret('Create', 'token', ''), fields },
        });
        const plan: ImportPlan = { ...PLAN, entries: [brought, GONE] };
        const marks = new Map([['shop/gone', 'DELETE']]);
        const report = importReport(source({ plan, marks, applied: null }));

        expect(report.entries.map(({ name }) => name)).toEqual(['POST Create', 'DELETE gone']);
    });

    it('tells of each entry what became of it, and why one stayed out', () => {
        const report = importReport(source());

        expect(
            report.entries.map(({ name, outcome, keptOut, error }) => ({
                name,
                outcome,
                keptOut,
                error,
            })),
        ).toEqual([
            { name: 'create', outcome: 'written', keptOut: undefined, error: undefined },
            { name: 'edited', outcome: 'kept-out', keptOut: 'edited', error: undefined },
            { name: 'gone', outcome: 'kept-out', keptOut: 'not-pruned', error: undefined },
            {
                name: 'socket',
                outcome: 'kept-out',
                keptOut: 'leftOutConnections',
                error: undefined,
            },
            { name: 'broken', outcome: 'failed', keptOut: undefined, error: 'disk full' },
        ]);
        expect(report.entries[0]?.degradations).toEqual([
            { code: 'bodyModeUnsupported', values: { mode: 'graphql' } },
        ]);
    });

    it('says an edited removal was kept for its edits, and an intact one for want of --prune', () => {
        const report = importReport(
            source({
                plan: {
                    identity: origin,
                    entries: [
                        entry('removal', 'mine', { selected: false, resource: null, edited: true }),
                        entry('removal', 'intact', {
                            selected: false,
                            resource: null,
                            edited: false,
                        }),
                    ],
                },
                applied: [],
            }),
        );

        expect(report.entries.map(({ name, keptOut }) => ({ name, keptOut }))).toEqual([
            { name: 'mine', keptOut: 'edited' },
            { name: 'intact', keptOut: 'not-pruned' },
        ]);
    });

    it('lets the reason of the app outrank an edited removal', () => {
        const report = importReport(
            source({
                plan: {
                    identity: origin,
                    entries: [
                        entry('removal', 'mine', {
                            selected: false,
                            resource: null,
                            edited: true,
                            leftOut: degradation('leftOutConnections'),
                        }),
                    ],
                },
                applied: [],
            }),
        );

        expect(report.entries[0]?.keptOut).toBe('leftOutConnections');
    });

    it('names the workspace by its app and origin, and says it was committed', () => {
        expect(importReport(source())).toMatchObject({
            document: 'Shop',
            format: 'OpenAPI',
            workspace: { id: 'payments', name: 'Payments', app: 'request', origin: 'Local' },
            dryRun: false,
            committed: true,
        });
        expect(importReport(source())).not.toHaveProperty('commitError');
    });

    it('tells why the change was not committed when git refused', () => {
        const report = importReport(source({ commit: { committed: false, error: 'busy' } }));

        expect(report).toMatchObject({ committed: false, commitError: 'busy' });
    });

    it('says what would be written on a dry run', () => {
        const report = importReport(source({ applied: null, commit: { committed: false } }));

        expect(report.dryRun).toBe(true);
        expect(report.entries.map((each) => each.outcome)).toEqual([
            'would-write',
            'kept-out',
            'kept-out',
            'kept-out',
            'would-write',
        ]);
    });

    it('tells an update the plan marked as changing nothing as unchanged, written or not', () => {
        const same = entry('update', 'same', { unchanged: true });
        const plan: ImportPlan = { identity: origin, entries: [same, CREATED] };
        const applied = [
            { place: 'item', route: 'shop/same', ok: false, reason: 'unchanged' },
            { place: 'item', route: 'shop/create', ok: true },
        ] as const;

        for (const dry of [null, applied]) {
            const report = importReport(source({ plan, applied: dry }));

            expect(report.entries.map(({ name, outcome }) => ({ name, outcome }))).toEqual([
                { name: 'same', outcome: 'unchanged' },
                { name: 'create', outcome: dry === null ? 'would-write' : 'written' },
            ]);
            expect(report.entries[0]).not.toHaveProperty('error');
            expect(report.entries[0]).not.toHaveProperty('keptOut');
        }
    });

    it('keeps an unchanged entry the person left out of the app as kept out', () => {
        const report = importReport(
            source({
                plan: {
                    identity: origin,
                    entries: [entry('update', 'same', { unchanged: true, selected: false })],
                },
                applied: [],
            }),
        );

        expect(report.entries[0]).toMatchObject({ outcome: 'kept-out', keptOut: 'edited' });
    });

    /** A value held from an entry that stays out is no loss: only what goes in counts. */
    it('names the secrets of what goes in whose values stay out, once each', () => {
        const held: HeldSecrets = new Map();

        holdSecrets(
            [
                withSecret('create', 'token', 's3cr3t'),
                withSecret('broken', 'token', 'other'),
                withSecret('edited', 'apiKey', 'kept-out'),
            ],
            held,
        );

        const report = importReport(source({ held }));

        expect(report.secretsWithoutValue).toEqual(['token']);
        expect(JSON.stringify(report)).not.toContain('s3cr3t');
    });
});
