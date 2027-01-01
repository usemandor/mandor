import { act } from '@testing-library/react';

/** The `import()` of the module a component loaded apart is made of. */
type ModuleLoad = () => Promise<unknown>;

/**
 * The GraphQL library and its language service load apart, the first time something draws a
 * component that needs them. A test that draws one and ends before the load does leaves it
 * running into the next test of the worker, which fails for a load it never asked for: the run
 * fails the one that left it (`tools/vitest/hygiene.ts`), and it waits here, inside `act`, so the
 * update the load causes lands where the test can see it.
 */
export async function lazyLoaded(load: ModuleLoad): Promise<void> {
    await act(async () => {
        await load();
    });
}

/** The sections of a GraphQL request (`RequestSections`). */
export const GRAPHQL_SECTIONS: ModuleLoad = () =>
    import('../../../src/renderer/features/requests/components/panel/GraphqlSections.js');

/** The name of the operation that runs, beside the send (`RequestRunName`). */
export const GRAPHQL_RUN_NAME: ModuleLoad = () => import('@mandor/graphql-editor');

/** The sections of a gRPC request (`RequestSections`). */
export const GRPC_SECTIONS: ModuleLoad = () =>
    import('../../../src/renderer/features/requests/components/panel/GrpcSections.js');
