import { expectTypeOf } from 'vitest';

import type { UndoBlock, UndoResult } from '../../src/undo/undo-result.js';

type Answered<Status extends UndoResult['status']> = Extract<UndoResult, { status: Status }>;

// Only what was done carries paths, and only what was blocked says why.
expectTypeOf<Answered<'done'>>().toHaveProperty('paths').toEqualTypeOf<string[]>();
expectTypeOf<Answered<'blocked'>>().toHaveProperty('blocks').toEqualTypeOf<UndoBlock[]>();
expectTypeOf<Answered<'nothing'>>().not.toHaveProperty('paths');
