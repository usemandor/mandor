import { MessagesProvider } from '@mandor/i18n';
import { TooltipProvider } from '@mandor/ui';
import { byPart } from '@mandor/ui/testing';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { WorkspaceHeader } from '../src/components/panel/WorkspaceHeader.js';

describe('the head of the workspaces page', () => {
    it('names the page, wears its mark and makes a workspace', () => {
        const onNew = vi.fn();

        render(
            <MessagesProvider preferences={{ language: 'en' }}>
                <TooltipProvider>
                    <WorkspaceHeader canCreate onNew={onNew} />
                </TooltipProvider>
            </MessagesProvider>,
        );
        fireEvent.click(screen.getByRole('button', { name: 'New workspace' }));

        expect(screen.getByRole('heading', { level: 1, name: 'Workspaces' })).toBeVisible();
        expect(byPart('page-icon')).not.toBeEmptyDOMElement();
        expect(onNew).toHaveBeenCalledTimes(1);
    });
});
