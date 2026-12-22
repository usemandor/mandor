import { createScriptVariables } from '@mandor/runner';
import { describe, expect, it } from 'vitest';

import type { OriginHandlerDeps } from '../../src/origin/origin-handler-deps.js';
import { silentReporting } from '../../src/testing/handler-harness.js';

describe('the deps of the origin handlers', () => {
    it('carries the folder of the app, the user directory and what reports unreadable files', () => {
        const deps: OriginHandlerDeps = {
            repoFolder: 'realtime',
            userDataDir: '/users/ana/mandor',
            scriptVariables: createScriptVariables(),
            ...silentReporting(),
        };

        expect(Object.keys(deps).sort()).toEqual([
            'logger',
            'notices',
            'repoFolder',
            'scriptVariables',
            'userDataDir',
        ]);
    });
});
