import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { TextDirection, useEditorRailSide } from '../../../src/index.js';
import { OnSide } from './on-side.js';

function Probe() {
    const { barEdge, side, towardEditor } = useEditorRailSide();

    return <output>{`${side}>${towardEditor}>${barEdge}`}</output>;
}

describe('the side a rail stands on', () => {
    it('is the right when nobody says otherwise, and layers open to the left', () => {
        render(<Probe />);

        expect(screen.getByRole('status')).toHaveTextContent('right>left>end');
    });

    it('opens layers toward the editor, which is the opposite edge', () => {
        render(
            <OnSide side="left">
                <Probe />
            </OnSide>,
        );

        expect(screen.getByRole('status')).toHaveTextContent('left>right>start');
    });

    it('names the edge of the bar by the way the text runs, because left and right are physical', () => {
        render(
            <TextDirection dir="rtl">
                <OnSide side="right">
                    <Probe />
                </OnSide>
            </TextDirection>,
        );

        expect(screen.getByRole('status')).toHaveTextContent('right>left>start');
    });
});
