import { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { PickupPoint } from '@/api/services/pickupPoints';

type Pos = PickupPoint & { lat: number; lng: number };

// Round pins drawn with CSS (no image files): navy = office, orange ring = the one the buyer picked.
const pin = (on: boolean) =>
  L.divIcon({
    className: '',
    iconSize: on ? [30, 30] : [22, 22],
    iconAnchor: on ? [15, 15] : [11, 11],
    html: `<span style="display:block;width:100%;height:100%;border-radius:9999px;box-sizing:border-box;background:${on ? '#E8590C' : '#174771'};border:3px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,.4)"></span>`,
  });

function Fit({ points }: { points: Pos[] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) { map.setView([points[0].lat, points[0].lng], 15); return; }
    map.fitBounds(L.latLngBounds(points.map(p => [p.lat, p.lng] as [number, number])), { padding: [30, 30], maxZoom: 15 });
  }, [map, points]);
  return null;
}

/** Leaflet map of pickup points that have coordinates. Tapping a pin picks that point. Lazy-loaded by the picker. */
export default function PickupMap({ points, selectedId, onSelect, height = 260 }: {
  points: Pos[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  height?: number;
}) {
  return (
    <div className="relative isolate z-0 rounded-[10px] overflow-hidden border border-bone" style={{ height }}>
      <MapContainer center={[points[0].lat, points[0].lng]} zoom={12} style={{ height: '100%', width: '100%' }} scrollWheelZoom={false}>
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        <Fit points={points} />
        {points.map(p => (
          <Marker
            key={p._id}
            position={[p.lat, p.lng]}
            icon={pin(p._id === selectedId)}
            zIndexOffset={p._id === selectedId ? 1000 : 0}
            title={p.name}
            keyboard
            eventHandlers={{ click: () => onSelect(p._id) }}
          />
        ))}
      </MapContainer>
    </div>
  );
}
