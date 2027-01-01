import { describe, expect, it } from 'vitest';

import { changeSubject } from '../../src/history/change-subject.js';
import { changeUnits } from '../../src/history/change-units.js';
import type { ChangedFile } from '../../src/history/history-entry.js';
import { parseHistory } from '../../src/history/parse-history.js';
import { subjectKindOf } from '../../src/history/subject-kind.js';
import { undoneBy, undoTrailer } from '../../src/history/undo-trailer.js';

const WS = 'workspaces/w';

function file(path: string, status: ChangedFile['status'], blob = path): ChangedFile {
    return {
        path,
        status,
        before: status === 'added' ? null : blob,
        after: status === 'deleted' ? null : blob,
    };
}

describe('the things a change touched', () => {
    it('tells each file by what it speaks for', () => {
        expect(subjectKindOf(`${WS}/workspace.yaml`)).toBe('workspace');
        expect(subjectKindOf(`${WS}/collections/c/collection.yaml`)).toBe('collection');
        expect(subjectKindOf(`${WS}/collections/c/f/folder.yaml`)).toBe('folder');
        expect(subjectKindOf(`${WS}/collections/c/r.yaml`)).toBe('request');
        expect(subjectKindOf(`${WS}/collections/collections.yaml`)).toBe('order');
        expect(subjectKindOf(`${WS}/docs/d.md`)).toBe('doc');
        expect(subjectKindOf(`${WS}/docs/f/folder.yaml`)).toBe('docFolder');
        expect(subjectKindOf(`${WS}/docs/docs.yaml`)).toBe('order');
        expect(subjectKindOf(`${WS}/connections/c.yaml`)).toBe('connection');
        expect(subjectKindOf(`${WS}/graphql-schemas/s.yaml`)).toBe('schema');
        expect(subjectKindOf(`${WS}/grpc-definitions/s.yaml`)).toBe('definition');
        expect(subjectKindOf('globals.yaml')).toBe('globals');
        expect(subjectKindOf('mandor.yaml')).toBe('order');
        expect(subjectKindOf('workspaces/w/other.txt')).toBe('file');
    });

    it('drops the lists of order that only follow what came or went', () => {
        const units = changeUnits([
            file(`${WS}/collections/c/r.yaml`, 'deleted'),
            file(`${WS}/collections/c/collection.yaml`, 'modified'),
            file(`${WS}/collections/collections.yaml`, 'modified'),
        ]);

        expect(units.map((unit) => [unit.kind, unit.mark])).toEqual([['request', 'deleted']]);
    });

    it('shows the lists when the change did nothing else', () => {
        const units = changeUnits([file(`${WS}/collections/collections.yaml`, 'modified')]);

        expect(units.map((unit) => unit.kind)).toEqual(['order']);
    });

    it('counts a schema and its SDL once', () => {
        const units = changeUnits([
            file(`${WS}/graphql-schemas/s.yaml`, 'added'),
            file(`${WS}/graphql-schemas/s.graphql`, 'added'),
        ]);

        expect(units).toHaveLength(1);
    });

    it('lets what holds others speak for them', () => {
        const units = changeUnits([
            file(`${WS}/workspace.yaml`, 'deleted'),
            file(`${WS}/collections/c/collection.yaml`, 'deleted'),
            file(`${WS}/collections/c/r.yaml`, 'deleted'),
        ]);

        expect(changeSubject(units)).toMatchObject({
            verb: 'delete',
            what: 'workspace',
            count: 1,
        });
    });

    it('counts what a new folder holds once there is more than the folder', () => {
        const level = (name: string) => `${WS}/collections/c/${name}/folder.yaml`;
        const units = changeUnits([
            file(level('a'), 'added'),
            file(level('b'), 'added'),
            file(`${WS}/collections/c/a/one.yaml`, 'added'),
            file(`${WS}/collections/c/a/two.yaml`, 'added'),
            file(`${WS}/collections/c/b/three.yaml`, 'added'),
        ]);

        expect(changeSubject(units)).toEqual({
            verb: 'create',
            what: 'folder',
            unit: null,
            count: 2,
            also: { what: 'request', count: 3 },
            more: 0,
        });
    });

    it('names the two kinds that weigh most and counts the rest, whatever was done to each', () => {
        const units = changeUnits([
            file(`${WS}/environments/e.yaml`, 'modified'),
            file(`${WS}/collections/c/r.yaml`, 'added'),
            file(`${WS}/docs/d.md`, 'deleted'),
            file(`${WS}/connections/n.yaml`, 'added'),
        ]);

        expect(changeSubject(units)).toMatchObject({
            verb: 'mixed',
            what: 'request',
            count: 1,
            also: { what: 'connection', count: 1 },
            more: 2,
        });
    });

    it('tells a model renamed alone, whatever called it and was rewritten', () => {
        const units = changeUnits([
            file(`${WS}/models/Old.model.yaml`, 'deleted', 'same'),
            file(`${WS}/models/New.model.yaml`, 'added', 'same'),
            file(`${WS}/collections/c/r.yaml`, 'modified'),
        ]);

        expect(changeSubject(units)).toMatchObject({ what: 'model', count: 1, also: null });
    });
});

describe('what marks a change that took another back', () => {
    it('reads the trailer it writes', () => {
        expect(undoneBy(`restore a change\n\n${undoTrailer('restore', 'ab12')}`)).toEqual({
            kind: 'restore',
            id: 'ab12',
        });
        expect(undoneBy('update files')).toBeNull();
    });
});

describe('reading the log of git', () => {
    it('answers nothing for no output', () => {
        expect(parseHistory('')).toEqual([]);
    });
});

describe('models renamed in one change', () => {
    const model = (name: string) => `${WS}/models/${name}.model.yaml`;

    it('pairs each arrival with one that left with its text, one for one', () => {
        const units = changeUnits([
            file(model('Old'), 'deleted', 'same'),
            file(model('New'), 'added', 'same'),
            file(model('Copy'), 'added', 'same'),
        ]);

        expect(units.map(({ mark, file: { path }, from }) => [mark, path, from?.path])).toEqual([
            ['modified', model('New'), model('Old')],
            ['added', model('Copy'), undefined],
        ]);
    });

    it('pairs two that say the same with the two that left, in the order they come', () => {
        const units = changeUnits([
            file(model('A'), 'deleted', 'same'),
            file(model('B'), 'deleted', 'same'),
            file(model('C'), 'added', 'same'),
            file(model('D'), 'added', 'same'),
        ]);

        expect(units.map(({ file: { path }, from }) => [path, from?.path])).toEqual([
            [model('C'), model('A')],
            [model('D'), model('B')],
        ]);
    });
});
