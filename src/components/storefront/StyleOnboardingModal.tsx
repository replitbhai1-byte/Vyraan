import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Check, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { FASHION_IMAGES } from '../../data/fashion';
import type { StylePreference } from '../../types';

interface StyleOnboardingModalProps {
  open: boolean;
  customerName?: string;
  currentPreference?: StylePreference | null;
  allowClose?: boolean;
  onSelect: (preference: StylePreference) => Promise<void>;
  onClose?: () => void;
}

export function StyleOnboardingModal({
  open,
  customerName,
  currentPreference,
  allowClose = false,
  onSelect,
  onClose,
}: StyleOnboardingModalProps) {
  const [selected, setSelected] = useState<StylePreference | null>(currentPreference ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setSelected(currentPreference ?? null);
      setError(null);
    }
  }, [open, currentPreference]);

  // Prevent background page scrolling on mobile while modal is open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const handleConfirm = async () => {
    if (!selected) {
      setError('Please tap MEN or WOMEN above to continue.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSelect(selected);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save your preference. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const firstName = customerName ? customerName.trim().split(' ')[0] : '';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-[110] flex items-end justify-center bg-[#0B0D10]/80 backdrop-blur-md sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="vyraan-style-onboarding-title"
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.99 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="relative flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl bg-[#FAF9F6] text-[#111315] shadow-2xl sm:max-h-[90dvh] sm:rounded-none"
          >
            {/* Mobile grab bar */}
            <div className="flex shrink-0 justify-center pt-2.5 sm:hidden" aria-hidden="true">
              <span className="h-1 w-10 rounded-full bg-[#111315]/20" />
            </div>

            {allowClose && onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close style preference dialog"
                className="absolute right-3.5 top-3.5 z-20 flex h-9 w-9 touch-manipulation items-center justify-center rounded-full border border-[#111315]/15 bg-white/95 text-[#111315] transition hover:bg-[#111315] hover:text-white sm:right-4 sm:top-4"
              >
                <X className="h-4 w-4" />
              </button>
            )}

            {/* Header */}
            <div className="shrink-0 px-5 pb-3 pt-4 text-center sm:px-10 sm:pb-5 sm:pt-8">
              <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#6B645A] sm:text-[11px]">
                VYRAAN Personal Curation
              </p>
              <h2
                id="vyraan-style-onboarding-title"
                className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-[#111315] sm:mt-2 sm:text-4xl"
              >
                Choose Your Style
              </h2>
              <p className="mx-auto mt-1.5 max-w-lg text-xs leading-relaxed text-[#57534E] sm:mt-2 sm:text-sm">
                {firstName
                  ? `Welcome, ${firstName}. Tap MEN or WOMEN to personalize your store. You can switch anytime in Profile Settings.`
                  : 'Tap MEN or WOMEN to personalize your VYRAAN storefront. You can switch anytime in Profile Settings.'}
              </p>
            </div>

            {/* Scrollable 2-column card picker (side-by-side on both mobile & desktop) */}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 sm:px-10 sm:pb-6">
              <div className="grid grid-cols-2 gap-3 sm:gap-5">
                {(
                  [
                    {
                      value: 'men' as const,
                      title: 'MEN',
                      subtitle: 'Tailored menswear, outerwear, trousers & leather accessories',
                      image: FASHION_IMAGES.onboardingMen,
                    },
                    {
                      value: 'women' as const,
                      title: 'WOMEN',
                      subtitle: 'Sculpted silhouettes, dresses, knitwear, bags & jewellery',
                      image: FASHION_IMAGES.onboardingWomen,
                    },
                  ] as const
                ).map((card) => {
                  const isActive = selected === card.value;
                  return (
                    <button
                      key={card.value}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => {
                        setSelected(card.value);
                        if (error) setError(null);
                      }}
                      className={`group relative aspect-[3/4] max-h-[340px] w-full cursor-pointer touch-manipulation select-none overflow-hidden rounded-2xl text-left transition-all duration-200 focus:outline-none active:scale-[0.985] sm:max-h-[370px] sm:rounded-none ${
                        isActive
                          ? 'ring-[3px] ring-[#111315] ring-offset-2 ring-offset-[#FAF9F6]'
                          : 'ring-1 ring-[#111315]/15 hover:ring-[#111315]/45'
                      }`}
                    >
                      <img
                        src={card.image}
                        alt={`${card.title} luxury fashion collection`}
                        referrerPolicy="no-referrer"
                        draggable={false}
                        className="pointer-events-none h-full w-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-105"
                      />
                      <div
                        className={`pointer-events-none absolute inset-0 bg-gradient-to-t transition-opacity duration-200 ${
                          isActive
                            ? 'from-[#0B0D10]/90 via-[#0B0D10]/25 to-transparent'
                            : 'from-[#0B0D10]/80 via-[#0B0D10]/15 to-transparent group-hover:from-[#0B0D10]/88'
                        }`}
                      />
                      <div
                        className={`pointer-events-none absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full border transition-all sm:right-4 sm:top-4 ${
                          isActive
                            ? 'scale-105 border-white bg-white text-[#111315] shadow-md'
                            : 'border-white/75 bg-black/30 text-transparent'
                        }`}
                      >
                        <Check className="h-4 w-4 stroke-[2.75]" />
                      </div>
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3 text-white sm:p-6">
                        {isActive && (
                          <span className="mb-1.5 inline-block rounded-full bg-white px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.16em] text-[#111315] sm:mb-2 sm:px-2.5 sm:text-[10px]">
                            Selected
                          </span>
                        )}
                        <p className="font-display text-xl font-semibold tracking-[0.12em] sm:text-3xl sm:tracking-[0.14em]">
                          {card.title}
                        </p>
                        <p className="mt-1 hidden text-xs leading-relaxed text-white/85 sm:block">
                          {card.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sticky bottom action bar — always visible on mobile */}
            <div className="flex shrink-0 flex-col items-center justify-between gap-2.5 border-t border-[#111315]/10 bg-white px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 sm:flex-row sm:gap-3 sm:px-10 sm:py-4">
              <div className="min-h-[18px] text-center text-xs text-[#57534E] sm:text-left">
                {error ? (
                  <span className="font-medium text-rose-700">{error}</span>
                ) : selected ? (
                  <span>
                    Selected edit:{' '}
                    <strong className="tracking-wider text-[#111315]">
                      {selected === 'men' ? 'MEN' : 'WOMEN'}
                    </strong>
                  </span>
                ) : (
                  <span>Tap MEN or WOMEN to continue</span>
                )}
              </div>
              <button
                type="button"
                disabled={!selected || saving}
                onClick={() => void handleConfirm()}
                className="inline-flex h-12 w-full cursor-pointer touch-manipulation items-center justify-center gap-2 rounded-xl bg-[#111315] px-7 text-xs font-semibold uppercase tracking-[0.18em] text-white transition hover:bg-[#2A2E33] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 sm:h-auto sm:w-auto sm:rounded-none sm:py-3.5"
              >
                {saving ? 'Saving Preference...' : 'Continue to VYRAAN'}
                {!saving && <ArrowRight className="h-3.5 w-3.5" />}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
