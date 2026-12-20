const DAY = 864e5
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]

export type Row = { customer: string; day: number; amount: number }
export type Status = "overdue" | "due" | "ok" | "lapsed" | "new" | "once"

export type Customer = {
  key: string
  name: string
  days: number[]
  gaps: number[]
  first: number
  last: number
  n: number
  avgSpend: number
  usualDay: string | null
  goneFor: number
  tenureMo: number
  basis: "own" | "shop" | "none"
  median: number
  threshold: number
  ratio: number
  status: Status
  monthly: number
  score: number
  rule: "lost" | "fine"
  ruleWrong: "" | "misses this one" | "false alarm"
}

export type Model = { asOf: number; custs: Customer[]; shopMedian: number }

export const STATUS_LABEL: Record<Status, string> = {
  overdue: "Overdue",
  due: "Due soon",
  ok: "On track",
  lapsed: "Lapsed",
  new: "New",
  once: "One visit",
}

/* ---------- dates (UTC day numbers, so timezones never shift a visit) ---------- */
const toDay = (y: number, m: number, d: number) => Math.floor(Date.UTC(y, m, d) / DAY)
export function todayDay() {
  const t = new Date()
  return toDay(t.getFullYear(), t.getMonth(), t.getDate())
}
export function parseDay(raw: string): number | null {
  const s = String(raw ?? "").trim()
  if (!s) return null
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return toDay(+m[1], +m[2] - 1, +m[3])
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/)
  if (m) {
    let y = +m[3]
    if (y < 100) y += 2000
    return toDay(y, +m[1] - 1, +m[2])
  }
  const t = new Date(s)
  if (isNaN(+t)) return null
  return toDay(t.getFullYear(), t.getMonth(), t.getDate())
}
const date = (d: number) => new Date(d * DAY)
export const weekday = (d: number) => date(d).getUTCDay()
export const fmtDay = (d: number) => `${MONTHS[date(d).getUTCMonth()]} ${date(d).getUTCDate()}, ${date(d).getUTCFullYear()}`
export const fmtMonth = (d: number) => `${MONTHS[date(d).getUTCMonth()]} ${date(d).getUTCFullYear()}`
export const isoDay = (d: number) => date(d).toISOString().slice(0, 10)
export const money = (n: number) => "$" + Math.round(n).toLocaleString("en-US")

function quantile(a: number[], q: number) {
  if (!a.length) return 0
  const s = [...a].sort((x, y) => x - y)
  const p = (s.length - 1) * q
  const lo = Math.floor(p)
  const hi = Math.ceil(p)
  return s[lo] + (s[hi] - s[lo]) * (p - lo)
}
const median = (a: number[]) => quantile(a, 0.5)

/* ---------- sample data: Corner Chair, a made-up barbershop ---------- */
function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Person = { name: string; cad: number; jit: number; spend: number; since: number; gone: number; wd: number }

