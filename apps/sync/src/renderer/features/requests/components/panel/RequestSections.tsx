import {
    GRAPHQL_REQUEST_ITEM_KIND,
    GRPC_REQUEST_ITEM_KIND,
    REQUEST_ITEM_KIND,
    type Environment,
    type SendableItem,
    type Variable,
} from '@mandor/schema';
import { lazy, Suspense } from 'react';

import { HttpSections } from './HttpSections.js';

type RequestSectionsProps = {
    environment: Environment | undefined;
    /** What changed in the request, as a patch: the owner decides how and when it is written. */
    onChange: (changes: Partial<SendableItem>) => void;
    /** The variables a field names and nobody declared, handed over to be declared. */
    onVariablesChange: (variables: readonly Variable[]) => void;
    request: SendableItem;
    resource: string;
};

/**
 * The GraphQL library and its language service weigh as much as the rest of a request together:
 * the sections of a GraphQL request load the first time one is drawn, not with the window.
 */
const GraphqlSectionsLoaded = lazy(async () => ({
    default: (await import('./GraphqlSections.js')).GraphqlSections,
}));

/** Loaded the first time a gRPC request is drawn: its editor weighs nothing on the other kinds. */
const GrpcSectionsLoaded = lazy(async () => ({
    default: (await import('./GrpcSections.js')).GrpcSections,
}));

/** The halves of the request a person edits, the ones of its kind. */
export function RequestSections(props: RequestSectionsProps) {
    return (
        <>
            <HttpSectionsOf {...props} />
            <GraphqlSectionsOf {...props} />
            <GrpcSectionsOf {...props} />
        </>
    );
}

/** The sections of a request of HTTP; nothing for another kind. */
function HttpSectionsOf(props: RequestSectionsProps) {
    const { request } = props;

    if (request.kind !== REQUEST_ITEM_KIND) {
        return null;
    }

    return <HttpSections {...props} request={request} />;
}

/** The sections of a GraphQL request, drawn once they have loaded; nothing for another kind. */
function GraphqlSectionsOf(props: RequestSectionsProps) {
    const { request } = props;

    if (request.kind !== GRAPHQL_REQUEST_ITEM_KIND) {
        return null;
    }

    return (
        <Suspense fallback={null}>
            <GraphqlSectionsLoaded {...props} request={request} />
        </Suspense>
    );
}

/** The sections of a gRPC request, drawn once they have loaded; nothing for another kind. */
function GrpcSectionsOf(props: RequestSectionsProps) {
    const { request } = props;

    if (request.kind !== GRPC_REQUEST_ITEM_KIND) {
        return null;
    }

    return (
        <Suspense fallback={null}>
            <GrpcSectionsLoaded {...props} request={request} />
        </Suspense>
    );
}
