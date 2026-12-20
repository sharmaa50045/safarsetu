import { ArrowDownRight, Heart, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { authApi } from '../../services/authApi.ts';
import { useTravelStore } from '../../store/useTravelStore.ts';
import type { WishlistItemRecord } from '../../types/auth.ts';
import { formatPaise } from '../../utils/priceEngine.ts';

export function WishlistSection() {
  const { currency, showToast } = useTravelStore();
  const [items, setItems] = useState<WishlistItemRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authApi.getWishlist();
      setItems(res.items);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load saved wishlist.');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleRemove = async (id: string) => {
    try {
      await authApi.removeWishlist(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
      showToast('Removed from wishlist.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not remove item.');
    }
  };

  const getBookLink = (item: WishlistItemRecord) => {
    if (item.itemType === 'hotel') return `/hotels/${encodeURIComponent(item.itemId)}`;
    if (item.itemType === 'package') return `/holidays/${encodeURIComponent(item.itemId)}`;
    return `/book?type=flight&itemId=${encodeURIComponent(item.itemId)}`;
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Saved Wishlist</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Monitor favourite flights, stays, and holiday packages for fare drops.
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-36 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-10 text-center space-y-3">
          <Heart className="h-8 w-8 mx-auto text-slate-400" />
          <div className="text-sm font-semibold text-slate-900 dark:text-white">Your wishlist is empty</div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
            Explore curated hotels, flights, and holiday packages and save contenders here to track price changes.
          </p>
          <div className="flex items-center justify-center gap-2 pt-1">
            <Link to="/hotels/search" className="rounded-lg bg-brand-900 text-white dark:bg-accent-500 px-4 py-2 text-xs font-semibold">
              Browse Hotels
            </Link>
            <Link to="/holidays" className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold">
              Explore Holidays
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-4 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                {item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    className="h-16 w-20 rounded-lg object-cover shrink-0 border border-slate-100 dark:border-slate-800"
                  />
                ) : (
                  <div className="h-16 w-20 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                    <Heart className="h-5 w-5 text-slate-400" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">{item.title}</h3>
                    <button
                      type="button"
                      onClick={() => handleRemove(item.id)}
                      aria-label={`Remove ${item.title}`}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">{item.subtitle}</p>
                  {item.priceDropped && (
                    <div className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      <ArrowDownRight className="h-3.5 w-3.5" />
                      Price dropped since you saved
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block capitalize">{item.itemType} fare</span>
                  <div className="flex items-baseline gap-2">
                    <span className="font-display text-base font-bold text-slate-900 dark:text-white tabular-nums">
                      {formatPaise(item.currentPriceInr * 100, currency)}
                    </span>
                    {item.priceDropped && (
                      <span className="text-xs text-slate-400 line-through tabular-nums">
                        {formatPaise(item.savedPriceInr * 100, currency)}
                      </span>
                    )}
                  </div>
                </div>
                <Link
                  to={getBookLink(item)}
                  className="rounded-lg bg-brand-900 hover:bg-brand-800 dark:bg-accent-500 text-white px-3.5 py-2 text-xs font-semibold"
                >
                  View &amp; Book
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
