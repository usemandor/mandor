import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { SchemaNote } from '../../../src/renderer/response/SchemaNote.js';

afterEach(cleanup);

describe('what a schema tab says over the text (SchemaNote)', () => {
    it('writes the reason it is given', () => {
        render(<SchemaNote>Nothing was checked</SchemaNote>);

        expect(screen.getByText('Nothing was checked')).toBeVisible();
    });

    it('writes nothing without one', () => {
        const { container } = render(<SchemaNote>{undefined}</SchemaNote>);

        expect(container).toBeEmptyDOMElement();
    });
});
