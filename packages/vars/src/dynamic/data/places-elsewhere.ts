import type { Country } from './country.js';

/** Africa, Asia and Oceania. */
export const ELSEWHERE: readonly Country[] = [
    {
        name: 'Japan',
        code: 'JP',
        currency: 'JPY',
        address: '{number} {street}',
        streets: ['Chuo-dori', 'Sakura-dori', 'Heiwa-dori', 'Ekimae-dori'],
        cities: [
            ['Tokyo', 35.6762, 139.6503],
            ['Osaka', 34.6937, 135.5023],
            ['Kyoto', 35.0116, 135.7681],
        ],
    },
    {
        name: 'South Korea',
        code: 'KR',
        currency: 'KRW',
        address: '{number} {street}',
        streets: ['Teheran-ro', 'Sejong-daero', 'Jungang-daero', 'Gangnam-daero'],
        cities: [
            ['Seoul', 37.5665, 126.978],
            ['Busan', 35.1796, 129.0756],
        ],
    },
    {
        name: 'India',
        code: 'IN',
        currency: 'INR',
        address: '{number} {street}',
        streets: ['MG Road', 'Station Road', 'Nehru Marg', 'Park Street'],
        cities: [
            ['Mumbai', 19.076, 72.8777],
            ['Bengaluru', 12.9716, 77.5946],
            ['New Delhi', 28.6139, 77.209],
            ['Pune', 18.5204, 73.8567],
        ],
    },
    {
        name: 'Australia',
        code: 'AU',
        currency: 'AUD',
        address: '{number} {street}',
        streets: ['George Street', 'Collins Street', 'Elizabeth Street', 'King William Street'],
        cities: [
            ['Sydney', -33.8688, 151.2093, '+6125550####'],
            ['Melbourne', -37.8136, 144.9631, '+6135550####'],
            ['Brisbane', -27.4698, 153.0251, '+6175550####'],
            ['Perth', -31.9523, 115.8613, '+6185550####'],
        ],
    },
    {
        name: 'New Zealand',
        code: 'NZ',
        currency: 'NZD',
        address: '{number} {street}',
        streets: ['Queen Street', 'Victoria Street', 'Cuba Street', 'Riccarton Road'],
        cities: [
            ['Auckland', -36.8485, 174.7633],
            ['Wellington', -41.2866, 174.7756],
        ],
    },
    {
        name: 'South Africa',
        code: 'ZA',
        currency: 'ZAR',
        address: '{number} {street}',
        streets: ['Long Street', 'Church Street', 'Main Road', 'Jacaranda Avenue'],
        cities: [
            ['Cape Town', -33.9249, 18.4241],
            ['Johannesburg', -26.2041, 28.0473],
        ],
    },
    {
        name: 'Kenya',
        code: 'KE',
        currency: 'KES',
        address: '{number} {street}',
        streets: ['Kenyatta Avenue', 'Moi Avenue', 'Ngong Road', 'Biashara Street'],
        cities: [
            ['Nairobi', -1.2921, 36.8219],
            ['Mombasa', -4.0435, 39.6682],
        ],
    },
    {
        name: 'Morocco',
        code: 'MA',
        currency: 'MAD',
        address: '{number} {street}',
        streets: ['Avenue Mohammed V', 'Rue de Fès', 'Boulevard Hassan II', 'Rue Atlas'],
        cities: [
            ['Casablanca', 33.5731, -7.5898],
            ['Marrakesh', 31.6295, -7.9811],
        ],
    },
];
