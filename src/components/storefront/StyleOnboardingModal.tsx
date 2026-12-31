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

  const handleConfirm = async () => {
    if (!selected) return;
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
          transition={{ duration: 0.24 }}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-[#0B0D10]/78 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="vyraan-style-onboarding-title"
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full max-w-4xl overflow-hidden bg-[#FAF9F6] text-[#111315] shadow-2xl"
          >
            {allowClose && onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close style preference dialog"
                className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-[#111315]/15 bg-white/90 text-[#111315] transition hover:bg-[#111315] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}

            <div className="px-6 pb-5 pt-7 text-center sm:px-10 sm:pt-9">
              <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#6B645A]">
                VYRAAN Personal Curation
              </p>
              <h2
                id="vyraan-style-onboarding-title"
                className="mt-2 font-display text-3xl font-semibold tracking-tight text-[#111315] sm:text-4xl"
              >
                Choose Your Style
              </h2>
              <p className="mx-auto mt-2 max-w-lg text-sm text-[#57534E]">
                {firstName
                  ? `Welcome, ${firstName}. Select your primary wardrobe edit so we can tailor your storefront experience. You can switch anytime in Profile Settings.`
                  : 'Select your primary wardrobe edit to personalize your VYRAAN storefront. You can switch anytime in Profile Settings.'}
              </p>
            </div>

            <div className="grid gap-4 px-6 pb-6 sm:grid-cols-2 sm:gap-5 sm:px-10">
              {(
                [
                  {
                    value: 'men' as const,
                    title: 'MEN',
                    subtitle: 'Tailored menswear, outerwear, trousers & everyday leather accessories',
                    image: FASHION_IMAGES.onboardingMen,
                  },
                  {
                    value: 'women' as const,
                    title: 'WOMEN',
                    subtitle: 'Sculpted silhouettes, dresses, knitwear, bags & fashion jewellery',
                    image: FASHION_IMAGES.onboardingWomen,
                  },
                ] as const
              ).map((card) => {
                const isActive = selected === card.value;
                return (
                  <button
                    key={card.value}
                    type="button"
                    onClick={() => setSelected(card.value)}
                    className={`group relative aspect-[4/5] w-full overflow-hidden text-left transition-all duration-300 focus:outline-none sm:aspect-[3/4] max-h-[380px] ${
                      isActive
                        ? 'ring-2 ring-[#111315] ring-offset-2 ring-offset-[#FAF9F6]'
                        : 'ring-1 ring-[#111315]/10 hover:ring-[#111315]/40'
                    }`}
                  >
                    <img
                      src={card.image}
                      alt={`${card.title} luxury fashion collection`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-105"
                    />
                    <div
                      className={`absolute inset-0 bg-gradient-to-t transition-opacity duration-300 ${
                        isActive
                          ? 'from-[#0B0D10]/85 via-[#0B0D10]/25 to-transparent'
                          : 'from-[#0B0D10]/75 via-[#0B0D10]/15 to-transparent group-hover:from-[#0B0D10]/85'
                      }`}
                    />
                    <div
                      className={`absolute right-4 top-4 flex h-7 w-7 items-center justify-center rounded-full border transition-all ${
                        isActive
                          ? 'border-white bg-white text-[#111315]'
                          : 'border-white/70 bg-black/25 text-transparent'
                      }`}
                    >
                      <Check className="h-4 w-4 stroke-[2.5]" />
                    </div>
                    <div className="absolute inset-x-0 bottom-0 p-5 text-white sm:p-6">
                      <p className="font-display text-2xl font-semibold tracking-[0.14em] sm:text-3xl">
                        {card.title}
                      </p>
                      <p className="mt-1.5 text-xs leading-relaxed text-white/85">
                        {card.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col items-center justify-between gap-3 border-t border-[#111315]/10 bg-white px-6 py-4 sm:flex-row sm:px-10">
              <div className="min-h-[20px] text-xs text-[#57534E]">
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
                  <span>Choose MEN or WOMEN to continue</span>
                )}
              </div>
              <button
                type="button"
                disabled={!selected || saving}
                onClick={() => void handleConfirm()}
                className="inline-flex w-full items-center justify-center gap-2 bg-[#111315] px-7 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-white transition hover:bg-[#2A2E33] disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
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
