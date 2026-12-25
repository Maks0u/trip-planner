import type { JSONContent } from '@tiptap/core'
import { describe, expect, it } from 'vitest'
import { derivePoiFeatureCollection, deriveRouteFeatureCollection } from './map-data'

describe('derivePoiFeatureCollection', () => {
  it('retourne une FeatureCollection vide pour un document sans POI', () => {
    const doc: JSONContent = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Bonjour' }] }],
    }

    expect(derivePoiFeatureCollection(doc)).toEqual({
      type: 'FeatureCollection',
      features: [],
    })
  })

  it('produit des points GeoJSON [lng, lat] avec leurs propriétés pour les POIs hors liste et en liste', () => {
    const doc: JSONContent = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Départ : ' },
            { type: 'poi', attrs: { label: 'Paris', lat: '48.8566', lng: '2.3522' } },
          ],
        },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [
                    { type: 'poi', attrs: { label: 'Lyon', lat: '45.7640', lng: '4.8357' } },
                  ],
                },
              ],
            },
          ],
        },
      ],
    }

    const fc = derivePoiFeatureCollection(doc)
    expect(fc).toEqual({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [2.3522, 48.8566] },
          properties: { label: 'Paris', lat: '48.8566', lng: '2.3522' },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [4.8357, 45.764] },
          properties: { label: 'Lyon', lat: '45.7640', lng: '4.8357' },
        },
      ],
    })
  })

  it('ne fusionne pas les définitions dupliquées ayant les mêmes coordonnées', () => {
    const doc: JSONContent = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'poi', attrs: { label: 'Tour Eiffel A', lat: '48.8584', lng: '2.2945' } },
            { type: 'poi', attrs: { label: 'Tour Eiffel B', lat: '48.8584', lng: '2.2945' } },
          ],
        },
      ],
    }

    const fc = derivePoiFeatureCollection(doc)
    expect(fc.features).toHaveLength(2)
    expect(fc.features[0]?.properties.label).toBe('Tour Eiffel A')
    expect(fc.features[1]?.properties.label).toBe('Tour Eiffel B')
  })

  it('ignore silencieusement les coordonnées vides, non numériques ou hors limites sans modifier le document', () => {
    const doc: JSONContent = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'poi', attrs: { label: 'Vide', lat: '', lng: '' } },
            { type: 'poi', attrs: { label: 'Non numérique', lat: 'nord', lng: '2.3' } },
            { type: 'poi', attrs: { label: 'Lat hors bornes', lat: '91', lng: '2.3' } },
            { type: 'poi', attrs: { label: 'Lng hors bornes', lat: '48.8', lng: '-181' } },
            { type: 'poi', attrs: { label: 'Valide', lat: ' -90 ', lng: ' 180 ' } },
          ],
        },
      ],
    }
    const snapshot = structuredClone(doc)

    const fc = derivePoiFeatureCollection(doc)
    expect(fc.features).toHaveLength(1)
    expect(fc.features[0]).toEqual({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [180, -90] },
      properties: { label: 'Valide', lat: ' -90 ', lng: ' 180 ' },
    })
    expect(doc).toEqual(snapshot)
  })

  it('conserve intégralement un grand document de 1000+ POIs et les doublons aux mêmes coordonnées', () => {
    const uniqueCount = 1000
    const duplicateCount = 5
    const sharedLat = '48.8584'
    const sharedLng = '2.2945'

    const pois: JSONContent[] = []
    for (let i = 0; i < uniqueCount; i++) {
      const lat = (42 + (i % 100) * 0.05).toFixed(4)
      const lng = (-4 + Math.floor(i / 100) * 0.1).toFixed(4)
      pois.push({ type: 'poi', attrs: { label: `Lieu ${i}`, lat, lng } })
    }
    for (let j = 0; j < duplicateCount; j++) {
      pois.push({
        type: 'poi',
        attrs: { label: `Doublon ${j}`, lat: sharedLat, lng: sharedLng },
      })
    }

    const doc: JSONContent = {
      type: 'doc',
      content: [{ type: 'paragraph', content: pois }],
    }

    const fc = derivePoiFeatureCollection(doc)
    expect(fc.features).toHaveLength(uniqueCount + duplicateCount)

    const duplicates = fc.features.filter(
      (feature) =>
        feature.geometry.coordinates[0] === Number(sharedLng) &&
        feature.geometry.coordinates[1] === Number(sharedLat),
    )
    expect(duplicates).toHaveLength(duplicateCount)
    expect(duplicates.map((feature) => feature.properties.label)).toEqual([
      'Doublon 0',
      'Doublon 1',
      'Doublon 2',
      'Doublon 3',
      'Doublon 4',
    ])
    expect(fc.features[0]?.properties.label).toBe('Lieu 0')
    expect(fc.features[uniqueCount - 1]?.properties.label).toBe(`Lieu ${uniqueCount - 1}`)
  })
})

