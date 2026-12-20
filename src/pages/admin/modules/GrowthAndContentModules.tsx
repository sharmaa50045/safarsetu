import { Check, Flag, Mail, Plus, Save, Send, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ConfirmDialog } from '../../../components/admin/ConfirmDialog.tsx';
import { DataTable } from '../../../components/admin/DataTable.tsx';
import { FormBuilder, type FormFieldSchema } from '../../../components/admin/FormBuilder.tsx';
import { StatusBadge } from '../../../components/admin/StatusBadge.tsx';
import { adminApi } from '../../../services/adminApi.ts';
import { useAdminStore } from '../../../store/useAdminStore.ts';
import type {
  AdminBanner,
  AdminSupportTicket,
  BlogPost,
  BroadcastRecord,
  CmsPage,
  FaqItem,
  ModeratedReview,
  NotificationTemplate,
} from '../../../types/admin.ts';
import type { CouponRule } from '../../../types/booking.ts';
import type { DestinationHighlight, OfferDeal } from '../../../types/travel.ts';

const COUPON_FIELDS: FormFieldSchema[] = [
  { name: 'code', label: 'Coupon Code', type: 'text', required: true, placeholder: 'FESTIVE20' },
  { name: 'title', label: 'Headline', type: 'text', required: true, placeholder: 'Festive getaway offer' },
  { name: 'description', label: 'Description', type: 'textarea', required: true },
  {
    name: 'type',
    label: 'Discount Type',
    type: 'select',
    defaultValue: 'percent',
    options: [
      { value: 'percent', label: 'Percentage (%)' },
      { value: 'flat', label: 'Flat (INR)' },
    ],
  },
  { name: 'value', label: 'Discount Value (% or INR)', type: 'number', required: true, defaultValue: 10 },
  { name: 'maxDiscountInr', label: 'Max Discount Cap (INR)', type: 'number', defaultValue: 2000 },
  { name: 'minCartInr', label: 'Min Cart Value (INR)', type: 'number', defaultValue: 3000 },
  {
    name: 'applicableTo',
    label: 'Applicable To',
    type: 'select',
    defaultValue: 'all',
    options: [
      { value: 'all', label: 'All bookings' },
      { value: 'flight', label: 'Flights' },
      { value: 'hotel', label: 'Hotels' },
      { value: 'package', label: 'Holiday Packages' },
    ],
  },
  { name: 'expiresAt', label: 'Expiry Date', type: 'date', required: true },
  { name: 'perUserLimit', label: 'Per-User Usage Limit', type: 'number', defaultValue: 2 },
  { name: 'showInCarousel', label: 'Mirror in public Offers carousel', type: 'checkbox', defaultValue: true },
];

