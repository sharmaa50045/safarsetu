import { Calendar, GripVertical, Plus, Star, Trash2, Upload } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ConfirmDialog } from '../../../components/admin/ConfirmDialog.tsx';
import { DataTable } from '../../../components/admin/DataTable.tsx';
import { FormBuilder, type FormFieldSchema } from '../../../components/admin/FormBuilder.tsx';
import { StatusBadge } from '../../../components/admin/StatusBadge.tsx';
import { adminApi } from '../../../services/adminApi.ts';
import { useAdminStore } from '../../../store/useAdminStore.ts';
import type { RateCalendarEntry } from '../../../types/admin.ts';
import type { Flight, HolidayPackage, Hotel } from '../../../types/travel.ts';

const FLIGHT_FIELDS: FormFieldSchema[] = [
  { name: 'airline', label: 'Airline', type: 'text', required: true, placeholder: 'IndiGo' },
  { name: 'flightNumber', label: 'Flight Number', type: 'text', required: true, placeholder: '6E-512' },
  { name: 'fromCode', label: 'Origin IATA', type: 'text', required: true, placeholder: 'DEL' },
  { name: 'toCode', label: 'Destination IATA', type: 'text', required: true, placeholder: 'BOM' },
  { name: 'departureTime', label: 'Departure', type: 'text', defaultValue: '09:00' },
  { name: 'arrivalTime', label: 'Arrival', type: 'text', defaultValue: '11:15' },
  { name: 'basePriceInr', label: 'Base Fare (INR)', type: 'number', required: true, defaultValue: 4999 },
  { name: 'seatsLeft', label: 'Seats Available', type: 'number', required: true, defaultValue: 60 },
  { name: 'refundable', label: 'Refundable fare', type: 'checkbox', defaultValue: true },
];

