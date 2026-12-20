import { MapPin, Plane, Train } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { api } from '../services/api.ts';
import type { LocationOption, TravelMode } from '../types/travel.ts';

interface LocationAutocompleteProps {
  label: string;
  value: string;
  onChange: (codeOrCity: string) => void;
  mode?: TravelMode;
  useCodeValue?: boolean;
  useStationCode?: boolean;
  placeholder?: string;
  className?: string;
  compact?: boolean;
}

export function LocationAutocomplete({
  label,
  value,
  onChange,
  mode = 'flights',
  useCodeValue = false,
  useStationCode = false,
  placeholder = 'City or airport',
  className = '',
  compact = false,
}: LocationAutocompleteProps) {
  const inputId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [options, setOptions] = useState<LocationOption[]>([]);
  const [selectedMeta, setSelectedMeta] = useState<LocationOption | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    const loadSelected = async () => {
      try {
        const res = await api.searchLocations(value, mode);
        if (!active) return;
        const found = res.items.find(
          (l) =>
            l.code.toUpperCase() === value.toUpperCase() ||
            l.stationCode?.toUpperCase() === value.toUpperCase() ||
            l.city.toLowerCase() === value.toLowerCase(),
        );
        setSelectedMeta(found || null);
      } catch {
        // Keep current fallback label
      }
    };
    if (value) loadSelected();
    return () => {
      active = false;
    };
  }, [value, mode]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.searchLocations(query, mode);
        if (active) setOptions(res.items);
      } catch {
        if (active) setOptions([]);
      } finally {
        if (active) setLoading(false);
      }
    }, 120);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, query, mode]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const displayPrimary = selectedMeta ? selectedMeta.city : value || placeholder;
  const displaySecondary = selectedMeta
    ? useStationCode && selectedMeta.stationName
      ? `${selectedMeta.stationCode} · ${selectedMeta.stationName}`
      : useCodeValue
        ? `${selectedMeta.code} · ${selectedMeta.airportName}`
        : selectedMeta.state || selectedMeta.country
    : placeholder;

  const handleSelect = (loc: LocationOption) => {
    const nextVal = useStationCode && loc.stationCode
      ? loc.stationCode
      : useCodeValue
        ? loc.code
        : loc.city;
    setSelectedMeta(loc);
    onChange(nextVal);
    setOpen(false);
    setQuery('');
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={inputId}
        className={`w-full text-left rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E182B] hover:border-brand-600/60 dark:hover:border-brand-500 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700 ${
          compact ? 'px-3.5 py-2.5' : 'px-4 py-3'
        }`}
      >
        <span id={inputId} className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
          {label}
        </span>
        <span className={`mt-0.5 block font-display font-bold text-slate-900 dark:text-white truncate ${compact ? 'text-sm' : 'text-[17px] leading-snug'}`}>
          {displayPrimary}
        </span>
        <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
          {displaySecondary}
        </span>
      </button>

      {open && (
        <div className="absolute left-0 top-full z-50 mt-2 w-[300px] sm:w-[330px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101B31] shadow-xl overflow-hidden">
          <div className="border-b border-slate-100 dark:border-slate-800 p-2.5">
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={mode === 'trains' ? 'Search station or city...' : 'Search city, airport or code...'}
              className="w-full rounded-lg bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-700"
            />
          </div>
          <ul role="listbox" className="max-h-64 overflow-y-auto py-1">
            {loading && (
              <li className="px-3.5 py-3 text-xs text-slate-500 dark:text-slate-400">Loading locations…</li>
            )}
            {!loading && options.length === 0 && (
              <li className="px-3.5 py-3 text-xs text-slate-500 dark:text-slate-400">No matching cities found.</li>
            )}
            {!loading &&
              options.map((loc) => (
                <li key={`${loc.code}-${loc.stationCode || ''}`}>
                  <button
                    type="button"
                    role="option"
                    onClick={() => handleSelect(loc)}
                    className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-brand-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="mt-0.5 text-slate-400 shrink-0">
                        {mode === 'trains' ? (
                          <Train className="h-4 w-4" />
                        ) : mode === 'flights' ? (
                          <Plane className="h-4 w-4" />
                        ) : (
                          <MapPin className="h-4 w-4" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {loc.city}
                          <span className="font-normal text-slate-500 dark:text-slate-400">
                            , {loc.countryCode === 'IN' ? loc.state || 'India' : loc.country}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {useStationCode && loc.stationName ? loc.stationName : loc.airportName}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-semibold text-brand-900 dark:text-sky-300 shrink-0">
                      {useStationCode && loc.stationCode ? loc.stationCode : loc.code}
                    </span>
                  </button>
                </li>
              ))}
          </ul>
        </div>
      )}
    </div>
  );
}
