import { vi } from 'vitest';

import type { FileChoices } from '../../src/lib/file-choices.js';

/** Choices that answer nothing, but what a test says. */
export function fileChoices(said: Partial<FileChoices> = {}): FileChoices {
    return {
        absent: new Set(),
        chosen: new Map(),
        forget: vi.fn(),
        pick: vi.fn(() => Promise.resolve([])),
        ...said,
    };
}
