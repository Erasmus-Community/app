import type { Traveller, UpcomingProject } from "./types";
import { ORG_BY_CITY } from "../explore/data/organizations";

// Mock data for the "Upcoming projects" + "Flights map" concept.
// Dates are relative to today so the mock never goes stale.

const inDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

type City = [name: string, country: string, lon: number, lat: number];

const CITIES: City[] = [
  ["Lisbon", "PT", -9.14, 38.72],
  ["Porto", "PT", -8.61, 41.15],
  ["Madrid", "ES", -3.7, 40.42],
  ["Valencia", "ES", -0.38, 39.47],
  ["Lyon", "FR", 4.84, 45.76],
  ["Paris", "FR", 2.35, 48.86],
  ["Milan", "IT", 9.19, 45.46],
  ["Naples", "IT", 14.27, 40.85],
  ["Berlin", "DE", 13.4, 52.52],
  ["Hamburg", "DE", 9.99, 53.55],
  ["Warsaw", "PL", 21.01, 52.23],
  ["Kraków", "PL", 19.94, 50.06],
  ["Prague", "CZ", 14.42, 50.08],
  ["Vienna", "AT", 16.37, 48.21],
  ["Budapest", "HU", 19.04, 47.5],
  ["Bucharest", "RO", 26.1, 44.43],
  ["Sofia", "BG", 23.32, 42.7],
  ["Athens", "GR", 23.73, 37.98],
  ["Zagreb", "HR", 15.98, 45.81],
  ["Ljubljana", "SI", 14.51, 46.06],
  ["Tallinn", "EE", 24.75, 59.44],
  ["Riga", "LV", 24.11, 56.95],
  ["Vilnius", "LT", 25.28, 54.69],
  ["Helsinki", "FI", 24.94, 60.17],
  ["Stockholm", "SE", 18.07, 59.33],
  ["Copenhagen", "DK", 12.57, 55.68],
  ["Dublin", "IE", -6.26, 53.35],
  ["Amsterdam", "NL", 4.9, 52.37],
  ["Brussels", "BE", 4.35, 50.85],
  ["Istanbul", "TR", 28.98, 41.01],
  ["Skopje", "MK", 21.43, 42.0],
  ["Valletta", "MT", 14.51, 35.9],
];

