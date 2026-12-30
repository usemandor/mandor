import { createPlainI18n } from '@mandor/i18n';
import { describe, expect, it, vi } from 'vitest';

import { createAppMenuHolder } from '../../src/menu/app-menu-holder.js';
import type { UpdateMenu } from '../../src/menu/update-menu.js';

function deps() {
    const installed: string[][] = [];
    const holder = createAppMenuHolder({
        build: (language, updates) => [
            { label: `menu-${language}-${updates?.state.phase ?? 'none'}` },
        ],
        install: (template) => {
            installed.push(template.map((each) => each.label ?? ''));

            return { popup: vi.fn() };
        },
        kind: 'async',
    });

    return { holder, installed };
}

describe('the holder of the installed menu', () => {
    /** A menu set before `ready` is one Electron does not build; no language is loaded yet. */
    it('installs an empty menu before anyone asks, saying nothing in any language', () => {
        const { holder, installed } = deps();

        expect(installed).toEqual([[]]);
        expect(holder.current()).toBeDefined();
        expect(holder.language()).toBe('en');
    });

    it('loads the language spoken, reinstalls the menu in it and remembers it', async () => {
        const { holder, installed } = deps();
        const before = holder.current();

        await holder.speak('es');

        expect(installed.at(-1)).toEqual(['menu-es-none']);
        expect(holder.language()).toBe('es');
        expect(holder.current()).not.toBe(before);
    });

    it('lets go of the language it spoke before', async () => {
        const { holder } = deps();

        await holder.speak('en');
        await holder.speak('es');

        expect(() => createPlainI18n('en')).toThrow('not loaded');
        expect(createPlainI18n('es').t('menu:copy')).toBe('Copiar');
    });

    it('keeps the last choice when an earlier one finishes loading after it', async () => {
        const { holder, installed } = deps();

        await Promise.all([holder.speak('en'), holder.speak('es')]);

        expect(installed.map((each) => each[0])).toEqual([undefined, 'menu-es-none']);
        expect(holder.language()).toBe('es');
    });

    describe('with the updates', () => {
        function updateMenu(phase: UpdateMenu['state']['phase'], progress?: number): UpdateMenu {
            return {
                state: { phase, support: 'full', current: '0.1.0', progress },
                run: vi.fn(),
            };
        }

        it('rebuilds when an entry of the menu would change, and only then', async () => {
            const { holder, installed } = deps();

            await holder.speak('en');
            holder.updates(updateMenu('idle'));
            holder.updates(updateMenu('idle'));
            holder.updates(updateMenu('downloading', 10));
            holder.updates(updateMenu('downloading', 90));
            holder.updates(updateMenu('ready'));

            expect(installed.slice(1).map((each) => each[0])).toEqual([
                'menu-en-none',
                'menu-en-idle',
                'menu-en-downloading',
                'menu-en-ready',
            ]);
        });

        it('keeps what they said before a language was spoken', async () => {
            const { holder, installed } = deps();

            holder.updates(updateMenu('ready'));

            expect(installed).toHaveLength(1);

            await holder.speak('es');

            expect(installed.at(-1)).toEqual(['menu-es-ready']);
        });
    });
});
