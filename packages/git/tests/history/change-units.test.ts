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
