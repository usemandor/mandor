import { Root } from 'protobufjs';
import { describe, expect, it } from 'vitest';

import { addBuiltIns, isBuiltIn } from '../../src/contract/add-built-in.js';
import { GOOGLE_API } from '../../src/contract/google/google-api.js';
import { GOOGLE_RPC } from '../../src/contract/google/google-rpc.js';
import { GOOGLE_TYPE } from '../../src/contract/google/google-type.js';

describe('the built-in google files', () => {
    it('knows the Google ones, and only those', () => {
        expect(isBuiltIn('google/protobuf/any.proto')).toBe(true);
        expect(isBuiltIn('google/api/annotations.proto')).toBe(true);
        expect(isBuiltIn('google/api/client.proto')).toBe(false);
        expect(isBuiltIn('get')).toBe(false);
    });

    it('brings what a built-in file imports, once', () => {
        const root = new Root();

        addBuiltIns(root, ['google/protobuf/api.proto', 'google/protobuf/any.proto']);
        root.resolveAll();

        expect(root.lookupType('google.protobuf.Type').name).toBe('Type');
        expect(root.lookupType('google.protobuf.Any').name).toBe('Any');
    });
});

describe('every built-in file', () => {
    const files = [
        ...Object.keys(GOOGLE_RPC),
        ...Object.keys(GOOGLE_TYPE),
        ...Object.keys(GOOGLE_API),
    ];

    it('is a contract on its own', () => {
        for (const name of files) {
            const root = new Root();

            addBuiltIns(root, [name]);

            expect(() => root.resolveAll()).not.toThrow();
        }
    });

    it('resolves together with the rest', () => {
        const root = new Root();

        addBuiltIns(root, files);
        root.resolveAll();

        expect(root.lookupType('google.rpc.Status').fieldsArray).toHaveLength(3);
        expect(root.lookupType('google.type.Money').fieldsArray).toHaveLength(3);
        expect(root.lookupType('google.api.HttpRule').name).toBe('HttpRule');
    });
});
