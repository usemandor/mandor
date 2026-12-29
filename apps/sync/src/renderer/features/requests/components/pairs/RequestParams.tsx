import { useMessages } from '@mandor/i18n';
import type { Environment, SendableBase, SendableItem, Variable } from '@mandor/schema';

import { shownPathRows, writtenPathRows } from '../../lib/path-rows.js';
import { RequestPairs } from './RequestPairs.js';

type RequestParamsProps = {
    environment: Environment | undefined;
    onChange: (changes: Partial<SendableBase>) => void;
    /** The variables the pairs name and nobody declared, handed over to be declared. */
    onVariablesChange: (variables: readonly Variable[]) => void;
    request: SendableItem;
};

/**
 * What the url of a request carries besides its address: the query, and under it the values its
 * path asks for. Each table keeps its own height, and the section scrolls the two together.
 */
export function RequestParams({
    environment,
    onChange,
    onVariablesChange,
    request,
}: RequestParamsProps) {
    const labels = useMessages('requests');

    return (
        <>
            <div className="flex shrink-0 flex-col" data-part="request-query-params">
                <RequestPairs
                    bareWhenNew
                    environment={environment}
                    lines={request.query}
                    onChange={(query) => {
                        onChange({ query });
                    }}
                    onVariablesChange={onVariablesChange}
                    part="query"
                    title={labels('query')}
                />
            </div>
            <PathParams
                environment={environment}
                onChange={onChange}
                onVariablesChange={onVariablesChange}
                request={request}
            />
        </>
    );
}

/** The path table stands only while the url names a value or a lost name still keeps one. */
function PathParams({ environment, onChange, onVariablesChange, request }: RequestParamsProps) {
    const labels = useMessages('requests');
    const rows = shownPathRows(request.url, request.pathParams);

    if (rows.length === 0) {
        return null;
    }

    return (
        <div className="flex shrink-0 flex-col" data-part="request-path-params">
            <RequestPairs
                environment={environment}
                fixedKeys
                lines={rows}
                onChange={(table) => {
                    onChange({
                        pathParams: writtenPathRows(request.url, request.pathParams, table),
                    });
                }}
                onVariablesChange={onVariablesChange}
                part="path"
                title={labels('path')}
            />
        </div>
    );
}
