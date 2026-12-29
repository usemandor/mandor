import { ORDERS } from './orders.mjs';

/** A cookie the jar keeps, with a date far enough that no run sees it expire. */
const SESSION_COOKIE =
    'session=s_8f21c04a; Path=/; Expires=Wed, 01 Dec 2038 10:00:00 GMT; HttpOnly; SameSite=Lax';

/** What each line of the landing page order costs. */
const PRICES = { 'TEA-250': 6.5, 'CUP-01': 5.5 };

function json(status, body, headers = {}) {
    return { status, body, headers };
}

function listOrders({ query }) {
    const status = query.get('status');
    const orders = ORDERS.filter((order) => status === null || order.status === status);

    return json(200, { orders }, { 'x-request-id': 'req_7f3a' });
}

function createOrder({ body }) {
    return json(201, { id: 'ord_1003', ...body, status: 'created' });
}

/** The order of the landing page, priced line by line. */
function createPricedOrder({ body }) {
    const items = body.items.map((item) => ({ ...item, price: PRICES[item.sku] }));
    const total = items.reduce((sum, item) => sum + item.qty * item.price, 0);
    const created = {
        id: 'o_8812',
        customer: body.customer,
        items,
        total,
        currency: 'PEN',
        status: 'created',
    };

    return json(201, created);
}

/** Each route by its method and path, with `:id` for the one segment that varies. */
export const ROUTES = {
    'GET /orders': listOrders,
    'POST /orders': createOrder,
    'GET /orders/:id': () => json(200, ORDERS[0]),
    'DELETE /orders/:id': () => json(204, null),
    'POST /v1/orders': createPricedOrder,
    'POST /oauth/token': () =>
        json(200, { access_token: 'at_5d1c9e', token_type: 'Bearer', expires_in: 3600 }),
    'GET /me': () => json(200, { client: 'demo-client' }),
    'GET /session': () => json(200, { signedIn: true }, { 'set-cookie': SESSION_COOKIE }),
};