export function makeSample(today = todayDay()): Row[] {
  const r = rng(20261210)
  const rows: Row[] = []
  const people: Person[] = [
    { name: "Dami Adeyemi", cad: 21, jit: 2, spend: 48, since: 620, gone: 35, wd: 4 },
    { name: "Priya Raman", cad: 7, jit: 1, spend: 26, since: 420, gone: 21, wd: 2 },
    { name: "Sam Okafor", cad: 90, jit: 8, spend: 145, since: 720, gone: 65, wd: 6 },
    { name: "Marcus Bell", cad: 14, jit: 2, spend: 45, since: 520, gone: 31, wd: 5 },
    { name: "Lena Fischer", cad: 28, jit: 3, spend: 58, since: 480, gone: 52, wd: 3 },
    { name: "Tomás Ruiz", cad: 21, jit: 3, spend: 48, since: 560, gone: 210, wd: 6 },
    { name: "Grace Mensah", cad: 35, jit: 3, spend: 62, since: 600, gone: 40, wd: 4 },
    { name: "Kofi Asante", cad: 14, jit: 2, spend: 44, since: 45, gone: 9, wd: 3 },
    { name: "Ines Duarte", cad: 21, jit: 2, spend: 52, since: 50, gone: 20, wd: 5 },
    { name: "Ravi Menon", cad: 28, jit: 3, spend: 50, since: 12, gone: 12, wd: 1 },
  ]
  const names = ["Aisha Bello", "Ben Carter", "Chloe Tremblay", "Diego Morales", "Ethan Park", "Fatima Noor", "Gabe Lindqvist", "Hana Sato", "Isaac Owusu", "Jade Wong", "Kai Nakamura", "Liam Murphy", "Maya Patel", "Nate Brooks", "Olu Bankole", "Paolo Russo", "Quinn Hughes", "Rosa Delgado", "Sofia Rossi", "Theo Laurent", "Uche Eze", "Vera Novak", "Will Grant", "Yusuf Ali", "Zoe Clarke", "Andre Silva", "Bea Kowalski", "Cyrus Tehrani", "Daria Petrova", "Emeka Obi"]
  const cads = [7, 14, 14, 21, 21, 21, 28, 28, 35, 42, 56]
  for (const name of names) {
    const cad = cads[Math.floor(r() * cads.length)]
    people.push({
      name,
      cad,
      jit: Math.max(1, Math.round(cad * 0.1)),
      spend: cad <= 7 ? 26 : cad >= 42 ? 72 : 46 + Math.round(r() * 10),
      since: 200 + Math.floor(r() * 500),
      gone: Math.max(1, Math.round(cad * (0.08 + r() * 0.8))),
      wd: 1 + Math.floor(r() * 6),
    })
  }
  for (const p of people) {
    let d = today - p.gone
    const floor = today - p.since
    let first = true
    while (d >= floor) {
      let v = d
      // most people book the same weekday; snap 80% of visits to it
      if (!first && r() < 0.8) {
        const shift = (p.wd - weekday(v) + 7) % 7
        v = shift <= 3 ? v + shift : v - (7 - shift)
      }
      if (v >= today) v = today - 1
      rows.push({ customer: p.name, day: v, amount: Math.round(p.spend * (0.88 + r() * 0.24)) })
      first = false
      d -= Math.max(3, p.cad + Math.round((r() * 2 - 1) * p.jit * 1.5))
    }
  }
  return rows
}

/* ---------- CSV ---------- */
function parseCSV(text: string) {
  const out: string[][] = []
  let row: string[] = []
  let cell = ""
  let q = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (q) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i++
        } else q = false
      } else cell += ch
    } else if (ch === '"') q = true
    else if (ch === ",") {
      row.push(cell)
      cell = ""
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++
      row.push(cell)
      cell = ""
      if (row.some((c) => c.trim() !== "")) out.push(row)
      row = []
    } else cell += ch
  }
  row.push(cell)
  if (row.some((c) => c.trim() !== "")) out.push(row)
  return out
}

export function rowsFromCSV(text: string): Row[] {
  const grid = parseCSV(text)
  if (grid.length < 2) throw new Error("That file has no data rows.")
  const head = grid[0].map((h) => h.trim().toLowerCase())
  const find = (keys: string[]) => head.findIndex((h) => keys.some((k) => h === k || h.includes(k)))
  const ci = find(["customer", "client", "name", "email", "phone", "card"])
  const di = find(["date", "created", "time", "visit"])
  const ai = find(["amount", "total", "gross", "spend", "price", "net"])
  if (ci < 0) throw new Error("Couldn’t find a customer column. Name one of the headers “customer”.")
  if (di < 0) throw new Error("Couldn’t find a date column. Name one of the headers “date”.")
  const rows: Row[] = []
  for (const g of grid.slice(1)) {
    const c = (g[ci] || "").trim()
    const d = parseDay(g[di])
    if (!c || d == null) continue
    const a = ai >= 0 ? parseFloat(String(g[ai]).replace(/[^0-9.\-]/g, "")) : NaN
    rows.push({ customer: c, day: d, amount: isNaN(a) ? 0 : a })
  }
  if (!rows.length) throw new Error("No rows had both a customer and a readable date.")
  return rows
}

export function rowsToCSV(rows: Row[]) {
  const cell = (s: string) => (s.includes(",") ? `"${s}"` : s)
  return (
    "customer,date,amount\n" +
    [...rows].sort((a, b) => a.day - b.day).map((r) => `${cell(r.customer)},${isoDay(r.day)},${r.amount}`).join("\n")
  )
}

