import type { Customer } from "@/lib/overdue"

const W = 340
const H = 100
const L = 10
const R = 30
const BASE = 58

export function RhythmStrip({ c, asOf }: { c: Customer; asOf: number }) {
  const span = Math.max(c.threshold * 3.2, c.goneFor + c.median * 3, 84)
  const start = Math.max(c.first - 4, asOf - span)
  const end = asOf + 2
  const x = (d: number) => L + ((d - start) / (end - start)) * (W - L - R)

  const bandA = c.last + Math.round(c.median * 0.8)
  const bandB = c.last + c.threshold
  const bx1 = x(Math.max(bandA, start))
  const bx2 = x(Math.min(bandB, asOf))
  const labelX = Math.min(Math.max((bx1 + bx2) / 2, L + 40), W - R - 44)
  const tx = x(asOf)
  const lx = x(c.last)
  const gx = Math.min(Math.max((lx + tx) / 2, L + 70), W - 70)

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="block h-auto w-full"
      role="img"
      aria-label={`${c.name}: usually every ${Math.round(c.median)} days, last visit ${c.goneFor} days ago`}
    >
      <line x1={L} x2={tx} y1={BASE} y2={BASE} className="stroke-border" strokeWidth={2} />
      {bx2 > bx1 && (
        <>
          <rect x={bx1} y={BASE - 16} width={bx2 - bx1} height={32} rx={4} className="fill-info-soft" />
          <text x={labelX} y={BASE - 22} textAnchor="middle" className="fill-info text-[11px] font-medium">
            expected back
          </text>
        </>
      )}
      {asOf > bandB && (
        <rect x={x(bandB)} y={BASE - 16} width={tx - x(bandB)} height={32} rx={4} className="fill-danger-soft" />
      )}
      {c.days
        .filter((d) => d >= start)
        .map((d) =>
          d === c.last ? (
            <circle key={d} cx={x(d)} cy={BASE} r={5} className="fill-background stroke-foreground" strokeWidth={2.5} />
          ) : (
            <circle key={d} cx={x(d)} cy={BASE} r={4.5} className="fill-foreground" />
          ),
        )}
      <line x1={tx} x2={tx} y1={BASE - 30} y2={BASE + 20} className="stroke-destructive" strokeWidth={2} strokeDasharray="3 3" />
      <text x={tx} y={BASE - 34} textAnchor="middle" className="fill-destructive text-[11px] font-medium">
        today
      </text>
      <path d={`M${lx} ${BASE + 22} v6 H${tx} v-6`} className="fill-none stroke-muted-foreground/60" strokeWidth={1} />
      <text x={gx} y={BASE + 40} textAnchor="middle" className="fill-muted-foreground font-mono text-[11px]">
        {c.goneFor} days since last visit
      </text>
    </svg>
  )
}