export function OffersModule() {
  const { showAdminToast } = useAdminStore();
  const [coupons, setCoupons] = useState<CouponRule[]>([]);
  const [offers, setOffers] = useState<OfferDeal[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CouponRule | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CouponRule | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getOffers();
      setCoupons(res.coupons);
      setOffers(res.offers);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = coupons
    .filter(
      (c) =>
        !search.trim() ||
        c.code.toLowerCase().includes(search.toLowerCase()) ||
        c.title.toLowerCase().includes(search.toLowerCase()),
    )
    .map((c) => ({ ...c, id: c.code }));

  const handleSave = async (vals: Record<string, unknown>) => {
    await adminApi.saveCoupon({
      code: String(vals.code || '').toUpperCase().trim(),
      title: String(vals.title || ''),
      description: String(vals.description || ''),
      type: vals.type === 'flat' ? 'flat' : 'percent',
      value: Number(vals.value || 0),
      maxDiscountPaise: vals.maxDiscountInr ? Math.round(Number(vals.maxDiscountInr) * 100) : undefined,
      minCartPaise: Math.round(Number(vals.minCartInr || 0) * 100),
      applicableTo: vals.applicableTo || 'all',
      expiresAt: String(vals.expiresAt || '2026-12-31'),
      perUserLimit: Number(vals.perUserLimit || 2),
      showInCarousel: Boolean(vals.showInCarousel),
    });
    setFormOpen(false);
    setEditing(null);
    showAdminToast('Coupon saved and synced.');
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Offers & Coupons</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Manage checkout promo codes and mirror featured deals directly to the home carousel.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-900 hover:bg-brand-800 dark:bg-accent-500 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" /> New Coupon
        </button>
      </div>

      <DataTable
        rows={filtered}
        loading={loading}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search coupon code..."
        exportFilename="safarsetu-coupons"
        columns={[
          {
            key: 'code',
            label: 'Code',
            csvValue: (r) => r.code,
            render: (r) => <span className="font-mono font-bold text-brand-900 dark:text-accent-400">{r.code}</span>,
          },
          {
            key: 'title',
            label: 'Offer',
            csvValue: (r) => r.title,
            render: (r) => (
              <div>
                <div className="font-semibold text-slate-900 dark:text-white">{r.title}</div>
                <div className="text-[11px] text-slate-500 line-clamp-1">{r.description}</div>
              </div>
            ),
          },
          {
            key: 'discount',
            label: 'Discount',
            csvValue: (r) => (r.discountType === 'percent' ? `${r.discountValue}%` : `₹${r.discountValue}`),
            render: (r) => (
              <span className="tabular-nums font-semibold">
                {r.discountType === 'percent' ? `${r.discountValue}%` : `₹${r.discountValue.toLocaleString('en-IN')}`}
              </span>
            ),
          },
          {
            key: 'scope',
            label: 'Scope',
            csvValue: (r) => r.applicableTypes.join('/'),
            render: (r) => <StatusBadge status={r.applicableTypes.length >= 3 ? 'ALL' : r.applicableTypes[0]?.toUpperCase() || 'ALL'} label={r.applicableTypes.length >= 3 ? 'All' : r.applicableTypes.join(', ')} />,
          },
          {
            key: 'expiresAt',
            label: 'Expires',
            csvValue: (r) => r.expiresAt,
            render: (r) => <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">{r.expiresAt.slice(0, 10)}</span>,
          },
          {
            key: 'actions',
            label: 'Actions',
            align: 'right',
            render: (r) => (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setEditing(r);
                    setFormOpen(true);
                  }}
                  className="rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(r)}
                  aria-label={`Delete ${r.code}`}
                  className="rounded border border-rose-200 dark:border-rose-900/50 p-1 text-rose-600 cursor-pointer hover:bg-rose-50 dark:hover:bg-rose-950/30"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ),
          },
        ]}
      />

      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Live Public Carousel Offers ({offers.length})</h2>
          <span className="text-[11px] text-slate-500">Served from /api/offers</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {offers.slice(0, 6).map((o) => (
            <div key={o.id} className="rounded-lg border border-slate-100 dark:border-slate-800 p-3 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-accent-600 dark:text-accent-400">{o.code}</span>
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  {o.discountType === 'percent' ? `${o.discountValue}% OFF` : `₹${o.discountValue} OFF`}
                </span>
              </div>
              <div className="text-xs font-semibold text-slate-900 dark:text-white">{o.title}</div>
              <div className="text-[11px] text-slate-500 line-clamp-2">{o.subtitle}</div>
            </div>
          ))}
        </div>
      </div>

      <FormBuilder
        open={formOpen}
        title={editing ? `Edit ${editing.code}` : 'Create Coupon'}
        fields={COUPON_FIELDS}
        initialValues={
          editing
            ? {
                code: editing.code,
                title: editing.title,
                description: editing.description,
                type: editing.discountType,
                value: editing.discountValue,
                maxDiscountInr: editing.maxDiscountPaise ? Math.round(editing.maxDiscountPaise / 100) : 2000,
                minCartInr: Math.round((editing.minCartPaise || 0) / 100),
                applicableTo: editing.applicableTypes.length >= 3 ? 'all' : editing.applicableTypes[0] || 'all',
                expiresAt: editing.expiresAt.slice(0, 10),
                perUserLimit: editing.perUserLimit,
                showInCarousel: true,
              }
            : { expiresAt: '2026-12-31' }
        }
        onSubmit={handleSave}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        destructive
        title="Delete Coupon"
        description={`Remove promo code ${deleteTarget?.code}? Active checkouts using this code will no longer apply it.`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!deleteTarget) return;
          await adminApi.deleteCoupon(deleteTarget.code);
          setDeleteTarget(null);
          showAdminToast(`Coupon ${deleteTarget.code} deleted.`);
          await load();
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

type CmsTab = 'banners' | 'pages' | 'blog' | 'faqs' | 'destinations';

export function CmsModule() {
  const { showAdminToast } = useAdminStore();
  const [tab, setTab] = useState<CmsTab>('banners');
  const [banners, setBanners] = useState<AdminBanner[]>([]);
  const [pages, setPages] = useState<CmsPage[]>([]);
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [destinations, setDestinations] = useState<DestinationHighlight[]>([]);
  const [loading, setLoading] = useState(true);

  const [editingPage, setEditingPage] = useState<CmsPage | null>(null);
  const [bannerOpen, setBannerOpen] = useState(false);
  const [blogOpen, setBlogOpen] = useState(false);
  const [blogDraft, setBlogDraft] = useState<Partial<BlogPost>>({
    title: '',
    slug: '',
    excerpt: '',
    category: 'Guides',
    contentHtml: '<p>Write your destination guide here.</p>',
    seoTitle: '',
    seoDescription: '',
    status: 'published',
  });
  const [faqOpen, setFaqOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getCms();
      setBanners(res.banners);
      setPages(res.pages);
      setPosts(res.blogPosts);
      setFaqs(res.faqs);
      setDestinations(res.destinations);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const insertTag = (openTag: string, closeTag: string) => {
    setBlogDraft((prev) => ({
      ...prev,
      contentHtml: `${prev.contentHtml || ''}\n${openTag}Text${closeTag}`,
    }));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Content CMS</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Update banners, SEO pages, blog posts, and FAQs synced immediately to /api/public/site-config.
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1B30] p-0.5 text-xs">
          {(['banners', 'pages', 'blog', 'faqs', 'destinations'] as CmsTab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-md px-3 py-1.5 font-semibold capitalize cursor-pointer ${
                tab === t ? 'bg-brand-900 text-white dark:bg-accent-500' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {tab === 'banners' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setBannerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-900 text-white dark:bg-accent-500 px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add Banner
            </button>
          </div>
          <DataTable
            rows={banners}
            loading={loading}
            columns={[
              { key: 'title', label: 'Banner', render: (r) => <div><div className="font-semibold text-slate-900 dark:text-white">{r.title}</div><div className="text-[11px] text-slate-500">{r.subtitle}</div></div> },
              { key: 'placement', label: 'Placement', render: (r) => <StatusBadge status={r.placement.toUpperCase()} /> },
              { key: 'window', label: 'Schedule', render: (r) => <span className="font-mono text-[11px]">{r.startDate} → {r.endDate}</span> },
              { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.active ? 'ACTIVE' : 'DISABLED'} /> },
            ]}
          />
        </div>
      )}

      {tab === 'pages' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] divide-y divide-slate-100 dark:divide-slate-800">
            {pages.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setEditingPage(p)}
                className={`w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer ${
                  editingPage?.slug === p.slug ? 'bg-slate-50 dark:bg-slate-800/60' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">{p.title}</span>
                  <StatusBadge status={p.status.toUpperCase()} />
                </div>
                <div className="text-[11px] font-mono text-slate-500 mt-0.5">/{p.slug}</div>
              </button>
            ))}
          </div>
          <div className="lg:col-span-2 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-5">
            {!editingPage ? (
              <p className="text-xs text-slate-500 py-8 text-center">Select a static page on the left to edit copy and SEO metadata.</p>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await adminApi.saveCmsPage(editingPage.slug, {
                    title: editingPage.title,
                    body: editingPage.body,
                    seoTitle: editingPage.seoTitle,
                    seoDescription: editingPage.seoDescription,
                    status: editingPage.status,
                  });
                  showAdminToast(`Page "/${editingPage.slug}" updated and synced.`);
                  await load();
                }}
                className="space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Page Title</label>
                    <input
                      value={editingPage.title}
                      onChange={(e) => setEditingPage({ ...editingPage, title: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Status</label>
                    <select
                      value={editingPage.status}
                      onChange={(e) => setEditingPage({ ...editingPage, status: e.target.value as 'published' | 'draft' })}
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-2.5 text-xs"
                    >
                      <option value="published">Published</option>
                      <option value="draft">Draft</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Body Copy</label>
                  <textarea
                    rows={5}
                    value={editingPage.body}
                    onChange={(e) => setEditingPage({ ...editingPage, body: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] p-2.5 text-xs"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">SEO Title</label>
                    <input
                      value={editingPage.seoTitle}
                      onChange={(e) => setEditingPage({ ...editingPage, seoTitle: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">SEO Description</label>
                    <input
                      value={editingPage.seoDescription}
                      onChange={(e) => setEditingPage({ ...editingPage, seoDescription: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-xs"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-brand-900 dark:bg-accent-500 text-white px-4 py-2 text-xs font-semibold cursor-pointer">
                    <Save className="h-3.5 w-3.5" /> Save Page
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {tab === 'blog' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setBlogOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-900 text-white dark:bg-accent-500 px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> New Blog Post
            </button>
          </div>
          <DataTable
            rows={posts}
            loading={loading}
            columns={[
              { key: 'title', label: 'Article', render: (r) => <div><div className="font-semibold text-slate-900 dark:text-white">{r.title}</div><div className="text-[11px] text-slate-500">/{r.slug}</div></div> },
              { key: 'category', label: 'Category', render: (r) => <span>{r.category}</span> },
              { key: 'author', label: 'Author', render: (r) => <span>{r.author}</span> },
              { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status.toUpperCase()} /> },
            ]}
          />
        </div>
      )}

      {tab === 'faqs' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setFaqOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-900 text-white dark:bg-accent-500 px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add FAQ
            </button>
          </div>
          <DataTable
            rows={faqs}
            loading={loading}
            columns={[
              { key: 'question', label: 'Question', render: (r) => <div><div className="font-semibold text-slate-900 dark:text-white">{r.question}</div><div className="text-[11px] text-slate-500 line-clamp-1">{r.answer}</div></div> },
              { key: 'category', label: 'Category', render: (r) => <span>{r.category}</span> },
              { key: 'status', label: 'Visible', render: (r) => <StatusBadge status={r.active ? 'ACTIVE' : 'DISABLED'} /> },
            ]}
          />
        </div>
      )}

      {tab === 'destinations' && (
        <DataTable
          rows={destinations}
          loading={loading}
          columns={[
            { key: 'name', label: 'Destination', render: (r) => <span className="font-semibold text-slate-900 dark:text-white">{r.city}</span> },
            { key: 'region', label: 'State / Country', render: (r) => <span>{r.stateOrCountry}</span> },
            { key: 'tagline', label: 'Tagline', render: (r) => <span className="text-slate-500">{r.tagline}</span> },
            { key: 'price', label: 'Starting Fare', align: 'right', render: (r) => <span className="tabular-nums font-semibold">₹{r.startingFareInr.toLocaleString('en-IN')}</span> },
          ]}
        />
      )}

      <FormBuilder
        open={bannerOpen}
        title="Add Promotional Banner"
        fields={[
          { name: 'title', label: 'Headline', type: 'text', required: true },
          { name: 'subtitle', label: 'Subtitle', type: 'text', required: true },
          { name: 'ctaLabel', label: 'CTA Label', type: 'text', defaultValue: 'Explore Now' },
          { name: 'ctaLink', label: 'CTA Link', type: 'text', defaultValue: '/holidays' },
          { name: 'imageUrl', label: 'Image URL', type: 'text', defaultValue: 'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=1200' },
          {
            name: 'placement',
            label: 'Placement',
            type: 'select',
            defaultValue: 'carousel',
            options: [
              { value: 'hero', label: 'Hero' },
              { value: 'carousel', label: 'Carousel' },
              { value: 'promo', label: 'Promo Strip' },
            ],
          },
          { name: 'startDate', label: 'Start Date', type: 'date', defaultValue: '2026-01-01' },
          { name: 'endDate', label: 'End Date', type: 'date', defaultValue: '2026-12-31' },
          { name: 'active', label: 'Active immediately', type: 'checkbox', defaultValue: true },
        ]}
        onSubmit={async (vals) => {
          await adminApi.saveBanner(vals);
          setBannerOpen(false);
          showAdminToast('Banner published.');
          await load();
        }}
        onClose={() => setBannerOpen(false)}
      />

      {blogOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await adminApi.saveBlogPost(blogDraft as Record<string, unknown>);
              setBlogOpen(false);
              showAdminToast('Blog post saved (HTML sanitized on server).');
              await load();
            }}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-6 shadow-xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">New Blog Post</h3>
              <button type="button" onClick={() => setBlogOpen(false)} className="text-slate-400 cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                placeholder="Post title"
                value={blogDraft.title || ''}
                onChange={(e) => setBlogDraft({ ...blogDraft, title: e.target.value })}
                className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-xs"
              />
              <input
                required
                placeholder="slug-like-this"
                value={blogDraft.slug || ''}
                onChange={(e) => setBlogDraft({ ...blogDraft, slug: e.target.value })}
                className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-xs font-mono"
              />
            </div>
            <input
              placeholder="Short excerpt"
              value={blogDraft.excerpt || ''}
              onChange={(e) => setBlogDraft({ ...blogDraft, excerpt: e.target.value })}
              className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-xs"
            />
            <div className="flex flex-wrap gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-2">
              <button type="button" onClick={() => insertTag('<h2>', '</h2>')} className="rounded border px-2 py-0.5 text-[11px] font-semibold cursor-pointer">H2</button>
              <button type="button" onClick={() => insertTag('<strong>', '</strong>')} className="rounded border px-2 py-0.5 text-[11px] font-semibold cursor-pointer">Bold</button>
              <button type="button" onClick={() => insertTag('<em>', '</em>')} className="rounded border px-2 py-0.5 text-[11px] font-semibold cursor-pointer">Italic</button>
              <button type="button" onClick={() => insertTag('<ul><li>', '</li></ul>')} className="rounded border px-2 py-0.5 text-[11px] font-semibold cursor-pointer">List</button>
              <span className="ml-auto text-[10px] text-slate-400 self-center">Scripts & inline handlers are stripped server-side</span>
            </div>
            <textarea
              rows={6}
              value={blogDraft.contentHtml || ''}
              onChange={(e) => setBlogDraft({ ...blogDraft, contentHtml: e.target.value })}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] p-2.5 text-xs font-mono"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                placeholder="SEO Title"
                value={blogDraft.seoTitle || ''}
                onChange={(e) => setBlogDraft({ ...blogDraft, seoTitle: e.target.value })}
                className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-xs"
              />
              <input
                placeholder="SEO Description"
                value={blogDraft.seoDescription || ''}
                onChange={(e) => setBlogDraft({ ...blogDraft, seoDescription: e.target.value })}
                className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setBlogOpen(false)} className="rounded-lg border px-4 py-2 text-xs font-semibold cursor-pointer">Cancel</button>
              <button type="submit" className="rounded-lg bg-brand-900 dark:bg-accent-500 text-white px-5 py-2 text-xs font-semibold cursor-pointer">Publish Post</button>
            </div>
          </form>
        </div>
      )}

      <FormBuilder
        open={faqOpen}
        title="Add FAQ Item"
        fields={[
          { name: 'category', label: 'Category', type: 'text', required: true, defaultValue: 'Bookings' },
          { name: 'question', label: 'Question', type: 'text', required: true, colSpan: 2 },
          { name: 'answer', label: 'Answer', type: 'textarea', required: true },
          { name: 'active', label: 'Visible publicly', type: 'checkbox', defaultValue: true },
        ]}
        onSubmit={async (vals) => {
          await adminApi.saveFaq(vals);
          setFaqOpen(false);
          showAdminToast('FAQ saved.');
          await load();
        }}
        onClose={() => setFaqOpen(false)}
      />
    </div>
  );
}

export function ReviewsModule() {
  const { showAdminToast } = useAdminStore();
  const [rows, setRows] = useState<ModeratedReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('ALL');
  const [replyTarget, setReplyTarget] = useState<ModeratedReview | null>(null);
  const [replyText, setReplyText] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getReviews();
      setRows(res.items);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = rows.filter((r) => filter === 'ALL' || r.status === filter);

  const moderate = async (id: string, status: string) => {
    await adminApi.moderateReview(id, { status });
    showAdminToast(`Review marked ${status}.`);
    await load();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Review Moderation</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">Approve, flag, reject, or post official brand replies to traveller reviews.</p>
      </div>

      <DataTable
        rows={filtered}
        loading={loading}
        filterSlot={
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-2.5 text-xs"
          >
            <option value="ALL">All statuses</option>
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="FLAGGED">Flagged</option>
            <option value="REJECTED">Rejected</option>
          </select>
        }
        columns={[
          {
            key: 'item',
            label: 'Listing / Review',
            render: (r) => (
              <div className="max-w-md">
                <div className="font-semibold text-slate-900 dark:text-white">{r.itemName} · {r.rating}/5</div>
                <div className="text-[11px] font-medium text-slate-700 dark:text-slate-200">{r.title}</div>
                <div className="text-[11px] text-slate-500 line-clamp-2">{r.comment}</div>
                {r.brandReply && <div className="mt-1 text-[11px] text-brand-800 dark:text-accent-400">Reply: {r.brandReply}</div>}
              </div>
            ),
          },
          { key: 'user', label: 'Traveller', render: (r) => <span>{r.userName}</span> },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          {
            key: 'actions',
            label: 'Actions',
            align: 'right',
            render: (r) => (
              <div className="inline-flex items-center gap-1">
                <button type="button" onClick={() => moderate(r.id, 'APPROVED')} title="Approve" className="rounded bg-emerald-50 p-1.5 text-emerald-700 cursor-pointer"><Check className="h-3.5 w-3.5" /></button>
                <button type="button" onClick={() => moderate(r.id, 'FLAGGED')} title="Flag" className="rounded bg-amber-50 p-1.5 text-amber-700 cursor-pointer"><Flag className="h-3.5 w-3.5" /></button>
                <button type="button" onClick={() => moderate(r.id, 'REJECTED')} title="Reject" className="rounded bg-rose-50 p-1.5 text-rose-700 cursor-pointer"><X className="h-3.5 w-3.5" /></button>
                <button
                  type="button"
                  onClick={() => {
                    setReplyTarget(r);
                    setReplyText(r.brandReply || '');
                  }}
                  className="rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold cursor-pointer"
                >
                  Reply
                </button>
              </div>
            ),
          },
        ]}
      />

      {replyTarget && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-5 space-y-3">
            <h3 className="text-sm font-bold">Official Reply — {replyTarget.itemName}</h3>
            <textarea
              rows={4}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Thank the traveller or share a resolution..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] p-2.5 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReplyTarget(null)} className="rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer">Cancel</button>
              <button
                type="button"
                onClick={async () => {
                  await adminApi.moderateReview(replyTarget.id, { brandReply: replyText, status: 'APPROVED' });
                  setReplyTarget(null);
                  showAdminToast('Brand reply posted.');
                  await load();
                }}
                className="rounded-lg bg-brand-900 dark:bg-accent-500 text-white px-4 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Post Reply
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function formatSla(iso: string): { label: string; overdue: boolean } {
  const diffMs = new Date(iso).getTime() - Date.now();
  const absHrs = Math.round(Math.abs(diffMs) / 3600000);
  if (diffMs < 0) return { label: `Overdue ${absHrs}h`, overdue: true };
  return { label: `${absHrs}h left`, overdue: false };
}

export function SupportModule() {
  const { showAdminToast } = useAdminStore();
  const [tickets, setTickets] = useState<AdminSupportTicket[]>([]);
  const [canned, setCanned] = useState<{ id: string; title: string; body: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<AdminSupportTicket | null>(null);
  const [note, setNote] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getSupportTickets();
      setTickets(res.items);
      setCanned(res.cannedReplies);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = tickets.filter((t) => statusFilter === 'ALL' || t.status === statusFilter);

  const updateTicket = async (id: string, payload: Record<string, unknown>, msg: string) => {
    const res = await adminApi.updateSupportTicket(id, payload);
    setSelected(res.item);
    showAdminToast(msg);
    await load();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Support Desk</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">Assign tickets, track SLA windows, log internal notes, and send canned replies.</p>
      </div>

      <DataTable
        rows={filtered}
        loading={loading}
        filterSlot={
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-2.5 text-xs"
          >
            <option value="ALL">All statuses</option>
            <option value="OPEN">Open</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
          </select>
        }
        columns={[
          { key: 'ref', label: 'Ticket', render: (r) => <span className="font-mono font-bold text-brand-900 dark:text-accent-400">{r.reference}</span> },
          {
            key: 'subject',
            label: 'Issue',
            render: (r) => (
              <div>
                <div className="font-semibold text-slate-900 dark:text-white">{r.subject}</div>
                <div className="text-[11px] text-slate-500">{r.userName} · {r.userEmail}</div>
              </div>
            ),
          },
          { key: 'priority', label: 'Priority', render: (r) => <StatusBadge status={r.priority} /> },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          {
            key: 'sla',
            label: 'SLA',
            render: (r) => {
              const s = formatSla(r.slaDueAt);
              return <span className={`font-mono text-[11px] font-semibold ${s.overdue ? 'text-rose-600' : 'text-slate-600 dark:text-slate-300'}`}>{s.label}</span>;
            },
          },
          {
            key: 'actions',
            label: 'Manage',
            align: 'right',
            render: (r) => (
              <button type="button" onClick={() => setSelected(r)} className="rounded border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold cursor-pointer">
                Open
              </button>
            ),
          },
        ]}
      />

      {selected && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-6 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="font-mono text-xs text-slate-500">{selected.reference}</div>
                <h3 className="text-base font-bold">{selected.subject}</h3>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="text-slate-400 cursor-pointer"><X className="h-5 w-5" /></button>
            </div>

            <div className="rounded-lg bg-slate-50 dark:bg-[#101D35] p-3 text-xs text-slate-700 dark:text-slate-200">
              {selected.message}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <select
                value={selected.status}
                onChange={(e) => updateTicket(selected.id, { status: e.target.value }, 'Ticket status updated.')}
                className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-2 text-xs"
              >
                <option value="OPEN">OPEN</option>
                <option value="IN_PROGRESS">IN_PROGRESS</option>
                <option value="RESOLVED">RESOLVED</option>
              </select>
              <select
                value={selected.priority}
                onChange={(e) => updateTicket(selected.id, { priority: e.target.value }, 'Priority updated.')}
                className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-2 text-xs"
              >
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
                <option value="URGENT">URGENT</option>
              </select>
              <input
                placeholder="Assign agent email"
                defaultValue={selected.assignedTo || ''}
                onBlur={(e) => {
                  if (e.target.value !== (selected.assignedTo || '')) {
                    void updateTicket(selected.id, { assignedTo: e.target.value || null }, 'Assignment updated.');
                  }
                }}
                className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-2.5 text-xs"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Internal Notes & Canned Replies</span>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const tpl = canned.find((c) => c.id === e.target.value);
                    if (tpl) setNote(tpl.body);
                  }}
                  className="h-7 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-2 text-[11px]"
                >
                  <option value="">Insert canned reply...</option>
                  {canned.map((c) => (
                    <option key={c.id} value={c.id}>{c.title}</option>
                  ))}
                </select>
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1.5">
                {selected.internalNotes.map((n, i) => (
                  <div key={i} className="rounded-lg border border-slate-100 dark:border-slate-800 p-2 text-[11px]">
                    <div className="font-semibold text-slate-700 dark:text-slate-200">{n.author} · <span className="font-normal text-slate-400">{new Date(n.createdAt).toLocaleString()}</span></div>
                    <div className="text-slate-600 dark:text-slate-300 mt-0.5">{n.text}</div>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Add an internal note..."
                  className="flex-1 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-xs"
                />
                <button
                  type="button"
                  disabled={!note.trim()}
                  onClick={async () => {
                    await updateTicket(selected.id, { note: note.trim() }, 'Note added.');
                    setNote('');
                  }}
                  className="rounded-lg bg-brand-900 dark:bg-accent-500 text-white px-4 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Save Note
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function NotificationsModule() {
  const { showAdminToast } = useAdminStore();
  const [broadcasts, setBroadcasts] = useState<BroadcastRecord[]>([]);
  const [templates, setTemplates] = useState<NotificationTemplate[]>([]);
  const [channel, setChannel] = useState('email');
  const [segment, setSegment] = useState('all_users');
  const [subject, setSubject] = useState('Monsoon escapes starting at ₹2,999');
  const [bodyTemplate, setBodyTemplate] = useState('Hi {{name}}, your next getaway awaits. Use code MONSOON15 on booking {{booking_id}}.');
  const [editingTpl, setEditingTpl] = useState<NotificationTemplate | null>(null);

  const load = useCallback(async () => {
    const res = await adminApi.getNotifications();
    setBroadcasts(res.broadcasts);
    setTemplates(res.templates);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Notifications & Broadcasts</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">Send targeted email, SMS, or push campaigns and customize transactional templates.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await adminApi.sendBroadcast({ channel, segment, subject, bodyTemplate });
            showAdminToast('Broadcast queued and logged.');
            await load();
          }}
          className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-5 space-y-3"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Mail className="h-4 w-4 text-brand-700 dark:text-accent-400" /> Send Broadcast
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select value={channel} onChange={(e) => setChannel(e.target.value)} className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-2.5 text-xs">
              <option value="email">Email</option>
              <option value="sms">SMS</option>
              <option value="push">Push Notification</option>
            </select>
            <select value={segment} onChange={(e) => setSegment(e.target.value)} className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-2.5 text-xs">
              <option value="all_users">All Users</option>
              <option value="recent_bookers">Recent Bookers</option>
              <option value="high_value">High-Value Travellers</option>
              <option value="unverified">Unverified Accounts</option>
            </select>
          </div>
          <input
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Subject line"
            className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-xs"
          />
          <textarea
            rows={4}
            required
            value={bodyTemplate}
            onChange={(e) => setBodyTemplate(e.target.value)}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] p-2.5 text-xs"
          />
          <div className="text-[11px] text-slate-500">Supported placeholders: <code>{'{{name}}'}</code>, <code>{'{{booking_id}}'}</code></div>
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-brand-900 dark:bg-accent-500 text-white px-4 py-2 text-xs font-semibold cursor-pointer">
            <Send className="h-3.5 w-3.5" /> Send Campaign
          </button>
        </form>

        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Transactional Templates</h2>
          <div className="space-y-2">
            {templates.map((tpl) => (
              <div key={tpl.id} className="rounded-lg border border-slate-100 dark:border-slate-800 p-3 flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">{tpl.name}</div>
                  <div className="text-[11px] text-slate-500">{tpl.channel.toUpperCase()} · {tpl.variables.map((v) => `{{${v}}}`).join(', ')}</div>
                </div>
                <button type="button" onClick={() => setEditingTpl(tpl)} className="rounded border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold cursor-pointer">Edit</button>
              </div>
            ))}
          </div>
        </div>
      </div>

      <DataTable
        rows={broadcasts}
        emptyTitle="No broadcasts yet"
        emptySubtitle="Sent email, push, and SMS campaigns will appear here."
        columns={[
          { key: 'subject', label: 'Subject', render: (r) => <span className="font-semibold text-slate-900 dark:text-white">{r.subject}</span> },
          { key: 'channel', label: 'Channel', render: (r) => <StatusBadge status={r.channel.toUpperCase()} /> },
          { key: 'segment', label: 'Segment', render: (r) => <span className="text-xs text-slate-600 dark:text-slate-300">{r.segment.replace(/_/g, ' ')}</span> },
          { key: 'count', label: 'Recipients', align: 'right', render: (r) => <span className="tabular-nums">{r.recipientCount}</span> },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          { key: 'sentAt', label: 'Sent', render: (r) => <span className="font-mono text-[11px] text-slate-500">{new Date(r.sentAt).toLocaleString()}</span> },
        ]}
      />

      {editingTpl && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await adminApi.updateTemplate(editingTpl.id, { subject: editingTpl.subject, body: editingTpl.body });
              setEditingTpl(null);
              showAdminToast('Template updated.');
              await load();
            }}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-5 space-y-3"
          >
            <h3 className="text-sm font-bold">Edit Template — {editingTpl.name}</h3>
            <input
              value={editingTpl.subject}
              onChange={(e) => setEditingTpl({ ...editingTpl, subject: e.target.value })}
              className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-xs"
            />
            <textarea
              rows={5}
              value={editingTpl.body}
              onChange={(e) => setEditingTpl({ ...editingTpl, body: e.target.value })}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] p-2.5 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingTpl(null)} className="rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer">Cancel</button>
              <button type="submit" className="rounded-lg bg-brand-900 dark:bg-accent-500 text-white px-4 py-1.5 text-xs font-semibold cursor-pointer">Save</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
