// Logo da Cazia ("telhado mínimo": o telhado e um ponto) em SVG, com as cores do tema claro e do escuro.
export default function CaziaMark({ size = 36 }) {
  return (
    <svg className="cz-mark" viewBox="0 0 96 96" width={size} height={size} aria-hidden="true" focusable="false">
      <rect width="96" height="96" rx="24" className="cz-mark-bg" />
      <path d="M22 52 L48 28 L74 52" fill="none" className="cz-mark-roof" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="48" cy="64" r="8" className="cz-mark-dot" />
    </svg>
  );
}
