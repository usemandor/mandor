import { useMessages } from '@mandor/i18n';
import type { Environment, RequestLine, Variable } from '@mandor/schema';

import { UserProperties } from './UserProperties.js';

type StompHeadersProps = {
    /** Only a composer has an environment to name variables from; a sheet has none. */
    environment?: Environment | undefined;
    headers: readonly RequestLine[] | undefined;
    onChange: (headers: RequestLine[]) => void;
    onVariablesChange?: ((variables: readonly Variable[]) => void) | undefined;
};

/** The headers a STOMP message leaves with beside its destination, each one on or off. */
export function StompHeaders({
    environment,
    headers,
    onChange,
    onVariablesChange,
}: StompHeadersProps) {
    const messages = useMessages('connections');

    return (
        <div
            className="flex h-full min-h-0 min-w-0 flex-col overflow-auto p-pad-panel"
            data-part="stomp-headers"
        >
            <div className="min-w-0 px-pad-control" data-part="user-properties">
                <UserProperties
                    environment={environment}
                    onChange={onChange}
                    onVariablesChange={onVariablesChange}
                    properties={headers}
                    title={messages('sectionHeaders')}
                />
            </div>
        </div>
    );
}
