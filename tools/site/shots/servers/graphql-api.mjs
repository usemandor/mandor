import { buildSchema, graphql } from 'graphql';

import { ORDERS } from './orders.mjs';

const SDL = `
"""An order as the shop keeps it."""
type Order {
    id: ID!
    customer: String!
    total: Float!
    status: Status!
}

enum Status {
    PAID
    PENDING
}

type Ticket {
    id: ID!
    status: String!
}

type Query {
    "Every order, or the ones in a status."
    orders(status: Status): [Order!]!
    order(id: ID!): Order
}

type Mutation {
    createOrder(customer: String!, total: Float!): Order!
}

type Subscription {
    ticketChanged(id: ID!): Ticket!
}
`;

const schema = buildSchema(SDL);

function written(order) {
    return { ...order, status: order.status.toUpperCase() };
}

const rootValue = {
    orders: ({ status }) =>
        ORDERS.map(written).filter((order) => status === undefined || order.status === status),
    order: ({ id }) => ORDERS.map(written).find((order) => order.id === id),
    createOrder: ({ customer, total }) => ({ id: 'ord_1003', customer, total, status: 'PENDING' }),
};

/** Answers one GraphQL document, introspection included. */
export function answer({ query, variables, operationName }) {
    return graphql({ schema, rootValue, source: query, variableValues: variables, operationName });
}
