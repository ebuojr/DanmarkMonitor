# DanmarkMonitor

DanmarkMonitor is a Danish-language dashboard built around a full-screen interactive map. The initial dark map shows weather. Use the bottom toolbar to combine weather, trains and buses, road traffic, aircraft and power plants. The filter menu controls individual transport types and traffic categories. Select **Korttype** to switch between dark, light and satellite maps.

## Running locally

Use Node.js 24 and npm. No database or API keys are required.

```bash
npm ci
npm run dev -- --hostname 127.0.0.1
```

Open [localhost:3000](http://localhost:3000). Internet access is needed for feeds and map tiles. A browser with WebGL 2 is required for the interactive map.

## Exploring the dashboard

- On desktop, select a card to read its details in the floating panel. Collapse the panel for more map space. On phones and portrait tablets, tap or swipe up on the summary above the toolbar. Swipe down on its handle to dismiss it. The shortcut below the mobile header opens the most recently enabled traffic, flight or energy layer’s list.
- Select a city marker to see nearby observations and an hourly forecast. Select the bounds icon to fit the whole country including Bornholm. Narrow phones initially focus on the mainland, Funen and Zealand.
- Search with Ctrl+K or Cmd+K, then use the arrow keys and Enter. Results include cities, municipalities, statistics, transport, power plants, airports, road reports and news. Selecting a feature enables its layer.
- Choose **Fly og lufthavne → BLL → Afgange** or **Ankomster** and select a flight. **LIVE** locates a matched aircraft. **Rute** shows the scheduled connection between the two airports. **Lufthavn** locates just the known airport. **I luften** lists current aircraft in the regional feed, including aircraft without a timetable match.
- Select a vehicle in **Tog og busser** to see its estimated position and available journey. Select a stop to zoom in, then **Hele ruten** to return. **Trafikmeldinger** contains separate service notices.
- Choose a road event in **Vejmeldinger** or a site in **El og energi → Vindparker** or **Solparker** to locate it on the map. On a phone, the button below the header takes you back to the list and keeps your filters.
- In the price chart, choose DK1 or DK2 and drag or use the arrow keys. The initial zone follows the selected city. Prices are in øre/kWh before VAT, fees and tariffs. A missing measurement leaves a gap.
- Open the status next to the logo to see feed times and partial coverage. Display times use Europe/Copenhagen. Your selected city, map style and layer choices are stored in this browser.
- Warning status is shown only while online with a successful DMI check from the last five minutes. If a check fails or expires, the weather panel links to DMI for the latest warnings.

## Danmark i tal

Select **Statistik** to compare all 98 municipalities. This temporarily hides your live layers. Select **Statistik** again to restore them. On phones, the summary above the dock opens the chart, search, estimates and rankings. The top right map button opens **Korttype og filtre**.

Search for a place, municipal code or indicator, including combinations such as `ledighed Billund`, `530 indkomst` and `skov Kolding`. Click a municipality or a ranked row to locate it. Use the chart or its arrow keys to change the map date. Select **Hele landet** to return. **Klima og miljø** adds the national emissions series and four environmental maps. Searching for `CO2` opens this section directly.

The [Statistics Denmark API](https://www.dst.dk/da/Statistik/hjaelp-til-statistikbanken/api) publishes dated observations. The app reads the available periods and resolves JSON-stat cells by dimension code. Each fixed table has its own hourly server cache. The map uses consistent thresholds across time. Gray areas have no published value and are excluded from the ranking.

| Statistic | Source and calculation |
| --- | --- |
| Population and annual change | [FOLK1AM](https://www.statistikbanken.dk/FOLK1AM) on the first day of each month. Growth compares the same month one year earlier. |
| Registered unemployment | [AUP01](https://www.statistikbanken.dk/AUP01) full-time equivalents as a percentage of the labour force. These are preliminary monthly figures without seasonal adjustment. |
| Disposable income | [INDKP101](https://www.statistikbanken.dk/INDKP101) annual mean per person aged 15 or older in current DKK, unit 116, income type 100. |
| Births, deaths and domestic moves | [BEV22](https://www.statistikbanken.dk/BEV22) provisional counts summed across sexes over four consecutive quarters. Moves use arrivals from other municipalities. The national count includes Christiansø, which is outside the 98 municipalities. |
| Forest and open nature | [AREALDK2](https://www.statistikbanken.dk/AREALDK2) percentage of land area. Forest is E, open nature is the sum of F1 and F2. The national total includes non-cadastral areas. Changes compare consecutive survey years, which can be several years apart. |
| Electric car share | [BIL54](https://www.statistikbanken.dk/BIL54) electric passenger cars divided by the total passenger car fleet in households and businesses at month end. Plug-in hybrids are excluded from the numerator. |
| Groundwater | [VANDIND](https://www.statistikbanken.dk/VANDIND) groundwater extracted by public waterworks in millions of cubic metres. The latest two years are provisional. |
| Greenhouse gases | [TEMA9007](https://www.statistikbanken.dk/TEMA9007) unit 438, emissions in Denmark in millions of tonnes of CO₂ equivalent. The national series excludes CO₂ from biomass combustion and LULUCF. It is never apportioned to municipalities. |

The counters marked **Skøn** divide a published total by the actual length of its reference year or four quarters and multiply by the elapsed time since Danish midnight or New Year. These are constant-rate estimates. The annual emissions report is rounded to whole millions of tonnes. The counters always use the latest complete period available, independently of chart selection. They stop after two further reporting intervals without an update.

### 3D map

Statistics open as raised columns. Colours follow the published bands, and height runs linearly from the lowest to the highest municipality across the visible periods. Use **3D** in the map controls to switch to the flat map, and the button below it (or a right mouse drag, or two fingers) to turn it.

### Map asset and attribution

Statistical data © Danmarks Statistik. Municipality boundaries © Klimadatastyrelsen, [DAGI](https://datafordeler.dk/vejledning/brugervilkaar/kds-geografiske-data/), obtained from [Vejdirektoratet’s public map service](https://kort.vd.dk/server/rest/services/Grunddata/Danmarks_Administrative_Geografiske_Inddelinger/MapServer/7) in December 2026. Data and boundaries are adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The map simplifies shared boundaries to approximately 110 m and omits small islets, so use it for visual comparisons only.

The processed geometry is fetched only in statistics mode. To regenerate it and the matching search index, run `node scripts/municipalities.mjs /path/to/mapshaper/bin/mapshaper` with the CLI from mapshaper 0.8.25. An optional second argument supplies a saved DAGI GeoJSON export with the same fields and 98 current municipalities. Mapshaper is only needed for updating the checked-in assets.

## Ships

**Skibe** shows live positions from [Open Waters AIS](https://openwaters.io/ais/), which combines AISHub, coastal authorities and volunteer receivers. It is free without an account for non-commercial use, and needs a paid plan once a project earns money. The browser asks it directly once a minute while the layer, the ship page or the search is open, so Open Waters sees the visitor's IP address. Positions are usually a few minutes old, coverage has gaps, and nothing here is for navigation. Selecting a ship draws up to six hours of its track.

If the live source is down, the map falls back to a recorded day from the [Danish Maritime Authority's archive](http://aisdata.ais.dk/) at the present time of day, and says so on the map. Prepare that recording with:

```sh
npm run ships              # newest published day
npm run ships 2026-12-19   # a specific day
```

The script streams about 600 MB and keeps roughly 14 MB in `data/ships`, which Git ignores. Without it the layer reports that ship data is unavailable during an outage. Pleasure craft, sailing boats and military vessels are left out of both sources.

Scheduled ferries are separate: Rejseplanen's calculated positions appear under **Tog & bus**.

## News

**Nyheder** opens a separate reading page over the map, with a front page and one list per topic. Headlines and topics come from [Wallnot](https://wallnot.dk/), which lists articles without a paywall. Short summaries are added where DR, Politiken, Berlingske or Information publish them in their open feeds. If Wallnot fails, the page shows DR's domestic feed and says that the list may be incomplete.

## Data

| View | Source and interpretation |
| --- | --- |
| Weather | DMI observations from the nearest reporting station within 30 km and separate DMI warning data. Icons and hourly weather use [MET Norway Locationforecast](https://api.met.no/weatherapi/locationforecast/2.0/documentation), rounded and labelled in Danish under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). When no nearby observation is available, a forecast can replace it. |
| Electricity | Energinet DayAheadPrices for each delivery quarter and PowerSystemRightNow for estimated production, wind and solar share, emissions and cross-border flows. |
| Infrastructure | Wind farm data comes from Energistyrelsen, Vindmølleindustrien and 4C Offshore. OpenStreetMap supplies solar parks, metro and light rail routes. These map features are static. |
| Transport | Rejseplanen calculates vehicle positions and limits the number of results. Static network lines show metro and light rail. Road events come from Vejdirektoratet. |
| Flights | [adsb.lol](https://adsb.lol/) positions around Denmark, with typical callsign routes from [adsbdb](https://www.adsbdb.com/). Timetables come from [Copenhagen](https://www.cph.dk/), [Billund](https://www.bll.dk/) and [Aarhus](https://www.aar.dk/flytider/). The selected [OurAirports](https://ourairports.com/data/) coordinates are public domain. |
| News and markets | Danish headlines from Wallnot, with DR RSS as a fallback. Yahoo Finance quotes may be delayed. Changes compare each quote with the previous trading close. |

The Next.js API routes fetch and cache public sources. Browser clients share cached data through SWR. Some upstream services have no stability guarantee, so failures and incomplete coverage are surfaced separately. The MapLibre map loads OpenFreeMap/OpenStreetMap or Esri imagery directly, with CARTO raster tiles as a fallback for unavailable vector styles.

The flight board looks for a unique operator and flight number or published alias near the scheduled or estimated time. It discards stale positions, conflicting routes and ambiguous matches. Aircraft can use different radio callsigns or leave regional coverage. The dashed line connects scheduled airports and does not show a measured flight path. Only the aircraft icon represents a reported position.

## Design

The editable [design canvas](taste/spacexsi/index.html) records the type, colors, motion and component examples measured from [spacexsi.com](https://spacexsi.com/). The reference capture stays local and is excluded from Git. The app serves Geist and Archivo with their SIL Open Font Licenses in [public/fonts](public/fonts).

The mobile dock uses the visible browser height and leaves space above the bottom edge. Floating controls use a frosted background with rounded corners. Browsers without backdrop blur and devices requesting reduced transparency or higher contrast get solid surfaces. The weather horizon is drawn locally and respects reduced motion.

## Checks

```bash
npm test
npm run lint
npx tsc --noEmit
npm run build
```

The Node tests use deterministic fixtures. Live feed availability can change independently of the test results.

## License

MIT
