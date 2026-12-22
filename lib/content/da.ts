import type { Subpage } from '@/lib/routes'

// The texts of the pages beside the map. They are long, so only server
// components may import them: the dictionaries in lib/i18n go to the browser.
// `[label](address)` becomes a link. `en.ts` has the same shape.

export interface Section { heading: string; text?: string[]; list?: string[] }
export interface PageText {
  title: string
  description: string
  heading: string
  /** The answer to the page's question. Pages with figures write their own. */
  lead: string[]
  /** The link that opens the map. */
  open: string
  sections: Section[]
}

const pages: Record<Subpage, PageText> = {
  prices: {
    title: 'Elpriser i dag time for time i DK1 og DK2',
    description: 'Se dagens elpris time for time i Vestdanmark (DK1) og Østdanmark (DK2): prisen lige nu, dagens billigste time og dagens dyreste. Tal fra Energinet.',
    heading: 'Elpriser i dag, time for time',
    lead: [],
    open: 'Se prisen kvarter for kvarter på kortet',
    sections: [
      { heading: 'Hvad er med i prisen?', text: [
        'Tallene er spotprisen på elbørsen. På elregningen kommer der også tariffer til netselskabet og Energinet, elafgift, moms og elselskabets eget tillæg.',
        'Spotprisen kan være negativ, når der er mere strøm i nettet, end der er brug for.',
      ] },
      { heading: 'Bor du i DK1 eller DK2?', text: [
        'DK1 er Jylland og Fyn. DK2 er Sjælland, Lolland, Falster, Møn og Bornholm. Prisen er forskellig, når kablet under Storebælt ikke kan flytte nok strøm mellem de to områder.',
      ] },
      { heading: 'Sådan er tabellen lavet', text: [
        'Elprisen skifter hvert kvarter. Tabellen viser gennemsnittet af timens fire kvarterer, og en streg betyder, at mindst ét kvarter mangler.',
        'Priserne bliver fastsat dagen før. Siden viser kun i dag, fra midnat til midnat dansk tid, og finder det aktuelle kvarter, hver gang du åbner den.',
        'Kilde: [Energinet, Energi Data Service](https://www.energidataservice.dk/tso-electricity/DayAheadPrices).',
      ] },
    ],
  },
  municipalities: {
    title: 'Danmarks 98 kommuner: indbyggertal, ledighed og indkomst',
    description: 'Tabel over alle 98 kommuner i Danmark med nyeste indbyggertal, befolkningsvækst, ledighed og gennemsnitlig disponibel indkomst. Tal fra Danmarks Statistik.',
    heading: 'Danmarks 98 kommuner i tal',
    lead: [],
    open: 'Se kommunerne på 3D-kortet',
    sections: [
      { heading: 'Kilde og opdatering', text: [
        'Alle tal kommer fra [Danmarks Statistik](https://www.statistikbanken.dk/) og bruges efter licensen [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.da). Tabellen er samlet af Danmark Monitor.',
        'Indbyggertal og ledighed kommer hver måned, indkomst én gang om året. Siden ser efter nye tal cirka hver time.',
        'Christiansø hører ikke under en kommune og står derfor ikke i tabellen, men øen er talt med i indbyggertallet for hele landet.',
      ] },
      { heading: 'Flere tal på kortet', text: [
        'På kortet kan du også se fødsler, dødsfald, tilflytninger, skov, natur, elbiler og grundvand for hver kommune og gå tilbage i tiden.',
      ] },
    ],
  },
  transport: {
    title: 'Live togkort: følg tog og busser i Danmark',
    description: 'Se tog, S-tog, busser og færger i hele Danmark på et gratis live kort. Tryk på et tog og få ruten, næste stop og forsinkelsen. Data fra Rejseplanen.',
    heading: 'Live kort over tog og busser i Danmark',
    lead: [
      'På Danmark Monitor kan du gratis følge tog, S-tog, busser og færger i hele landet på ét kort. Positionerne kommer fra Rejseplanen og er beregnede, så et tog kan være lidt foran eller bagefter sin prik.',
    ],
    open: 'Åbn kortet med tog og busser',
    sections: [
      { heading: 'Det kan du se', list: [
        'InterCity, lyntog, regionaltog, lokaltog og S-tog i hele landet.',
        'Busser og de færger, der er med i Rejseplanen.',
        'Hele ruten med stop, tider og kendte forsinkelser, når du trykker på et køretøj.',
        'Aktuelle trafikmeldinger fra Rejseplanen.',
      ] },
      { heading: 'Hvor tit bliver kortet opdateret?', text: [
        'Nye positioner hentes hvert 30. sekund, mens kortet er åbent. Ruten for et valgt tog eller en valgt bus hentes igen hvert minut.',
      ] },
      { heading: 'Det kan kortet ikke', list: [
        'Metroen har ingen livepositioner. Metro og letbane er kun tegnet som linjer.',
        'Når du ser hele landet, er der flere busser, end kilden sender på én gang. Zoom ind for at få flere med.',
        'Positionerne er ikke GPS-målinger. Skal du nå en afgang, så tjek [Rejseplanen](https://www.rejseplanen.dk/) eller skærmen på stationen.',
      ] },
      { heading: 'Sådan finder du et tog', text: [
        'Åbn kortet og tryk på en prik, eller søg på en linje eller en destination. Farverne viser, om det er InterCity, regionaltog, S-tog, bus eller færge, og du kan slå hver type til og fra.',
      ] },
    ],
  },
  ships: {
    title: 'Live skibskort: se skibe i danske farvande lige nu',
    description: 'Gratis live kort over fragtskibe, tankskibe, færger og fiskeskibe i danske farvande. Se navn, fart, destination og de seneste timers sejlads.',
    heading: 'Live kort over skibe i danske farvande',
    lead: [
      'Her kan du gratis se fragtskibe, tankskibe, færger og fiskeskibe omkring Danmark på et live kort. Positionerne kommer fra skibenes AIS-signaler, hentes hvert minut og er typisk få minutter gamle.',
    ],
    open: 'Åbn kortet med skibe',
    sections: [
      { heading: 'Det kan du se', list: [
        'Skibe fra Nordsøen og Skagerrak gennem Kattegat og bælterne til Bornholm.',
        'Navn, type, fart, længde og den destination, skibet selv har oplyst.',
        'En linje med op til seks timers sejlads, når du vælger et skib.',
        'En liste, hvor du kan søge på navn eller destination og vælge skibstype.',
      ] },
      { heading: 'Hvor kommer positionerne fra?', text: [
        'Kilden er [Open Waters AIS](https://openwaters.io/ais/), som samler signaler fra kystmyndigheder og frivillige modtagere og er gratis til ikke-kommerciel brug. Data kommer blandt andet fra [AISHub](https://www.aishub.net), aisstream.io, BarentsWatch (NLOD) og Fintraffic (CC BY 4.0).',
      ] },
      { heading: 'Det skal du vide', list: [
        'Kortet må ikke bruges til navigation.',
        'En position kan være op til cirka 25 minutter gammel, og lidt ældre hvis kilden svigter. Der kan også være huller i dækningen.',
        'Fritidsbåde og militære skibe er udeladt, og skibe uden AIS kan ikke ses.',
        'Skibene kan mangle helt, hvis kilden er nede. Så står det på kortet.',
      ] },
    ],
  },
  about: {
    title: 'Om Danmark Monitor: datakilder, licenser og åben kode',
    description: 'Hvad Danmark Monitor viser, hvor data kommer fra, hvilke licenser der gælder, og hvad kortet ikke kan. Gratis, uden login og med åben kildekode.',
    heading: 'Om Danmark Monitor',
    lead: [
      'Danmark Monitor er et gratis live kort over Danmark med tog, busser, skibe, fly, veje, vejr, elpriser, nyheder og tal for alle 98 kommuner. Det kører i browseren på computer og telefon, og du behøver hverken app eller login.',
    ],
    open: 'Åbn kortet',
    sections: [
      { heading: 'Det viser kortet', list: [
        '**Vejr:** målinger og varsler fra DMI og timeprognoser fra MET Norway.',
        '**[Tog og busser](/tog-og-busser):** beregnede positioner, ruter og trafikmeldinger.',
        '**Veje:** vejarbejde, spærringer og hændelser.',
        '**Fly:** fly i luften omkring Danmark og flytavler, når lufthavnene stiller dem til rådighed.',
        '**[Skibe](/skibstrafik):** fragtskibe, tankskibe, færger og fiskeskibe med AIS.',
        '**[El](/elpriser-i-dag):** spotpriser, elproduktion, vindmølleparker og solparker.',
        '**[Kommuner](/kommuner):** 11 nøgletal for hver af de 98 kommuner.',
        '**Nyheder og aktier:** danske overskrifter og kurser.',
      ] },
    ],
  },
}

