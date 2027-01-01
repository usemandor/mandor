/** The sections of the settings of a connection somebody can be taken to from outside. */
const ASKABLE = ['headers', 'params', 'scripts', 'subscriptions'] as const;

type AskableSection = (typeof ASKABLE)[number];

/** Settings somebody asked to see: of which connection, and on which section. */
export type AskedSettings = {
    connectionId: string;
    section: AskableSection;
    workspaceId: string;
};

export function settingsSectionOf(section: string | undefined): AskableSection | undefined {
    return ASKABLE.find((each) => each === section);
}
