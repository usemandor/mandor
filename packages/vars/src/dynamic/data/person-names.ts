/**
 * First and last names of many languages. Only Latin-1: a header value refuses anything above
 * it, and a made-up name must not be what fails a send.
 */
export const FIRST_NAMES: readonly string[] = `
    Lucía Mateo Sofía Santiago Valentina Diego Camila Álvaro Renata Joaquín
    Emma Liam Olivia Noah Ava James Charlotte Henry Grace Oliver
    Chloé Théo Léa Hugo Manon Jules Amélie Louis
    Mia Felix Hannah Jonas Lena Lukas Clara Moritz
    Giulia Lorenzo Chiara Matteo Beatriz João Inês Tiago
    Freja Søren Linnea Björn Sanne Daan Aoife Cillian
    Yuki Haruto Sakura Ren Mei Wei Jin Minseo
    Priya Arjun Ananya Rohan Amara Chidi Zainab Kwame
    Layla Omar Nadia Karim Thandiwe Sipho Wanjiru Kofi
`
    .trim()
    .split(/\s+/u);

export const LAST_NAMES: readonly string[] = `
    Herrera García Rodríguez Fernández Quispe Muñoz Castillo Vargas Ibáñez Paredes
    Smith Johnson Carter Bennett Hughes Walker Foster Reynolds
    Dubois Moreau Lefèvre Girard Mercier Laurent
    Müller Schneider Fischer Wagner Becker Hoffmann Krüger
    Rossi Bianchi Ferrari Romano Silva Oliveira Araújo Carvalho
    Nielsen Hansen Lindqvist Bergström Jansen Visser Murphy Byrne
    Sato Tanaka Nakamura Watanabe Chen Wang Kim Park
    Sharma Patel Iyer Kapoor Okafor Mensah Adeyemi Dlamini
    Haddad Nasser Benali Mwangi Nowak Kowalska Novak
`
    .trim()
    .split(/\s+/u);
