'use client'

import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react'
import maplibregl from 'maplibre-gl'
import type { GeoJSON } from 'geojson'
import { Wind, Sun, X, AlertTriangle } from 'lucide-react'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { useWeather } from '@/lib/hooks/useWeather'
import { useShips } from '@/lib/hooks/useShips'
import { dateLabel } from '@/lib/display'
import { useVehicles } from '@/lib/hooks/useVehicles'
import { useJourney } from '@/lib/hooks/useJourney'
import { useRoadTraffic } from '@/lib/hooks/useRoadTraffic'
import { useFlightTracking } from '@/lib/hooks/useFlightTracking'
import { useAirportBoard } from '@/lib/hooks/useAirportBoard'
import { boardKey } from '@/lib/boardDisplay'
import { matchBoardFlight, type BoardSelection } from '@/lib/flightNavigation'
import { BoardRoute } from './BoardRoute'
import { WIND_TURBINES_GEOJSON } from '@/lib/data/wind-turbines'
import { METRO_LINES_GEOJSON } from '@/lib/data/metro-lines'
import { SOLAR_PARKS_GEOJSON } from '@/lib/data/solar-parks'
import { JourneyPanel } from '@/components/map/JourneyPanel'
import { FlightPanel } from '@/components/map/FlightPanel'
import { CityMarkers } from './CityMarkers'
import { MunicipalityLayer } from './MunicipalityLayer'
import { ShipLayer, shipLayer } from './ShipLayer'
import type { StatControls } from '@/lib/hooks/useStatistics'
import { planeCanvas, planeIcon } from '@/lib/map/planeIcon'
import { roadLocation, selectedIncident } from '@/lib/roads'
import type { RoadKey } from '@/lib/types/roadtraffic'
import { observeViewport } from '@/lib/map/viewport'
import type { CityWeather } from '@/lib/hooks/useCityWeather'
import { CollapseChevron } from '@/components/map/CollapseChevron'
import { createSourceAnimator, type SourceAnimator } from '@/lib/map/animateSource'
import { getBaseStyle, MAP_FONT, PLACE_NAME, type MapStyle } from '@/lib/map/baseStyles'
import { placeName, roadTitle, siteName, sourceTime } from '@/lib/i18n/source'
import { useDanishSource, useLocale, useText } from '@/components/LocaleProvider'

export type { MapStyle } from '@/lib/map/baseStyles'
import type { JourneyStop, VehicleType } from '@/lib/types/transport'
import type { AirportCode } from '@/lib/types/flights'
import { VEHICLE_TYPES, TYPE_COLOR, VEHICLE_COLOR_EXPR, ROAD_CATEGORIES, ROAD_COLOR_EXPR } from '@/lib/map/palette'

type TurbineProps = { name: string; capacity_mw: number; turbines: number; year: number }
type SolarProps = { name: string; capacity_mw: number; year: number | null }

type PopupInfo =
  | ({ kind: 'turbine' } & TurbineProps)
  | ({ kind: 'solar' } & SolarProps)
  | { kind: 'vehicle'; jid: string; name: string; type: VehicleType; destination: string }
  | ({ kind: 'road' } & RoadKey)

// One selection at a time — clicking a vehicle or a flight clears the other;
// closing the popup clears this too. This is the extension point future
// programmatic-selection features (e.g. search) will drive.
type Selected = { kind: 'vehicle'; jid: string; stop?: JourneyStop } | { kind: 'flight'; id: string }
  | { kind: 'board'; selection: BoardSelection }
  | { kind: 'ship'; id: number }
  | { kind: 'point'; label: string; lon: number; lat: number } | null

// Search (and any future programmatic caller) drives the map through this
// single handle — same PopupInfo/`selected` state the click handlers set, so
// selecting a search result opens exactly what clicking the feature would.
// Vehicle targets carry name/type/destination directly (not just an id)
// because the map's own vehicle data is viewport-scoped (`useVehicles(bbox)`)
// — a focus-time lookup by id would miss anything outside the current view,
// which is the common case right after a search. Flights don't need this:
// `useFlights()` is unscoped, so the flight branch below re-derives live
// aircraft data from it by id, same as the existing click handler does.
export type FocusTarget =
  | { kind: 'vehicle'; jid: string; lon: number; lat: number; name: string; type: VehicleType; destination: string }
  /** `board` is set when it was opened from Copenhagen's estimated arrivals or departures. */
  | { kind: 'flight'; id: string; lon: number; lat: number; board?: { airport: AirportCode; direction: 'A' | 'D' } }
  | { kind: 'ship'; id: number; lon: number; lat: number }
  | { kind: 'turbine'; lon: number; lat: number; props: TurbineProps }
  | { kind: 'solar'; lon: number; lat: number; props: SolarProps }
  | { kind: 'road'; lon: number; lat: number; props: RoadKey }
  | { kind: 'point'; lon: number; lat: number; zoom?: number; label?: AirportCode }
  | { kind: 'board'; selection: BoardSelection }

export interface DenmarkMapHandle {
  focus(target: FocusTarget): void
  home(): void
  clear(): void
  zoom(direction: 1 | -1): void
  /** Turns a tilted statistics map an eighth of a circle. */
  rotate(): void
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
}

export type LayerType = 'weather' | 'energy' | 'transport' | 'roadtraffic' | 'flights' | 'ships'

interface Props {
  statistics?: StatControls & { columns: boolean }
  activeLayers: Set<LayerType>
  mapStyle: MapStyle
  vehicleTypes: Set<VehicleType>
  roadCategories: Set<string>
  onVehicleTypeToggle: (type: VehicleType) => void
  cities: CityWeather[]
  selectedCity: string
  onCitySelect: (name: string) => void
  onDeselect: () => void
  onRoadCategoryToggle: (category: string) => void
}

const DENMARK_CENTER: [number, number] = [10.5, 56.3]
const DENMARK_ZOOM = 6
const EMPTY_FC: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] }

// Shared base paint values for the four dimmable circle/label layers — the
// selection-emphasis effect restores these exact constants on deselect
// instead of a second hardcoded copy that could drift from the layer defs.
const BASE_CIRCLE_OPACITY = 0.82
// Subtle focus effect: unselected markers stay clearly legible — the selected
// feature pops via full opacity + radius bump, not by blacking out the rest.
const DIMMED_OPACITY = 0.55
const DIMMED_TEXT_OPACITY = 0.6
// Zoom-interpolated radius shared by turbine/vehicle/road circles.
const RADIUS_STOPS: [zoom: number, radius: number][] = [[5, 2.8], [7, 4], [9, 6], [12, 8]]
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const CIRCLE_RADIUS_EXPR: any[] = ['interpolate', ['linear'], ['zoom'], ...RADIUS_STOPS.flat()]
const FLIGHT_SIZE = 0.65
// Marker colors shared by their map layer, info-card icon and legend swatch.
const TURBINE_COLOR = '#4ade80'
const SOLAR_COLOR = '#facc15'

// MapLibre requires a zoom ("interpolate"/"step") subexpression to be the
// TOP-LEVEL expression — it can't be nested inside `case`/`+`/etc, even
// once. So the selected-feature radius bump can't wrap CIRCLE_RADIUS_EXPR;
// it has to rebuild the same interpolate with a per-stop `case` as the
// bumped/unbumped value, using RADIUS_STOPS as the single source of truth
// so it can never drift from CIRCLE_RADIUS_EXPR's own stops.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function bumpedRadiusExpr(matchExpr: any[], bump: number): any[] {
  return [
    'interpolate', ['linear'], ['zoom'],
    ...RADIUS_STOPS.flatMap(([zoom, radius]) => [zoom, ['case', matchExpr, radius + bump, radius]]),
  ]
}

