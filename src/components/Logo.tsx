export function Logo({ size = 36, className = '' }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 512 512" width={size} height={size} className={className} aria-hidden="true">
      <defs>
        <linearGradient id="logo-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6366f1" />
          <stop offset="1" stopColor="#4338ca" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="116" fill="url(#logo-bg)" />
      <path
        d="M152 104h208a64 64 0 0 1 64 64v136a64 64 0 0 1-64 64H228l-78 58a8 8 0 0 1-12.8-6.4V368A64 64 0 0 1 88 304V168a64 64 0 0 1 64-64z"
        fill="#fff"
      />
      <path d="M256 184c-28-20-66-26-104-18v138c38-8 76-2 104 18z" fill="#4f46e5" />
      <path d="M256 184c28-20 66-26 104-18v138c-38-8-76-2-104 18z" fill="#6366f1" />
      <path
        d="M282 214c18-8 40-10 56-7M282 244c18-8 40-10 56-7M282 274c18-8 40-10 56-7"
        stroke="#fbbf24"
        strokeWidth="12"
        strokeLinecap="round"
        fill="none"
      />
      <path d="M256 184v138" stroke="#fff" strokeWidth="6" />
    </svg>
  )
}
