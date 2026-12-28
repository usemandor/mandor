import type { Country } from './country.js';

const US_STREETS = ['Main Street', 'Oak Avenue', 'Maple Drive', 'Cedar Lane', 'Washington Street'];

export const AMERICAS: readonly Country[] = [
    {
        name: 'United States',
        code: 'US',
        currency: 'USD',
        address: '{number} {street}',
        streets: US_STREETS,
        cities: [
            ['New York', 40.7128, -74.006, '+121255501##'],
            ['Los Angeles', 34.0522, -118.2437, '+121355501##'],
            ['Chicago', 41.8781, -87.6298, '+131255501##'],
            ['Houston', 29.7604, -95.3698, '+171355501##'],
            ['Seattle', 47.6062, -122.3321, '+120655501##'],
            ['Boston', 42.3601, -71.0589, '+161755501##'],
            ['Miami', 25.7617, -80.1918, '+130555501##'],
            ['Denver', 39.7392, -104.9903, '+130355501##'],
            ['Austin', 30.2672, -97.7431, '+151255501##'],
        ],
    },
    {
        name: 'Canada',
        code: 'CA',
        currency: 'CAD',
        address: '{number} {street}',
        streets: ['King Street', 'Queen Street', 'Elm Street', 'Lakeshore Road'],
        cities: [
            ['Toronto', 43.6532, -79.3832, '+141655501##'],
            ['Montreal', 45.5019, -73.5674, '+151455501##'],
            ['Vancouver', 49.2827, -123.1207, '+160455501##'],
            ['Calgary', 51.0447, -114.0719, '+140355501##'],
        ],
    },
    {
        name: 'Mexico',
        code: 'MX',
        currency: 'MXN',
        address: '{street} {number}',
        streets: ['Avenida Juárez', 'Calle Hidalgo', 'Avenida Insurgentes', 'Calle Morelos'],
        cities: [
            ['Mexico City', 19.4326, -99.1332],
            ['Guadalajara', 20.6597, -103.3496],
            ['Monterrey', 25.6866, -100.3161],
        ],
    },
    {
        name: 'Argentina',
        code: 'AR',
        currency: 'ARS',
        address: '{street} {number}',
        streets: ['Avenida Corrientes', 'Calle San Martín', 'Avenida de Mayo', 'Calle Belgrano'],
        cities: [
            ['Buenos Aires', -34.6037, -58.3816],
            ['Córdoba', -31.4201, -64.1888],
            ['Rosario', -32.9442, -60.6505],
        ],
    },
    {
        name: 'Colombia',
        code: 'CO',
        currency: 'COP',
        address: '{street} {number}',
        streets: ['Carrera 7', 'Calle 85', 'Avenida El Poblado', 'Carrera 43A'],
        cities: [
            ['Bogotá', 4.711, -74.0721],
            ['Medellín', 6.2442, -75.5812],
            ['Cali', 3.4516, -76.532],
        ],
    },
    {
        name: 'Peru',
        code: 'PE',
        currency: 'PEN',
        address: '{street} {number}',
        streets: ['Avenida Arequipa', 'Jirón de la Unión', 'Avenida Larco', 'Calle Los Pinos'],
        cities: [
            ['Lima', -12.0464, -77.0428],
            ['Arequipa', -16.409, -71.5375],
            ['Trujillo', -8.1116, -79.0288],
        ],
    },
    {
        name: 'Chile',
        code: 'CL',
        currency: 'CLP',
        address: '{street} {number}',
        streets: ['Avenida Providencia', 'Calle Prat', 'Avenida Alemania', 'Calle Freire'],
        cities: [
            ['Santiago', -33.4489, -70.6693],
            ['Valparaíso', -33.0472, -71.6127],
        ],
    },
    {
        name: 'Brazil',
        code: 'BR',
        currency: 'BRL',
        address: '{street} {number}',
        streets: ['Rua das Flores', 'Avenida Paulista', 'Rua Sete de Setembro', 'Rua da Praia'],
        cities: [
            ['São Paulo', -23.5505, -46.6333],
            ['Rio de Janeiro', -22.9068, -43.1729],
            ['Curitiba', -25.4284, -49.2733],
        ],
    },
];
