import type { Feature, Point } from 'geojson'

export interface RoadEvent {
  featureId: string
  category: string
  title: string
  header: string
  description: string
  kommune: string
  direction: string
  beginPeriod: string
  endPeriod: string
}

export type RoadKey = Pick<RoadEvent, 'featureId' | 'category'>
export type RoadFeature = Feature<Point, RoadEvent>
