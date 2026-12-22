# Danmark Monitor

A live map of Denmark: weather, trains and buses, roads, flights, ships, energy, news and statistics for all 98 municipalities.

**[Open in English](https://danmark-monitor.vercel.app/en)** · **[Åbn på dansk](https://danmark-monitor.vercel.app)**

![Danmark Monitor on desktop, showing population by municipality as a 3D map](docs/screenshot.webp)

## Run it

Requires Node.js 24. No database or API keys.

```bash
npm ci
npm run dev
```

Check a change with `npm test`, `npm run lint` and `npm run build`.

## Good to know

- **Languages:** texts are in `lib/i18n/da.ts` and `lib/i18n/en.ts`, and those of the pages beside the map in `lib/content`. News and traffic messages exist only in Danish.
- **Positions:** trains and buses are estimated, and ships can be a few minutes old. Not for navigation.
- **Ship backup:** `npm run ships` downloads a recorded day (about 600 MB) to show if the live source is down.
- **Municipal borders:** `scripts/municipalities.mjs` rebuilds them with mapshaper.

## Data sources

| | |
| --- | --- |
| Weather | [DMI](https://www.dmi.dk/), [MET Norway](https://www.met.no/) (CC BY 4.0) |
| Transport | [Rejseplanen](https://www.rejseplanen.dk/), [Vejdirektoratet](https://www.vejdirektoratet.dk/) |
| Flights | [adsb.lol](https://adsb.lol/), [adsbdb](https://www.adsbdb.com/), [OurAirports](https://ourairports.com/data/), Billund, Aalborg, Aarhus, Esbjerg and Sønderborg airports |
| Ships | [Open Waters AIS](https://openwaters.io/ais/) (free for non-commercial use), [Danish Maritime Authority](http://aisdata.ais.dk/) |
| Energy | [Energinet](https://www.energidataservice.dk/), Energistyrelsen, Vindmølleindustrien, 4C Offshore |
| Statistics | [Danmarks Statistik](https://www.statistikbanken.dk/) (CC BY 4.0) |
| News and shares | [Wallnot](https://wallnot.dk/), DR, Yahoo Finance |
| Maps | [OpenStreetMap](https://www.openstreetmap.org/copyright), OpenFreeMap, CARTO, Esri, [Klimadatastyrelsen DAGI](https://datafordeler.dk/vejledning/brugervilkaar/kds-geografiske-data/) (CC BY 4.0, simplified) |

## License

MIT
