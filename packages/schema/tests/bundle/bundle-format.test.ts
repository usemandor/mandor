import { describe, expect, it } from 'vitest';

import {
    BUNDLE_FORMAT,
    PUBLISHED_CONTRACT_REVISIONS,
    WORKSPACE_CONTRACT_REVISION,
    WORKSPACE_SCHEMA_ID,
} from '../../src/bundle/bundle-format.js';

describe('BUNDLE_FORMAT', () => {
    it('is the version a bundle of this build writes', () => {
        expect(BUNDLE_FORMAT).toBe(1);
    });
});

describe('WORKSPACE_CONTRACT_REVISION', () => {
    it('is the revision of the published contract, a semantic version of its own', () => {
        expect(WORKSPACE_CONTRACT_REVISION).toBe('1.2.0');
    });

    /** A reader of the format before it changed cannot read the file after: the major says so. */
    it('moves its major with the format the file declares, and with nothing else', () => {
        expect(Number(WORKSPACE_CONTRACT_REVISION.split('.')[0])).toBe(BUNDLE_FORMAT);
    });
});

describe('PUBLISHED_CONTRACT_REVISIONS', () => {
    it('starts with 1.0.0, the first revision of the format that was published', () => {
        expect(PUBLISHED_CONTRACT_REVISIONS.at(0)).toBe('1.0.0');
    });

    it('writes each revision as MAJOR.MINOR.PATCH, oldest first and none twice', () => {
        const byNumber = new Intl.Collator('en', { numeric: true }).compare;

        for (const revision of PUBLISHED_CONTRACT_REVISIONS) {
            expect(revision).toMatch(/^\d+\.\d+\.\d+$/u);
        }

        expect(PUBLISHED_CONTRACT_REVISIONS.toSorted(byNumber)).toEqual(
            PUBLISHED_CONTRACT_REVISIONS,
        );
        expect(new Set(PUBLISHED_CONTRACT_REVISIONS).size).toBe(
            PUBLISHED_CONTRACT_REVISIONS.length,
        );
    });
});

describe('WORKSPACE_SCHEMA_ID', () => {
    it('is the address of the schema of this revision on the site of Mandor', () => {
        expect(WORKSPACE_SCHEMA_ID).toBe(
            'https://usemandor.com/schemas/workspace/1.2.0/workspace.schema.json',
        );
    });
});
