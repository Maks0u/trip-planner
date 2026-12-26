import type { MapInstanceLike, MapViewFactory } from '../map-view'

/** Fabrique de carte inerte pour les tests RTL qui ne portent pas sur la carte. */
export const noopMapFactory: MapViewFactory = () => {
  const map: MapInstanceLike = {
    on: () => {},
    off: () => {},
    addSource: () => {},
    getSource: () => undefined,
    addLayer: () => {},
    addControl: () => {},
    remove: () => {},
  }
  return map
}
