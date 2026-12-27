import { describe, expect, it } from 'vitest';

import { operationIdOfRoute } from '../../src/index.js';

describe('the operationId a route spells', () => {
    it.each([
        ['GET', '/orders', 'getOrders'],
        ['PATCH', '/orders/{id}', 'patchOrdersById'],
        ['GET', '/orders/{orderId}/lines', 'getOrdersByOrderIdLines'],
        ['DELETE', '/user-profiles/v2.1', 'deleteUserProfilesV21'],
        ['GET', '/{{tenant}}/orders', 'getTenantOrders'],
        ['GET', '/órdenes', 'getÓrdenes'],
        ['GET', '/', 'get'],
        ['GET', '/{}', 'get'],
    ])('reads %s %s as %s', (method, path, id) => {
        expect(operationIdOfRoute(method, path)).toBe(id);
    });
});
