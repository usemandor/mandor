import { ChevronRightIcon } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';

import { useGraphqlEditor } from '../../hooks/useGraphqlEditor.js';
import type { DocsPage } from '../../lib/live-pages-of.js';
import { DocsLink } from './DocsLink.js';

type DocsTrailBarProps = { pages: readonly DocsPage[] };

/**
 * The way the reader came, `Root › Query › hero`, over every page but the root: each step goes
 * back to it, and the last one is the page on screen. It stays on one line; a long way shortens
 * the names of its steps instead of breaking.
 */
export function DocsTrailBar({ pages }: DocsTrailBarProps) {
    const labels = useMessages('graphql');

    if (pages.length === 0) {
        return null;
    }

    const steps = [labels('docsRoot'), ...pages.map((page) => page.field ?? page.type)].map(
        (name, depth) => ({ depth, name }),
    );

    return (
        <ol
            aria-label={labels('docsTrail')}
            className="m-0 flex min-w-0 flex-1 list-none items-center gap-gap-tight overflow-hidden text-sm whitespace-nowrap"
            data-part="docs-trail"
        >
            {steps.map((step) => (
                <li className="flex min-w-0 items-center gap-gap-tight" key={step.depth}>
                    <DocsTrailSeparator visible={step.depth > 0} />
                    <DocsTrailStep current={step.depth === pages.length} {...step} />
                </li>
            ))}
        </ol>
    );
}

type DocsTrailStepProps = { current: boolean; depth: number; name: string };

function DocsTrailStep({ current, depth, name }: DocsTrailStepProps) {
    const { docs } = useGraphqlEditor();

    if (current) {
        return (
            <span aria-current="page" className="min-w-0 truncate font-semibold text-text-primary">
                {name}
            </span>
        );
    }

    return (
        <DocsLink
            onOpen={() => {
                docs.jump(depth);
            }}
            tone="trail"
        >
            {name}
        </DocsLink>
    );
}

function DocsTrailSeparator({ visible }: { visible: boolean }) {
    if (!visible) {
        return null;
    }

    return (
        <span
            className="flex shrink-0 items-center text-text-disabled"
            data-part="docs-trail-separator"
        >
            <ChevronRightIcon size="sm" />
        </span>
    );
}
