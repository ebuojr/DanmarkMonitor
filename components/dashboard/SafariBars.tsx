import { placePageScript } from '@/lib/safariBars'

/** Belongs before the map, so that it runs before the first paint. */
export function SafariBars() {
  return <script dangerouslySetInnerHTML={{ __html: placePageScript }}/>
}
