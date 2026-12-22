import type { Locale } from '@/lib/i18n/locale'

// Words that come from the data sources rather than from our dictionaries.
// Danish readers always see the source as it is. In English the finite sets
// below are translated, and anything unknown keeps its Danish wording.

export interface SourceText {
  text: string
  /** Set when the text is still Danish on the English page. */
  lang?: 'da'
}

type Terms = Record<string, string>

function translate(text: string, terms: Terms): string | undefined {
  const key = text.trim().toLowerCase()
  return Object.hasOwn(terms, key) ? terms[key] : undefined
}

function source(text: string, locale: Locale, english: string | undefined): SourceText {
  if (locale === 'da' || !text) return { text }
  return english ? { text: english } : { text, lang: 'da' }
}

// Danish and local names with an established English one. The names in the
// data stay the keys everywhere else. Other Danish towns keep their names.
const PLACES: readonly (readonly [string, string])[] = [
  ['København', 'Copenhagen'], ['Athen', 'Athens'], ['Beograd', 'Belgrade'], ['Bruxelles', 'Brussels'],
  ['Bukarest', 'Bucharest'], ['Firenze', 'Florence'], ['Færøerne', 'Faroe Islands'], ['Genève', 'Geneva'],
  ['Göteborg', 'Gothenburg'], ['Gøteborg', 'Gothenburg'], ['Kairo', 'Cairo'], ['Korfu', 'Corfu'], ['Kreta', 'Crete'],
  ['Köln', 'Cologne'], ['Lissabon', 'Lisbon'], ['Milano', 'Milan'], ['München', 'Munich'], ['Napoli', 'Naples'],
  ['Nürnberg', 'Nuremberg'], ['Prag', 'Prague'], ['Rhodos', 'Rhodes'], ['Rom', 'Rome'], ['Sevilla', 'Seville'],
  ['Tenerife Syd', 'Tenerife South'], ['Torino', 'Turin'], ['Venedig', 'Venice'], ['Warszawa', 'Warsaw'],
  ['Wien', 'Vienna'], ['Zürich', 'Zurich'],
]
const startsWithName = (text: string, name: string) =>
  text.startsWith(name) && !/^\p{L}/u.test(text.slice(name.length))

/** Cities, municipalities and airports, including "København Lufthavn (Kastrup)". */
export function placeName(name: string, locale: Locale = 'da') {
  if (locale === 'da') return name
  const place = PLACES.find(([local]) => startsWithName(name, local))
  return (place ? place[1] + name.slice(place[0].length) : name).replace(' Lufthavn', ' Airport')
}

/** For route data that mixes English and local spellings. */
export function cityName(name: string, locale: Locale = 'da') {
  if (locale !== 'da') return placeName(name, locale)
  const place = PLACES.find(([, english]) => startsWithName(name, english))
  return place ? place[0] + name.slice(place[1].length) : name
}

/** Every spelling a search should find, whichever language the source uses. */
export function placeAliases(name = '') {
  const other = PLACES.filter(([, english]) => startsWithName(name, english)).map(([local, english]) => local + name.slice(english.length))
  // The road feed names municipalities in the genitive, as in "Københavns".
  return [name, placeName(name, 'en'), placeName(name.replace(/s$/, ''), 'en'), ...other].join(' ')
}

const VEHICLE_NAMES: Terms = {
  bybus: 'City bus', ekspresbus: 'Express bus', færge: 'Ferry', havnebus: 'Harbour bus', letbane: 'Light rail',
  lokalbane: 'Local train', lokalbus: 'Local bus', lokaltog: 'Local train', lyntog: 'Express train', natbus: 'Night bus',
  servicebus: 'Service bus', telebus: 'On-demand bus', togbus: 'Rail replacement bus',
}
/** "Lokaltog 910R" and "Færge". Line numbers and product codes stay as signed. */
export function vehicleName(name: string, locale: Locale = 'da') {
  if (locale === 'da') return name
  return name.replace(/^\p{L}+(?= |$)/u, word => translate(word, VEHICLE_NAMES) ?? word)
}

/** Wind farms and solar parks are proper names. Only our own remarks change. */
export function siteName(name: string, locale: Locale = 'da') {
  if (locale === 'da') return name
  return name.replace('(u. bygning)', '(under construction)').replace('(testcenter)', '(test centre)')
    .replace(/ land$/, ' (onshore)').replace(/ Energiø$/, ' Energy Island')
}

