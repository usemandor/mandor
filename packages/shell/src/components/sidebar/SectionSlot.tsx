import { useTranslator } from '@mandor/i18n';
import { Collapsible, CollapsibleBody, CollapsibleHeader } from '@mandor/ui';
import { useState } from 'react';

import type { Declared } from '../../declare/declarations.js';
import { useSectionHeight } from '../../hooks/useSectionHeight.js';
import type { SidebarSectionLogic } from '../../sidebar/sidebar-section-registry.js';
import { FaultBoundary } from '../fault/FaultBoundary.js';
import { landSection, landingSideOf, type LandingSide } from './section-drop.js';
import { SECTION_DRAG_TYPE, SectionGrip } from './SectionGrip.js';
import { SectionLine } from './SectionLine.js';
import { SidebarSectionIdContext } from './sidebar-section-context.js';

type SectionPlace = {
    at: number;
    count: number;
    /** Whether it takes what the others leave. */
    fills: boolean;
    open: boolean;
    /** Whether an open section stands on each side of the line over it. */
    lined: boolean;
};

type SectionSlotProps = {
    onOpenChange: (open: boolean) => void;
    place: SectionPlace;
    section: Declared<SidebarSectionLogic, 'actions' | 'body'>;
};

/** One section of the lateral: the line over it, its title and what it holds. */
export function SectionSlot({ onOpenChange, place, section }: SectionSlotProps) {
    const translate = useTranslator();
    const height = useSectionHeight(section.id, place);
    const [drop, setDrop] = useState<LandingSide | undefined>(undefined);
    const title = translate(section.title);

    return (
        <div
            className="relative flex flex-col"
            data-asks={String(section.fills === true)}
            data-drop={drop}
            data-fills={String(place.fills)}
            data-height={height}
            data-open={String(place.open)}
            data-part="sidebar-slot"
            data-section={section.id}
            onDragLeave={(event) => {
                const into = event.relatedTarget;

                if (!(into instanceof Node && event.currentTarget.contains(into))) {
                    setDrop(undefined);
                }
            }}
            onDragOver={(event) => {
                if (event.dataTransfer.types.includes(SECTION_DRAG_TYPE)) {
                    event.preventDefault();
                    setDrop(landingSideOf(event));
                }
            }}
            onDrop={(event) => {
                setDrop(undefined);
                landSection(
                    event.dataTransfer.getData(SECTION_DRAG_TYPE),
                    section.id,
                    landingSideOf(event),
                );
            }}
        >
            <LineOver at={place.at} lined={place.lined} />
            <SidebarSectionIdContext value={section.id}>
                <Collapsible onOpenChange={onOpenChange} open={place.open}>
                    <SectionGrip id={section.id} place={place} title={title}>
                        <CollapsibleHeader title={title}>{section.actions}</CollapsibleHeader>
                    </SectionGrip>
                    <CollapsibleBody>
                        <FaultBoundary scope="section">{section.body}</FaultBoundary>
                    </CollapsibleBody>
                </Collapsible>
            </SidebarSectionIdContext>
        </div>
    );
}

function LineOver({ at, lined }: { at: number; lined: boolean }) {
    if (!lined) {
        return null;
    }

    return <SectionLine line={at - 1} />;
}
