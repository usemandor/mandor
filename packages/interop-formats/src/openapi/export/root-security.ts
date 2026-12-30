import { commonSecurity, type InteropDocument, sameSet } from '@mandor/interop-core';

/**
 * The model with the security its operations ask for said once, as the default of the document,
 * when those that ask for any ask for the same: each one left keeps only what differs from it,
 * and one that asks for none says so.
 */
export function withRootSecurity(ir: InteropDocument): InteropDocument {
    const asked = ir.operations.flatMap(({ http }) =>
        http === undefined ? [] : [http.security ?? ir.defaultSecurity],
    );
    const common = commonSecurity(asked);

    if (common === undefined) {
        return ir;
    }

    const operations = ir.operations.map((operation) => {
        const { http } = operation;

        if (http === undefined) {
            return operation;
        }

        const own = http.security ?? ir.defaultSecurity;

        return { ...operation, http: { ...http, security: sameSet(own, common) ? null : own } };
    });

    return { ...ir, defaultSecurity: common, operations };
}