const FLIGHT_STATUS: Terms = {
  aflyst: 'Cancelled', afgået: 'Departed', ankommet: 'Arrived', bagage: 'Baggage', boarding: 'Boarding', forsinket: 'Delayed',
  forventet: 'Expected', 'gate lukker': 'Gate closing', 'gate lukket': 'Gate closed', 'gate åben': 'Gate open',
  'gå til gate': 'Go to gate', landet: 'Landed', lettet: 'Departed', lukker: 'Closing', lukket: 'Closed', omdirigeret: 'Diverted',
  planlagt: 'Scheduled', 'sidste udkald': 'Final call', tidlig: 'Early', 'til gate': 'To gate', 'til tiden': 'On time',
}
/** The boards mostly answer in English already, in both versions of the page. */
export function flightStatus(status: string, locale: Locale = 'da') {
  if (locale === 'da') return status
  return translate(status, FLIGHT_STATUS) ?? status.replace(/^ny tid(?= \d)/i, 'New time')
}

const ROAD_TITLES: Terms = {
  arrangement: 'Event', brand: 'Fire', broåbning: 'Bridge opening', 'dyr på vejen': 'Animals on the road',
  færdselsuheld: 'Road accident', 'genstand på vejen': 'Object on the road', 'genstande på vejen': 'Objects on the road',
  glatføre: 'Icy roads', 'glat vej': 'Slippery road', 'havareret køretøj': 'Broken-down vehicle',
  'havareret lastbil': 'Broken-down lorry', hændelse: 'Incident', kø: 'Queue', kødannelse: 'Congestion',
  oversvømmelse: 'Flooding', 'personer på vejen': 'People on the road', signalfejl: 'Traffic light fault',
  'spærret område': 'Area closed', 'spærret vej': 'Road closed', 'spærret vej/område': 'Road or area closed',
  spøgelsesbilist: 'Wrong-way driver', 'tabt gods': 'Lost load', trafikuheld: 'Traffic accident', uheld: 'Accident',
  'vand på vejen': 'Water on the road', vejarbejde: 'Roadworks', 'vejarbejde i gang': 'Roadworks in progress', vejspærring: 'Road closure',
}
/** Event types from Vejdirektoratet, such as "Spærret vej/område (vejarbejde i gang)". */
export function roadTitle(title: string, locale: Locale = 'da'): SourceText {
  const [, head, detail] = /^(.*?)(?:\s*\((.*)\))?$/.exec(title.trim()) ?? []
  const main = head && translate(head, ROAD_TITLES)
  const extra = detail && translate(detail, ROAD_TITLES)
  return source(title, locale, main && (!detail || extra) ? main + (extra ? ` (${extra.toLowerCase()})` : '') : undefined)
}

const WARNINGS: Terms = {
  'blæst': 'Strong wind', 'dobbelt skybrud': 'Double cloudburst', 'ekstrem varme': 'Extreme heat', 'forhøjet vandstand': 'High water levels',
  fygesne: 'Drifting snow', glatføre: 'Icy roads', 'hård kuling': 'Near gale', hedebølge: 'Heatwave', isslag: 'Freezing rain',
  'kraftig blæst': 'Strong wind', 'kraftig regn': 'Heavy rain', 'kraftigt regn': 'Heavy rain', 'kraftig snefald': 'Heavy snowfall',
  'kraftigt snefald': 'Heavy snowfall', 'kraftig torden': 'Severe thunderstorms', kuling: 'Gale', 'lav vandstand': 'Low water levels',
  'meget forhøjet vandstand': 'Very high water levels', orkan: 'Hurricane-force wind', orkanagtig: 'Violent storm',
  'orkanagtig storm': 'Violent storm', regn: 'Rain', rimtåge: 'Freezing fog', skybrud: 'Cloudburst', sne: 'Snow', snefald: 'Snowfall',
  snefygning: 'Drifting snow', snestorm: 'Snowstorm', storm: 'Storm', stormende: 'Strong gale', 'stormende kuling': 'Strong gale',
  stormflod: 'Storm surge', stormstød: 'Storm-force gusts', 'stærk storm': 'Violent storm', 'stærk varme': 'Extreme heat',
  torden: 'Thunderstorms', tordenvejr: 'Thunderstorms', 'tæt tåge': 'Dense fog', tåge: 'Fog', varmebølge: 'Warm spell',
  'vedvarende regn': 'Persistent rain', 'vindstød af stormstyrke': 'Storm-force gusts', 'vindstød af orkanstyrke': 'Hurricane-force gusts',
}
const WARNING_KINDS: Terms = { varsel: 'Warning', risiko: 'Risk' }
const WARNING_COLOURS: Terms = { gul: 'Yellow', gult: 'Yellow', orange: 'Orange', rød: 'Red', rødt: 'Red' }