function poi(label: string, lat: string, lng: string): JSONContent {
  return { type: 'poi', attrs: { label, lat, lng } }
}

function listItem(...content: JSONContent[]): JSONContent {
  return { type: 'listItem', content }
}

function paragraph(...content: JSONContent[]): JSONContent {
  return { type: 'paragraph', content }
}

function bulletList(...items: JSONContent[]): JSONContent {
  return { type: 'bulletList', content: items }
}

describe('deriveRouteFeatureCollection', () => {
  it('retourne une FeatureCollection vide pour une liste sans POI, des POIs orphelins ou une étape unique', () => {
    const doc: JSONContent = {
      type: 'doc',
      content: [
        paragraph(poi('Orphelin 1', '48.8566', '2.3522'), poi('Orphelin 2', '45.7640', '4.8357')),
        bulletList(
          listItem(paragraph({ type: 'text', text: 'Rien ici' })),
          listItem(paragraph({ type: 'text', text: 'Toujours aucun POI' })),
        ),
        bulletList(listItem(paragraph(poi('Seule étape', '43.2965', '5.3698')))),
      ],
    }

    expect(deriveRouteFeatureCollection(doc)).toEqual({
      type: 'FeatureCollection',
      features: [],
    })
  })

  it('extrait les POIs dans l’ordre de lecture d’une liste mixte, y compris plusieurs POIs dans une puce', () => {
    const doc: JSONContent = {
      type: 'doc',
      content: [
        paragraph(poi('Orphelin avant', '47.2184', '-1.5536')),
        bulletList(
          listItem(paragraph({ type: 'text', text: 'Introduction sans POI' })),
          listItem(
            paragraph(
              { type: 'text', text: 'De ' },
              poi('Paris', '48.8566', '2.3522'),
              { type: 'text', text: ' vers ' },
              poi('Lyon', '45.7640', '4.8357'),
            ),
          ),
          listItem(paragraph({ type: 'text', text: 'Pause déjeuner' })),
          listItem(paragraph(poi('Marseille', '43.2965', '5.3698'))),
        ),
        paragraph(poi('Orphelin après', '43.6047', '1.4442')),
      ],
    }

    expect(deriveRouteFeatureCollection(doc)).toEqual({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: [
              [2.3522, 48.8566],
              [4.8357, 45.764],
              [5.3698, 43.2965],
            ],
          },
          properties: { routeIndex: 0 },
        },
      ],
    })
  })

  it('sépare les listes distinctes (paragraphe, titre ou adjacentes) sans les relier', () => {
    const doc: JSONContent = {
      type: 'doc',
      content: [
        bulletList(
          listItem(paragraph(poi('Paris', '48.8566', '2.3522'))),
          listItem(paragraph(poi('Lyon', '45.7640', '4.8357'))),
        ),
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Jour 2' }] },
        bulletList(
          listItem(paragraph(poi('Bordeaux', '44.8378', '-0.5792'))),
          listItem(paragraph(poi('Toulouse', '43.6047', '1.4442'))),
        ),
        paragraph({ type: 'text', text: 'Transbordement' }),
        bulletList(
          listItem(paragraph(poi('Nice', '43.7102', '7.2620'))),
          listItem(paragraph(poi('Cannes', '43.5528', '7.0174'))),
        ),
        bulletList(
          listItem(paragraph(poi('Lille', '50.6292', '3.0573'))),
          listItem(paragraph(poi('Reims', '49.2583', '4.0317'))),
        ),
      ],
    }

    expect(deriveRouteFeatureCollection(doc)).toEqual({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: [
              [2.3522, 48.8566],
              [4.8357, 45.764],
            ],
          },
          properties: { routeIndex: 0 },
        },
        {
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: [
              [-0.5792, 44.8378],
              [1.4442, 43.6047],
            ],
          },
          properties: { routeIndex: 1 },
        },
        {
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: [
              [7.262, 43.7102],
              [7.0174, 43.5528],
            ],
          },
          properties: { routeIndex: 2 },
        },
        {
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: [
              [3.0573, 50.6292],
              [4.0317, 49.2583],
            ],
          },
          properties: { routeIndex: 3 },
        },
      ],
    })
  })

  it('ne considère pas une liste sans POI comme un itinéraire numéroté', () => {
    const doc: JSONContent = {
      type: 'doc',
      content: [
        bulletList(listItem(paragraph({ type: 'text', text: 'Note libre' }))),
        bulletList(
          listItem(paragraph(poi('Paris', '48.8566', '2.3522'))),
          listItem(paragraph(poi('Lyon', '45.7640', '4.8357'))),
        ),
      ],
    }

    const fc = deriveRouteFeatureCollection(doc)
    expect(fc.features).toHaveLength(1)
    expect(fc.features[0]?.properties.routeIndex).toBe(0)
  })

  it('conserve les définitions répétées comme des étapes distinctes', () => {
    const doc: JSONContent = {
      type: 'doc',
      content: [
        bulletList(
          listItem(paragraph(poi('Paris', '48.8566', '2.3522'))),
          listItem(paragraph(poi('Lyon', '45.7640', '4.8357'))),
          listItem(paragraph(poi('Paris', '48.8566', '2.3522'))),
        ),
      ],
    }

    expect(deriveRouteFeatureCollection(doc)).toEqual({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: [
              [2.3522, 48.8566],
              [4.8357, 45.764],
              [2.3522, 48.8566],
            ],
          },
          properties: { routeIndex: 0 },
        },
      ],
    })
  })

  it('interrompt le tracé aux coordonnées inexploitables sans relier les étapes de part et d’autre', () => {
    const docWithoutValidSegments: JSONContent = {
      type: 'doc',
      content: [
        bulletList(
          listItem(paragraph(poi('A', '48.8566', '2.3522'))),
          listItem(paragraph(poi('Invalide', '999', '2.3522'))),
          listItem(paragraph(poi('C', '43.2965', '5.3698'))),
        ),
      ],
    }

    expect(deriveRouteFeatureCollection(docWithoutValidSegments)).toEqual({
      type: 'FeatureCollection',
      features: [],
    })

    const docWithTwoSegments: JSONContent = {
      type: 'doc',
      content: [
        bulletList(
          listItem(paragraph(poi('A', '48.8566', '2.3522'))),
          listItem(paragraph(poi('B', '45.7640', '4.8357'))),
          listItem(paragraph(poi('Invalide', '', 'nord'))),
          listItem(paragraph(poi('C', '43.2965', '5.3698'))),
          listItem(paragraph(poi('D', '43.7102', '7.2620'))),
        ),
      ],
    }
    const snapshot = structuredClone(docWithTwoSegments)

    expect(deriveRouteFeatureCollection(docWithTwoSegments)).toEqual({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: [
              [2.3522, 48.8566],
              [4.8357, 45.764],
            ],
          },
          properties: { routeIndex: 0 },
        },
        {
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: [
              [5.3698, 43.2965],
              [7.262, 43.7102],
            ],
          },
          properties: { routeIndex: 0 },
        },
      ],
    })
    expect(docWithTwoSegments).toEqual(snapshot)
  })
})
