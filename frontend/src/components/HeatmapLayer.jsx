import { useEffect, useRef } from 'react'
import { useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet.heat'

export default function HeatmapLayer({ points, options = {} }) {
  const map = useMap()
  const layerRef = useRef(null)

  useEffect(() => {
    if (!map || !points?.length) return

    if (layerRef.current) {
      map.removeLayer(layerRef.current)
    }

    // points: [[lat, lng, intensity], ...]
    layerRef.current = L.heatLayer(points, {
      radius: 22,
      blur: 18,
      maxZoom: 17,
      max: 1.0,
      gradient: {
        0.0: '#00ff00',
        0.3: '#80ff00',
        0.5: '#ffff00',
        0.7: '#ff8000',
        1.0: '#ff0000',
      },
      ...options,
    }).addTo(map)

    return () => {
      if (layerRef.current && map) {
        map.removeLayer(layerRef.current)
        layerRef.current = null
      }
    }
  }, [map, points])

  return null
}