/** DMI's warning types, with or without a lead such as "Gult varsel om". */
export function warningEvent(event: string, locale: Locale = 'da'): SourceText {
  const [, colour, kind, rest] = /^(?:(gult?|orange|rødt?) )?(?:(varsel|risiko) (?:om|for) )?(.+)$/i.exec(event.trim()) ?? []
  const type = rest && translate(rest, WARNINGS)
  const lead = [colour && translate(colour, WARNING_COLOURS), kind && translate(kind, WARNING_KINDS)?.toLowerCase()].filter(Boolean).join(' ')
  return source(event, locale, type && (lead ? lead[0].toUpperCase() + lead.slice(1) + ': ' + type.toLowerCase() : type))
}

const REGIONS: Terms = {
  bornholm: 'Bornholm', danmark: 'Denmark', fyn: 'Funen', 'hele landet': 'All of Denmark', jylland: 'Jutland',
  københavn: 'Copenhagen', 'københavn og nordsjælland': 'Copenhagen and North Zealand', 'lolland-falster': 'Lolland-Falster',
  midtjylland: 'Central Jutland', 'midt- og vestjylland': 'Central and West Jutland', nordjylland: 'North Jutland',
  nordsjælland: 'North Zealand', sjælland: 'Zealand', sydsjælland: 'South Zealand', sydjylland: 'South Jutland',
  'syd- og sønderjylland': 'South and Southern Jutland', 'syd- og vestsjælland': 'South and West Zealand',
  'syd- og vestsjælland samt lolland-falster': 'South and West Zealand and Lolland-Falster', sønderjylland: 'Southern Jutland',
  'vest- og sydsjælland': 'West and South Zealand', 'vest- og sydsjælland samt lolland-falster': 'West and South Zealand and Lolland-Falster',
  vestjylland: 'West Jutland', vestsjælland: 'West Zealand', østjylland: 'East Jutland',
}
export function warningArea(area: string, locale: Locale = 'da'): SourceText {
  const parts = area.split(/\s*,\s*/).map(part => translate(part, REGIONS))
  return source(area, locale, parts.every(Boolean) ? parts.join(', ') : undefined)
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const TIME_WORDS: Terms = {
  mandag: 'Monday', tirsdag: 'Tuesday', onsdag: 'Wednesday', torsdag: 'Thursday', fredag: 'Friday', lørdag: 'Saturday', søndag: 'Sunday',
  januar: 'January', februar: 'February', marts: 'March', april: 'April', maj: 'May', juni: 'June', juli: 'July', august: 'August',
  september: 'September', oktober: 'October', november: 'November', december: 'December',
  kl: 'at', klokken: 'at', den: 'on', fra: 'from', til: 'to', og: 'and', idag: 'today', imorgen: 'tomorrow',
}
/** Points in time that a source writes as text, such as "22-12-2026 kl. 09:25". */
export function sourceTime(text: string, locale: Locale = 'da'): SourceText {
  const numeric = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:,?\s*(?:kl\.?)?\s*(\d{1,2})[.:](\d{2}))?$/i.exec(text.trim())
  if (numeric) {
    const [, day, month, year, hour, minute] = numeric
    const name = MONTHS[Number(month) - 1]
    return source(text, locale, name && `${Number(day)} ${name} ${year}` + (hour ? ` at ${hour.padStart(2, '0')}:${minute}` : ''))
  }
  let known = true
  const english = text.replace(/\bi (dag|morgen)\b/gi, 'i$1').replace(/(\d)\. (?=\p{L})/gu, '$1 ').replace(/\p{L}+\.?/gu, word => {
    const term = translate(word.replace(/\.$/, ''), TIME_WORDS)
    if (!term) known = false
    return term ?? word
  })
  return source(text, locale, known ? english : undefined)
}
