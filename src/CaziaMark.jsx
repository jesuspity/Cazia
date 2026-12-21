// Logo da Cazia (a casa) desenhado em SVG com as cores do tema, para seguir o claro e o escuro.
export default function CaziaMark({ size = 36 }) {
  return (
    <svg className="cz-mark" viewBox="0 0 96 96" width={size} height={size} aria-hidden="true" focusable="false">
      <rect width="96" height="96" rx="24" className="cz-mark-bg" />
      <path d="M20 46 L48 22 L76 46 V72 a4 4 0 0 1 -4 4 H24 a4 4 0 0 1 -4 -4 Z" fill="none" className="cz-mark-house" strokeWidth="5" strokeLinejoin="round" />
      <rect x="40" y="47" width="16" height="16" rx="4" className="cz-mark-door" />
    </svg>
  );
}