/* ---------- the analysis ---------- */
export function analyze(rows: Row[]): Model {
  const asOf = Math.max(...rows.map((r) => r.day)) + 1
  const map = new Map<string, { name: string; byDay: Map<number, number> }>()
  for (const r of rows) {
    const k = r.customer.trim().toLowerCase()
    if (!map.has(k)) map.set(k, { name: r.customer.trim(), byDay: new Map() })
    const c = map.get(k)!
    c.byDay.set(r.day, (c.byDay.get(r.day) || 0) + r.amount)
  }

  const base = [...map.values()].map((c) => {
    const days = [...c.byDay.keys()].sort((a, b) => a - b)
    const gaps = days.slice(1).map((d, i) => d - days[i])
    const spends = days.map((d) => c.byDay.get(d)!)
    const counts = Array(7).fill(0)
    days.forEach((d) => counts[weekday(d)]++)
    const topWd = counts.indexOf(Math.max(...counts))
    return {
      name: c.name,
      days,
      gaps,
      first: days[0],
      last: days[days.length - 1],
      n: days.length,
      avgSpend: spends.reduce((a, b) => a + b, 0) / spends.length,
      usualDay: counts[topWd] / days.length >= 0.5 && days.length >= 3 ? WEEKDAYS[topWd] : null,
    }
  })

  const established = base.filter((c) => c.n >= 4)
  const shopMedian = Math.round(median(established.map((c) => median(c.gaps)))) || 21
  const shopP90 = Math.round(quantile(established.flatMap((c) => c.gaps), 0.9)) || shopMedian * 2

  const custs: Customer[] = base.map((c) => {
    const goneFor = asOf - c.last
    const tenureMo = (c.last - c.first) / 30.4
    let basis: Customer["basis"], med: number, threshold: number
    if (c.n >= 4) {
      basis = "own"
      med = median(c.gaps)
      threshold = Math.round(Math.max(quantile(c.gaps, 0.9), med * 1.3, med + 3))
    } else if (c.n >= 2) {
      basis = "shop"
      med = shopMedian
      threshold = Math.max(shopP90, Math.round(shopMedian * 1.3))
    } else {
      basis = "none"
      med = shopMedian
      threshold = shopP90
    }
    const ratio = goneFor / threshold
    let status: Status
    if (basis === "none") status = "once"
    else if (goneFor <= med) status = basis === "shop" ? "new" : "ok"
    else if (goneFor <= threshold) status = basis === "shop" ? "new" : "due"
    else if (ratio > 3.5) status = "lapsed"
    else status = "overdue"
    const monthly = (c.avgSpend * 30.4) / Math.max(med, 1)
    const score =
      status === "overdue" ? Math.min(ratio, 3) * monthly * (1 + Math.min(tenureMo, 24) / 24) * (basis === "shop" ? 0.6 : 1) : 0
    const rule: Customer["rule"] = goneFor > 60 ? "lost" : "fine"
    const ruleWrong: Customer["ruleWrong"] =
      rule === "fine" && status === "overdue"
        ? "misses this one"
        : rule === "lost" && (status === "ok" || status === "due")
          ? "false alarm"
          : ""
    return { ...c, key: `${c.name.toLowerCase()}|${c.last}`, goneFor, tenureMo, basis, median: med, threshold, ratio, status, monthly, score, rule, ruleWrong }
  })

  return { asOf, custs, shopMedian }
}

/* ---------- the drafted text ---------- */
export function draft(c: Customer, owner: string, shop: string) {
  const first = c.name.split(/\s+/)[0]
  const since = c.goneFor < 28 ? "a couple of weeks" : c.goneFor < 63 ? "a few weeks" : "a while"
  const from = shop.trim() ? ` from ${shop.trim()}` : ""
  const slot = c.usualDay
    ? `I've got openings this ${c.usualDay} if you want your usual spot.`
    : `I've got a few openings this week if you want to come by.`
  return `Hey ${first}, it's ${owner.trim() || "the team"}${from}. Haven't seen you in ${since}, hope all's good! ${slot} Just reply and I'll hold one for you.`
}
