import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { useTravelStore } from '../../store/useTravelStore.ts';
import type { Hotel } from '../../types/travel.ts';
import { formatMoney } from '../../utils/pricing.ts';

interface LeafletHotelMapProps {
  hotels: Hotel[];
  heightClass?: string;
  selectedHotelId?: string;
  onSelectHotel?: (hotelId: string) => void;
}

export function LeafletHotelMap({
  hotels,
  heightClass = 'h-[520px]',
  selectedHotelId,
  onSelectHotel,
}: LeafletHotelMapProps) {
  const { currency } = useTravelStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [20.5937, 78.9629],
      zoom: 5,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    mapRef.current = map;
    layerRef.current = L.layerGroup().addTo(map);

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    if (hotels.length === 0) return;

    const bounds: [number, number][] = [];

    hotels.forEach((hotel) => {
      const { lat, lng } = hotel.coordinates;
      bounds.push([lat, lng]);
      const isSelected = selectedHotelId === hotel.id;
      const priceText = formatMoney(hotel.pricePerNightInr, currency);

      const icon = L.divIcon({
        className: 'safarsetu-map-pin',
        html: `<div style="background:${isSelected ? '#EA580C' : '#0B3B70'};color:#FFFFFF;font-family:JetBrains Mono,monospace;font-size:11px;font-weight:600;padding:4px 8px;border-radius:8px;white-space:nowrap;box-shadow:0 4px 12px rgba(6,29,58,0.28);border:2px solid #FFFFFF;transform:translate(-50%,-50%);">${priceText}</div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const marker = L.marker([lat, lng], { icon }).addTo(layer);

      const popupContainer = document.createElement('div');
      popupContainer.style.minWidth = '180px';
      popupContainer.style.fontFamily = 'DM Sans, system-ui, sans-serif';

      const title = document.createElement('div');
      title.textContent = hotel.name;
      title.style.fontWeight = '700';
      title.style.fontSize = '13px';
      title.style.color = '#0F1E36';

      const sub = document.createElement('div');
      sub.textContent = `${hotel.locality}, ${hotel.city} · ${hotel.guestRating.toFixed(1)}★`;
      sub.style.fontSize = '11px';
      sub.style.color = '#475569';
      sub.style.marginTop = '2px';

      const price = document.createElement('div');
      price.textContent = `${priceText} / night`;
      price.style.fontWeight = '700';
      price.style.fontSize = '13px';
      price.style.color = '#0B3B70';
      price.style.marginTop = '6px';

      popupContainer.append(title, sub, price);

      if (onSelectHotel) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = 'View hotel';
        btn.style.marginTop = '8px';
        btn.style.width = '100%';
        btn.style.padding = '6px 10px';
        btn.style.background = '#EA580C';
        btn.style.color = '#FFFFFF';
        btn.style.border = 'none';
        btn.style.borderRadius = '6px';
        btn.style.fontSize = '11px';
        btn.style.fontWeight = '600';
        btn.style.cursor = 'pointer';
        btn.addEventListener('click', () => onSelectHotel(hotel.id));
        popupContainer.appendChild(btn);
      }

      marker.bindPopup(popupContainer);
    });

    if (bounds.length === 1) {
      map.setView(bounds[0], 13);
    } else {
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 13 });
    }
  }, [hotels, currency, selectedHotelId, onSelectHotel]);

  return (
    <div
      ref={containerRef}
      aria-label="Interactive OpenStreetMap showing hotel locations and nightly rates"
      className={`w-full ${heightClass} rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 z-0`}
    />
  );
}
