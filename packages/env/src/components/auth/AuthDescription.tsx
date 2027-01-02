import { useMessages } from '@mandor/i18n';

import { AUTH_KINDS, type AuthDescriptions, type AuthKind } from '../../lib/auth-kinds.js';

type AuthDescriptionProps = {
    /** What a type does here, where it is not what it does with an HTTP request. */
    descriptions: AuthDescriptions | undefined;
    /** Who carries the auth that rules, said only while the level inherits. */
    inheritedLabel: string | undefined;
    kind: AuthKind;
};

/** What the chosen type does with the request, said once under the choice. */
export function AuthDescription({ descriptions, inheritedLabel, kind }: AuthDescriptionProps) {
    return (
        <div className="flex min-w-0 flex-col gap-gap-tight" data-part="auth-description">
            <KindDescription descriptions={descriptions} kind={kind} />
            <InheritedOwner inheritedLabel={inheritedLabel} kind={kind} />
        </div>
    );
}

type KindDescriptionProps = Pick<AuthDescriptionProps, 'descriptions' | 'kind'>;

function KindDescription({ descriptions, kind }: KindDescriptionProps) {
    const messages = useMessages('auth');
    const entry = AUTH_KINDS.find((candidate) => candidate.kind === kind);

    if (entry === undefined) {
        return null;
    }

    return (
        <p className="text-sm text-text-secondary">
            {messages(descriptions?.[kind] ?? entry.description)}
        </p>
    );
}

function InheritedOwner({
    inheritedLabel,
    kind,
}: Pick<AuthDescriptionProps, 'inheritedLabel' | 'kind'>) {
    if (kind !== 'inherit' || inheritedLabel === undefined) {
        return null;
    }

    return <p className="text-sm text-text-primary">{inheritedLabel}</p>;
}
