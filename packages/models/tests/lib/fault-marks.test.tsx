import { useMessages } from '@mandor/i18n';
import type { DiagnosticsOf } from '@mandor/ui';
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { faultMarks } from '../../src/lib/fault-marks.js';
import { AppProviders } from '../support/app-providers.js';

afterEach(cleanup);

function marksOf(text: string, added?: DiagnosticsOf) {
    const { result } = renderHook(() => useMessages('editor'), { wrapper: AppProviders });

    return faultMarks(result.current, added)(text);
}

describe('the marks of what keeps a schema from being read', () => {
    it('stand on the text at fault and name it', () => {
        const text = '{"$ref": "#/$defs/Gone"}';
        const [mark, ...others] = marksOf(text);

        expect(others).toEqual([]);
        expect(mark?.severity).toBe('error');
        expect(mark?.message).toContain('#/$defs/Gone');
        expect(text.slice(mark?.from, mark?.to)).toContain('#/$defs/Gone');
    });

    it('come after what was already checked, and none for a schema that reads', () => {
        const own = { from: 0, message: 'own', severity: 'warning' as const, to: 1 };

        expect(marksOf('{"type": "string"}', () => [own])).toEqual([own]);
        expect(marksOf('{"type": "string"}')).toEqual([]);
    });
});