/** Common first / last names per country so generated people look plausible. */
const NAMES: Record<string, [string[], string[]]> = {
  PT: [["Inês", "Tiago", "Beatriz", "Rui", "Mariana", "João", "Leonor", "Diogo"], ["Silva", "Santos", "Ferreira", "Costa", "Oliveira", "Rodrigues", "Martins"]],
  ES: [["Lucía", "Pablo", "Carmen", "Javier", "Sara", "Hugo", "Alba", "Diego"], ["García", "Martínez", "López", "Sánchez", "Romero", "Navarro", "Torres"]],
  FR: [["Léa", "Hugo", "Chloé", "Lucas", "Manon", "Théo", "Camille", "Louis"], ["Martin", "Bernard", "Dubois", "Moreau", "Laurent", "Girard", "Roux"]],
  IT: [["Giulia", "Luca", "Chiara", "Matteo", "Sofia", "Davide", "Martina", "Lorenzo"], ["Rossi", "Russo", "Ferrari", "Esposito", "Bianchi", "Romano", "Greco"]],
  DE: [["Lena", "Jonas", "Hannah", "Felix", "Mia", "Lukas", "Emma", "Paul"], ["Müller", "Schmidt", "Fischer", "Weber", "Wagner", "Becker", "Hoffmann"]],
  PL: [["Zuzanna", "Jakub", "Maja", "Kacper", "Julia", "Szymon", "Natalia", "Tomasz"], ["Nowak", "Kowalski", "Wiśniewski", "Wójcik", "Kamińska", "Lewandowski", "Zielińska"]],
  CZ: [["Tereza", "Jakub", "Eliška", "Tomáš", "Anna", "Ondřej", "Petra", "Matěj"], ["Novák", "Svoboda", "Dvořák", "Černá", "Procházka", "Kučera", "Veselá"]],
  AT: [["Anna", "Maximilian", "Laura", "Tobias", "Sophie", "Elias", "Valentina", "Jakob"], ["Gruber", "Huber", "Bauer", "Wagner", "Pichler", "Steiner", "Moser"]],
  HU: [["Zsófia", "Bence", "Hanna", "Máté", "Luca", "Dávid", "Réka", "Levente"], ["Nagy", "Kovács", "Tóth", "Szabó", "Horváth", "Varga", "Kiss"]],
  RO: [["Ioana", "Andrei", "Maria", "Mihai", "Elena", "Alexandru", "Ana", "Radu"], ["Popescu", "Ionescu", "Popa", "Stan", "Dumitru", "Munteanu", "Constantin"]],
  BG: [["Maria", "Georgi", "Viktoria", "Ivan", "Elena", "Dimitar", "Nikol", "Martin"], ["Ivanova", "Georgiev", "Dimitrova", "Petrov", "Nikolov", "Stoyanova", "Todorov"]],
  GR: [["Eleni", "Giorgos", "Maria", "Nikos", "Katerina", "Dimitris", "Sofia", "Kostas"], ["Papadopoulos", "Papadaki", "Georgiou", "Nikolaou", "Ioannidis", "Vlachou", "Konstantinou"]],
  HR: [["Ivana", "Luka", "Ana", "Marko", "Petra", "Ivan", "Lucija", "Filip"], ["Horvat", "Kovačević", "Babić", "Marić", "Jurić", "Novak", "Knežević"]],
  SI: [["Nika", "Luka", "Eva", "Jan", "Zala", "Žiga", "Maja", "Nejc"], ["Novak", "Horvat", "Kranjc", "Zupan", "Kovač", "Potočnik", "Mlakar"]],
  EE: [["Kadri", "Karl", "Liis", "Martin", "Mari", "Rasmus", "Kertu", "Oskar"], ["Tamm", "Saar", "Sepp", "Mägi", "Kask", "Kukk", "Rebane"]],
  LV: [["Anna", "Roberts", "Elza", "Mārtiņš", "Laura", "Kārlis", "Līga", "Artūrs"], ["Bērziņš", "Kalniņa", "Ozols", "Jansone", "Liepa", "Krūmiņš", "Zariņa"]],
  LT: [["Gabija", "Lukas", "Emilija", "Matas", "Austėja", "Jonas", "Ugnė", "Domas"], ["Kazlauskas", "Jankauskaitė", "Petrauskas", "Stankevičius", "Vasiliauskaitė", "Žukauskas", "Butkus"]],
  FI: [["Aino", "Eetu", "Emma", "Onni", "Venla", "Leo", "Siiri", "Niko"], ["Virtanen", "Korhonen", "Mäkinen", "Nieminen", "Mäkelä", "Hämäläinen", "Laine"]],
  SE: [["Elsa", "Oscar", "Maja", "William", "Alva", "Lucas", "Ebba", "Hugo"], ["Andersson", "Johansson", "Karlsson", "Nilsson", "Eriksson", "Larsson", "Lindqvist"]],
  DK: [["Freja", "Mads", "Ida", "Oskar", "Clara", "Emil", "Sofie", "Magnus"], ["Jensen", "Nielsen", "Hansen", "Pedersen", "Andersen", "Christensen", "Larsen"]],
  IE: [["Aoife", "Conor", "Niamh", "Seán", "Ciara", "Darragh", "Saoirse", "Cian"], ["Murphy", "Kelly", "O'Brien", "Byrne", "Walsh", "Ryan", "O'Connor"]],
  NL: [["Sanne", "Daan", "Fleur", "Sem", "Lotte", "Bram", "Noor", "Jesse"], ["de Jong", "Jansen", "de Vries", "van Dijk", "Bakker", "Visser", "Smit"]],
  BE: [["Louise", "Arthur", "Emma", "Noah", "Elise", "Jules", "Marie", "Wout"], ["Peeters", "Janssens", "Maes", "Dubois", "Lambert", "Claes", "Wouters"]],
  TR: [["Elif", "Emre", "Zeynep", "Mehmet", "Ayşe", "Can", "Defne", "Yusuf"], ["Yılmaz", "Kaya", "Demir", "Şahin", "Çelik", "Aydın", "Öztürk"]],
  MK: [["Ana", "Stefan", "Marija", "Nikola", "Elena", "Aleksandar", "Sara", "Bojan"], ["Stojanovska", "Petrovski", "Nikolovska", "Trajkovski", "Ristovska", "Georgievski", "Dimitrovska"]],
  MT: [["Maria", "Luke", "Martina", "Jake", "Nicole", "Matthew", "Kylie", "Daniel"], ["Borg", "Camilleri", "Vella", "Farrugia", "Zammit", "Galea", "Grech"]],
};

