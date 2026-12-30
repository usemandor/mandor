type TabsMarkProps = {
    broken?: boolean | undefined;
    dirty?: boolean | undefined;
    filled?: boolean | undefined;
};

/**
 * The one dot of a section, in the strip and in the menu of the sections out of view. That of
 * something wrong wins over that of unsent work, and both over the quiet one of content.
 */
export function TabsMark({ broken, dirty, filled }: TabsMarkProps) {
    if (broken === true) {
        return <Dot part="tabs-broken" tone="bg-solid-warning" />;
    }

    if (dirty === true) {
        return <Dot part="tabs-dirty" tone="bg-text-accent" />;
    }

    if (filled !== true) {
        return null;
    }

    return <Dot part="tabs-filled" tone="bg-solid-success" />;
}

function Dot({ part, tone }: { part: string; tone: string }) {
    return (
        <span
            aria-hidden="true"
            className="flex shrink-0 items-center justify-center"
            data-part="tabs-mark"
        >
            <span className={`size-1.5 rounded-full ${tone}`} data-part={part} />
        </span>
    );
}
