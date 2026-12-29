/** The wallpaper everyone remembers: ribbons of light over deep teal. */
export default function Aurora() {
  return (
    <svg width="100%" height="100%" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="aero-ground" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#072c44" />
          <stop offset="0.45" stopColor="#0f7a8c" />
          <stop offset="0.7" stopColor="#1b8f7d" />
          <stop offset="1" stopColor="#06324a" />
        </linearGradient>
        <linearGradient id="aero-ribbon" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#d8f27a" stopOpacity="0" />
          <stop offset="0.35" stopColor="#c6ec72" stopOpacity="0.85" />
          <stop offset="0.7" stopColor="#6fe0c8" stopOpacity="0.6" />
          <stop offset="1" stopColor="#8fe8ff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="aero-glow">
          <stop offset="0" stopColor="#f2ffc4" stopOpacity="0.9" />
          <stop offset="0.4" stopColor="#a5e06a" stopOpacity="0.45" />
          <stop offset="1" stopColor="#3aa98c" stopOpacity="0" />
        </radialGradient>
        <filter id="aero-soft" x="-20%" y="-60%" width="140%" height="220%">
          <feGaussianBlur stdDeviation="26" />
        </filter>
        <filter id="aero-edge" x="-20%" y="-60%" width="140%" height="220%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
      </defs>
      <rect width="1600" height="1000" fill="url(#aero-ground)" />
      <ellipse cx="330" cy="960" rx="760" ry="420" fill="url(#aero-glow)" />
      <g filter="url(#aero-soft)" fill="url(#aero-ribbon)">
        <path d="M-100 820C280 560 560 900 940 560S1500 220 1750 300V420C1480 380 1260 520 1000 720S340 780-100 980Z" />
        <path d="M-100 420C320 600 700 260 1060 330S1500 160 1750 40V150C1500 280 1330 440 1040 450S380 700-100 560Z" opacity="0.55" />
      </g>
      <g filter="url(#aero-edge)" fill="none" stroke="#f4ffe0" strokeLinecap="round">
        <path d="M-60 850C300 590 580 920 960 580S1500 250 1720 320" strokeWidth="3" opacity="0.75" />
        <path d="M-60 890C320 640 600 950 980 620S1500 300 1720 365" strokeWidth="1.500" opacity="0.5" />
        <path d="M-60 440C340 610 700 285 1060 350S1500 190 1720 70" strokeWidth="2" opacity="0.45" />
      </g>
    </svg>
  );
}
