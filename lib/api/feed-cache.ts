/** One fixed feed per instance. Concurrent requests share the same in-flight
 * load. Unlike stale-while-revalidate, an expired result isn't served as live. */
export function cacheFeed<T>(seconds: number, load: () => Promise<T>) {
  let pending: Promise<T> | undefined
  let expires = 0
  return () => {
    if (!pending || Date.now() >= expires) {
      expires = Infinity
      pending = load().then(
        (value) => {
          expires = Date.now() + seconds * 1000
          return value
        },
        (error) => {
          expires = Date.now() + 5000
          throw error
        }
      )
    }
    return pending
  }
}
