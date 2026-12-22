import type { Content } from './da'

export const en: Content = {
  pages: {
    prices: {
      title: 'Electricity prices in Denmark today, hour by hour',
      description: 'Today’s electricity price in Denmark hour by hour for DK1 (west) and DK2 (east): the price now, the cheapest hour and the most expensive. Data from Energinet.',
      heading: 'Electricity prices in Denmark today',
      lead: [],
      open: 'See the price every 15 minutes on the map',
      sections: [
        { heading: 'What does the price include?', text: [
          'These are spot prices from the power exchange. A Danish electricity bill adds grid tariffs, electricity tax, 25% VAT and the supplier’s own charge.',
          'The spot price can be negative when there is more power in the grid than anyone needs. There are 100 øre in a krone.',
        ] },
        { heading: 'DK1 or DK2?', text: [
          'DK1 is Jutland and Funen, including Aarhus, Aalborg and Odense. DK2 is Zealand, Lolland, Falster, Møn and Bornholm, including Copenhagen. Prices differ when the cable under the Great Belt cannot move enough power between the two.',
        ] },
        { heading: 'How the table is made', text: [
          'The price changes every 15 minutes. The table shows the average of the four quarters in each hour, and a dash means that at least one quarter is missing.',
          'Prices are set the day before. This page covers today only, from midnight to midnight Danish time, and finds the current quarter each time you open it.',
          'Source: [Energinet, Energi Data Service](https://www.energidataservice.dk/tso-electricity/DayAheadPrices).',
        ] },
      ],
    },
    municipalities: {
      title: 'The 98 municipalities of Denmark by population and income',
      description: 'Table of all 98 municipalities in Denmark with the latest population, population growth, unemployment and average disposable income. Data from Statistics Denmark.',
      heading: 'The 98 municipalities of Denmark',
      lead: [],
      open: 'See the municipalities on the 3D map',
      sections: [
        { heading: 'Source and updates', text: [
          'All figures come from [Statistics Denmark](https://www.statbank.dk/) and are used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Danmark Monitor compiled the table.',
          'Population and unemployment are published every month, income once a year. This page checks for new figures about once an hour.',
          'The island of Christiansø belongs to no municipality, so it is not in the table, but it counts towards the population of the whole country.',
        ] },
        { heading: 'More figures on the map', text: [
          'The map also has births, deaths, people moving in, forest, nature, electric cars and groundwater for each municipality, and lets you go back in time.',
        ] },
      ],
    },
    transport: {
      title: 'Live train map of Denmark, with buses and ferries',
      description: 'Follow trains, Copenhagen S-trains, buses and ferries across Denmark on a free live map. Tap a train for its route, next stop and delay. Data from Rejseplanen.',
      heading: 'Live map of trains and buses in Denmark',
      lead: [
        'Danmark Monitor shows trains, Copenhagen S-trains, buses and ferries across Denmark on one free live map. The positions come from the Danish journey planner Rejseplanen and are estimated, so a train can be slightly ahead of or behind its dot.',
      ],
      open: 'Open the map with trains and buses',
      sections: [
        { heading: 'What you can see', list: [
          'InterCity, express, regional, local and S-trains in the whole country.',
          'Buses, and the ferries that are part of Rejseplanen.',
          'The full route with stops, times and known delays when you tap a vehicle.',
          'Current service messages from Rejseplanen, in Danish.',
        ] },
        { heading: 'How often is the map updated?', text: [
          'New positions are fetched every 30 seconds while the map is open. The route of a selected train or bus is fetched again every minute.',
        ] },
        { heading: 'What the map cannot do', list: [
          'The Copenhagen Metro has no live positions. Metro and light rail are drawn as lines only.',
          'With all of Denmark in view there are more buses than the source sends at once. Zoom in to see more of them.',
          'The positions are not GPS readings. To catch a departure, check [Rejseplanen](https://www.rejseplanen.dk/) or the screen at the station.',
        ] },
        { heading: 'How to find a train', text: [
          'Open the map and tap a dot, or search for a line or a destination. The colours separate InterCity, regional trains, S-trains, buses and ferries, and each type can be turned on and off.',
        ] },
      ],
    },
    ships: {
      title: 'Live ship map of Denmark: free vessel tracking',
      description: 'Free live map of cargo ships, tankers, ferries and fishing vessels in Danish waters. See name, speed, destination and the last hours of sailing.',
      heading: 'Live map of ships in Danish waters',
      lead: [
        'This free live map shows cargo ships, tankers, ferries and fishing vessels around Denmark. The positions come from the ships’ AIS signals, are fetched every minute and are typically a few minutes old.',
      ],
      open: 'Open the map with ships',
      sections: [
        { heading: 'What you can see', list: [
          'Ships from the North Sea and Skagerrak through Kattegat and the Danish straits to Bornholm.',
          'Name, type, speed, length and the destination reported by the ship.',
          'A line with up to six hours of sailing when you select a ship.',
          'A list you can search by name or destination and filter by type of ship.',
        ] },
        { heading: 'Where do the positions come from?', text: [
          'The source is [Open Waters AIS](https://openwaters.io/ais/), which combines signals from coastal authorities and volunteer receivers and is free for non-commercial use. Its data comes from [AISHub](https://www.aishub.net), aisstream.io, BarentsWatch (NLOD) and Fintraffic (CC BY 4.0), among others.',
        ] },
        { heading: 'Good to know', list: [
          'Do not use the map for navigation.',
          'A position can be up to about 25 minutes old, and slightly older if the source fails. There can also be gaps in the coverage.',
          'Private boats and naval vessels are left out, and ships without AIS cannot be seen.',
          'The ships can be missing altogether if the source is down. The map then says so.',
        ] },
      ],
    },
    about: {
      title: 'About Danmark Monitor: data sources, licences and code',
      description: 'What Danmark Monitor shows, where its data comes from, which licences apply and what the map cannot do. Free, open source and without a login.',
      heading: 'About Danmark Monitor',
      lead: [
        'Danmark Monitor is a free live map of Denmark with trains, buses, ships, flights, roads, weather, electricity prices, news and figures for all 98 municipalities. It runs in the browser on computers and phones, with no app and no login.',
      ],
      open: 'Open the map',
      sections: [
        { heading: 'What the map shows', list: [
          '**Weather:** readings and warnings from DMI, and hourly forecasts from MET Norway.',
          '**[Trains and buses](/en/trains-and-buses):** estimated positions, routes and service messages.',
          '**Roads:** roadworks, closures and incidents.',
          '**Flights:** aircraft in the air around Denmark, and flight boards when the airports make them available.',
          '**[Ships](/en/ship-traffic):** cargo ships, tankers, ferries and fishing vessels with AIS.',
          '**[Electricity](/en/electricity-prices-today):** spot prices, power production, wind farms and solar parks.',
          '**[Municipalities](/en/municipalities):** 11 key figures for each of the 98 municipalities.',
          '**News and shares:** Danish headlines, in Danish, and share prices.',
        ] },
      ],
    },
  },
  breadcrumb: 'Map',
  related: 'See also',
  code: 'Source code on GitHub',
  prices: {
    now: (time, west, east, date) =>
      `At ${time}, electricity costs ${west} øre per kWh in western Denmark (DK1) and ${east} øre in eastern Denmark (DK2). This is the spot price on ${date}, excluding VAT, tariffs and taxes.`,
    nowOne: (time, price, area, date) =>
      `At ${time}, electricity costs ${price} øre per kWh in ${area === 'west' ? 'western Denmark (DK1)' : 'eastern Denmark (DK2)'}. The source has no current price for ${area === 'west' ? 'eastern Denmark (DK2)' : 'western Denmark (DK1)'}. This is the spot price on ${date}, excluding VAT, tariffs and taxes.`,
    nowMissing: date =>
      `These are the electricity prices in Denmark hour by hour on ${date}, in øre per kWh and excluding VAT, tariffs and taxes. The source has no price for the current quarter of an hour.`,
    unavailable: 'Today’s electricity prices cannot be loaded right now. Please try again shortly. This page normally shows the spot price hour by hour, excluding VAT, tariffs and taxes.',
    partial: 'The source lacks some of today’s prices, so the cheapest and most expensive hours are found among the known ones.',
    overview: date => `Today’s price at a glance, ${date}`,
    unit: 'Øre per kWh, excluding VAT, tariffs and taxes',
    hourly: 'Every hour today',
    hourlyCaption: date => `Average for each hour in øre per kWh, ${date}`,
    west: 'West · DK1', east: 'East · DK2',
    price: 'Price', hour: 'Hour', current: 'Now', low: 'Cheapest hour', high: 'Dearest hour', average: 'Average',
    first: 'summer time', second: 'standard time', missing: 'Missing',
  },
  municipalities: {
    lead: (count, largest, most, smallest, fewest, period) =>
      `Denmark has ${count} municipalities. The largest is ${largest} with ${most} inhabitants, and the smallest is ${smallest} with ${fewest} (${period}).`,
    sorted: 'The table lists every municipality with the latest figures, largest population first.',
    partialLead: count => `Denmark has ${count} municipalities. The table shows the latest known figures for all of them.`,
    unavailableLead: count =>
      `Denmark has ${count} municipalities. They are all listed here in alphabetical order, because the population figures cannot be loaded right now.`,
    unavailable: 'Some figures cannot be loaded from Statistics Denmark right now and are shown as a dash. Please try again shortly.',
    caption: 'All 98 municipalities in Denmark',
    name: 'Municipality', country: 'All of Denmark',
    columns: { population: 'Population', growth: 'Growth', unemployment: 'Jobless', income: 'Income' },
    units: { population: '', growth: '%', unemployment: '%', income: 'DKK' },
    meaning: 'What do the figures mean?',
    table: table => `Table ${table}`,
    published: date => `published ${date}`,
  },
  about: {
    sources: 'Data sources and licences',
    topic: 'Topic', source: 'Source and terms',
    list: [
      ['Weather', '[DMI](https://www.dmi.dk/) and [MET Norway](https://www.met.no/) (CC BY 4.0)'],
      ['Trains, buses and roads', '[Rejseplanen](https://www.rejseplanen.dk/) and [the Danish Road Directorate](https://www.vejdirektoratet.dk/)'],
      ['Flights', '[adsb.lol](https://adsb.lol/), [adsbdb](https://www.adsbdb.com/), [OurAirports](https://ourairports.com/data/) and the airports in Billund, Aalborg, Aarhus, Esbjerg and Sønderborg'],
      ['Ships', '[Open Waters AIS](https://openwaters.io/ais/) (free for non-commercial use) and the [Danish Maritime Authority](http://aisdata.ais.dk/)'],
      ['Energy', '[Energinet](https://www.energidataservice.dk/), the Danish Energy Agency, the Danish wind industry association and 4C Offshore'],
      ['Statistics', '[Statistics Denmark](https://www.statbank.dk/) (CC BY 4.0)'],
      ['News and shares', '[Wallnot](https://wallnot.dk/), DR and Yahoo Finance'],
      ['Maps', '[OpenStreetMap](https://www.openstreetmap.org/copyright), OpenFreeMap, CARTO, Esri and [the Danish Agency for Climate Data, DAGI](https://datafordeler.dk/vejledning/brugervilkaar/kds-geografiske-data/) (CC BY 4.0, simplified)'],
    ],
    after: [
      { heading: 'Limits', list: [
        'Trains and buses have estimated positions, and the metro has no live positions.',
        'Ship positions can be a few minutes old. Do not use the map for navigation.',
        'Sources can be late or down. The map then says that data is missing.',
        'Danmark Monitor is not an official service. Always follow the authorities on warnings and safety.',
      ] },
      { heading: 'Open source', text: [
        'The code is open under the MIT licence on [GitHub](https://github.com/ebuojr/DanmarkMonitor), where you can also report problems. The data sources have their own terms.',
      ] },
    ],
  },
}
