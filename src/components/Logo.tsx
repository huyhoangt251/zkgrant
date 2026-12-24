export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="zk-g" x1="5" y1="2" x2="27" y2="30" gradientUnits="userSpaceOnUse">
          <stop stopColor="#A78BFA" />
          <stop offset="1" stopColor="#6D28D9" />
        </linearGradient>
      </defs>
      <path d="M16 2.5 27 6.5v8.6c0 6.6-4.4 11.6-11 14.4C9.4 26.7 5 21.7 5 15.1V6.5z" fill="url(#zk-g)" />
      <path d="M16 2.5 27 6.5v8.6c0 6.6-4.4 11.6-11 14.4z" fill="#090B16" opacity="0.18" />
      <path d="M16 2.5v27" stroke="#C4B5FD" strokeOpacity="0.35" strokeWidth="0.8" />
      <path d="m10.5 16.2 4 4 7-8.2" stroke="#F1F5F9" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="21.5" cy="12" r="1.5" fill="#22D3EE" />
    </svg>
  )
}

export function Wordmark() {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark />
      <span className="text-[17px] font-semibold tracking-tight text-ink">
        ZK<span className="text-lav">Grant</span>
      </span>
    </span>
  )
}
