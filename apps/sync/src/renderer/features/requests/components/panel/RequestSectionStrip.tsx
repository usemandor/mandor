import { useMessages } from '@mandor/i18n';
import type { SendableItem, SendableKind } from '@mandor/schema';
import { TabsList, TabsStrip, TabsTab } from '@mandor/ui';

import { CookiesButton } from '../../../cookies/index.js';
import type { RequestSection } from '../../lib/request-section.js';
import { marksOf, type SectionVerdict } from '../../lib/section-marks.js';

type RequestSectionStripProps = {
    request: SendableItem;
    /** The sections the request has something to say in, in the order of the strip. */
    sections: readonly RequestSection[];
    /** What a check found of each section it judged: their mark says so. */
    verdicts: Partial<Record<RequestSection, SectionVerdict | undefined>>;
};

/** What a kind calls a section it shares: the headers of a gRPC call are its metadata. */
const SECTION_WORDS: Readonly<
    Record<SendableKind, Partial<Record<RequestSection, 'metadata' | undefined>>>
> = {
    graphql: {},
    grpc: { headers: 'metadata' },
    request: {},
};

/** The kinds that go out with the cookies of the jar: a call of gRPC has none. */
const SENDS_COOKIES: Readonly<Record<SendableKind, boolean>> = {
    graphql: true,
    grpc: false,
    request: true,
};

/**
 * The strip of the sections of a request, each tab with the mark of what it holds, and the jar
 * of cookies at its end where the request takes them: the same for every kind, whatever its
 * sections.
 */
export function RequestSectionStrip({ request, sections, verdicts }: RequestSectionStripProps) {
    const labels = useMessages('requests');

    return (
        <TabsStrip>
            <TabsList label={labels('sections')}>
                {sections.map((each) => (
                    <TabsTab
                        key={each}
                        label={labels(SECTION_WORDS[request.kind][each] ?? each)}
                        value={each}
                        {...marksOf(request, each, verdicts[each])}
                    />
                ))}
            </TabsList>
            <CookieJar kind={request.kind} />
        </TabsStrip>
    );
}

function CookieJar({ kind }: { kind: SendableKind }) {
    if (!SENDS_COOKIES[kind]) {
        return null;
    }

    return <CookiesButton />;
}