const usedNames = new Set<string>();
const nameFor = (country: string, n: number, i: number) => {
  const [first, last] = NAMES[country] ?? NAMES.IE;
  for (let k = 0; k < first.length * last.length; k++) {
    const name = `${first[(n + k) % first.length]} ${last[(n * 5 + i * 3 + k * 2) % last.length]}`;
    if (!usedNames.has(name)) {
      usedNames.add(name);
      return name;
    }
  }
  return `${first[n % first.length]} ${last[0]}`;
};

const STATUSES: Traveller["status"][] = ["confirmed", "confirmed", "booked", "booked", "pending"];

let travellerId = 1;
function travellers(seed: number, count: number, cityIdx: number[]): Traveller[] {
  return Array.from({ length: count }, (_, i) => {
    const [city, country, lon, lat] = CITIES[cityIdx[i % cityIdx.length]];
    const n = seed * 7 + i * 3;
    return {
      id: travellerId++,
      name: nameFor(country, n, i),
      organization: ORG_BY_CITY[city]?.name ?? `${city} Youth Network`,
      organization_id: ORG_BY_CITY[city]?.id,
      home_city: city,
      home_country: country,
      home: [lon, lat],
      status: STATUSES[(seed + i) % STATUSES.length],
    };
  });
}

export const UPCOMING_PROJECTS: UpcomingProject[] = [
  {
    id: 101,
    title: "Green Futures: Climate Action Youth Exchange",
    description: "Ten days of workshops, beach clean-ups and a climate hackathon with young people from 8 countries.",
    host_organization: "Associação Mar Vivo",
    host_id: 1,
    key_action: "KA1",
    project_type: "youth_exchange",
    venue_city: "Peniche",
    venue_country: "PT",
    venue: [-9.38, 39.36],
    starts_on: inDays(9),
    ends_on: inDays(19),
    spots: 30,
    urgent_until: inDays(4),
    needed_from: ["IT", "PL"],
    languages: ["English", "Portuguese"],
    travellers: travellers(1, 26, [6, 7, 10, 11, 8, 2, 17, 15, 20, 26, 27]),
  },
  {
    id: 102,
    title: "Digital Storytelling for Inclusion",
    description: "Training course for youth workers on podcasting, short video and inclusive communication.",
    host_organization: "Kultur Brücke e.V.",
    host_id: 2,
    key_action: "KA1",
    project_type: "training_course",
    venue_city: "Leipzig",
    venue_country: "DE",
    venue: [12.37, 51.34],
    starts_on: inDays(23),
    ends_on: inDays(30),
    spots: 24,
    languages: ["English"],
    travellers: travellers(2, 17, [0, 3, 5, 12, 13, 16, 18, 21, 24, 29]),
  },
  {
    id: 103,
    title: "Mountains Without Borders",
    description: "Outdoor education and team-building in the Tatra mountains. Basic fitness required.",
    host_organization: "Fundacja Szczyt",
    host_id: 3,
    key_action: "KA1",
    project_type: "youth_exchange",
    venue_city: "Zakopane",
    venue_country: "PL",
    venue: [19.95, 49.3],
    starts_on: inDays(14),
    ends_on: inDays(22),
    spots: 28,
    urgent_until: inDays(6),
    needed_from: ["ES", "GR", "HR"],
    languages: ["English", "Polish"],
    travellers: travellers(3, 19, [1, 4, 9, 14, 20, 22, 25, 28, 30]),
  },
  {
    id: 104,
    title: "Food Heritage & Sustainability",
    description: "Exploring Mediterranean food traditions, zero-waste cooking and local farming.",
    host_organization: "Cooperativa Terra Nostra",
    host_id: 4,
    key_action: "KA2",
    project_type: "training_course",
    venue_city: "Bologna",
    venue_country: "IT",
    venue: [11.34, 44.49],
    starts_on: inDays(41),
    ends_on: inDays(48),
    spots: 20,
    languages: ["English", "Italian"],
    travellers: travellers(4, 11, [0, 2, 5, 8, 15, 17, 23, 26]),
  },
  {
    id: 105,
    title: "Baltic Voices: Democracy in Action",
    description: "Youth participation, local elections and a simulated EU parliament session.",
    host_organization: "Noorte Hääl MTÜ",
    host_id: 5,
    key_action: "KA3",
    project_type: "youth_exchange",
    venue_city: "Tartu",
    venue_country: "EE",
    venue: [26.72, 58.38],
    starts_on: inDays(6),
    ends_on: inDays(12),
    spots: 22,
    urgent_until: inDays(2),
    needed_from: ["FR"],
    languages: ["English"],
    travellers: travellers(5, 19, [0, 6, 8, 10, 13, 19, 24, 27, 28]),
  },
  {
    id: 106,
    title: "Job Shadowing: Inclusive Sports Coaching",
    description: "Shadow coaches running adapted sports programmes for young people with disabilities.",
    host_organization: "Club Deportivo Integra",
    host_id: 6,
    key_action: "KA1",
    project_type: "job_shadowing",
    venue_city: "Seville",
    venue_country: "ES",
    venue: [-5.98, 37.39],
    starts_on: inDays(55),
    ends_on: inDays(60),
    spots: 6,
    languages: ["Spanish", "English"],
    travellers: travellers(6, 3, [12, 23, 31]),
  },
  {
    id: 107,
    title: "Art for Peace on the Danube",
    description: "Street art, music and dialogue workshops along the river with partners from the Balkans.",
    host_organization: "Duna Művészeti Egyesület",
    host_id: 7,
    key_action: "KA1",
    project_type: "youth_exchange",
    venue_city: "Szentendre",
    venue_country: "HU",
    venue: [19.07, 47.67],
    starts_on: inDays(33),
    ends_on: inDays(41),
    spots: 32,
    urgent_until: inDays(12),
    needed_from: ["BE", "NL", "IE"],
    languages: ["English"],
    travellers: travellers(7, 21, [0, 3, 6, 10, 16, 18, 19, 29, 30, 17]),
  },
  {
    id: 108,
    title: "Nordic Light: Mental Health & Wellbeing",
    description: "Training course on peer support, mindfulness and youth mental-health first aid.",
    host_organization: "Nuorten Valo ry",
    host_id: 8,
    key_action: "KA1",
    project_type: "training_course",
    venue_city: "Turku",
    venue_country: "FI",
    venue: [22.27, 60.45],
    starts_on: inDays(70),
    ends_on: inDays(76),
    spots: 24,
    languages: ["English"],
    travellers: travellers(8, 12, [1, 4, 7, 9, 11, 16, 26]),
  },
];

export const findUpcomingProject = (id: number) =>
  UPCOMING_PROJECTS.find((p) => p.id === id);
