import { X } from 'lucide-react';
import { useEffect, useState } from 'react';

export interface FormFieldSchema {
  name: string;
  label: string;
  type: 'text' | 'number' | 'email' | 'password' | 'date' | 'textarea' | 'select' | 'checkbox';
  required?: boolean;
  placeholder?: string;
  options?: { value: string; label: string }[];
  defaultValue?: string | number | boolean;
  colSpan?: 1 | 2;
}

interface FormBuilderProps {
  open: boolean;
  title: string;
  fields: FormFieldSchema[];
  initialValues?: Record<string, unknown>;
  submitLabel?: string;
  loading?: boolean;
  onSubmit: (values: Record<string, unknown>) => void | Promise<void>;
  onClose: () => void;
}

export function FormBuilder({
  open,
  title,
  fields,
  initialValues,
  submitLabel = 'Save',
  loading = false,
  onSubmit,
  onClose,
}: FormBuilderProps) {
  const [values, setValues] = useState<Record<string, unknown>>({});

  useEffect(() => {
    if (!open) return;
    const init: Record<string, unknown> = {};
    for (const f of fields) {
      init[f.name] = initialValues?.[f.name] ?? f.defaultValue ?? (f.type === 'checkbox' ? false : '');
    }
    setValues(init);
  }, [open, fields, initialValues]);

  if (!open) return null;

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(values);
        }}
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1B30] p-6 shadow-xl space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-slate-600 cursor-pointer">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {fields.map((f) => {
            const val = values[f.name];
            const spanClass = f.colSpan === 2 || f.type === 'textarea' ? 'sm:col-span-2' : '';
            if (f.type === 'checkbox') {
              return (
                <label key={f.name} className={`flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer ${spanClass}`}>
                  <input
                    type="checkbox"
                    checked={Boolean(val)}
                    onChange={(e) => setValues((prev) => ({ ...prev, [f.name]: e.target.checked }))}
                    className="rounded border-slate-300"
                  />
                  {f.label}
                </label>
              );
            }
            return (
              <div key={f.name} className={spanClass}>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {f.label} {f.required && <span className="text-rose-500">*</span>}
                </label>
                {f.type === 'textarea' ? (
                  <textarea
                    rows={3}
                    required={f.required}
                    placeholder={f.placeholder}
                    value={String(val ?? '')}
                    onChange={(e) => setValues((prev) => ({ ...prev, [f.name]: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] p-2.5 text-sm"
                  />
                ) : f.type === 'select' ? (
                  <select
                    required={f.required}
                    value={String(val ?? '')}
                    onChange={(e) => setValues((prev) => ({ ...prev, [f.name]: e.target.value }))}
                    className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-2.5 text-sm"
                  >
                    {f.options?.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    type={f.type}
                    required={f.required}
                    placeholder={f.placeholder}
                    value={String(val ?? '')}
                    onChange={(e) =>
                      setValues((prev) => ({
                        ...prev,
                        [f.name]: f.type === 'number' ? Number(e.target.value) : e.target.value,
                      }))
                    }
                    className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101D35] px-3 text-sm"
                  />
                )}
              </div>
            );
          })}
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold cursor-pointer">
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-brand-900 hover:bg-brand-800 dark:bg-accent-500 text-white px-5 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            {loading ? 'Saving...' : submitLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