// Base styles live in lib/map/baseStyles.ts — OpenFreeMap vector for
// light/dark (railways + the road hierarchy the old Carto rasters lacked),
// ESRI raster for satellite, Carto raster as offline fallback. Switching
// styles replaces the WHOLE style (map.setStyle), which wipes our data
// sources/layers — addDataLayers() re-adds them on every style.load.

export const DenmarkMap = forwardRef<DenmarkMapHandle, Props>(function DenmarkMap({
  activeLayers, mapStyle, statistics,
  vehicleTypes, roadCategories,
  onVehicleTypeToggle, onRoadCategoryToggle,
  cities, selectedCity, onCitySelect, onDeselect,
}, ref) {
  const locale = useLocale()
  const danish = useDanishSource()
  const { map: t, roads, roadCategories: roadCategoryNames, shell, inDanish } = useText()
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const viewportRef = useRef<ReturnType<typeof observeViewport> | null>(null)
  const [mapReady, setMapReady] = useState<maplibregl.Map | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const pendingFocus = useRef<FocusTarget | null>(null)
  const focusRef = useRef<DenmarkMapHandle['focus'] | null>(null)
  const [marker, setMarker] = useState<[number, number] | null>(null)
  const [popupInfo, setPopupInfo] = useState<PopupInfo | null>(null)
  const setPopupRef = useRef(setPopupInfo)
  useEffect(() => { setPopupRef.current = setPopupInfo }, [])
  // Collapse state for the turbine/road/solar info card. Reset to open
  // whenever a fresh feature is selected so a new card never opens collapsed.
  const [cardOpen, setCardOpen] = useState(true)
  useEffect(() => { if (popupInfo) setCardOpen(true) }, [popupInfo])
  const [selected, setSelected] = useState<Selected>(null)
  const setSelectedRef = useRef(setSelected)
  useEffect(() => { setSelectedRef.current = setSelected }, [])
  const [vehicleBbox, setVehicleBbox] = useState<{ minLon: number; maxLon: number; minLat: number; maxLat: number } | undefined>(undefined)
  // "already fitBounds-ed for this selection" guard — keyed by kind+id so
  // switching selections (or reselecting after a deselect) fits again, but
  // data polls for the SAME selection don't re-fit.
  const fittedKeyRef = useRef<string | null>(null)
  const vehicleSpot = useRef<{ jid: string; center: [number, number] } | null>(null)
  // Position tweening between polls — created in the map's load handler
  // (after their sources exist), disposed before map.remove().
  const vehicleAnimRef = useRef<SourceAnimator | null>(null)
  const flightAnimRef = useRef<SourceAnimator | null>(null)

  const weather = useWeather()
  const sea = useShips(activeLayers.has('ships'), 60_000)
  const transport = useVehicles(vehicleBbox, activeLayers.has('transport'))
  const road = useRoadTraffic()
  const weatherData = weather.error ? undefined : weather.data
  const vehicleData = transport.error ? undefined : transport.data
  const roadTrafficData = road.error ? undefined : road.data
  const roadFeature = popupInfo?.kind === 'road'
    ? selectedIncident(roadTrafficData?.data?.features, popupInfo) : undefined
  const incident = roadFeature?.properties
  const title = incident && roadTitle(incident.title, locale)
  const [begins, ends] = [incident?.beginPeriod, incident?.endPeriod].map(time => time ? sourceTime(time, locale) : null)
  const { data: journeyData, isLoading: journeyLoading } = useJourney(selected?.kind === 'vehicle' ? selected.jid : null)
  const flights = useFlightTracking(activeLayers.has('flights'))
  const flightsData = flights.live
  const requested = selected?.kind === 'board' ? selected.selection : null
  const updates = useAirportBoard(requested?.airport ?? 'CPH', requested?.direction ?? 'D', !!requested)
  const boardSelection = useMemo(() => {
    if (!requested) return null
    const key = boardKey(requested)
    const flight = updates.data?.data?.flights.find(item => boardKey({ ...requested, flight: item }) === key)
    return flight ? { ...requested, flight } : null
  }, [requested, updates.data])
  const tracked = boardSelection && !updates.error ? matchBoardFlight(boardSelection, flights.live, flights.now) : null
  const selectedFlight = selected?.kind === 'flight' ? flightsData?.aircraft.find(a => a.id === selected.id) : null
  const highlighted = selectedFlight ?? tracked
  const trackedId = highlighted?.id
  const flightLabel = requested?.flight.flightNo || highlighted?.callsign
  const dismissRef = useRef(onDeselect)
  dismissRef.current = onDeselect
  useEffect(() => {
    if (!pendingFocus.current && !popupInfo && !selected) onDeselect()
  }, [popupInfo, selected, onDeselect])

  // Latest filter sets + enable callbacks, reachable from the map's `load`
  // closure and the selection helpers below without stale captures.
  const vehicleTypesRef = useRef(vehicleTypes)
  vehicleTypesRef.current = vehicleTypes
  const roadCategoriesRef = useRef(roadCategories)
  roadCategoriesRef.current = roadCategories
  const onVehicleTypeToggleRef = useRef(onVehicleTypeToggle)
  onVehicleTypeToggleRef.current = onVehicleTypeToggle
  const onRoadCategoryToggleRef = useRef(onRoadCategoryToggle)
  onRoadCategoryToggleRef.current = onRoadCategoryToggle

  // ── Shared selection helpers — click handlers AND focus() (the search
  // modal's entry point) both funnel through these, so selecting a result
  // opens exactly what clicking the feature would. Refs keep these callable
  // from the map's `load` closure (registered once) without stale state.
  // Selecting a feature whose type/category is filtered out (only reachable
  // via search focus — hidden dots can't be clicked) re-enables that filter,
  // otherwise the cleanup effect would instantly close the fresh selection.
  const selectVehicle = (jid: string, name: string, type: VehicleType, destination: string) => {
    // Otherwise the opening card would fit the whole country again.
    viewportRef.current?.leaveOverview()
    // Clicking the same vehicle again brings its route back into view.
    fittedKeyRef.current = null
    if (!vehicleTypesRef.current.has(type)) onVehicleTypeToggleRef.current(type)
    setPopupRef.current({ kind: 'vehicle', jid, name, type, destination })
    setSelectedRef.current({ kind: 'vehicle', jid })
  }
  const selectFlight = (id: string) => {
    setPopupRef.current(null)
    setSelectedRef.current({ kind: 'flight', id })
  }
  const selectSolar = (props: SolarProps) => {
    setPopupRef.current({ kind: 'solar', ...props })
    setSelectedRef.current(null)
  }
  const selectTurbine = (props: TurbineProps) => {
    setPopupRef.current({ kind: 'turbine', ...props })
    setSelectedRef.current(null)
  }
  const selectRoad = ({ category, featureId }: RoadKey) => {
    if (!roadCategoriesRef.current.has(category)) onRoadCategoryToggleRef.current(category)
    setPopupRef.current({ kind: 'road', category, featureId })
    setSelectedRef.current(null)
  }

  useImperativeHandle(ref, () => ({
    clear() {
      pendingFocus.current = null
      setPopupInfo(null)
      setSelected(null)
    },
    home() {
      pendingFocus.current = null
      setPopupInfo(null)
      setSelected(null)
      viewportRef.current?.home()
    },
    zoom(direction) {
      viewportRef.current?.leaveOverview()
      const map = mapRef.current
      if (map) map.zoomTo(map.getZoom() + direction, { duration: 230 })
    },
    rotate() {
      viewportRef.current?.leaveOverview()
      const map = mapRef.current
      if (map) map.easeTo({ bearing: map.getBearing() + 45, duration: 450 })
    },
    focus(target) {
      const map = mapRef.current
      if (!map || !map.getSource('journey-stops')) {
        pendingFocus.current = target
        focusRef.current = this.focus
        return
      }
      pendingFocus.current = null
      viewportRef.current?.leaveOverview()
      fittedKeyRef.current = null
      if (target.kind === 'board') {
        setPopupRef.current(null)
        setMarker(null)
        setSelectedRef.current(target)
        return
      }
      setMarker([target.lon, target.lat])
      const flyTo = (lon: number, lat: number, zoom: number) =>
        map.flyTo({ center: [lon, lat], zoom: Math.max(map.getZoom(), zoom), pitch: 0, bearing: 0, duration: 550 })

      switch (target.kind) {
        case 'vehicle':
          // The route decides the view. Without one, go to the vehicle itself.
          vehicleSpot.current = { jid: target.jid, center: [target.lon, target.lat] }
          selectVehicle(target.jid, target.name, target.type, target.destination)
          break
        case 'flight':
          flyTo(target.lon, target.lat, 9)
          selectFlight(target.id)
          break
        case 'ship':
          flyTo(target.lon, target.lat, 10)
          setPopupRef.current(null)
          setSelectedRef.current({ kind: 'ship', id: target.id })
          break
        case 'turbine':
          flyTo(target.lon, target.lat, 10)
          selectTurbine(target.props)
          break
        case 'solar':
          flyTo(target.lon, target.lat, 10)
          selectSolar(target.props)
          break
        case 'road':
          flyTo(target.lon, target.lat, 12)
          selectRoad(target.props)
          break
        case 'point':
          map.flyTo({ center: [target.lon, target.lat], zoom: target.zoom ?? 11, pitch: 0, bearing: 0, duration: 550 })
          setPopupRef.current(null)
          setSelectedRef.current(target.label ? { ...target, label: target.label } : null)
          break
      }
    },
  }), [])

  // Style tracking for setStyle-based switching. mapStyleRef carries the
  // prop into the once-only init effect; appliedStyleRef prevents the
  // switch effect from re-applying the style the map was created with.
  const mapStyleRef = useRef(mapStyle)
  mapStyleRef.current = mapStyle
  const appliedStyleRef = useRef<MapStyle | null>(null)
  // Bumped after a style switch re-adds the data layers — every effect that
  // writes source data / layer state depends on it, so filters, visibility,
  // selection emphasis and feature data all re-apply to the fresh layers.
  const [styleEpoch, setStyleEpoch] = useState(0)
  const placeFilters = useRef<{ id: string; filter?: maplibregl.FilterSpecification }[]>([])
  useEffect(() => {
    // A style swap briefly removes all data sources, just like initial load.
    if (mapReady?.getSource('journey-stops') && pendingFocus.current) {
      focusRef.current?.(pendingFocus.current)
    }
  }, [mapReady, styleEpoch])

  // All app data sources/layers. Called on first load AND after every
  // map.setStyle (a style swap wipes user-added sources/layers). Event
  // handlers are NOT registered here — map.on(...) survives setStyle.
  // Guarded so overlapping style.load events can't double-add.
  const addDataLayers = (map: maplibregl.Map) => {
    if (map.getSource('weather-stations')) return

    placeFilters.current = map.getStyle().layers.flatMap((layer: maplibregl.LayerSpecification) =>
      layer.type === 'symbol' && layer['source-layer'] === 'place'
        ? [{ id: layer.id, filter: layer.filter }] : [])

    // ── Weather labels ──────────────────────────────────────────────────────
    map.addSource('weather-stations', { type: 'geojson', data: EMPTY_FC })
    map.addLayer({
      id: 'weather-labels',
      minzoom: 8.5,
      type: 'symbol',
      source: 'weather-stations',
      layout: {
        'text-field': ['concat', ['to-string', ['round', ['get', 'temperature']]], '°'],
        'text-font': MAP_FONT,
        'text-size': 16,
        'text-anchor': 'center',
        'text-padding': 10,
      },
      paint: {
        'text-color': '#ffffff',
        'text-halo-color': 'rgba(0,0,0,0.9)',
        'text-halo-width': 2,
      },
    })

    // ── Wind turbines — simple green dots ───────────────────────────────────
    map.addSource('wind-turbines', { type: 'geojson', data: WIND_TURBINES_GEOJSON })
    map.addLayer({
      id: 'turbine-circles',
      type: 'circle',
      source: 'wind-turbines',
      paint: {
        'circle-radius': CIRCLE_RADIUS_EXPR,
        'circle-color': TURBINE_COLOR,
        'circle-opacity': BASE_CIRCLE_OPACITY,
        'circle-stroke-width': 1.5,
        'circle-stroke-color': 'rgba(255,255,255,0.35)',
      },
    })

    // ── Solar parks — amber dots, sibling of turbines under the energy layer ─
    map.addSource('solar-parks', { type: 'geojson', data: SOLAR_PARKS_GEOJSON })
    map.addLayer({
      id: 'solar-circles',
      type: 'circle',
      source: 'solar-parks',
      paint: {
        'circle-radius': CIRCLE_RADIUS_EXPR,
        'circle-color': SOLAR_COLOR,
        'circle-opacity': BASE_CIRCLE_OPACITY,
        'circle-stroke-width': 1.5,
        'circle-stroke-color': 'rgba(255,255,255,0.35)',
      },
    })

    // ── Metro & letbane network — static line overlay ───────────────────────
    // The vector basemap only carries transit geometry from ~z11 and never at
    // country zoom, and Rejseplanen has NO live metro positions — so the
    // driverless metro (and letbane) is drawn from a baked OSM dataset as its
    // own always-on lines, visible at every zoom like the bus dots. A dark
    // casing lifts the colored line off the dark tiles.
    map.addSource('metro-lines', { type: 'geojson', data: METRO_LINES_GEOJSON })
    map.addLayer({
      id: 'metro-lines-casing',
      type: 'line',
      source: 'metro-lines',
      paint: {
        'line-color': '#000000',
        'line-opacity': 0.5,
        'line-width': ['interpolate', ['linear'], ['zoom'], 6, 2.5, 11, 4, 16, 8],
      },
      layout: { 'line-cap': 'round', 'line-join': 'round' },
    })
    map.addLayer({
      id: 'metro-lines',
      type: 'line',
      source: 'metro-lines',
      paint: {
        'line-color': ['get', 'color'],
        'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1.5, 11, 2.5, 16, 5],
      },
      layout: { 'line-cap': 'round', 'line-join': 'round' },
    })

    // ── Selected journey — route line + stop dots (beneath vehicle dots) ────
    map.addSource('journey-route', { type: 'geojson', data: EMPTY_FC })
    map.addSource('journey-stops', { type: 'geojson', data: EMPTY_FC })

    // Dark casing under the route line — gives it definition on the light
    // and satellite tiles; blends invisibly into the dark tiles.
    map.addLayer({
      id: 'journey-route-casing',
      type: 'line',
      source: 'journey-route',
      paint: {
        'line-color': '#000000',
        'line-width': 7,
        'line-opacity': ['case', ['==', ['get', 'phase'], 'ahead'], 0.18, 0.35],
      },
      layout: { 'line-cap': 'round', 'line-join': 'round' },
    })
    map.addLayer({
      id: 'journey-route',
      type: 'line',
      source: 'journey-route',
      paint: {
        'line-color': ['get', 'color'],
        'line-width': 4,
        // Traveled portion (or the whole flight's origin->plane leg) full
        // opacity; the portion ahead dims — set on features via `phase`.
        'line-opacity': ['case', ['==', ['get', 'phase'], 'ahead'], 0.55, 0.9],
      },
      layout: { 'line-cap': 'round', 'line-join': 'round' },
    })
    map.addLayer({
      id: 'journey-stops',
      type: 'circle',
      source: 'journey-stops',
      paint: {
        'circle-radius': 4,
        'circle-color': '#ffffff',
        'circle-stroke-width': 2,
        'circle-stroke-color': ['get', 'color'],
      },
    })

    map.addSource('board-connection', { type: 'geojson', data: EMPTY_FC })
    map.addLayer({
      id: 'scheduled-connection', type: 'line', source: 'board-connection',
      paint: { 'line-width': 2.5, 'line-color': '#347cff', 'line-dasharray': [3, 2] },
    })

    // ── Live vehicles — coloured dots ───────────────────────────────────────
    map.addSource('vehicles', { type: 'geojson', data: EMPTY_FC })
    // Tween duration == the 30s poll interval, so a dot is still gliding when
    // the next snapshot lands. An earlier 25s tween left a ~5s frozen gap
    // every cycle, which read as stop-start motion. Overshoot is safe: an
    // early snapshot just restarts the tween from the current rendered
    // position. Animators are created once — they survive style switches
    // (getSource is resolved per frame).
    if (!vehicleAnimRef.current) {
      vehicleAnimRef.current = createSourceAnimator(map, 'vehicles', { durationMs: 30_000 })
    }
    map.addLayer({
      id: 'vehicle-circles',
      type: 'circle',
      source: 'vehicles',
      paint: {
        'circle-radius': CIRCLE_RADIUS_EXPR,
        'circle-color': VEHICLE_COLOR_EXPR,
        'circle-opacity': BASE_CIRCLE_OPACITY,
        'circle-stroke-width': 1.5,
        'circle-stroke-color': 'rgba(255,255,255,0.35)',
      },
    })

    // ── Road traffic ────────────────────────────────────────────────────────
    map.addSource('road-traffic', { type: 'geojson', data: EMPTY_FC })
    map.addLayer({
      id: 'road-circles',
      type: 'circle',
      source: 'road-traffic',
      paint: {
        'circle-radius': CIRCLE_RADIUS_EXPR,
        'circle-color': ROAD_COLOR_EXPR,
        'circle-opacity': BASE_CIRCLE_OPACITY,
        'circle-stroke-width': 1.5,
        'circle-stroke-color': 'rgba(255,255,255,0.35)',
      },
    })

    // ── Live aircraft — ADS-B positions over Denmark ────────────────────────
    map.addImage('aircraft', planeIcon(), { pixelRatio: 2 })
    map.addSource('flights', { type: 'geojson', data: EMPTY_FC })
    // 15s flight poll → 15s tween, matching vehicles: no idle gap between
    // the end of one glide and the arrival of the next snapshot.
    if (!flightAnimRef.current) {
      flightAnimRef.current = createSourceAnimator(map, 'flights', { durationMs: 15_000 })
    }
    map.addLayer({
      id: 'flight-icons',
      type: 'symbol',
      source: 'flights',
      layout: {
        'icon-image': 'aircraft',
        'icon-size': FLIGHT_SIZE,
        'icon-rotate': ['get', 'heading'],
        'icon-rotation-alignment': 'map',
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    })
  }

  // ── Init map once ──────────────────────────────────────────────────────────
  // Async: the vector base style JSON is fetched (or falls back to raster)
  // before the map is constructed — MapLibre then needs no second style
  // pass on mount.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return
    let cancelled = false

    ;(async () => {
    const initialStyle = mapStyleRef.current
    const style = await getBaseStyle(initialStyle, locale)
    if (cancelled || !containerRef.current || !frameRef.current || mapRef.current) return
    appliedStyleRef.current = initialStyle

    const map = new maplibregl.Map({
      container: containerRef.current,
      style,
      center: DENMARK_CENTER,
      zoom: DENMARK_ZOOM,
      minZoom: 0,
      maxPitch: 65,
      renderWorldCopies: false,
      maxZoom: 16,
      attributionControl: false,
      locale: { 'AttributionControl.ToggleAttribution': t.showSources, 'Map.Title': t.title },
    })

    viewportRef.current = observeViewport(map, frameRef.current)
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right')
    // MapLibre folds the credits on the first drag. On a small screen fold
    // them after five seconds too, as OpenStreetMap's guidelines allow.
    map.once('load', () => {
      if (!window.matchMedia('(max-width: 899px), (max-height: 530px)').matches) return
      setTimeout(() => {
        const credits = map.getContainer().querySelector('.maplibregl-ctrl-attrib')
        credits?.classList.remove('maplibregl-compact-show')
        credits?.removeAttribute('open')
      }, 5000)
    })

    // Registered before 'load' — style/tile errors can fire pre-load. Having
    // ANY 'error' listener suppresses MapLibre's default console.error, so
    // transient tile fetch failures (flaky Esri satellite endpoint) drop to
    // debug while everything else still surfaces loudly.
    map.on('error', (e) => {
      const err = e.error
      const isTileNoise =
        err instanceof maplibregl.AJAXError ||
        /failed to fetch|networkerror|load failed|timeout|abort/i.test(err?.message ?? '')
      if (isTileNoise) console.debug('[map] tile/network error:', err?.message ?? err)
      else console.error('[map]', err)
    })

    // Sprite images resolve async after the first tiles render — MapLibre
    // warns per missing icon in that window. A registered handler downgrades
    // this to debug; the icons appear once the sprite arrives.
    map.on('styleimagemissing', (e) => console.debug('[map] style image pending:', e.id))

    map.on('load', () => {
      addDataLayers(map)

      // ── Click handlers — show React panel instead of MapLibre popup ─────────
      const actions = new Map<string, { maxZoom: number; handle: (feature: maplibregl.MapGeoJSONFeature) => void }>()
      const onLayerClick = (layerId: string, maxZoom: number, handle: (f: maplibregl.MapGeoJSONFeature) => void) => {
        actions.set(layerId, { maxZoom, handle })
        map.on('mouseenter', layerId, () => { map.getCanvas().style.cursor = 'pointer' })
        map.on('mouseleave', layerId, () => { map.getCanvas().style.cursor = '' })
      }

      onLayerClick('turbine-circles', 8, (f) => {
        const p = f.properties as { name: string; capacity_mw: number; turbines: number; year: number }
        selectTurbine({ name: p.name, capacity_mw: p.capacity_mw, turbines: p.turbines, year: p.year })
      })

      onLayerClick('solar-circles', 9, (f) => {
        const p = f.properties as { name: string; capacity_mw: number; year: number | null }
        selectSolar({ name: p.name, capacity_mw: p.capacity_mw, year: p.year ?? null })
      })

      onLayerClick('vehicle-circles', 9, (f) => {
        const p = f.properties as { jid: string; name: string; destination: string; type: VehicleType }
        selectVehicle(p.jid, p.name, p.type, p.destination ?? '')
      })

      onLayerClick('road-circles', 9, f => selectRoad(f.properties as RoadKey))

      onLayerClick('flight-icons', 10, (f) => {
        const p = f.properties as { id: string }
        // No popup card for flights — FlightPanel renders instead, driven by
        // `selected` + a live lookup into the flights SWR data (so it always
        // reflects the aircraft's current position/alt/speed, not a stale
        // click-time snapshot).
        selectFlight(p.id ?? '')
      })

      onLayerClick(shipLayer, 10, f => {
        setPopupRef.current(null)
        setSelectedRef.current({ kind: 'ship', id: Number(f.properties.id) })
      })

      // One hit test for all layers, so an overlapping road and train cannot
      // both open. Prefer direct hits and allow a finger-sized miss on touch.
      map.on('click', event => {
        dismissRef.current()
        const layers = [...actions.keys()].filter(id => map.getLayer(id))
        const { x, y } = event.point
        const hits = layers.length ? map.queryRenderedFeatures(event.point, { layers }) : []
        const touch = window.matchMedia('(pointer: coarse)').matches
        if (!hits.length && touch && layers.length) {
          const nearby = map.queryRenderedFeatures([[x - 13, y - 13], [x + 13, y + 13]], { layers })
          const distance = (f: maplibregl.MapGeoJSONFeature) =>
            f.geometry.type === 'Point' ? event.point.dist(map.project(f.geometry.coordinates as [number, number])) : Infinity
          hits.push(...nearby.sort((a, b) => distance(a) - distance(b)))
        }
        const feature = hits[0]
        const action = feature && actions.get(feature.layer.id)
        if (!action || feature.geometry.type !== 'Point') {
          setPopupRef.current(null)
          setSelectedRef.current(null)
          return
        }
        viewportRef.current?.leaveOverview()
        const zoom = Math.max(map.getZoom(), Math.min(action.maxZoom, map.getZoom() + 2))
        const location = feature.geometry.coordinates as [number, number]
        setMarker(location)
        // A vehicle's route decides the view as soon as it has loaded.
        if (feature.layer.id === 'vehicle-circles') vehicleSpot.current = { jid: String(feature.properties.jid), center: location }
        else map.flyTo({ center: location, zoom, duration: 450 })
        action.handle(feature)
      })

      const updateBbox = () => {
        const zoom = map.getZoom()
        if (zoom >= 10) {
          const b = map.getBounds()
          setVehicleBbox({ minLon: b.getWest(), maxLon: b.getEast(), minLat: b.getSouth(), maxLat: b.getNorth() })
        } else {
          setVehicleBbox(undefined)
        }
      }
      map.on('moveend', updateBbox)

      setMapReady(map)
    })

    mapRef.current = map
    })().catch(error => {
      if (!cancelled) {
        console.warn('[map] unable to initialise', error)
        setUnavailable(true)
      }
    })

    return () => {
      cancelled = true
      viewportRef.current?.dispose()
      viewportRef.current = null
      vehicleAnimRef.current?.dispose()
      vehicleAnimRef.current = null
      flightAnimRef.current?.dispose()
      flightAnimRef.current = null
      mapRef.current?.remove()
      mapRef.current = null
    }
  }, [locale, t])

  // ── Switch base style ──────────────────────────────────────────────────────
  // map.setStyle replaces everything, so after the new style loads the data
  // layers are re-added and styleEpoch re-runs every state-applying effect.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    if (appliedStyleRef.current === mapStyle) return
    appliedStyleRef.current = mapStyle
    let cancelled = false
    ;(async () => {
      const style = await getBaseStyle(mapStyle, locale)
      if (cancelled || mapRef.current !== map) return
      // diff: false is load-bearing. With diffing (the default), a
      // successful diff between two similar styles applies the delta —
      // which REMOVES our data layers — and never fires 'style.load', so
      // addDataLayers below would never run. A full swap always fires it.
      map.setStyle(style, { diff: false })
      map.once('style.load', () => {
        if (mapRef.current !== map) return
        addDataLayers(map)
        setStyleEpoch((e) => e + 1)
      })
    })()
    return () => { cancelled = true }
  }, [mapReady, mapStyle, locale])

  useEffect(() => {
    const stop = selected?.kind === 'vehicle' ? selected.stop : null
    if (!mapReady || !marker || !popupInfo || (popupInfo.kind === 'vehicle' && !stop)) return
    const ring = document.createElement('span')
    ring.className = 'selected-marker'
    ring.setAttribute('aria-hidden', 'true')
    const [lon, lat] = stop ? [stop.lon, stop.lat] : roadFeature?.geometry.coordinates ?? marker
    const highlight = new maplibregl.Marker({ element: ring }).setLngLat([lon, lat]).addTo(mapReady)
    return () => { highlight.remove() }
  }, [marker, mapReady, popupInfo, roadFeature, selected])

  useEffect(() => {
    if (!mapReady || selected?.kind !== 'point') return
    const label = document.createElement('span')
    label.className = 'airport-marker'
    label.textContent = selected.label
    const pin = new maplibregl.Marker({ element: label, anchor: 'bottom' })
      .setLngLat([selected.lon, selected.lat]).addTo(mapReady)
    return () => { pin.remove() }
  }, [mapReady, selected])

  // Use one marker for the callsign and the exact latest observation. The
  // ordinary aircraft layer interpolates previous snapshots between polls.
  useEffect(() => {
    if (!mapReady || !highlighted || !flightLabel) return
    const el = document.createElement('span')
    el.className = 'tracked-flight'
    const icon = planeCanvas()
    icon.style.transform = 'rotate(' + highlighted.heading + 'deg)'
    const label = document.createElement('b')
    label.textContent = flightLabel
    el.append(icon, label)
    const pin = new maplibregl.Marker({ element: el })
      .setLngLat([highlighted.lon, highlighted.lat]).addTo(mapReady)
    return () => { pin.remove() }
  }, [mapReady, highlighted, flightLabel])

  // ── Update weather stations ────────────────────────────────────────────────
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    const stations = weatherData?.data?.stations ?? []
    ;(map.getSource('weather-stations') as maplibregl.GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: stations
        .filter((s) => s.temperature !== undefined)
        .map((s) => ({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [s.lon, s.lat] },
          properties: { temperature: s.temperature!, stationId: s.stationId },
        })),
    })
  }, [mapReady, styleEpoch, weatherData])

  // ── Update vehicles — fed through the animator, not setData directly, so
  // dots glide to the fresh positions instead of teleporting each poll.
  // Keyed by jid: matches selection identity, so the emphasis paint
  // expressions keep matching mid-tween.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    const vehicles = activeLayers.has('transport') ? vehicleData?.data?.vehicles ?? [] : []
    vehicleAnimRef.current?.update(
      vehicles.map((v) => ({
        id: v.jid,
        lon: v.lon,
        lat: v.lat,
        properties: { id: v.id, jid: v.jid, name: v.name, type: v.type, destination: v.destination },
      }))
    )
  }, [mapReady, styleEpoch, vehicleData, activeLayers])

  // ── Fitted-key reset on deselect ───────────────────────────────────────────
  // The camera deliberately stays where it is when a selection closes (no
  // jump-back); only the "already fitted" guard resets, so reselecting the
  // same vehicle/flight after a close re-fits its route.
  useEffect(() => {
    if (selected === null) {
      fittedKeyRef.current = null
      viewportRef.current?.release()
    }
  }, [selected])

  // ── Selection emphasis — dim everything else while something is selected ──
  // The selected vehicle/flight's own layer keeps it at full opacity (+2px
  // radius) while dimming its siblings via a case-expression; every other
  // layer (turbines, roads, weather labels) dims uniformly. Deselecting
  // restores the shared base constants — MapLibre has no "reset paint prop".
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    if (!map.getLayer('vehicle-circles')) return

    if (selected !== null) {
      map.setPaintProperty('turbine-circles', 'circle-opacity', DIMMED_OPACITY)
      map.setPaintProperty('solar-circles', 'circle-opacity', DIMMED_OPACITY)
      map.setPaintProperty('road-circles', 'circle-opacity', DIMMED_OPACITY)
      map.setPaintProperty('weather-labels', 'text-opacity', DIMMED_TEXT_OPACITY)

      const vehicleJid = selected.kind === 'vehicle' ? selected.jid : ''
      map.setPaintProperty('vehicle-circles', 'circle-opacity', [
        'case', ['==', ['get', 'jid'], vehicleJid], 1, DIMMED_OPACITY,
      ])
      map.setPaintProperty(
        'vehicle-circles', 'circle-radius',
        bumpedRadiusExpr(['==', ['get', 'jid'], vehicleJid], 2)
      )

      map.setPaintProperty('flight-icons', 'icon-opacity', selected.kind === 'board' ? 0.18 : DIMMED_OPACITY)
    } else {
      map.setPaintProperty('turbine-circles', 'circle-opacity', BASE_CIRCLE_OPACITY)
      map.setPaintProperty('solar-circles', 'circle-opacity', BASE_CIRCLE_OPACITY)
      map.setPaintProperty('road-circles', 'circle-opacity', BASE_CIRCLE_OPACITY)
      map.setPaintProperty('weather-labels', 'text-opacity', 1)
      map.setPaintProperty('vehicle-circles', 'circle-opacity', BASE_CIRCLE_OPACITY)
      map.setPaintProperty('vehicle-circles', 'circle-radius', CIRCLE_RADIUS_EXPR)
      map.setPaintProperty('flight-icons', 'icon-opacity', 1)
    }
  }, [mapReady, styleEpoch, selected])

  // ── Update selected route (vehicle journey OR flight origin→plane→dest) ────
  // Both branches share the `journey-route` / `journey-stops` sources (they
  // are generic line+points sources) — a single effect owns both so they
  // can never clobber each other. Journeys fit once per selection. Flights
  // start at the observed position and can zoom out to the typical route.
  const FLIGHT_ROUTE_COLOR = '#4d8aff'

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return

    const clearRoute = () => {
      ;(map.getSource('journey-route') as maplibregl.GeoJSONSource | undefined)?.setData(EMPTY_FC)
      ;(map.getSource('journey-stops') as maplibregl.GeoJSONSource | undefined)?.setData(EMPTY_FC)
    }

    // Fits the given coordinates into the visible map area, panel-aware —
    // only called once per selection (see call sites' fittedKeyRef guard).
    const fitToRoute = (coords: [number, number][]) => {
      if (coords.length === 0) return
      const bounds = coords.reduce(
        (b, c) => b.extend(c),
        new maplibregl.LngLatBounds()
      )
      // The card has just grown from "loading" to a list of stops.
      const root = containerRef.current?.parentElement
      const detail = root?.querySelector<HTMLElement>('.map-detail')
      if (root && detail) root.style.setProperty('--detail-height', detail.offsetHeight + 'px')
      viewportRef.current?.show(bounds, 14)
    }

    if (selected?.kind === 'vehicle') {
      const journey = journeyData?.data?.journey
      const selectedType = popupInfo?.kind === 'vehicle' ? popupInfo.type : 'other'
      const color = TYPE_COLOR[selectedType] ?? '#94a3b8'

      if (!journey) {
        clearRoute()
        const spot = vehicleSpot.current
        if (!journeyLoading && spot?.jid === selected.jid) {
          vehicleSpot.current = null
          map.flyTo({ center: spot.center, zoom: Math.max(map.getZoom(), 12), duration: 550 })
        }
        return
      }

      const selKey = `vehicle:${selected.jid}`

      // Nearest-vertex split at the vehicle's live position (bbox-scoped
      // `vehicleData`, so it may not include this vehicle — falls back to
      // drawing the whole line as "ahead" when unavailable).
      const vehicle = vehicleData?.data?.vehicles.find((v) => v.jid === selected.jid)
      let splitIndex = -1
      if (vehicle) {
        let bestDist = Infinity
        journey.line.forEach(([lon, lat], i) => {
          const dLon = lon - vehicle.lon
          const dLat = lat - vehicle.lat
          const d = dLon * dLon + dLat * dLat
          if (d < bestDist) { bestDist = d; splitIndex = i }
        })
      }

      const routeFeatures: GeoJSON.Feature[] = []
      if (splitIndex === -1) {
        if (journey.line.length >= 2) {
          routeFeatures.push({
            type: 'Feature',
            geometry: { type: 'LineString', coordinates: journey.line },
            properties: { color, phase: 'ahead' },
          })
        }
      } else {
        const reached = journey.line.slice(0, splitIndex + 1)
        const ahead = journey.line.slice(splitIndex)
        if (reached.length >= 2) {
          routeFeatures.push({
            type: 'Feature',
            geometry: { type: 'LineString', coordinates: reached },
            properties: { color, phase: 'reached' },
          })
        }
        if (ahead.length >= 2) {
          routeFeatures.push({
            type: 'Feature',
            geometry: { type: 'LineString', coordinates: ahead },
            properties: { color, phase: 'ahead' },
          })
        }
      }

      ;(map.getSource('journey-route') as maplibregl.GeoJSONSource | undefined)?.setData({
        type: 'FeatureCollection',
        features: routeFeatures,
      })
      ;(map.getSource('journey-stops') as maplibregl.GeoJSONSource | undefined)?.setData({
        type: 'FeatureCollection',
        features: journey.stops.map((s) => ({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [s.lon, s.lat] },
          properties: { name: s.name, color },
        })),
      })

      if (fittedKeyRef.current !== selKey) {
        // Stops too, and the vehicle, in case the line is missing or cut short.
        fitToRoute([...journey.line, ...journey.stops.map((s): [number, number] => [s.lon, s.lat]),
          ...(vehicle ? [[vehicle.lon, vehicle.lat] as [number, number]] : [])])
        vehicleSpot.current = null
        fittedKeyRef.current = selKey
      }
      return
    }

    if (selected?.kind === 'flight') {
      const aircraft = selectedFlight
      if (!aircraft && !flightsData && !flights.error) return
      if (!aircraft) {
        // Landed / left coverage / stale position dropped — clear.
        // Deferred via queueMicrotask (same convention as LiveClock below)
        // since setState synchronously inside an effect body is disallowed.
        clearRoute()
        queueMicrotask(() => setSelected(null))
        return
      }

      if (!aircraft.route || aircraft.routeMismatch) {
        // A contradictory community route must not be drawn as this flight's path.
        clearRoute()
        return
      }
      const { origin, destination } = aircraft.route

      ;(map.getSource('journey-route') as maplibregl.GeoJSONSource | undefined)?.setData({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            geometry: {
              type: 'LineString',
              coordinates: [
                [origin.lon, origin.lat],
                [aircraft.lon, aircraft.lat],
              ],
            },
            properties: { color: FLIGHT_ROUTE_COLOR, phase: 'reached' },
          },
          {
            type: 'Feature',
            geometry: {
              type: 'LineString',
              coordinates: [
                [aircraft.lon, aircraft.lat],
                [destination.lon, destination.lat],
              ],
            },
            properties: { color: FLIGHT_ROUTE_COLOR, phase: 'ahead' },
          },
        ],
      })
      ;(map.getSource('journey-stops') as maplibregl.GeoJSONSource | undefined)?.setData({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [origin.lon, origin.lat] },
            properties: { name: origin.name, color: FLIGHT_ROUTE_COLOR },
          },
          {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [destination.lon, destination.lat] },
            properties: { name: destination.name, color: FLIGHT_ROUTE_COLOR },
          },
        ],
      })

      // Keep the focus on the observed aircraft. The panel provides a
      // separate action to zoom out to the typical route.
      return
    }

    clearRoute()
  }, [mapReady, styleEpoch, selected, journeyData, journeyLoading, flightsData, flights.error, selectedFlight, popupInfo, vehicleData])

  // ── Update road traffic ───────────────────────────────────────────────────
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    const features = roadTrafficData?.data?.features ?? []
    ;(map.getSource('road-traffic') as maplibregl.GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features,
    })
  }, [mapReady, styleEpoch, roadTrafficData])

  // ── Update live aircraft — same animator treatment as vehicles ────────────
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    const aircraft = activeLayers.has('flights') ? flightsData?.aircraft ?? [] : []
    flightAnimRef.current?.update(
      aircraft.map((a) => ({
        id: a.id,
        lon: a.lon,
        lat: a.lat,
        properties: { id: a.id, callsign: a.callsign, alt: a.alt, speed: a.speed, heading: a.heading },
      }))
    )
  }, [mapReady, styleEpoch, flightsData, activeLayers])

  // Do not print an underlying city name through its custom weather badge.
  // Restore the upstream filters when data or the weather layer is absent.
  const showCities = activeLayers.has('weather') && !selected && !popupInfo
  const labelledCities = showCities
    ? cities.filter(c => c.temperature != null).map(c => c.city.name).join('|') : ''
  useEffect(() => {
    if (!mapReady) return
    const excluded = [...labelledCities.split('|'), 'Danmark', 'Denmark', 'Nykøbing Falster']
    // Across Øresund and the southern border, city names sit directly
    // under the Copenhagen and Sønderborg labels at national zoom.
    let previous: boolean | undefined
    const sync = () => {
      const national = mapReady.getZoom() < 7.7
      if (national === previous) return
      previous = national
      const names = national ? [...excluded, 'Malmö', 'Flensburg', 'Flensborg'] : excluded
      for (const { id, filter } of placeFilters.current) {
        if (!mapReady.getLayer(id)) continue
        // The English page can show another name than the one in the data.
        const shown = locale === 'da' ? [] : [['!', ['in', PLACE_NAME[locale], ['literal', names.map(name => placeName(name, locale))]]]]
        mapReady.setFilter(id, labelledCities
          ? ['all', filter ?? true, ['!', ['in', ['get', 'name'], ['literal', names]]], ...shown]
          : filter ?? null)
      }
    }
    sync()
    mapReady.on('zoomend', sync)
    return () => { mapReady.off('zoomend', sync) }
  }, [labelledCities, mapReady, styleEpoch, locale])

  // ── Sync data layer visibility ─────────────────────────────────────────────
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    // Data layers are briefly absent while a style switch loads; the epoch
    // bump re-runs this once they're back.
    if (!map.getLayer('vehicle-circles')) return
    const vis = (id: string, show: boolean) => map.setLayoutProperty(id, 'visibility', show ? 'visible' : 'none')
    vis('weather-labels',  activeLayers.has('weather'))
    vis('turbine-circles', activeLayers.has('energy'))
    vis('solar-circles',   activeLayers.has('energy'))
    vis('vehicle-circles', activeLayers.has('transport'))
    // journey-route/journey-stops are shared by vehicle journeys AND flight
    // routes now — visible if either layer that can select something is on.
    vis('journey-route-casing', activeLayers.has('transport') || activeLayers.has('flights'))
    vis('journey-route',   activeLayers.has('transport') || activeLayers.has('flights'))
    vis('journey-stops',   activeLayers.has('transport') || activeLayers.has('flights'))
    vis('road-circles',    activeLayers.has('roadtraffic'))
    vis('flight-icons',    activeLayers.has('flights'))
    // Metro/letbane lines: on with the Transport layer, and the "Metro"
    // legend row toggles them (metro has no live dots, so that row drives
    // the network overlay instead of a filter that would match nothing).
    const showMetro = activeLayers.has('transport') && vehicleTypes.has('metro')
    vis('metro-lines-casing', showMetro)
    vis('metro-lines', showMetro)
  }, [mapReady, styleEpoch, activeLayers, vehicleTypes])

  // ── Per-type sub-filters ───────────────────────────────────────────────────
  // These effects OWN setFilter on their layers (selection emphasis is
  // paint-based, so there is no conflict today). If a selection filter is
  // ever introduced it must compose here as ['all', typeFilter,
  // selectionFilter] — never call setFilter on these layers elsewhere.
  // All-selected maps to `null` deliberately: features with values unknown
  // to the palette (upstream drift) still render in fallback gray; any
  // subset filter hides them.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    if (!map.getLayer('vehicle-circles')) return
    map.setFilter('flight-icons', trackedId ? ['!=', ['get', 'id'], trackedId] : null)
    map.setFilter(
      'vehicle-circles',
      vehicleTypes.size === VEHICLE_TYPES.length
        ? null
        : (['in', ['get', 'type'], ['literal', [...vehicleTypes]]] as unknown as maplibregl.FilterSpecification)
    )
    map.setFilter(
      'road-circles',
      roadCategories.size === ROAD_CATEGORIES.length
        ? null
        : (['in', ['get', 'category'], ['literal', [...roadCategories]]] as unknown as maplibregl.FilterSpecification)
    )
  }, [mapReady, styleEpoch, vehicleTypes, roadCategories, trackedId])

  // ── Toggling a layer off also clears its active selection/card ─────────────
  // Hiding the dots but leaving the panel + route + dim active reads as a bug;
  // the existing route/emphasis effects handle the cleanup once state clears.
  // Same rule for sub-filters: filtering out the selected feature's type or
  // category closes its panel too.
  useEffect(() => {
    if (selected?.kind === 'vehicle' && !activeLayers.has('transport')) {
      setSelected(null)
      setPopupInfo(null)
    }
    if ((selected?.kind === 'flight' || selected?.kind === 'board' || selected?.kind === 'point') && !activeLayers.has('flights')) setSelected(null)
    // Live and recorded ships are different vessels, numbered above and below zero.
    if (selected?.kind === 'ship' && (!activeLayers.has('ships') || (selected.id < 0 ? sea.live : !!sea.moment))) setSelected(null)
    if (popupInfo?.kind === 'vehicle' && (!activeLayers.has('transport') || !vehicleTypes.has(popupInfo.type))) {
      setSelected((s) => (s?.kind === 'vehicle' ? null : s))
      setPopupInfo(null)
    }
    if (popupInfo?.kind === 'turbine' && !activeLayers.has('energy')) setPopupInfo(null)
    if (popupInfo?.kind === 'solar' && !activeLayers.has('energy')) setPopupInfo(null)
    if (popupInfo?.kind === 'road' && (!incident || !activeLayers.has('roadtraffic') || !roadCategories.has(popupInfo.category))) setPopupInfo(null)
  }, [activeLayers, selected, popupInfo, vehicleTypes, roadCategories, incident, sea.live, sea.moment])


  const notices: string[] = []
  const hasAlert = Boolean(
    (activeLayers.has('roadtraffic') && (road.error || roadTrafficData?.data?.partial)) ||
    (activeLayers.has('flights') && flights.error) || sea.moment || sea.error ||
    (activeLayers.has('transport') && (transport.error || vehicleData?.data?.partial))
  )
  if (activeLayers.has('transport')) {
    if (transport.error) notices.push(t.transitUnavailable)
    else if (!vehicleData) notices.push(t.transitLoading)
    else if (vehicleData.data?.partial) notices.push(t.transitPartial)
    else notices.push(vehicleData.data?.capped ? t.transitCapped : t.transitEstimated)
  }
  if (activeLayers.has('flights') && (flights.error || !flightsData)) {
    notices.push(flights.error ? t.flightsUnavailable : t.flightsLoading)
  }
  if (activeLayers.has('roadtraffic')) {
    if (road.error) notices.push(t.roadsUnavailable)
    else if (roadTrafficData?.data?.partial) notices.push(t.roadsPartial)
  }
  // A recording must never pass for live traffic, whatever else is open.
  if (sea.moment) notices.push(t.shipsRecorded(dateLabel(sea.moment, locale)))
  else if (sea.error) notices.push(t.shipsUnavailable)
  const closePopup = () => { setPopupInfo(null); setSelected(null) }

  // The card can change height when a timetable or a journey finishes
  // loading. Keep attribution and the map camera above its actual top edge.
  useLayoutEffect(() => {
    const root = containerRef.current?.parentElement
    const detail = root?.querySelector<HTMLElement>('.map-detail')
    if (!root || !detail) return
    const measure = () => root.style.setProperty('--detail-height', detail.offsetHeight + 'px')
    measure()
    if (selected?.kind === 'board') viewportRef.current?.sync()
    // A height change also resizes the sibling map frame. Keep that write
    // out of the current ResizeObserver delivery on WebKit.
    let pending = 0
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(pending)
      pending = requestAnimationFrame(measure)
    })
    observer.observe(detail)
    return () => {
      cancelAnimationFrame(pending)
      observer.disconnect()
      root.style.removeProperty('--detail-height')
    }
  }, [selected, popupInfo, mapReady, selectedFlight?.id])

  return (
    <div className="relative size-full overflow-hidden">
      <div ref={containerRef} className="size-full map-surface" />
      <div ref={frameRef} className="map-frame" aria-hidden />
      {mapReady && statistics && viewportRef.current && (
        <MunicipalityLayer map={mapReady} epoch={styleEpoch} viewport={viewportRef.current} {...statistics} />
      )}
      {mapReady && activeLayers.has('ships') && (
        <ShipLayer map={mapReady} epoch={styleEpoch} selected={selected?.kind === 'ship' ? selected.id : null} onClose={closePopup} />
      )}
      {mapReady && showCities && (
        <CityMarkers map={mapReady} cities={cities} selected={selectedCity}
          onSelect={name => { closePopup(); onCitySelect(name) }} />
      )}
      {!mapReady && (
        <div className="map-fallback" role="status">
          {unavailable ? <>{t.failed}<button onClick={() => location.reload()}>{t.retry}</button></> : shell.loadingMap}
        </div>
      )}

      {!!notices.length && <div role="status" className="map-notice glass" data-alert={hasAlert}>{notices.join(' · ')}</div>}

      {mapReady && requested && (
        <BoardRoute key={boardKey(requested)} map={mapReady} epoch={styleEpoch} request={requested}
          selection={boardSelection ?? requested} aircraft={tracked} aircraftTime={flights.live?.updatedAt}
          outdated={!!updates.error || (!updates.isLoading && !boardSelection)} onClose={closePopup} />
      )}
      {popupInfo?.kind === 'vehicle' && (
        <div className="map-detail journey-detail">
          <JourneyPanel
            key={popupInfo.jid}
            jid={popupInfo.jid}
            name={popupInfo.name}
            type={popupInfo.type}
            destination={popupInfo.destination}
            journey={journeyData?.data?.journey}
            isLoading={journeyLoading}
            selectedStop={selected?.kind === 'vehicle' ? selected.stop : undefined}
            onFocusStop={stop => {
              viewportRef.current?.leaveOverview()
              setSelected({ kind: 'vehicle', jid: popupInfo.jid, stop })
              mapReady?.easeTo({ center: [stop.lon, stop.lat], zoom: 14, duration: 450 })
            }}
            onShowRoute={() => {
              fittedKeyRef.current = null
              setSelected({ kind: 'vehicle', jid: popupInfo.jid })
            }}
            onClose={closePopup}
          />
        </div>
      )}

      {selectedFlight && (
        <FlightPanel
          key={selectedFlight.id}
          callsign={selectedFlight.callsign}
          route={selectedFlight.route}
          routeMismatch={selectedFlight.routeMismatch === true}
          updatedAt={selectedFlight.positionAt ?? flightsData?.updatedAt}
          alt={selectedFlight.alt}
          speed={selectedFlight.speed}
          onLocate={() => {
            viewportRef.current?.leaveOverview()
            mapReady?.easeTo({ center: [selectedFlight.lon, selectedFlight.lat], zoom: 9, duration: 450 })
          }}
          onRoute={() => {
            const route = selectedFlight.route
            if (!mapReady || !route || selectedFlight.routeMismatch) return
            const bounds = new maplibregl.LngLatBounds()
            for (const p of [route.origin, selectedFlight, route.destination]) bounds.extend([p.lon, p.lat])
            viewportRef.current?.show(bounds, 10)
          }}
          onClose={closePopup}
        />
      )}

      {popupInfo && popupInfo.kind !== 'vehicle' && (
        <div className="map-detail">
          <Card className="w-72 max-w-[calc(100vw-1.5rem)] shadow-lg gap-0 py-0">
            <CardHeader className="px-3 py-2.5 border-b border-border/60 bg-muted/30 rounded-t-xl">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {popupInfo.kind === 'turbine' ? (
                    <Wind size={14} className="shrink-0" style={{ color: TURBINE_COLOR }} />
                  ) : popupInfo.kind === 'solar' ? (
                    <Sun size={14} className="shrink-0" style={{ color: SOLAR_COLOR }} />
                  ) : (
                    <AlertTriangle size={14} className="text-orange-400 shrink-0" />
                  )}
                  <span className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase truncate">
                    {popupInfo.kind === 'turbine'
                      ? t.windFarm
                      : popupInfo.kind === 'solar'
                        ? t.solarPark
                        : ((roadCategoryNames as Record<string, string>)[popupInfo.category] ?? roads.incident)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <CollapseChevron open={cardOpen} onToggle={() => setCardOpen((o) => !o)} />
                  <button aria-label={t.closeDetails} onClick={closePopup} className="text-muted-foreground hover:text-foreground transition-colors">
                    <X size={13} />
                  </button>
                </div>
              </div>
            </CardHeader>

            {cardOpen && <Separator />}

            {cardOpen && (
            <CardContent className="px-3 py-2.5 flex flex-col gap-1.5 text-xs">
              {popupInfo.kind === 'turbine' ? (
                <>
                  <p className="text-sm font-semibold text-foreground">{siteName(popupInfo.name, locale)}</p>
                  <p className="text-muted-foreground">{popupInfo.capacity_mw} MW &middot; {t.turbines(popupInfo.turbines)} &middot; {popupInfo.year}</p>
                </>
              ) : popupInfo.kind === 'solar' ? (
                <>
                  <p className="text-sm font-semibold text-foreground">{siteName(popupInfo.name, locale)}</p>
                  <p className="text-muted-foreground">{popupInfo.capacity_mw} MW{popupInfo.year ? ` · ${popupInfo.year}` : ''}</p>
                </>
              ) : incident && (
                <>
                  <p className="text-sm font-semibold text-foreground" lang={danish}>{roadLocation(incident, locale)}</p>
                  {incident.title && <p className="text-muted-foreground" lang={title?.lang}>{title?.text}</p>}
                  {incident.direction && <p className="text-muted-foreground" lang={danish}>→ {incident.direction}</p>}
                  {(begins || ends) && (
                    <div className="pt-1.5 border-t border-border/40 flex flex-col gap-1">
                      {begins && <p className="text-muted-foreground">{roads.from}<span lang={begins.lang}>{begins.text}</span></p>}
                      {ends && <p className="text-muted-foreground">{roads.to}<span lang={ends.lang}>{ends.text}</span></p>}
                    </div>
                  )}
                  {incident.description && (
                    <p className="pt-1.5 border-t border-border/40 text-muted-foreground leading-relaxed" lang={danish}>{stripHtml(incident.description).replace(roadLocation(incident), '').trim()}</p>
                  )}
                  {danish && <p className="source">{inDanish}</p>}
                </>
              )}
            </CardContent>
            )}
          </Card>
        </div>
      )}

    </div>
  )
})
