/**
 * Editorial library illustration for the homepage hero.
 * Uses CSS design tokens so it adapts seamlessly between Light and Dark themes.
 */
export function HeroLibraryIllustration() {
  return (
    <div
      className="relative mx-auto w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-5 sm:p-7 shadow-lamp"
      aria-hidden="true"
    >
      {/* Subtle warm lamp glow */}
      <div
        className="pointer-events-none absolute -top-10 left-1/4 h-48 w-48 rounded-full opacity-30 blur-2xl"
        style={{
          background: 'radial-gradient(circle, var(--primary) 0%, transparent 70%)',
        }}
      />

      <svg
        viewBox="0 0 460 360"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative z-10 h-auto w-full"
        role="img"
        aria-label="Cozy library shelf with physical books, an open book, and a warm reading lamp"
      >
        <defs>
          <linearGradient id="heroLampGlow" x1="0.5" y1="0" x2="0.5" y2="1">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.34" />
            <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="heroOakShelf" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#6E472B" />
            <stop offset="50%" stopColor="#8C5B38" />
            <stop offset="100%" stopColor="#654026" />
          </linearGradient>
        </defs>

        {/* Arched library window / alcove backdrop */}
        <path
          d="M62 296V128C62 66 112 24 180 24H280C348 24 398 66 398 128V296H62Z"
          fill="var(--background)"
          stroke="var(--border-strong)"
          strokeWidth="1.5"
        />
        <path
          d="M84 296V134C84 82 126 46 184 46H276C334 46 376 82 376 134V296"
          stroke="var(--border)"
          strokeWidth="1"
          strokeDasharray="4 4"
        />

        {/* Upper floating bookshelf */}
        <rect x="96" y="138" width="268" height="10" rx="3" fill="url(#heroOakShelf)" />
        <rect x="106" y="148" width="10" height="8" rx="1.5" fill="#52331E" />
        <rect x="344" y="148" width="10" height="8" rx="1.5" fill="#52331E" />

        {/* Books on upper shelf */}
        {/* Tall forest green clothbound */}
        <rect x="116" y="66" width="22" height="72" rx="2.5" fill="#3E5242" stroke="var(--border-strong)" strokeWidth="1" />
        <line x1="120" y1="78" x2="134" y2="78" stroke="var(--primary)" strokeWidth="1.5" strokeOpacity="0.8" />
        <line x1="120" y1="126" x2="134" y2="126" stroke="var(--primary)" strokeWidth="1.5" strokeOpacity="0.8" />

        {/* Warm ochre novel */}
        <rect x="140" y="76" width="18" height="62" rx="2" fill="#B5844C" stroke="var(--border-strong)" strokeWidth="1" />
        <rect x="144" y="88" width="10" height="18" rx="1" fill="#FAF7F2" fillOpacity="0.22" />

        {/* Terracotta spine */}
        <rect x="160" y="70" width="24" height="68" rx="2.5" fill="#8E4A3B" stroke="var(--border-strong)" strokeWidth="1" />
        <circle cx="172" cy="96" r="4" fill="var(--primary)" fillOpacity="0.75" />

        {/* Cream hardcover */}
        <rect x="186" y="82" width="16" height="56" rx="2" fill="#D9CCB9" stroke="var(--border-strong)" strokeWidth="1" />
        <line x1="190" y1="92" x2="198" y2="92" stroke="#6E5F51" strokeWidth="1.5" />

        {/* Leaning book */}
        <g transform="rotate(-11 215 138)">
          <rect x="206" y="72" width="19" height="66" rx="2" fill="#4A5D6E" stroke="var(--border-strong)" strokeWidth="1" />
          <line x1="210" y1="84" x2="221" y2="84" stroke="var(--primary)" strokeWidth="1.5" strokeOpacity="0.7" />
        </g>

        {/* Right-side stack & plant on upper shelf */}
        <rect x="278" y="122" width="66" height="16" rx="2.5" fill="#73563A" stroke="var(--border-strong)" strokeWidth="1" />
        <rect x="284" y="108" width="56" height="14" rx="2.5" fill="#3E5242" stroke="var(--border-strong)" strokeWidth="1" />
        {/* Small ceramic vase with botanical sprig */}
        <path d="M304 108C304 98 308 94 312 94C316 94 320 98 320 108H304Z" fill="#C5B39E" />
        <path d="M312 94C312 82 305 74 298 71" stroke="#6E8B74" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M312 94C315 81 322 73 329 70" stroke="#6E8B74" strokeWidth="1.8" strokeLinecap="round" />
        <ellipse cx="298" cy="71" rx="5" ry="2.8" transform="rotate(-28 298 71)" fill="#6E8B74" />
        <ellipse cx="328" cy="70" rx="5" ry="2.8" transform="rotate(24 328 70)" fill="#88A68E" />

        {/* Brass reading lamp on the left */}
        <polygon points="108,214 148,214 166,286 90,286" fill="url(#heroLampGlow)" />
        <rect x="125" y="212" width="6" height="74" rx="2" fill="#9E7B52" />
        <rect x="110" y="284" width="36" height="7" rx="3.5" fill="#8C6A48" />
        <path d="M104 214L114 186H142L152 214H104Z" fill="var(--primary)" stroke="#8C6A48" strokeWidth="1.5" />

        {/* Main reading table */}
        <rect x="44" y="291" width="372" height="14" rx="4" fill="url(#heroOakShelf)" />
        <rect x="58" y="305" width="344" height="6" rx="2" fill="#4A2E1D" fillOpacity="0.45" />

        {/* Open book on the table (centerpiece) */}
        <g transform="translate(152, 232)">
          {/* Shadow */}
          <ellipse cx="78" cy="59" rx="76" ry="6" fill="#000000" fillOpacity="0.18" />
          {/* Left & right covers */}
          <path d="M6 52L76 56L76 12L12 8C8 8 6 10 6 14V52Z" fill="#73563A" />
          <path d="M150 52L80 56L80 12L144 8C148 8 150 10 150 14V52Z" fill="#73563A" />
          {/* Left & right pages */}
          <path d="M12 48C32 45 58 47 78 54V12C58 6 34 4 12 8V48Z" fill="#FAF7F2" stroke="#D6C9B6" strokeWidth="1" />
          <path d="M144 48C124 45 98 47 78 54V12C98 6 122 4 144 8V48Z" fill="#F3EDE4" stroke="#D6C9B6" strokeWidth="1" />
          {/* Page text lines */}
          <line x1="22" y1="18" x2="66" y2="20" stroke="#9E8B76" strokeWidth="1.6" strokeLinecap="round" />
          <line x1="22" y1="25" x2="62" y2="27" stroke="#C5B39E" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="22" y1="32" x2="66" y2="34" stroke="#C5B39E" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="22" y1="39" x2="54" y2="41" stroke="#C5B39E" strokeWidth="1.4" strokeLinecap="round" />

          <line x1="90" y1="20" x2="134" y2="18" stroke="#9E8B76" strokeWidth="1.6" strokeLinecap="round" />
          <line x1="90" y1="27" x2="130" y2="25" stroke="#C5B39E" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="90" y1="34" x2="134" y2="32" stroke="#C5B39E" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="90" y1="41" x2="122" y2="39" stroke="#C5B39E" strokeWidth="1.4" strokeLinecap="round" />

          {/* Warm ribbon bookmark */}
          <path d="M78 12V64L83 59L88 64V12" fill="var(--primary)" />
        </g>

        {/* Shared stack of books on the right (symbolizing book sharing) */}
        <g transform="translate(322, 224)">
          <rect x="0" y="48" width="76" height="19" rx="3" fill="#4A5D6E" stroke="var(--border-strong)" strokeWidth="1" />
          <rect x="6" y="30" width="66" height="18" rx="3" fill="#8E4A3B" stroke="var(--border-strong)" strokeWidth="1" />
          <rect x="12" y="14" width="56" height="16" rx="3" fill="#3E5242" stroke="var(--border-strong)" strokeWidth="1" />
          {/* Bookmark tab sticking out */}
          <path d="M54 30V18L59 22L64 18V30" fill="var(--primary)" />
          {/* Steaming tea mug resting on top */}
          <rect x="26" y="-4" width="24" height="18" rx="4" fill="#E7DED1" stroke="#B5844C" strokeWidth="1.2" />
          <path d="M50 1C55 1 55 10 50 10" stroke="#B5844C" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M33 -10C31 -14 35 -17 33 -21" stroke="var(--text-muted)" strokeWidth="1.3" strokeLinecap="round" strokeOpacity="0.65" />
          <path d="M42 -9C40 -13 44 -16 42 -20" stroke="var(--text-muted)" strokeWidth="1.3" strokeLinecap="round" strokeOpacity="0.65" />
        </g>
      </svg>
    </div>
  );
}
