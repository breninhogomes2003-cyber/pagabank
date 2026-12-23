interface PagBankLogoProps {
  className?: string;
}

export function PagBankLogo({ className = '' }: PagBankLogoProps) {
  return (
    <a
      href="#topo"
      aria-label="PagBank - Página inicial"
      className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1bb99a] rounded-sm ${className}`}
    >
      <svg
        width="34"
        height="34"
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <clipPath id="pagbank-outer-clip">
            <circle cx="20" cy="20" r="17.5" />
          </clipPath>
        </defs>
        <circle cx="20" cy="20" r="18.2" fill="#000000" />
        <g clipPath="url(#pagbank-outer-clip)">
          <circle cx="20" cy="20" r="17.5" fill="#dde05b" />
          <circle cx="15" cy="24" r="14.5" fill="#9ed5d6" stroke="#000000" strokeWidth="1.9" />
          <circle cx="27" cy="25" r="8.6" fill="#ffe72d" stroke="#000000" strokeWidth="1.9" />
        </g>
        <circle cx="20" cy="20" r="17.5" stroke="#000000" strokeWidth="2.1" />
      </svg>
      <span className="text-[22px] font-bold italic tracking-[-0.03em] text-black leading-none select-none">
        PagBank
      </span>
    </a>
  );
}