export const da = {
  pages,
  breadcrumb: 'Kort',
  related: 'Se også',
  code: 'Kildekode på GitHub',
  prices: {
    now: (time: string, west: string, east: string, date: string) =>
      `Kl. ${time} koster strøm ${west} øre pr. kWh i Vestdanmark (DK1) og ${east} øre i Østdanmark (DK2). Det er spotprisen ${date} uden moms, tariffer og afgifter.`,
    nowOne: (time: string, price: string, area: 'west' | 'east', date: string) =>
      `Kl. ${time} koster strøm ${price} øre pr. kWh i ${area === 'west' ? 'Vestdanmark (DK1)' : 'Østdanmark (DK2)'}. Prisen i ${area === 'west' ? 'Østdanmark (DK2)' : 'Vestdanmark (DK1)'} mangler hos kilden. Det er spotprisen ${date} uden moms, tariffer og afgifter.`,
    nowMissing: (date: string) =>
      `Her er dagens elpriser time for time ${date} i øre pr. kWh, uden moms, tariffer og afgifter. Prisen for netop dette kvarter mangler hos kilden.`,
    unavailable: 'Dagens elpriser kan ikke hentes lige nu. Prøv igen om lidt. Siden viser normalt spotprisen time for time uden moms, tariffer og afgifter.',
    partial: 'Nogle af dagens priser mangler hos kilden, så den billigste og dyreste time er fundet blandt de kendte.',
    overview: (date: string) => `Dagens elpris kort fortalt, ${date}`,
    unit: 'Øre pr. kWh uden moms, tariffer og afgifter',
    hourly: 'Alle timer i dag',
    hourlyCaption: (date: string) => `Gennemsnit for hver time i øre pr. kWh, ${date}`,
    west: 'Vest · DK1', east: 'Øst · DK2',
    price: 'Pris', hour: 'Time', current: 'Nu', low: 'Billigste time', high: 'Dyreste time', average: 'Gennemsnit',
    first: 'sommertid', second: 'normaltid', missing: 'Mangler',
  },
  municipalities: {
    lead: (count: number, largest: string, most: string, smallest: string, fewest: string, period: string) =>
      `Danmark har ${count} kommuner. Den største er ${largest} med ${most} indbyggere, og den mindste er ${smallest} med ${fewest} (${period}).`,
    sorted: 'Tabellen viser alle kommuner med de nyeste tal, størst indbyggertal først.',
    partialLead: (count: number) => `Danmark har ${count} kommuner. Tabellen viser de nyeste kendte tal for dem alle.`,
    unavailableLead: (count: number) =>
      `Danmark har ${count} kommuner. Her er dem alle i alfabetisk rækkefølge, for indbyggertallene kan ikke hentes lige nu.`,
    unavailable: 'Nogle af tallene kan ikke hentes fra Danmarks Statistik lige nu og står som en streg. Prøv igen om lidt.',
    caption: 'Alle 98 kommuner i Danmark',
    name: 'Kommune', country: 'Hele landet',
    columns: { population: 'Indbyggere', growth: 'Vækst', unemployment: 'Ledige', income: 'Indkomst' },
    units: { population: '', growth: '%', unemployment: '%', income: 'kr.' },
    meaning: 'Hvad betyder tallene?',
    table: (table: string) => `Tabel ${table}`,
    published: (date: string) => `udgivet ${date}`,
  },
  about: {
    sources: 'Datakilder og licenser',
    topic: 'Emne', source: 'Kilde og vilkår',
    /** The same sources as in the README. */
    list: [
      ['Vejr', '[DMI](https://www.dmi.dk/) og [MET Norway](https://www.met.no/) (CC BY 4.0)'],
      ['Tog, busser og veje', '[Rejseplanen](https://www.rejseplanen.dk/) og [Vejdirektoratet](https://www.vejdirektoratet.dk/)'],
      ['Fly', '[adsb.lol](https://adsb.lol/), [adsbdb](https://www.adsbdb.com/), [OurAirports](https://ourairports.com/data/) og lufthavnene i Billund, Aalborg, Aarhus, Esbjerg og Sønderborg'],
      ['Skibe', '[Open Waters AIS](https://openwaters.io/ais/) (gratis til ikke-kommerciel brug) og [Søfartsstyrelsen](http://aisdata.ais.dk/)'],
      ['El', '[Energinet](https://www.energidataservice.dk/), Energistyrelsen, Vindmølleindustrien og 4C Offshore'],
      ['Statistik', '[Danmarks Statistik](https://www.statistikbanken.dk/) (CC BY 4.0)'],
      ['Nyheder og aktier', '[Wallnot](https://wallnot.dk/), DR og Yahoo Finance'],
      ['Kort', '[OpenStreetMap](https://www.openstreetmap.org/copyright), OpenFreeMap, CARTO, Esri og [Klimadatastyrelsen, DAGI](https://datafordeler.dk/vejledning/brugervilkaar/kds-geografiske-data/) (CC BY 4.0, forenklet)'],
    ] as [string, string][],
    after: [
      { heading: 'Begrænsninger', list: [
        'Tog og busser vises med beregnede positioner, og metroen har ingen livepositioner.',
        'Skibenes positioner kan være nogle minutter gamle. Kortet må ikke bruges til navigation.',
        'Kilderne kan være forsinkede eller nede. Så skriver kortet, at data mangler.',
        'Danmark Monitor er ikke en officiel tjeneste. Følg altid myndighederne, når det gælder varsler og sikkerhed.',
      ] },
      { heading: 'Åben kode', text: [
        'Koden er åben under MIT-licensen og ligger på [GitHub](https://github.com/ebuojr/DanmarkMonitor), hvor du også kan melde fejl. Datakilderne har deres egne vilkår.',
      ] },
    ] as Section[],
  },
}

export type Content = typeof da
