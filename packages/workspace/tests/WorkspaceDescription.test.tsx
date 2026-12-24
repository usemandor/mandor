import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { WorkspaceDescription } from '../src/components/panel/WorkspaceDescription.js';
import { WorkspaceSentence } from '../src/index.js';

describe('the sentence of the workspaces page', () => {
    it('is the one the app declared, while it is declared', () => {
        const view = render(
            <>
                <WorkspaceSentence>Each workspace is a project.</WorkspaceSentence>
                <WorkspaceDescription />
            </>,
        );

        expect(screen.getByText('Each workspace is a project.')).toBeVisible();

        view.rerender(<WorkspaceDescription />);

        expect(screen.queryByText('Each workspace is a project.')).toBeNull();
    });
});
