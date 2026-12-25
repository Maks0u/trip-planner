export interface RequestThrottleOptions {
  now: () => number
  sleep: (ms: number) => Promise<void>
  minIntervalMs: number
}

export interface RequestThrottle {
  wait: () => Promise<void>
}

export function createRequestThrottle(options: RequestThrottleOptions): RequestThrottle {
  let lastRequestAt: number | null = null
  let throttleQueue: Promise<void> = Promise.resolve()

  function wait(): Promise<void> {
    const next = throttleQueue.then(async () => {
      if (lastRequestAt !== null) {
        const elapsed = options.now() - lastRequestAt
        const waitMs = options.minIntervalMs - elapsed
        if (waitMs > 0) {
          await options.sleep(waitMs)
        }
      }
      lastRequestAt = options.now()
    })
    throttleQueue = next.catch(() => {})
    return next
  }

  return { wait }
}
