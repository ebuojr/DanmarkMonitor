'use client'

import { useState, useCallback, useEffect, useEffectEvent, useMemo, useRef, useSyncExternalStore, type Dispatch, type SetStateAction } from 'react'
import dynamic from 'next/dynamic'
import { Drawer } from '@base-ui/react/drawer'
import { Popover } from '@base-ui/react/popover'
import { Search, PanelLeftClose, PanelLeftOpen, Layers, Plus, Minus, Scan, RotateCw, X, Newspaper, ChevronDown, ArrowLeft, ChevronRight, List } from 'lucide-react'
import { Sidebar, PocketSummary, type Page } from './Sidebar'
import { FeedStatus } from './FeedStatus'
import { Logo } from './Logo'
import type { LayerType, MapStyle, DenmarkMapHandle, FocusTarget } from '@/components/map/DenmarkMap'
import type { VehicleType } from '@/lib/types/transport'
import { VEHICLE_TYPE_IDS, ROAD_CATEGORY_IDS } from '@/lib/map/palette'
import { useLocalStorageState, setCodec, enumCodec } from '@/lib/hooks/useLocalStorageState'
import { useCityWeather } from '@/lib/hooks/useCityWeather'
import { useVisibleViewport } from '@/lib/hooks/useVisibleViewport'
import { CITIES } from '@/lib/forecast'
import { timeLabel, dateLabel } from '@/lib/display'
import { useStatistics } from '@/lib/hooks/useStatistics'
import { national, areaName, statNumber } from '@/lib/statistics'
import type { StatSelection } from '@/lib/types/statistics'
import { mapView } from '@/lib/routes'
import { ColumnNote, MetricPicker, StatisticsPocket, StatCaption, StatKey } from '@/components/statistics/StatisticsControls'
import { FilterMenu, LayerControls } from '@/components/map/LayerControls'
import { MapStyleToggle } from '@/components/map/MapStyleToggle'
import { NewsReader } from '@/components/news/NewsReader'
import { SearchModal } from '@/components/search/SearchModal'
import type { SearchResult } from '@/components/search/useSearchIndex'
import { LanguageLink } from '@/components/LanguageLink'
import { useLocale, useText } from '@/components/LocaleProvider'

const DenmarkMap = dynamic(() => import('@/components/map/DenmarkMap').then(m => m.DenmarkMap), {
  ssr: false,
  loading: () => <MapLoading/>,
})
function MapLoading() {
  return <div className="map-fallback" role="status">{useText().shell.loadingMap}</div>
}