export function FlightsModule() {
  const { showAdminToast } = useAdminStore();
  const [rows, setRows] = useState<(Flight & { active: boolean })[]>([]);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState('airline,flightNumber,fromCode,toCode,priceInr,seatsLeft\nAkasa Air,QP-910,DEL,GOI,4899,42');
  const [csvResult, setCsvResult] = useState<{ createdCount: number; errors: { row: number; reason: string }[] } | null>(null);
  const [disableTarget, setDisableTarget] = useState<(Flight & { active: boolean }) | null>(null);

  const load = useCallback(async (sortBy = '', sortDir: 'asc' | 'desc' = 'desc') => {
    setLoading(true);
    try {
      const res = await adminApi.getFlights(q, page, sortBy, sortDir);
      setRows(res.items);
      setTotalPages(res.totalPages);
    } catch (err) {
      showAdminToast(err instanceof Error ? err.message : 'Could not load flights.');
    } finally {
      setLoading(false);
    }
  }, [q, page, showAdminToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleToggleActive = async (f: Flight & { active: boolean }) => {
    await adminApi.updateFlight(f.id, { active: !f.active });
    showAdminToast(`${f.flightNumber} ${f.active ? 'disabled' : 'enabled'}.`, {
      label: 'Undo',
      onUndo: async () => {
        await adminApi.updateFlight(f.id, { active: f.active });
        load();
      },
    });
    load();
  };

  const handleCsvSubmit = async () => {
    try {
      const res = await adminApi.bulkCsvFlights(csvText);
      setCsvResult(res);
      showAdminToast(`Uploaded ${res.createdCount} flight(s).`);
      load();
    } catch (err) {
      showAdminToast(err instanceof Error ? err.message : 'CSV upload failed.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">Flights Inventory</h1>
          <p className="text-xs text-slate-500">Manage schedules, base fares, seat inventory, and bulk CSV uploads.</p>
        </div>
      </div>

      <DataTable
        rows={rows}
        loading={loading}
        searchValue={q}
        onSearchChange={(val) => {
          setQ(val);
          setPage(1);
        }}
        searchPlaceholder="Search airline, flight #, route..."
        exportFilename="safarsetu-flights"
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
        onSort={(k, d) => load(k, d)}
        bulkActions={[
          {
            label: 'Disable selected',
            destructive: true,
            onClick: async (ids) => {
              for (const id of ids) await adminApi.disableFlight(id);
              showAdminToast(`Disabled ${ids.length} flight(s).`);
              load();
            },
          },
        ]}
        actionsSlot={
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setCsvOpen(true)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold cursor-pointer">
              <Upload className="h-3.5 w-3.5" /> Bulk CSV
            </button>
            <button type="button" onClick={() => setCreateOpen(true)} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-brand-900 dark:bg-accent-500 text-white px-3 text-xs font-semibold cursor-pointer">
              <Plus className="h-3.5 w-3.5" /> Add Flight
            </button>
          </div>
        }
        columns={[
          { key: 'flight', label: 'Flight', csvValue: (r) => `${r.airline} ${r.flightNumber}`, render: (r) => <div><div className="font-semibold text-slate-900 dark:text-white">{r.airline}</div><div className="font-mono text-[11px] text-slate-500">{r.flightNumber}</div></div> },
          { key: 'route', label: 'Route', csvValue: (r) => `${r.fromCode}-${r.toCode}`, render: (r) => <span className="font-mono font-medium">{r.fromCode} → {r.toCode}</span> },
          { key: 'time', label: 'Schedule', render: (r) => <span className="font-mono text-slate-600 dark:text-slate-300">{r.departureTime} – {r.arrivalTime}</span> },
          { key: 'price', label: 'Fare (INR)', align: 'right', sortable: true, csvValue: (r) => r.basePriceInr, render: (r) => <span className="font-mono font-semibold">₹{r.basePriceInr.toLocaleString('en-IN')}</span> },
          { key: 'seats', label: 'Seats', align: 'right', sortable: true, csvValue: (r) => r.seatsLeft, render: (r) => <span className={r.seatsLeft <= 6 ? 'text-rose-600 font-semibold font-mono' : 'font-mono'}>{r.seatsLeft}</span> },
          { key: 'status', label: 'Status', csvValue: (r) => (r.active ? 'ACTIVE' : 'DISABLED'), render: (r) => <StatusBadge status={r.active ? 'ACTIVE' : 'DISABLED'} /> },
          {
            key: 'actions',
            label: '',
            align: 'right',
            render: (r) => (
              <div className="inline-flex items-center gap-2">
                <button type="button" onClick={() => handleToggleActive(r)} className="text-[11px] font-semibold text-brand-800 dark:text-brand-300 hover:underline cursor-pointer">
                  {r.active ? 'Disable' : 'Enable'}
                </button>
              </div>
            ),
          },
        ]}
      />

      <FormBuilder
        open={createOpen}
        title="Add Flight Route"
        fields={FLIGHT_FIELDS}
        onClose={() => setCreateOpen(false)}
        onSubmit={async (vals) => {
          try {
            await adminApi.createFlight(vals);
            showAdminToast('Flight created.');
            setCreateOpen(false);
            load();
          } catch (err) {
            showAdminToast(err instanceof Error ? err.message : 'Failed to create flight.');
          }
        }}
      />

      {csvOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">Bulk Upload Flights (CSV)</h3>
            <p className="text-xs text-slate-500">Format: <code className="font-mono">airline,flightNumber,fromCode,toCode,priceInr,seatsLeft</code></p>
            <textarea rows={6} value={csvText} onChange={(e) => setCsvText(e.target.value)} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#101D35] p-3 text-xs font-mono" />
            {csvResult && (
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-3 text-xs space-y-1">
                <div className="font-semibold text-emerald-700 dark:text-emerald-400">Created {csvResult.createdCount} flight(s)</div>
                {csvResult.errors.map((e) => (
                  <div key={e.row} className="text-rose-600 dark:text-rose-400">Row {e.row}: {e.reason}</div>
                ))}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => { setCsvOpen(false); setCsvResult(null); }} className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold cursor-pointer">Close</button>
              <button type="button" onClick={handleCsvSubmit} className="rounded-lg bg-brand-900 dark:bg-accent-500 text-white px-4 py-2 text-xs font-semibold cursor-pointer">Upload CSV</button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(disableTarget)}
        title="Disable flight?"
        description={`This hides ${disableTarget?.flightNumber} from public search results.`}
        destructive
        confirmLabel="Disable"
        onCancel={() => setDisableTarget(null)}
        onConfirm={async () => {
          if (disableTarget) await adminApi.disableFlight(disableTarget.id);
          setDisableTarget(null);
          load();
        }}
      />
    </div>
  );
}

export function HotelsModule() {
  const { showAdminToast } = useAdminStore();
  const [rows, setRows] = useState<(Hotel & { published: boolean; gallery: string[] })[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [rateHotel, setRateHotel] = useState<(Hotel & { published: boolean; gallery: string[] }) | null>(null);
  const [rates, setRates] = useState<RateCalendarEntry[]>([]);
  const [rateDate, setRateDate] = useState(new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10));
  const [ratePrice, setRatePrice] = useState(5500);
  const [rateBlackout, setRateBlackout] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Hotel | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getHotels(q, 1);
      setRows(res.items);
    } catch (err) {
      showAdminToast(err instanceof Error ? err.message : 'Could not load hotels.');
    } finally {
      setLoading(false);
    }
  }, [q, showAdminToast]);

  useEffect(() => { load(); }, [load]);

  const openRates = async (h: Hotel & { published: boolean; gallery: string[] }) => {
    setRateHotel(h);
    setRatePrice(h.pricePerNightInr);
    const res = await adminApi.getHotelRates(h.id);
    setRates(res.items);
  };

  const handleImageUpload = async (file: File) => {
    if (!rateHotel) return;
    if (file.size > 2 * 1024 * 1024) {
      showAdminToast('Image must be 2 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const up = await adminApi.uploadImage(String(reader.result || ''));
        const nextGallery = [...rateHotel.gallery, up.url];
        await adminApi.updateHotel(rateHotel.id, { gallery: nextGallery });
        setRateHotel({ ...rateHotel, gallery: nextGallery });
        showAdminToast('Photo uploaded and added to gallery.');
        load();
      } catch (err) {
        showAdminToast(err instanceof Error ? err.message : 'Upload failed.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDropPhoto = async (targetIdx: number) => {
    if (!rateHotel || dragIdx === null || dragIdx === targetIdx) return;
    const next = [...rateHotel.gallery];
    const [moved] = next.splice(dragIdx, 1);
    next.splice(targetIdx, 0, moved);
    setDragIdx(null);
    setRateHotel({ ...rateHotel, gallery: next });
    await adminApi.updateHotel(rateHotel.id, { gallery: next });
    showAdminToast('Gallery order saved.');
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">Hotels &amp; Rate Calendar</h1>
        <p className="text-xs text-slate-500">Upload &amp; reorder photos, toggle publish status, and set date-wise pricing or blackout dates.</p>
      </div>

      <DataTable
        rows={rows}
        loading={loading}
        searchValue={q}
        onSearchChange={setQ}
        searchPlaceholder="Search hotel or city..."
        exportFilename="safarsetu-hotels"
        actionsSlot={
          <button type="button" onClick={() => setCreateOpen(true)} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-brand-900 dark:bg-accent-500 text-white px-3 text-xs font-semibold cursor-pointer">
            <Plus className="h-3.5 w-3.5" /> Add Hotel
          </button>
        }
        columns={[
          { key: 'name', label: 'Property', csvValue: (r) => r.name, render: (r) => <div><div className="font-semibold text-slate-900 dark:text-white">{r.name}</div><div className="text-[11px] text-slate-500">{r.locality}, {r.city}</div></div> },
          { key: 'stars', label: 'Rating', csvValue: (r) => r.guestRating, render: (r) => <span className="font-mono">{r.starRating}★ · {r.guestRating}</span> },
          { key: 'price', label: 'Base Rate', align: 'right', csvValue: (r) => r.pricePerNightInr, render: (r) => <span className="font-mono font-semibold">₹{r.pricePerNightInr.toLocaleString('en-IN')}</span> },
          { key: 'published', label: 'Status', csvValue: (r) => (r.published ? 'PUBLISHED' : 'DRAFT'), render: (r) => <StatusBadge status={r.published ? 'PUBLISHED' : 'DRAFT'} /> },
          {
            key: 'actions',
            label: 'Manage',
            align: 'right',
            render: (r) => (
              <div className="inline-flex items-center gap-2">
                <button type="button" onClick={() => openRates(r)} className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-800 dark:text-brand-300 hover:underline cursor-pointer">
                  <Calendar className="h-3 w-3" /> Rates/Photos
                </button>
                <button type="button" onClick={async () => { await adminApi.updateHotel(r.id, { published: !r.published }); showAdminToast('Visibility updated.'); load(); }} className="text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:underline cursor-pointer">
                  {r.published ? 'Unpublish' : 'Publish'}
                </button>
                <button type="button" onClick={() => setDeleteTarget(r)} aria-label={`Archive ${r.name}`} className="text-rose-500 hover:text-rose-700 cursor-pointer">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ),
          },
        ]}
      />

      <FormBuilder
        open={createOpen}
        title="Add Hotel Property"
        fields={[
          { name: 'name', label: 'Hotel Name', type: 'text', required: true },
          { name: 'city', label: 'City', type: 'text', required: true },
          { name: 'locality', label: 'Locality', type: 'text' },
          { name: 'pricePerNightInr', label: 'Base Nightly Rate (INR)', type: 'number', required: true, defaultValue: 4999 },
          { name: 'starRating', label: 'Star Rating (1-5)', type: 'number', defaultValue: 4 },
          { name: 'description', label: 'Description', type: 'textarea', colSpan: 2 },
        ]}
        onClose={() => setCreateOpen(false)}
        onSubmit={async (vals) => {
          await adminApi.createHotel(vals);
          showAdminToast('Hotel created.');
          setCreateOpen(false);
          load();
        }}
      />

      {rateHotel && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">{rateHotel.name} — Gallery &amp; Rates</h3>
              <button type="button" onClick={() => setRateHotel(null)} className="text-xs font-semibold text-slate-500 cursor-pointer">Close</button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Photos (drag to reorder)</span>
                <label className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold cursor-pointer">
                  <Upload className="h-3 w-3" /> Upload PNG/JPG/WEBP (≤2 MB)
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && handleImageUpload(e.target.files[0])} />
                </label>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {rateHotel.gallery.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    draggable
                    onDragStart={() => setDragIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDropPhoto(idx)}
                    className="relative rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden cursor-move group"
                  >
                    <img src={url} alt="" className="h-20 w-full object-cover" />
                    <span className="absolute top-1 left-1 rounded bg-slate-900/65 text-white p-0.5"><GripVertical className="h-3 w-3" /></span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-4">
              <div className="text-xs font-semibold">Calendar Pricing &amp; Blackout Dates</div>
              <div className="flex flex-wrap items-center gap-2">
                <input type="date" value={rateDate} onChange={(e) => setRateDate(e.target.value)} className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 px-2 text-xs font-mono" />
                <input type="number" value={ratePrice} onChange={(e) => setRatePrice(Number(e.target.value))} className="h-9 w-28 rounded-lg border border-slate-200 dark:border-slate-700 px-2 text-xs font-mono" />
                <label className="inline-flex items-center gap-1 text-xs">
                  <input type="checkbox" checked={rateBlackout} onChange={(e) => setRateBlackout(e.target.checked)} /> Blackout
                </label>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await adminApi.saveHotelRate(rateHotel.id, { date: rateDate, priceInr: ratePrice, availableRooms: rateBlackout ? 0 : 8, blackout: rateBlackout });
                    setRates((prev) => [...prev.filter((x) => x.date !== rateDate), res.entry].sort((a, b) => a.date.localeCompare(b.date)));
                    showAdminToast(`Rate saved for ${rateDate}.`);
                  }}
                  className="h-9 rounded-lg bg-brand-900 dark:bg-accent-500 text-white px-3 text-xs font-semibold cursor-pointer"
                >
                  Save Date Rate
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs max-h-40 overflow-y-auto">
                {rates.length === 0 ? (
                  <p className="text-slate-500 py-2">No date overrides yet.</p>
                ) : (
                  rates.map((rt) => (
                    <div key={rt.id} className="flex items-center justify-between py-2">
                      <span className="font-mono">{rt.date}</span>
                      <span className="font-mono font-semibold">₹{rt.priceInr.toLocaleString('en-IN')}</span>
                      <StatusBadge status={rt.blackout ? 'BLOCKED' : 'ACTIVE'} label={rt.blackout ? 'Blackout' : `${rt.availableRooms} rooms`} />
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Archive hotel?"
        description={`Soft-delete "${deleteTarget?.name}". Existing bookings remain intact.`}
        destructive
        confirmLabel="Archive"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) await adminApi.deleteHotel(deleteTarget.id);
          showAdminToast('Hotel soft-deleted.');
          setDeleteTarget(null);
          load();
        }}
      />
    </div>
  );
}

export function PackagesModule() {
  const { showAdminToast } = useAdminStore();
  const [rows, setRows] = useState<(HolidayPackage & { featured: boolean })[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getPackages(q, 1);
      setRows(res.items);
    } finally {
      setLoading(false);
    }
  }, [q]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">Holiday Packages</h1>
        <p className="text-xs text-slate-500">Build day-wise itineraries, manage inclusions/exclusions, and feature top packages.</p>
      </div>
      <DataTable
        rows={rows}
        loading={loading}
        searchValue={q}
        onSearchChange={setQ}
        exportFilename="safarsetu-packages"
        actionsSlot={
          <button type="button" onClick={() => setCreateOpen(true)} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-brand-900 dark:bg-accent-500 text-white px-3 text-xs font-semibold cursor-pointer">
            <Plus className="h-3.5 w-3.5" /> New Package
          </button>
        }
        columns={[
          { key: 'title', label: 'Package', csvValue: (r) => r.title, render: (r) => <div><div className="font-semibold text-slate-900 dark:text-white">{r.title}</div><div className="text-[11px] text-slate-500">{r.destination} · {r.nights}N/{r.days}D</div></div> },
          { key: 'price', label: 'Starting Price', align: 'right', csvValue: (r) => r.startingPriceInr, render: (r) => <span className="font-mono font-semibold">₹{r.startingPriceInr.toLocaleString('en-IN')}</span> },
          { key: 'itinerary', label: 'Days', render: (r) => <span className="font-mono">{r.itinerary.length} day(s)</span> },
          {
            key: 'featured',
            label: 'Featured',
            render: (r) => (
              <button
                type="button"
                onClick={async () => {
                  await adminApi.updatePackage(r.id, { featured: !r.featured });
                  showAdminToast(`${r.title} ${r.featured ? 'unfeatured' : 'featured'}.`);
                  load();
                }}
                className={`inline-flex items-center gap-1 text-xs font-semibold cursor-pointer ${r.featured ? 'text-amber-600' : 'text-slate-400'}`}
              >
                <Star className={`h-3.5 w-3.5 ${r.featured ? 'fill-amber-400' : ''}`} /> {r.featured ? 'Featured' : 'Standard'}
              </button>
            ),
          },
        ]}
      />
      <FormBuilder
        open={createOpen}
        title="Create Holiday Package"
        fields={[
          { name: 'title', label: 'Package Title', type: 'text', required: true },
          { name: 'destination', label: 'Destination', type: 'text', required: true },
          { name: 'nights', label: 'Nights', type: 'number', defaultValue: 4 },
          { name: 'days', label: 'Days', type: 'number', defaultValue: 5 },
          { name: 'startingPriceInr', label: 'Starting Price (INR)', type: 'number', required: true, defaultValue: 18999 },
          { name: 'featured', label: 'Feature on homepage', type: 'checkbox', defaultValue: false },
          { name: 'inclusionsText', label: 'Inclusions (comma separated)', type: 'textarea', placeholder: 'Hotels, Breakfast, Airport Transfers', colSpan: 2 },
        ]}
        onClose={() => setCreateOpen(false)}
        onSubmit={async (vals) => {
          const inclusions = String(vals.inclusionsText || '').split(',').map((s) => s.trim()).filter(Boolean);
          await adminApi.createPackage({ ...vals, inclusions: inclusions.length ? inclusions : ['Hotels', 'Breakfast'] });
          showAdminToast('Holiday package created.');
          setCreateOpen(false);
          load();
        }}
      />
    </div>
  );
}
