import { describe, expect, it } from 'vitest';

import { ContractError } from '../../src/contract/contract-error.js';

describe('a contract error', () => {
    it('writes only the place it knows', () => {
        expect(new ContractError('broken', {}).message).toBe('broken');
        expect(new ContractError('broken', { file: 'a.proto' }).message).toBe('a.proto: broken');
    });
});