const defaultLayers = new Set<LayerType>(['weather'])
const noLayers = new Set<LayerType>()
const layerCodec = setCodec<LayerType>(['weather', 'energy', 'transport', 'roadtraffic', 'flights', 'ships'])
const vehicleCodec = setCodec(VEHICLE_TYPE_IDS)
const roadCodec = setCodec(ROAD_CATEGORY_IDS)
const styleCodec = enumCodec<MapStyle>(['light', 'dark', 'satellite'])
const statViewCodec = enumCodec<'2d' | '3d'>(['2d', '3d'])
const cityCodec = enumCodec(CITIES.map(c => c.name))
const smallScreen = '(max-width: 899px), (max-height: 530px)'
function subscribeLayout(onChange: () => void) {
  const media = window.matchMedia(smallScreen)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

function toggle<T>(set: Dispatch<SetStateAction<Set<T>>>, item: T) {
  set(old => {
    const next = new Set(old)
    if (!next.delete(item)) next.add(item)
    return next
  })
}

export function CommandCenter() {
  const locale = useLocale()
  const { shell: t, pages, metrics } = useText()
  useVisibleViewport()
  const compact = useSyncExternalStore(subscribeLayout, () => window.matchMedia(smallScreen).matches, () => false)
  const [activeLayers, setLayers] = useLocalStorageState('danmark-monitor.active-layers.v2', defaultLayers, layerCodec)
  const [vehicleTypes, setVehicles] = useLocalStorageState<Set<VehicleType>>(
    'danmark-monitor.vehicle-types.v2', new Set(VEHICLE_TYPE_IDS), vehicleCodec)
  const [roadCategories, setRoads] = useLocalStorageState<Set<string>>(
    'danmark-monitor.road-categories.v1', new Set(ROAD_CATEGORY_IDS), roadCodec)
  const [mapStyle, setStyle] = useLocalStorageState<MapStyle>('danmark-monitor.map-style.v3', 'dark', styleCodec)
  const [city, setCity] = useLocalStorageState<string>('danmark-monitor.city.v1', CITIES[0].name, cityCodec)
  const [page, setPage] = useState<Page>('overview')
  const [statSelection, setStatSelection] = useState<StatSelection>(national)
  const [statFocus, requestStatFocus] = useState(0)
  const [statMode, setStatMode] = useLocalStorageState<'2d' | '3d'>('danmark-monitor.stat-view.v1', '3d', statViewCodec)
  const columns = statMode === '3d'
  const inStatistics = page === 'statistics'
  const statView = useStatistics(statSelection, inStatistics, statFocus)
  const [collapsed, setCollapsed] = useState(false)
  const [activeTarget, setActiveTarget] = useState<FocusTarget | null>(null)
  const [returnPage, setReturnPage] = useState<Page | null>(null)
  const [airportSearch, setAirportSearch] = useState(0)
  // A layer opened by a link such as `/#ships`. It is shown on top of the
  // user's saved layers for this visit and never saved among them.
  const [linkedLayer, setLinkedLayer] = useState<LayerType | null>(null)
  const chosenLayers = useMemo(() => !linkedLayer || activeLayers.has(linkedLayer) ? activeLayers
    : new Set([...activeLayers, linkedLayer]), [activeLayers, linkedLayer])
  // A choropleth temporarily hides live markers without overwriting the user's saved layers.
  const visibleLayers = inStatistics ? noLayers : chosenLayers
  // The phone's list button follows the layer the user or a link opened last.
  const [latestLayer, setLatestLayer] = useState<LayerType | null>(null)
  const layerList = latestLayer && latestLayer !== 'weather' && visibleLayers.has(latestLayer) ? latestLayer
    : [...visibleLayers].reverse().find(layer => layer !== 'weather')
  const map = useRef<DenmarkMapHandle | null>(null)
  const pendingTarget = useRef<FocusTarget | null>(null)
  // The lists can be ready before the asynchronous MapLibre module.
  const attachMap = useCallback((handle: DenmarkMapHandle | null) => {
    map.current = handle
    if (handle && pendingTarget.current) {
      handle.focus(pendingTarget.current)
      pendingTarget.current = null
    }
  }, [])
  const deselect = useCallback(() => setActiveTarget(null), [])
  const clearFocus = () => {
    pendingTarget.current = null
    map.current?.clear()
    setActiveTarget(null)
    setReturnPage(null)
  }
  const [sheet, setSheet] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [newsOpen, setNewsOpen] = useState(false)
  // News opened from the phone overview leads back to it.
  const newsFromSheet = useRef(false)
  const openNews = () => {
    newsFromSheet.current = sheet
    setSheet(false)
    setNewsOpen(true)
  }
  useEffect(() => {
    if (!compact) queueMicrotask(() => setSheet(false))
  }, [compact])
  const cityWeather = useCityWeather()
  const place = cityWeather.conditions.find(c => c.city.name === city) ?? cityWeather.conditions[0]
  const dark = mapStyle !== 'light'

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#000000' : '#f4f5f6')
  }, [dark])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSheet(false)
        setNewsOpen(false)
        setSearchOpen(true)
      } else if (event.key === 'Escape' && !event.defaultPrevented && !searchOpen && !newsOpen && !sheet &&
        !document.querySelector('[data-popup-open]')) {
        if (document.querySelector('.map-detail')) map.current?.clear()
        else {
          pendingTarget.current = null
          map.current?.clear()
          setReturnPage(null)
          if (inStatistics) map.current?.home()
          setPage('overview')
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [searchOpen, newsOpen, sheet, inStatistics])

  const toggleVehicle = useCallback((type: VehicleType) => toggle(setVehicles, type), [setVehicles])
  const toggleRoad = useCallback((id: string) => toggle(setRoads, id), [setRoads])
  const navigate = (next: Page) => {
    clearFocus()
    if (inStatistics && next !== 'statistics') map.current?.home()
    if (next === 'statistics') setStatSelection(national)
    setPage(next)
    if (compact) setSheet(true)
    else setCollapsed(false)
  }
  const chooseStat = (next: StatSelection, showMap = false) => {
    if (!inStatistics) clearFocus()
    setStatSelection(next)
    if (showMap) requestStatFocus(n => n + 1)
    setPage('statistics')
    if (compact && showMap) setSheet(false)
    if (!compact) setCollapsed(false)
  }
  const statistics = { view: statView, select: chooseStat, columns }
  const exitStatistics = () => {
    setPage('overview')
    setSheet(false)
    map.current?.home()
  }
  const selectCity = (name: string) => {
    setCity(name)
    navigate('weather')
  }
  const enable = (layer: LayerType) => {
    setLatestLayer(layer)
    if (layer !== linkedLayer) setLayers(prev => prev.has(layer) ? prev : new Set([...prev, layer]))
    setSheet(false)
  }
  const focus = (target: FocusTarget) => {
    switch (target.kind) {
      case 'vehicle': enable('transport'); break
      case 'board': case 'flight': enable('flights'); break
      case 'ship': enable('ships'); break
      case 'turbine': case 'solar': enable('energy'); break
      case 'road': enable('roadtraffic'); break
      case 'point':
        if (target.label) enable('flights')
        else enable('weather')
        break
    }
    setActiveTarget(target)
    setReturnPage(page !== 'overview' && sheet ? page : null)
    if (map.current) map.current.focus(target)
    else pendingTarget.current = target
  }
  const searchSelect = (result: SearchResult) => {
    if (result.emissions) {
      chooseStat({ code: national.code, metric: 'forest' })
      if (compact) setSheet(true)
    } else if (result.statistic) chooseStat(result.statistic, true)
    else if (result.link) window.open(result.link, '_blank', 'noopener,noreferrer')
    else if (result.target) {
      if (inStatistics) setPage('overview')
      if (result.group === 'cities') {
        setCity(result.id)
        enable('weather')
      }
      focus(result.target)
      if (result.group === 'airports') {
        // Even when another board is already open, start at this airport.
        setAirportSearch(previous => previous + 1)
        setPage('flights')
        if (compact) setReturnPage('flights')
        else setCollapsed(false)
      }
    }
    setSearchOpen(false)
  }
  const locateCity = (name: string) => {
    const city = CITIES.find(item => item.name === name)
    if (!city) return
    setCity(name)
    focus({ kind: 'point', lon: city.lon, lat: city.lat, zoom: 10 })
  }
  const openLinkedView = useEffectEvent(() => {
    const view = mapView(window.location.hash)
    if (!view) {
      // Back from a linked view to the plain address, which had none of it.
      if (linkedLayer) navigate('overview')
      setLinkedLayer(null)
      if (inStatistics) exitStatistics()
      setSheet(false)
      return
    }
    if (view === 'statistics') return chooseStat(national, true)
    navigate(view)
    setLinkedLayer(view)
    setLatestLayer(view)
    // On a phone the map comes first, except for prices, which are only in the sheet.
    setSheet(view === 'energy' && window.matchMedia(smallScreen).matches)
  })
  // Runs after the effect above that closes the sheet on wide screens.
  useEffect(() => {
    const open = () => queueMicrotask(() => openLinkedView())
    if (window.location.hash) open()
    window.addEventListener('hashchange', open)
    return () => window.removeEventListener('hashchange', open)
  }, [])
  const panel = { page, statistics, place, cityWeather, navigate, select: locateCity, focus, showLayer: enable, activeTarget, clearFocus, openNews }
  const vehicleFilters = { vehicleTypes, onVehicleTypeToggle: toggleVehicle, roadCategories, onRoadCategoryToggle: toggleRoad }

  const filters = {
    ...vehicleFilters, value: mapStyle, onChange: setStyle,
    onReset: () => {
      if (inStatistics) exitStatistics()
      setVehicles(new Set(VEHICLE_TYPE_IDS))
      setRoads(new Set(ROAD_CATEGORY_IDS))
      setLinkedLayer(null)
      setLayers(defaultLayers)
    },
  }

  return (
    <main className="monitor" data-statistics={inStatistics} data-collapsed={collapsed} data-style={mapStyle} data-sheet={sheet}>
      <h1 className="sr-only">{t.heading}</h1>
      <DenmarkMap ref={attachMap} activeLayers={visibleLayers} statistics={inStatistics ? statistics : undefined} mapStyle={mapStyle} {...vehicleFilters}
        onDeselect={deselect} cities={cityWeather.conditions} selectedCity={city} onCitySelect={selectCity} />

      {/* Floating pieces on desktop, a single search bar on phones and tablets. */}
      <div className="topbar">
      <header className="mast">
        <button className="wordmark" onClick={() => { map.current?.home(); navigate('overview') }} aria-label={t.home}>
          <Logo/><span>Danmark Monitor</span>
        </button>
        <FeedStatus place={place} cityWeather={cityWeather} />
        {!compact && (
          <button className="icon-btn" aria-expanded={!collapsed} aria-label={collapsed ? t.showOverview : t.hideOverview}
            onClick={() => { clearFocus(); setCollapsed(!collapsed) }}>
            {collapsed ? <PanelLeftOpen size={19}/> : <PanelLeftClose size={19}/>}
          </button>
        )}
      </header>

      <div className="map-actions">
        <button className="search-launch glass" aria-label={t.searchMap} onClick={() => setSearchOpen(true)}>
          <Search size={19}/><span>{compact ? t.searchShort : t.searchLong}</span><kbd>Ctrl K</kbd>
        </button>
        <LocalClock />
        {!compact && <button className="style-launch glass" onClick={openNews} aria-haspopup="dialog">
          <Newspaper size={19}/><span>{t.news}</span>
        </button>}
        {!compact && <LanguageLink variant="bar" className="style-launch language-link glass"/>}
        {compact ? <FilterMenu {...filters} inHeader/> : <Popover.Root>
          <Popover.Trigger className="style-launch glass" aria-label={t.chooseMapType} title={t.mapType}>
            <Layers size={19} /><span>{t.mapType}</span><ChevronDown size={15}/>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner className="popover-position" sideOffset={10} align="end" collisionPadding={12}>
              <Popover.Popup className="style-menu glass">
                <div className="menu-head"><Popover.Title>{t.mapType}</Popover.Title>
                  <Popover.Close className="icon-btn" aria-label={t.closeMapType}><X size={17} /></Popover.Close>
                </div>
                <MapStyleToggle value={mapStyle} onChange={setStyle} />
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>}
      </div>
      </div>

      {!compact && !collapsed && <aside className="desktop-panel glass" aria-label={t.information}>
        <Sidebar key={airportSearch} {...panel} />
      </aside>}
      <div className="map-dock">
        {compact && <Drawer.Root open={sheet} onOpenChange={open => { if (open && !inStatistics) setPage('overview'); setSheet(open) }}>
          {/* The swipe area also contains our visible, keyboard-operable trigger. */}
          <Drawer.SwipeArea className="pocket-wrap" swipeDirection="up" aria-hidden={false}>
            {inStatistics ? <StatisticsPocket view={statView} columns={columns} open={() => setSheet(true)}/> : <PocketSummary {...panel} />}
          </Drawer.SwipeArea>
          <Drawer.Portal keepMounted={page !== 'overview' && !!returnPage}>
            <Drawer.Backdrop className="sheet-dim" />
            <Drawer.Viewport className="sheet-frame">
              <Drawer.Popup className="info-sheet">
                <Drawer.Title className="sr-only">{pages[page]}</Drawer.Title>
                <div className="grip" aria-hidden><i /></div>
                <Drawer.Content className="sheet-content">
                  <Sidebar key={airportSearch} {...panel} dismiss={() => setSheet(false)} />
                </Drawer.Content>
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>}
        <LayerControls {...filters} compact={compact} activeLayers={visibleLayers} statistics={inStatistics}
          onStatistics={() => inStatistics ? exitStatistics() : chooseStat(national, true)}
          onToggle={layer => {
            if (inStatistics) {
              exitStatistics()
              enable(layer)
            } else {
              if (!visibleLayers.has(layer)) setLatestLayer(layer)
              if (layer === linkedLayer) setLinkedLayer(null)
              // Turning off a layer that only the link had turned on leaves the saved ones alone.
              if (layer !== linkedLayer || activeLayers.has(layer)) toggle(setLayers, layer)
            }
          }} />
      </div>

      {inStatistics && !sheet && (compact
        ? <div className="return-list stat-map-picker glass"><MetricPicker {...statistics}/></div>
        : <div className="stat-map-key glass">
            <div><b>{metrics[statSelection.metric].label}</b><span><StatCaption view={statView}/></span></div>
            {collapsed && <div><b>{areaName(statSelection.code, locale)}</b><span>{statNumber(statSelection.metric, statView.value, locale)}</span></div>}
            <StatKey metric={statSelection.metric}/>
            {columns && <ColumnNote view={statView}/>}
          </div>)}

      {compact && !sheet && returnPage && (
        <button className="return-list glass" onClick={() => {
          setPage(returnPage)
          setSheet(true)
        }}>
          <ArrowLeft size={16}/> {returnPage === 'flights'
            ? activeTarget?.kind === 'point' && activeTarget.label ? t.board(activeTarget.label) : t.backToFlights
            : pages[returnPage]}
        </button>
      )}
      {compact && !sheet && !returnPage && layerList && (
        <button className="return-list layer-shortcut glass" onClick={() => navigate(layerList)}>
          <List size={16}/> {pages[layerList]} <ChevronRight size={15}/>
        </button>
      )}

      <div className="map-navigation">
        {inStatistics && <div className="zoom view-mode glass">
          <button className="icon-btn" aria-pressed={columns} aria-label={t.map3d} title={columns ? t.toFlat : t.to3d}
            onClick={() => setStatMode(columns ? '2d' : '3d')}><b>3D</b></button>
          {columns && <button className="icon-btn" aria-label={t.rotate} title={t.rotateHint}
            onClick={() => map.current?.rotate()}><RotateCw size={18}/></button>}
        </div>}
        <button className="glass icon-btn" aria-label={t.wholeCountry} title={t.wholeCountry} onClick={() => {
          clearFocus()
          if (inStatistics) setStatSelection(prev => ({ ...prev, code: national.code }))
          map.current?.home()
        }}><Scan size={20}/></button>
        <div className="zoom zoom-steps glass">
          <button className="icon-btn" aria-label={t.zoomIn} onClick={() => map.current?.zoom(1)}><Plus size={19}/></button>
          <button className="icon-btn" aria-label={t.zoomOut} onClick={() => map.current?.zoom(-1)}><Minus size={19}/></button>
        </div>
      </div>
      <NewsReader open={newsOpen} onOpenChange={open => {
        setNewsOpen(open)
        if (!open && compact && newsFromSheet.current) setSheet(true)
      }}/>
      {searchOpen && <SearchModal onClose={() => setSearchOpen(false)} onSelect={searchSelect} />}
    </main>
  )
}

function LocalClock() {
  const locale = useLocale()
  const t = useText().shell
  const [time, setTime] = useState<number | undefined>(undefined)
  useEffect(() => {
    const update = () => setTime(Date.now())
    queueMicrotask(update)
    const timer = setInterval(update, 10_000)
    return () => clearInterval(timer)
  }, [])
  return <div className="local-clock glass" title={t.localTime}>
    <span>{time && dateLabel(time, locale)}</span><b>{timeLabel(time)}</b>
  </div>
}
