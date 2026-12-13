// one look for every table: 41px rows, hairlines, dim header, no outer box
export const TABLE = 'w-full border-collapse text-left text-[14.5px] text-fg'
export const TH =
  'h-9 border-b border-line-2 px-3 text-[13px] font-medium text-dim first:pl-0 last:pr-0'
export const TR =
  'h-[41px] border-b border-line transition-colors duration-150 hover:bg-fg/3'
export const TD = 'truncate px-3 first:pl-0 last:pr-0'
export const NUM = 'text-right tabular-nums'
// low-value columns leave below the sidebar breakpoint
export const DROP = 'max-nav:hidden'
// the trailing kebab column
export const KEBAB = 'w-[42px] text-right'
