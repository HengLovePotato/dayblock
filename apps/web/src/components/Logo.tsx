export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#3730a3" />
      <rect x="7" y="7" width="18" height="5" rx="1.5" fill="#c7d2fe" />
      <rect x="7" y="14" width="12" height="5" rx="1.5" fill="#fbbf24" />
      <rect x="7" y="21" width="15" height="4" rx="1.5" fill="#a5b4fc" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2 font-bold tracking-tight">
      <LogoMark />
      Dayblock
    </span>
  );
}
