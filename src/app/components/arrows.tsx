/*
 * The small arrows that stand beside words. They are drawn and not typed: the
 * characters ↗ ← → are missing from the site's fonts, so every device takes
 * them from a font of its own, each at its own height and weight.
 *
 * They are as heavy as the letters and stand on the optical middle of the
 * words: halfway between the middle of a capital and of a small letter. That
 * holds in running text (vertical-align) and as an item of a flex row (top).
 */
type Props = { className?: string };
const at = { verticalAlign: '-0.02em', top: '-0.025em' } as const;

function Drawn({ d, className = '' }: Props & { d: string }) {
  return (
    <svg viewBox="0 0 10 10" aria-hidden="true" className={`relative inline-block h-[0.62em] w-[0.62em] shrink-0 ${className}`} style={at}
      fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

/** opens somewhere else */
export const OutArrow = (p: Props) => <Drawn {...p} d="M1.4 8.6 8.6 1.4M2.9 1.4h5.7v5.7" />;
export const BackArrow = (p: Props) => <Drawn {...p} d="M9.3 5H.9M4.4 1.3.8 5l3.6 3.7" />;
export const NextArrow = (p: Props) => <Drawn {...p} d="M.7 5h8.4M5.6 1.3 9.2 5 5.6 8.7" />;
