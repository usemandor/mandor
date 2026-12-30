import { describe, expect, it } from 'vitest';

import {
    assertResponseName,
    isResponseName,
    responseFileName,
    responseNameOfFile,
} from '../../src/named-response/response-name.js';
import { responseFileNameSchema } from '../../src/named-response/response-name-schema.js';

describe('the name of a shared response', () => {
    it('follows the rules of the name of a model and names its file', () => {
        expect(responseFileName('NotFound')).toBe('NotFound.response.yaml');
        expect(responseNameOfFile('NotFound.response.yaml')).toBe('NotFound');
        expect(isResponseName('NotFound')).toBe(true);
        assertResponseName('NotFound');
    });

    it('is read back from the file a path of the tree names', () => {
        expect(responseFileNameSchema.safeParse('NotFound.response.yaml').success).toBe(true);
        expect(responseFileNameSchema.safeParse('NotFound.model.yaml').success).toBe(false);
    });

    it('is not one with a space, or one no file can have', () => {
        expect(isResponseName('Not found')).toBe(false);
        expect(isResponseName('a'.repeat(300))).toBe(false);
        expect(() => {
            assertResponseName('Not found');
        }).toThrow('Not found');
    });

    it('reads no name out of another file', () => {
        expect(responseNameOfFile('NotFound.model.yaml')).toBeUndefined();
        expect(responseNameOfFile('Not found.response.yaml')).toBeUndefined();
    });
});
