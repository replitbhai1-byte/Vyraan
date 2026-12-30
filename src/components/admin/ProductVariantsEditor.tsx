import { Layers, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { ProductImageItemDTO, ProductVariantItemDTO } from '../../services/api';

const PRESET_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const OPTION_TYPES = ['Size', 'Color', 'Fabric', 'Material', 'Style', 'Weight', 'Custom'] as const;

interface OptionGroup {
  id: string;
  name: string;
  values: string[];
  colorHexMap: Record<string, string>;
}

export function ProductVariantsEditor({
  baseSku,
  basePrice,
  baseMrp,
  images,
  variants,
  onChange,
  onNotify,
}: {
  baseSku: string;
  basePrice: number;
  baseMrp: number;
  images: ProductImageItemDTO[];
  variants: ProductVariantItemDTO[];
  onChange: (next: ProductVariantItemDTO[]) => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}) {
  const [options, setOptions] = useState<OptionGroup[]>([
    { id: 'opt-size', name: 'Size', values: [], colorHexMap: {} },
    { id: 'opt-color', name: 'Color', values: [], colorHexMap: {} },
  ]);
  const [valueDrafts, setValueDrafts] = useState<Record<string, string>>({});
  const [colorHexDraft, setColorHexDraft] = useState('#2563FF');
  const [newOptionName, setNewOptionName] = useState<(typeof OPTION_TYPES)[number]>('Fabric');
  const [customOptionLabel, setCustomOptionLabel] = useState('');

  // Bulk editor controls
  const [bulkPrice, setBulkPrice] = useState('');
  const [bulkCompareAt, setBulkCompareAt] = useState('');
  const [bulkStock, setBulkStock] = useState('');

  const addOptionValue = (optId: string, rawVal: string, hex?: string) => {
    const val = rawVal.trim();
    if (!val) return;
    setOptions((prev) =>
      prev.map((o) => {
        if (o.id !== optId) return o;
        if (o.values.some((existing) => existing.toLowerCase() === val.toLowerCase())) return o;
        return {
          ...o,
          values: [...o.values, val],
          colorHexMap: hex ? { ...o.colorHexMap, [val]: hex } : o.colorHexMap,
        };
      })
    );
    setValueDrafts((prev) => ({ ...prev, [optId]: '' }));
  };

  const removeOptionValue = (optId: string, val: string) => {
    setOptions((prev) =>
      prev.map((o) => (o.id === optId ? { ...o, values: o.values.filter((v) => v !== val) } : o))
    );
  };

  const addOptionGroup = () => {
    const name = newOptionName === 'Custom' ? customOptionLabel.trim() : newOptionName;
    if (!name) {
      onNotify('Enter a name for the custom option.', 'error');
      return;
    }
    if (options.some((o) => o.name.toLowerCase() === name.toLowerCase())) {
      onNotify(`Option "${name}" already exists.`, 'info');
      return;
    }
    setOptions((prev) => [
      ...prev,
      { id: `opt-${Date.now()}`, name, values: [], colorHexMap: {} },
    ]);
    setCustomOptionLabel('');
  };

  const generateCombinations = () => {
    const activeGroups = options.filter((o) => o.values.length > 0);
    if (activeGroups.length === 0) {
      onNotify('Add at least one value (e.g., S, M, L or Black, Blue) before generating variants.', 'error');
      return;
    }

    type ComboEntry = { name: string; value: string; hex?: string };
    let combos: ComboEntry[][] = [[]];
    for (const grp of activeGroups) {
      const next: ComboEntry[][] = [];
      for (const existing of combos) {
        for (const val of grp.values) {
          next.push([...existing, { name: grp.name, value: val, hex: grp.colorHexMap[val] }]);
        }
      }
      combos = next;
    }

    if (combos.length > 180) {
      onNotify(`Too many combinations (${combos.length}). Keep variants under 180 per product.`, 'error');
      return;
    }

    const existingMap = new Map(variants.map((v) => [v.label.toLowerCase(), v]));
    const skuRoot = (baseSku || 'VYR').replace(/[^A-Z0-9-]/gi, '').toUpperCase() || 'VYR';
    const seenLabels = new Set<string>();
    const generated: ProductVariantItemDTO[] = [];

    for (let i = 0; i < combos.length; i++) {
      const entry = combos[i];
      const label = entry.map((e) => e.value).join(' / ');
      const key = label.toLowerCase();
      if (seenLabels.has(key)) continue;
      seenLabels.add(key);

      const existing = existingMap.get(key);
      if (existing) {
        generated.push(existing);
        continue;
      }

      const findAttr = (n: string) => entry.find((e) => e.name.toLowerCase() === n.toLowerCase());
      const colorAttr = findAttr('Color');
      const sizeAttr = findAttr('Size');
      const fabricAttr = findAttr('Fabric');
      const materialAttr = findAttr('Material');
      const styleAttr = findAttr('Style');
      const weightAttr = findAttr('Weight');
      const codeSuffix = entry
        .map((e) => e.value.replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 4))
        .join('-');

      generated.push({
        sku: `${skuRoot}-${codeSuffix || i + 1}`,
        label,
        color: colorAttr?.value || '',
        colorHex: colorAttr?.hex || '',
        size: sizeAttr?.value || '',
        fabric: fabricAttr?.value || '',
        style: styleAttr?.value || '',
        model: '',
        material: materialAttr?.value || '',
        dimensions: '',
        weight: weightAttr?.value || '',
        imageUrl: images[0]?.publicUrl || '',
        price: basePrice > 0 ? basePrice : null,
        compareAtPrice: baseMrp > 0 ? baseMrp : null,
        priceDelta: 0,
        stock: 0,
        barcode: '',
        available: true,
        status: 'Active',
      });
    }

    onChange(generated);
    onNotify(`Generated ${generated.length} unique variant combination(s).`);
  };

  const applyBulk = () => {
    if (variants.length === 0) return;
    const next = variants.map((v) => ({
      ...v,
      ...(bulkPrice.trim() !== '' && Number.isFinite(Number(bulkPrice))
        ? { price: Math.max(0, Math.round(Number(bulkPrice))) }
        : {}),
      ...(bulkCompareAt.trim() !== '' && Number.isFinite(Number(bulkCompareAt))
        ? { compareAtPrice: Math.max(0, Math.round(Number(bulkCompareAt))) }
        : {}),
      ...(bulkStock.trim() !== '' && Number.isFinite(Number(bulkStock))
        ? { stock: Math.max(0, Math.floor(Number(bulkStock))) }
        : {}),
    }));
    onChange(next);
    setBulkPrice('');
    setBulkCompareAt('');
    setBulkStock('');
    onNotify(`Updated ${next.length} variant(s).`);
  };

  const addManualVariant = () => {
    const skuRoot = (baseSku || 'VYR').replace(/[^A-Z0-9-]/gi, '').toUpperCase() || 'VYR';
    onChange([
      ...variants,
      {
        sku: `${skuRoot}-V${variants.length + 1}`,
        label: `Variant ${variants.length + 1}`,
        color: '',
        colorHex: '',
        size: '',
        fabric: '',
        style: '',
        model: '',
        material: '',
        dimensions: '',
        weight: '',
        imageUrl: '',
        price: basePrice > 0 ? basePrice : null,
        compareAtPrice: baseMrp > 0 ? baseMrp : null,
        priceDelta: 0,
        stock: 0,
        barcode: '',
        available: true,
        status: 'Active',
      },
    ]);
  };

  return (
    <div className="space-y-6">
      {/* Option Builder */}
      <div className="rounded-2xl border border-[#E6ECF5] bg-[#F8FAFC] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#101828] flex items-center gap-1.5">
              <Layers className="h-4 w-4 text-[#2563FF]" /> Variant Options Builder
            </h3>
            <p className="text-xs text-[#667085] mt-0.5">
              Define sizes, colors, fabrics, materials, styles, or custom options, then auto-generate deduplicated combinations.
            </p>
          </div>
          <button
            type="button"
            onClick={generateCombinations}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#2563FF] px-4 py-2 text-xs font-bold text-white hover:bg-[#1D4ED8]"
          >
            <Sparkles className="h-3.5 w-3.5" /> Generate Combinations
          </button>
        </div>

        <div className="space-y-3">
          {options.map((opt) => (
            <div key={opt.id} className="rounded-xl border border-[#E6ECF5] bg-white p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#101828]">{opt.name}</span>
                {options.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setOptions((prev) => prev.filter((o) => o.id !== opt.id))}
                    className="text-[11px] font-semibold text-rose-600 hover:underline"
                  >
                    Remove option
                  </button>
                )}
              </div>

              {opt.name === 'Size' && (
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_SIZES.map((sz) => {
                    const active = opt.values.includes(sz);
                    return (
                      <button
                        key={sz}
                        type="button"
                        onClick={() =>
                          active ? removeOptionValue(opt.id, sz) : addOptionValue(opt.id, sz)
                        }
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border transition ${
                          active
                            ? 'border-[#2563FF] bg-[#2563FF] text-white'
                            : 'border-[#D0D5DD] bg-[#F8FAFC] text-[#344054] hover:border-[#2563FF]'
                        }`}
                      >
                        {sz}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {opt.name === 'Color' && (
                  <input
                    type="color"
                    value={colorHexDraft}
                    onChange={(e) => setColorHexDraft(e.target.value)}
                    title="Pick swatch color"
                    className="h-9 w-11 cursor-pointer rounded-lg border border-[#D0D5DD] p-0.5"
                  />
                )}
                <input
                  type="text"
                  value={valueDrafts[opt.id] || ''}
                  onChange={(e) => setValueDrafts((prev) => ({ ...prev, [opt.id]: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addOptionValue(
                        opt.id,
                        valueDrafts[opt.id] || '',
                        opt.name === 'Color' ? colorHexDraft : undefined
                      );
                    }
                  }}
                  placeholder={`Add ${opt.name.toLowerCase()} value & press Enter...`}
                  className="h-9 flex-1 min-w-[180px] rounded-xl border border-[#D0D5DD] px-3 text-xs outline-none focus:border-[#2563FF]"
                />
                <button
                  type="button"
                  onClick={() =>
                    addOptionValue(
                      opt.id,
                      valueDrafts[opt.id] || '',
                      opt.name === 'Color' ? colorHexDraft : undefined
                    )
                  }
                  className="h-9 rounded-xl bg-[#101828] px-3.5 text-xs font-semibold text-white hover:bg-[#1D2939]"
                >
                  Add
                </button>
              </div>

              {opt.values.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {opt.values.map((val) => (
                    <span
                      key={val}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#E6ECF5] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold text-[#101828]"
                    >
                      {opt.colorHexMap[val] && (
                        <span
                          className="h-3 w-3 rounded-full border border-black/15"
                          style={{ backgroundColor: opt.colorHexMap[val] }}
                        />
                      )}
                      {val}
                      <button
                        type="button"
                        onClick={() => removeOptionValue(opt.id, val)}
                        className="text-slate-400 hover:text-rose-600"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <select
            value={newOptionName}
            onChange={(e) => setNewOptionName(e.target.value as (typeof OPTION_TYPES)[number])}
            className="h-9 rounded-xl border border-[#D0D5DD] bg-white px-3 text-xs font-semibold"
          >
            {OPTION_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          {newOptionName === 'Custom' && (
            <input
              type="text"
              value={customOptionLabel}
              onChange={(e) => setCustomOptionLabel(e.target.value)}
              placeholder="e.g. Pack Size"
              className="h-9 rounded-xl border border-[#D0D5DD] bg-white px-3 text-xs"
            />
          )}
          <button
            type="button"
            onClick={addOptionGroup}
            className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#D0D5DD] bg-white px-3.5 text-xs font-semibold text-[#344054] hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" /> Add Option Type
          </button>
          <button
            type="button"
            onClick={addManualVariant}
            className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 text-xs font-semibold text-[#2563FF] hover:bg-[#DBEAFE]"
          >
            <Plus className="h-3.5 w-3.5" /> Add Single Variant Row
          </button>
        </div>
      </div>

      {/* Bulk Variant Editor */}
      {variants.length > 0 && (
        <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-[#E6ECF5] bg-white p-4">
          <div className="text-xs font-bold text-[#101828] mr-2 self-center">
            Bulk update ({variants.length}):
          </div>
          <div>
            <label className="text-[10px] font-semibold uppercase text-[#667085]">Price (₹)</label>
            <input
              type="number"
              min={0}
              value={bulkPrice}
              onChange={(e) => setBulkPrice(e.target.value)}
              placeholder="All"
              className="mt-1 block h-8 w-24 rounded-lg border border-[#D0D5DD] px-2 text-xs"
            />
          </div>
          <div>
            <label className="text-[10px] font-semibold uppercase text-[#667085]">Compare-at (₹)</label>
            <input
              type="number"
              min={0}
              value={bulkCompareAt}
              onChange={(e) => setBulkCompareAt(e.target.value)}
              placeholder="All"
              className="mt-1 block h-8 w-28 rounded-lg border border-[#D0D5DD] px-2 text-xs"
            />
          </div>
          <div>
            <label className="text-[10px] font-semibold uppercase text-[#667085]">Stock Qty</label>
            <input
              type="number"
              min={0}
              value={bulkStock}
              onChange={(e) => setBulkStock(e.target.value)}
              placeholder="All"
              className="mt-1 block h-8 w-24 rounded-lg border border-[#D0D5DD] px-2 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={applyBulk}
            className="h-8 rounded-lg bg-[#101828] px-4 text-xs font-semibold text-white hover:bg-[#1D2939]"
          >
            Apply to All
          </button>
        </div>
      )}

      {/* Variants Matrix Table */}
      {variants.length === 0 ? (
        <div className="rounded-2xl border border-[#E6ECF5] bg-white p-8 text-center text-xs text-[#667085]">
          No variants configured. Leave empty for a single-SKU product, or generate combinations above.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#E6ECF5] bg-white">
          <table className="w-full min-w-[920px] text-left text-xs">
            <thead className="border-b border-[#E6ECF5] bg-[#F8FAFC] text-[10px] font-bold uppercase tracking-wider text-[#667085]">
              <tr>
                <th className="px-3 py-2.5">Variant</th>
                <th className="px-2 py-2.5">SKU</th>
                <th className="px-2 py-2.5">Price (₹)</th>
                <th className="px-2 py-2.5">Compare-at</th>
                <th className="px-2 py-2.5">Stock</th>
                <th className="px-2 py-2.5">Barcode</th>
                <th className="px-2 py-2.5">Weight</th>
                <th className="px-2 py-2.5">Image</th>
                <th className="px-2 py-2.5">Status</th>
                <th className="px-2 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F4F7]">
              {variants.map((v, idx) => {
                const updateRow = (patch: Partial<ProductVariantItemDTO>) => {
                  const next = [...variants];
                  next[idx] = { ...next[idx], ...patch };
                  onChange(next);
                };
                return (
                  <tr key={`${v.sku}-${idx}`} className="hover:bg-[#F8FAFC]">
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        {v.colorHex && (
                          <span
                            className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15"
                            style={{ backgroundColor: v.colorHex }}
                          />
                        )}
                        <input
                          type="text"
                          value={v.label}
                          onChange={(e) => updateRow({ label: e.target.value })}
                          className="h-8 w-36 rounded-lg border border-[#E6ECF5] px-2 font-semibold text-[#101828]"
                        />
                      </div>
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="text"
                        value={v.sku}
                        onChange={(e) => updateRow({ sku: e.target.value })}
                        className="h-8 w-28 rounded-lg border border-[#E6ECF5] px-2 font-mono text-[11px]"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="number"
                        min={0}
                        value={v.price ?? ''}
                        onChange={(e) =>
                          updateRow({ price: e.target.value === '' ? null : Math.round(Number(e.target.value)) })
                        }
                        className="h-8 w-20 rounded-lg border border-[#E6ECF5] px-2"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="number"
                        min={0}
                        value={v.compareAtPrice ?? ''}
                        onChange={(e) =>
                          updateRow({
                            compareAtPrice: e.target.value === '' ? null : Math.round(Number(e.target.value)),
                          })
                        }
                        className="h-8 w-20 rounded-lg border border-[#E6ECF5] px-2"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="number"
                        min={0}
                        value={v.stock}
                        onChange={(e) => updateRow({ stock: Math.max(0, Math.floor(Number(e.target.value || 0))) })}
                        className="h-8 w-16 rounded-lg border border-[#E6ECF5] px-2"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="text"
                        value={v.barcode}
                        onChange={(e) => updateRow({ barcode: e.target.value })}
                        placeholder="EAN/GTIN"
                        className="h-8 w-24 rounded-lg border border-[#E6ECF5] px-2 text-[11px]"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="text"
                        value={v.weight}
                        onChange={(e) => updateRow({ weight: e.target.value })}
                        placeholder="e.g. 250g"
                        className="h-8 w-20 rounded-lg border border-[#E6ECF5] px-2 text-[11px]"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <select
                        value={v.imageUrl}
                        onChange={(e) => updateRow({ imageUrl: e.target.value })}
                        className="h-8 w-28 rounded-lg border border-[#E6ECF5] bg-white px-1.5 text-[11px]"
                      >
                        <option value="">Default</option>
                        {images.map((im, i) => (
                          <option key={im.publicUrl} value={im.publicUrl}>
                            Img #{i + 1}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-2">
                      <select
                        value={v.status}
                        onChange={(e) =>
                          updateRow({
                            status: e.target.value as 'Active' | 'Inactive',
                            available: e.target.value === 'Active',
                          })
                        }
                        className="h-8 rounded-lg border border-[#E6ECF5] bg-white px-1.5 text-[11px] font-semibold"
                      >
                        <option value="Active">Active</option>
                        <option value="Inactive">Inactive</option>
                      </select>
                    </td>
                    <td className="px-2 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => onChange(variants.filter((_, i) => i !== idx))}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Delete variant"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
