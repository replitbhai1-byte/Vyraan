import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  Eye,
  Loader2,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { api, type AiOrganizedResponseDTO } from '../../services/api';
import { resolveColorHex } from '../../lib/productDisplayParser';

interface SmartPasteOrganizerProps {
  currentTitle: string;
  initialRawText: string;
  onRawTextChange: (text: string) => void;
  onApplyOrganized: (organized: AiOrganizedResponseDTO, rawText: string) => void;
  onOpenCustomerPreview: () => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}

export function SmartPasteOrganizer({
  currentTitle,
  initialRawText,
  onRawTextChange,
  onApplyOrganized,
  onOpenCustomerPreview,
  onNotify,
}: SmartPasteOrganizerProps) {
  const [rawText, setRawText] = useState(initialRawText);
  const [organizing, setOrganizing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<AiOrganizedResponseDTO | null>(null);
  const [applied, setApplied] = useState(false);

  const handleTextChange = (next: string) => {
    setRawText(next);
    onRawTextChange(next);
    if (errorMsg) setErrorMsg(null);
  };

  const handleOrganize = async () => {
    const trimmed = rawText.trim();
    if (trimmed.length < 10) {
      const msg = 'Paste the complete product description (at least 10 characters) first.';
      setErrorMsg(msg);
      onNotify(msg, 'error');
      return;
    }
    if (organizing) return;
    setOrganizing(true);
    setErrorMsg(null);
    setApplied(false);
    try {
      const res = await api.adminCatalogAiOrganize({
        rawText: trimmed,
        currentTitle: currentTitle.trim(),
      });
      setResult(res.organized);
      onNotify('AI organized product details! Review below, then click Apply to Product Form.', 'success');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'AI organization failed. Your pasted text is safely preserved — please retry.';
      setErrorMsg(msg);
      onNotify(msg, 'error');
    } finally {
      setOrganizing(false);
    }
  };

  const handleApply = () => {
    if (!result) return;
    onApplyOrganized(result, rawText);
    setApplied(true);
    onNotify(
      'Organized details applied to editor! Review fields, preview the customer page, and click Save Draft or Publish.',
      'success'
    );
  };

  const removeColor = (kind: 'purchasableColors' | 'designColors', value: string) => {
    if (!result) return;
    setResult({ ...result, [kind]: result[kind].filter((c) => c !== value) });
  };

  const removeSize = (value: string) => {
    if (!result) return;
    setResult({ ...result, sizes: result.sizes.filter((s) => s !== value) });
  };

  return (
    <div className="rounded-3xl border border-[#DCE7FB] bg-gradient-to-br from-[#F7FAFF] via-white to-[#FFFBF2] p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#101828] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
            <Sparkles className="h-3 w-3 text-[#00C8FF]" />
            Smart AI Product Importer
          </div>
          <h2 className="text-base font-bold text-[#101828]">
            Paste Complete Product Information
          </h2>
          <p className="text-xs text-[#667085] max-w-2xl">
            Copy the full product details from Meesho (mixed Hindi/English, bullet points, specs,
            colour notes, and size chart) and paste once below. AI will organize everything into
            clean fields for your review — nothing is auto-published.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenCustomerPreview}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6ECF5] bg-white px-3.5 py-2 text-xs font-semibold text-[#101828] hover:border-[#2563FF] hover:text-[#2563FF]"
        >
          <Eye className="h-3.5 w-3.5" /> Preview Product
        </button>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between text-[11px] text-[#667085]">
          <span className="inline-flex items-center gap-1 font-semibold uppercase tracking-wider">
            <ClipboardPaste className="h-3.5 w-3.5" /> Raw Pasted Information (Saved Separately)
          </span>
          <span className="tabular-nums">{rawText.length.toLocaleString()} chars</span>
        </div>
        <textarea
          rows={6}
          value={rawText}
          onChange={(e) => handleTextChange(e.target.value)}
          placeholder={`Example:\nName: Trending Sky Blue Floral Kurta & Cream Pant Set for Women\nKurta Fabric: Cotton Blend\nKurta Color: Aqua Blue\nSizes: S (Bust Size: 36 in, Shoulder Size: 13 in, Kurta Length: 32 in), M (Bust Size: 38 in...)\nCountry of Origin: India\n...paste complete Meesho copy here (Hindi or English)`}
          className="w-full rounded-2xl border border-[#D0D5DD] bg-white p-3.5 text-xs leading-relaxed text-[#101828] placeholder:text-[#98A2B3] outline-none focus:border-[#2563FF] focus:ring-2 focus:ring-[#2563FF]/15"
        />
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
        >
          <span className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </span>
          <button
            type="button"
            disabled={organizing}
            onClick={() => void handleOrganize()}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-800 disabled:opacity-50"
          >
            <RotateCcw className="h-3 w-3" /> Retry
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          disabled={organizing || rawText.trim().length < 10}
          onClick={() => void handleOrganize()}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563FF] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {organizing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Organizing with AI…
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" /> AI ORGANIZE PRODUCT DETAILS
            </>
          )}
        </button>

        {result && (
          <button
            type="button"
            onClick={handleApply}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
          >
            <CheckCircle2 className="h-4 w-4" />
            {applied ? 'Re-Apply to Product Form' : 'Apply Organized Details to Form'}
          </button>
        )}

        {rawText && (
          <button
            type="button"
            disabled={organizing}
            onClick={() => {
              handleTextChange('');
              setResult(null);
              setApplied(false);
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-[#E6ECF5] bg-white px-3 py-2 text-xs font-semibold text-[#667085] hover:text-rose-600"
          >
            <Trash2 className="h-3.5 w-3.5" /> Clear Text
          </button>
        )}
      </div>

      {/* Organized Preview & Review Panel */}
      {result && (
        <div className="mt-2 rounded-2xl border border-[#E6ECF5] bg-white p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EEF3FA] pb-3">
            <div>
              <h3 className="text-sm font-bold text-[#101828]">
                Review Extracted Details Before Applying
              </h3>
              <p className="text-[11px] text-[#667085]">
                Remove any incorrect colour/size tag below, apply to the form, edit manually, and
                only then Save Draft or Publish.
              </p>
            </div>
            {applied && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" /> Applied to Form
              </span>
            )}
          </div>

          {result.reviewNotes.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-700" />
                Items Marked for Admin Review (Not Invented by AI)
              </p>
              <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                {result.reviewNotes.map((note, idx) => (
                  <li key={`${note}-${idx}`}>{note}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
            <div className="rounded-xl bg-[#F8FAFC] p-3">
              <p className="text-[10px] font-bold uppercase text-[#667085]">Product Name</p>
              <p className="mt-0.5 font-semibold text-[#101828]">{result.name || '—'}</p>
            </div>
            <div className="rounded-xl bg-[#F8FAFC] p-3">
              <p className="text-[10px] font-bold uppercase text-[#667085]">Brand / Gender / Type</p>
              <p className="mt-0.5 font-semibold text-[#101828]">
                {[result.brand || '—', result.gender, result.productType].filter(Boolean).join(' · ')}
              </p>
            </div>
            <div className="rounded-xl bg-[#F8FAFC] p-3">
              <p className="text-[10px] font-bold uppercase text-[#667085]">Fabric / Pattern / Fit</p>
              <p className="mt-0.5 font-semibold text-[#101828]">
                {[result.fabric, result.pattern, result.fitType].filter(Boolean).join(' · ') || '—'}
              </p>
            </div>
          </div>

          {/* Separated Colours & Sizes */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
            <div className="rounded-xl border border-[#E6ECF5] p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                Purchasable Colours ({result.purchasableColors.length})
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {result.purchasableColors.length === 0 ? (
                  <span className="text-[11px] text-[#98A2B3]">None detected</span>
                ) : (
                  result.purchasableColors.map((c) => {
                    const hex = resolveColorHex(c);
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => removeColor('purchasableColors', c)}
                        title="Click to remove"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6ECF5] bg-[#F8FAFC] px-2 py-1 text-[11px] font-medium text-[#101828] hover:border-rose-300 hover:bg-rose-50"
                      >
                        {hex && (
                          <span
                            className="h-2.5 w-2.5 rounded-full border border-black/15"
                            style={{ backgroundColor: hex }}
                          />
                        )}
                        {c} ×
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            <div className="rounded-xl border border-[#E6ECF5] p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#667085]">
                Print / Design Colours ({result.designColors.length})
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {result.designColors.length === 0 ? (
                  <span className="text-[11px] text-[#98A2B3]">None detected</span>
                ) : (
                  result.designColors.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => removeColor('designColors', c)}
                      title="Not a selectable variant — click to remove"
                      className="inline-flex items-center gap-1 rounded-lg border border-dashed border-[#CBD5E1] px-2 py-1 text-[11px] text-[#475467] hover:border-rose-300 hover:bg-rose-50"
                    >
                      {c} ×
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-xl border border-[#E6ECF5] p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#2563FF]">
                Purchasable Sizes ({result.sizes.length})
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {result.sizes.length === 0 ? (
                  <span className="text-[11px] text-[#98A2B3]">None detected</span>
                ) : (
                  result.sizes.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => removeSize(s)}
                      title="Click to remove"
                      className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-bold text-[#1D4ED8] hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
                    >
                      {s} ×
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Size Chart Table Preview */}
          {result.sizeChart && result.sizeChart.rows.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#667085]">
                Extracted Size &amp; Measurement Guide ({result.sizeChart.unit || 'in'})
              </p>
              <div className="overflow-x-auto rounded-xl border border-[#E6ECF5]">
                <table className="w-full min-w-[420px] text-left text-[11px]">
                  <thead className="bg-[#F8FAFC] text-[#475467]">
                    <tr>
                      <th className="px-3 py-2 font-bold">Size</th>
                      {result.sizeChart.columns.map((col) => (
                        <th key={col} className="px-3 py-2 font-bold">
                          {col} ({result.sizeChart?.unit || 'in'})
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF3FA]">
                    {result.sizeChart.rows.map((row) => (
                      <tr key={row.size}>
                        <td className="px-3 py-2 font-bold text-[#101828]">{row.size}</td>
                        {result.sizeChart?.columns.map((col) => (
                          <td key={col} className="px-3 py-2 font-mono-tabular text-[#475467]">
                            {row.values[col] || '—'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Formatted Overview + Specs Preview */}
          {result.formattedSections?.overview && (
            <div className="rounded-xl bg-[#F8FAFC] p-3 text-xs space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#667085]">
                Formatted Overview Preview
              </p>
              <p className="leading-relaxed text-[#101828]">{result.formattedSections.overview}</p>
            </div>
          )}

          {result.specs.length > 0 && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 text-[11px]">
              {result.specs.slice(0, 12).map((sp, i) => (
                <div key={`${sp.label}-${i}`} className="rounded-lg border border-[#EEF3FA] px-2.5 py-1.5">
                  <span className="block text-[10px] text-[#667085]">{sp.label}</span>
                  <span className="font-semibold text-[#101828]">{sp.value}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
