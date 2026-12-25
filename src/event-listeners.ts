export interface EmitterLike {
  on(event: string, ...args: any[]): unknown
  off?(event: string, ...args: any[]): unknown
}

export type ListenerSource = EventTarget | EmitterLike

export interface ListenOptions {
  layerId?: string
}

export interface ListenerRegistry {
  listen<T>(
    source: ListenerSource,
    event: string,
    handler: (event: T) => void,
    options?: ListenOptions,
  ): void
  dispose(): void
}

/**
 * Enregistre les écouteurs DOM et les émetteurs (TipTap, MapLibre) dans un
 * même cycle de vie. Les écouteurs sont retirés dans l'ordre inverse.
 */
export function createListenerRegistry(): ListenerRegistry {
  const cleanups: Array<() => void> = []
  let disposed = false

  return {
    listen(source, event, handler, options = {}) {
      if (disposed) return

      if (isEventTarget(source)) {
        const listener = handler as unknown as EventListener
        source.addEventListener(event, listener)
        cleanups.push(() => source.removeEventListener(event, listener))
        return
      }

      const layerId = options.layerId
      if (layerId === undefined) {
        source.on(event, handler)
        cleanups.push(() => source.off?.(event, handler))
      } else {
        source.on(event, layerId, handler)
        cleanups.push(() => source.off?.(event, layerId, handler))
      }
    },

    dispose() {
      if (disposed) return
      disposed = true
      for (const cleanup of cleanups.reverse()) {
        cleanup()
      }
      cleanups.length = 0
    },
  }
}

function isEventTarget(source: ListenerSource): source is EventTarget {
  return 'addEventListener' in source && typeof source.addEventListener === 'function'
}
