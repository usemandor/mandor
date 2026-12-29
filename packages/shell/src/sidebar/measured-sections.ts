import type { SectionBox } from './resized-sections.js';

function measure(slot: HTMLElement): SectionBox {
    const style = getComputedStyle(slot);
    const header = slot.querySelector('[data-part="collapsible-header"]');
    const row = Number.parseFloat(style.getPropertyValue('--mandor-height-row')) || 0;
    const gap = Number.parseFloat(style.getPropertyValue('--mandor-gap-control')) || 0;

    return {
        fills: slot.dataset['asks'] === 'true',
        height: slot.getBoundingClientRect().height,
        id: slot.dataset['section'] ?? '',
        min: (header?.getBoundingClientRect().height ?? 0) + 2 * row + gap,
        open: slot.dataset['open'] === 'true',
    };
}

/** The sections of the lateral that holds `inside`, as they stand on screen, top down. */
export function measuredSections(inside: HTMLElement): SectionBox[] {
    const list = inside.closest('[data-part="sidebar-sections"]');
    const slots = list?.querySelectorAll<HTMLElement>(':scope > [data-part="sidebar-slot"]');

    return [...(slots ?? [])].map(measure);
}
