"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { CalendarClock, Copy, Check, FileUp, RotateCcw, SkipForward, Upload } from "lucide-react"

import {
  analyze,
  draft,
  fmtDay,
  fmtMonth,
  makeSample,
  money,
  rowsFromCSV,
  rowsToCSV,
  STATUS_LABEL,
  type Customer,
  type Model,
  type Row,
  type Status,
} from "@/lib/overdue"
import { cn } from "@/lib/utils"
import { RhythmStrip } from "@/components/rhythm-strip"
import { ThemeToggle } from "@/components/theme-toggle"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

type Source = { kind: "sample" } | { kind: "file"; name: string }
type Mark = "sent" | "skip"
type Filter = "all" | Status

const store = {
  get<T>(k: string, f: T): T {
    try {
      const v = localStorage.getItem(k)
      return v == null ? f : (JSON.parse(v) as T)
    } catch {
      return f
    }
  },
  set(k: string, v: unknown) {
    try {
      localStorage.setItem(k, JSON.stringify(v))
    } catch {}
  },
}

const STATUS_STYLE: Record<Status, string> = {
  overdue: "bg-danger-soft text-destructive",
  due: "bg-warning-soft text-warning",
  ok: "border-border text-foreground",
  lapsed: "bg-secondary text-muted-foreground",
  new: "bg-info-soft text-info",
  once: "bg-secondary text-muted-foreground",
}

function StatusBadge({ status }: { status: Status }) {
  return (
    <Badge variant="outline" className={cn("gap-1.5 border-transparent", STATUS_STYLE[status])}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {STATUS_LABEL[status]}
    </Badge>
  )
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export function OverdueApp() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [source, setSource] = useState<Source>({ kind: "sample" })
  const [sample, setSample] = useState<Row[]>([])
  const [filter, setFilter] = useState<Filter>("all")
  const [marks, setMarks] = useState<Record<string, Mark>>({})
  const [edits, setEdits] = useState<Record<string, string>>({})
  const [owner, setOwner] = useState("Jay")
  const [shop, setShop] = useState("Corner Chair")
  const [dragging, setDragging] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const dragDepth = useRef(0)

  // The sample is dated relative to today, so it is built on the client.
  useEffect(() => {
    const s = makeSample()
    setSample(s)
    setRows(s)
    setMarks(store.get("overdue.marks", {}))
    const signer = store.get<{ owner: string; shop: string } | null>("overdue.signer", null)
    if (signer) {
      setOwner(signer.owner)
      setShop(signer.shop)
    }
  }, [])

  const model: Model | null = useMemo(() => (rows ? analyze(rows) : null), [rows])

  function readFile(f?: File) {
    if (!f) return
    const fr = new FileReader()
    fr.onload = () => {
      try {
        const next = rowsFromCSV(String(fr.result))
        setRows(next)
        setSource({ kind: "file", name: f.name })
        setFilter("all")
        toast.success(`Loaded ${f.name}`, { description: `${next.length} transactions` })
      } catch (err) {
        toast.error("Couldn’t read that file", { description: (err as Error).message })
      }
    }
    fr.readAsText(f)
  }

  useEffect(() => {
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes("Files")
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return
      dragDepth.current++
      setDragging(true)
    }
    const leave = () => {
      dragDepth.current = Math.max(0, dragDepth.current - 1)
      if (!dragDepth.current) setDragging(false)
    }
    const over = (e: DragEvent) => e.preventDefault()
    const drop = (e: DragEvent) => {
      e.preventDefault()
      dragDepth.current = 0
      setDragging(false)
      readFile(e.dataTransfer?.files[0])
    }
    window.addEventListener("dragenter", enter)
    window.addEventListener("dragleave", leave)
    window.addEventListener("dragover", over)
    window.addEventListener("drop", drop)
    return () => {
      window.removeEventListener("dragenter", enter)
      window.removeEventListener("dragleave", leave)
      window.removeEventListener("dragover", over)
      window.removeEventListener("drop", drop)
    }
  }, [])

  function setMark(key: string, mark: Mark | null, name?: string) {
    setMarks((prev) => {
      const next = { ...prev }
      if (mark) next[key] = mark
      else delete next[key]
      store.set("overdue.marks", next)
      return next
    })
    if (mark && name) {
      toast(mark === "sent" ? `Marked ${name} as sent` : `Skipped ${name} for now`, {
        action: { label: "Undo", onClick: () => setMark(key, null) },
      })
    }
  }

  function setSigner(o: string, s: string) {
    setOwner(o)
    setShop(s)
    store.set("overdue.signer", { owner: o, shop: s })
  }

  if (!model) {
    return (
      <Shell>
        <div className="py-24 text-center text-sm text-muted-foreground">Reading visits…</div>
      </Shell>
    )
  }

  const { asOf, custs } = model
  const regulars = custs.filter((c) => c.basis !== "none")
  const overdue = custs.filter((c) => c.status === "overdue").sort((a, b) => b.score - a.score)
  const top = overdue.slice(0, 5)
  const caught = overdue.filter((c) => c.rule === "lost").length
  const falseAlarms = custs.filter((c) => c.ruleWrong === "false alarm").length
  const atStake = overdue.reduce((a, c) => a + c.monthly, 0)
  const transactions = rows!.length

  const counts = Object.fromEntries(
    (Object.keys(STATUS_LABEL) as Status[]).map((s) => [s, custs.filter((c) => c.status === s).length]),
  ) as Record<Status, number>
  const filters: Filter[] = ["all", ...(Object.keys(STATUS_LABEL) as Status[]).filter((s) => counts[s])]
  const order: Record<Status, number> = { overdue: 0, due: 1, lapsed: 2, ok: 3, new: 4, once: 5 }
  const shown = custs
    .filter((c) => filter === "all" || c.status === filter)
    .sort((a, b) => order[a.status] - order[b.status] || b.ratio - a.ratio)

  return (
    <Shell>
      <input
        ref={fileRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={(e) => {
          readFile(e.target.files?.[0])
          e.target.value = ""
        }}
      />

      {/* page header */}
      <section className="flex flex-col gap-4 border-b pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-semibold tracking-tight">
              {source.kind === "sample" ? "Corner Chair" : source.name}
            </h1>
            {source.kind === "sample" ? (
              <Badge variant="outline" className="border-transparent bg-warning-soft text-warning">
                Sample data
              </Badge>
            ) : (
              <Badge variant="outline">Your file</Badge>
            )}
          </div>
          <p className="font-mono text-xs text-muted-foreground tabular-nums">
            {custs.length} customers · {transactions} transactions · {fmtMonth(Math.min(...custs.map((c) => c.first)))} –{" "}
            {fmtMonth(asOf - 1)} · as of {fmtDay(asOf)}
          </p>
          {source.kind === "sample" && (
            <p className="max-w-prose text-sm text-muted-foreground">
              A made-up barbershop. Upload your own POS export to see your regulars instead.
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="lg" onClick={() => fileRef.current?.click()}>
            <Upload data-icon="inline-start" />
            Upload CSV
          </Button>
          {source.kind === "file" && (
            <Button
              size="lg"
              variant="outline"
              onClick={() => {
                setRows(sample)
                setSource({ kind: "sample" })
                setFilter("all")
              }}
            >
              <RotateCcw data-icon="inline-start" />
              Back to sample
            </Button>
          )}
        </div>
      </section>

      {/* summary */}
      <section className="grid gap-4 py-8 md:grid-cols-3" aria-label="Summary">
        <Stat
          label="Regulars late by their own rhythm"
          value={<span className="text-destructive">{overdue.length}</span>}
          unit={`of ${regulars.length}`}
          note={`Top ${top.length} on this morning's list`}
        />
        <Stat label="Their usual spend" value={money(atStake)} unit="/ month" note="What walks out if none of them come back" />
        <Stat
          label="A fixed 60-day rule would catch"
          value={caught}
          unit={`of ${overdue.length}`}
          note={`…and raise ${falseAlarms} false alarm${falseAlarms === 1 ? "" : "s"} on customers who are fine`}
        />
      </section>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        {/* morning list */}
        <section aria-labelledby="morning-h" className="min-w-0 space-y-4">
          <div>
            <h2 id="morning-h" className="text-xl font-semibold tracking-tight">
              This morning&apos;s list
            </h2>
            <p className="text-sm text-muted-foreground">
              Regulars who are late <em>by their own rhythm</em>, ranked by what&apos;s at stake. A short list gets acted on.
            </p>
          </div>

          {top.length === 0 && (
            <Card>
              <CardContent className="text-sm text-muted-foreground">
                Nobody is overdue right now. Every regular with a history is inside their usual rhythm.
              </CardContent>
            </Card>
          )}

          {top.map((c, i) => {
            const mark = marks[c.key]
            if (mark) {
              return (
                <div
                  key={c.key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground"
                >
                  <span className="flex items-center gap-2">
                    {mark === "sent" ? <Check className="size-4" /> : <SkipForward className="size-4" />}
                    <span className="font-medium text-foreground">{c.name}</span>
                    {mark === "sent" ? "text sent" : "skipped for now"}
                  </span>
                  <Button variant="ghost" size="sm" onClick={() => setMark(c.key, null)}>
                    Undo
                  </Button>
                </div>
              )
            }
            const text = edits[c.key] ?? draft(c, owner, shop)
            return (
              <MorningCard
                key={c.key}
                c={c}
                rank={i + 1}
                asOf={asOf}
                text={text}
                onText={(v) => setEdits((e) => ({ ...e, [c.key]: v }))}
                onCopy={async () => {
                  if (await copy(text)) toast.success("Copied", { description: "Paste it into your messages." })
                  else toast.error("Couldn’t copy", { description: "Select the text and copy it by hand." })
                }}
                onMark={(m) => setMark(c.key, m, c.name.split(" ")[0])}
              />
            )
          })}
        </section>

        {/* side column */}
        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <Card size="sm">
            <CardHeader>
              <CardTitle>Sign texts as</CardTitle>
              <CardDescription>Used in every drafted message.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="owner">Your first name</Label>
                <Input id="owner" value={owner} onChange={(e) => setSigner(e.target.value, shop)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="shop">Business name</Label>
                <Input id="shop" value={shop} onChange={(e) => setSigner(owner, e.target.value)} />
              </div>
            </CardContent>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardTitle>How it decides</CardTitle>
              <CardDescription>A bartender who notices when a regular hasn&apos;t been in.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground">
              <p>
                It learns how often each person usually comes, and only worries when someone is late{" "}
                <em className="text-foreground">for them</em>. Three weeks is alarming for a weekly regular and normal
                for a monthly one.
              </p>
              <Separator />
              <ul className="space-y-2 font-mono text-xs leading-relaxed text-foreground/80">
                <li>late = gone &gt; max(P90 own gaps, 1.3×median, median+3)</li>
                <li>2–3 visits → shop-wide gaps</li>
                <li>lapsed = &gt; 3.5× past threshold</li>
                <li>rank = min(lateness, 3) × $/mo × (1 + tenure/24mo)</li>
              </ul>
            </CardContent>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardTitle>Use your own data</CardTitle>
              <CardDescription>A header row with a customer, a date and an optional amount. Read in your browser only.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <pre className="overflow-x-auto rounded-lg border bg-muted/50 p-3 font-mono text-xs leading-relaxed">
                {"customer,date,amount\nDami Adeyemi,2026-11-12,48\nPriya Raman,2026-11-27,26"}
              </pre>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
                  <FileUp data-icon="inline-start" />
                  Choose file
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={async () => {
                    if (await copy(rowsToCSV(sample))) toast.success("Sample CSV copied")
                    else toast.error("Couldn’t copy the sample")
                  }}
                >
                  <Copy data-icon="inline-start" />
                  Copy sample CSV
                </Button>
              </div>
            </CardContent>
          </Card>
        </aside>
      </div>

      {/* everyone */}
      <section aria-labelledby="all-h" className="mt-14 space-y-4">
        <div className="flex flex-col gap-3">
          <div>
            <h2 id="all-h" className="text-xl font-semibold tracking-tight">
              Everyone
            </h2>
            <p className="max-w-prose text-sm text-muted-foreground">
              Each customer judged against their own past gaps, next to what a fixed &ldquo;no visit in 60 days = lost&rdquo;
              rule would say.
            </p>
          </div>
          <ToggleGroup
            variant="outline"
            size="sm"
            spacing={0}
            value={[filter]}
            onValueChange={(v) => v[0] && setFilter(v[0] as Filter)}
            aria-label="Filter customers"
            className="flex-wrap"
          >
            {filters.map((f) => (
              <ToggleGroupItem key={f} value={f} className="gap-1.5">
                {f === "all" ? "All" : STATUS_LABEL[f]}
                <span className="font-mono text-muted-foreground tabular-nums">{f === "all" ? custs.length : counts[f]}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        <div className="rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Customer</TableHead>
                <TableHead className="text-right">Visits</TableHead>
                <TableHead className="text-right">Usual gap</TableHead>
                <TableHead className="text-right">Gone for</TableHead>
                <TableHead>Overdue says</TableHead>
                <TableHead>60-day rule says</TableHead>
                <TableHead className="pr-4 text-right">Value / mo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((c) => (
                <TableRow key={c.key}>
                  <TableCell className="pl-4">
                    <div className="font-medium">{c.name}</div>
                    {c.usualDay && <div className="text-xs text-muted-foreground">usually {c.usualDay}s</div>}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{c.n}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {c.basis === "none" ? "—" : `${Math.round(c.median)}d`}
                    {c.basis === "shop" && <div className="font-sans text-xs text-muted-foreground">shop avg</div>}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{c.goneFor}d</TableCell>
                  <TableCell>
                    <StatusBadge status={c.status} />
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={cn(
                        "border-transparent",
                        c.rule === "lost" ? "bg-danger-soft text-destructive" : "bg-secondary text-muted-foreground",
                      )}
                    >
                      {c.rule === "lost" ? "Lost" : "Fine"}
                    </Badge>
                    {c.ruleWrong && <div className="mt-1 text-xs font-medium text-destructive">{c.ruleWrong}</div>}
                  </TableCell>
                  <TableCell className="pr-4 text-right font-mono tabular-nums">
                    {c.basis === "none" ? "—" : money(c.monthly)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>

      {dragging && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-background/80 backdrop-blur-sm">
          <div className="rounded-2xl border-2 border-dashed border-foreground/40 px-10 py-8 text-lg font-medium">
            Drop your CSV to analyse it
          </div>
        </div>
      )}
    </Shell>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="grid size-7 place-items-center rounded-md bg-foreground text-background">
              <CalendarClock className="size-4" />
            </span>
            <span className="font-semibold tracking-tight">Overdue</span>
            <Badge variant="outline" className="font-mono text-[10px] tracking-wide uppercase">
              Prototype
            </Badge>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-muted-foreground sm:inline">Notices when your regulars stop coming</span>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">{children}</main>
      <footer className="mx-auto max-w-6xl px-4 pb-12 text-xs text-muted-foreground sm:px-6">
        Files are read in your browser and never uploaded. Sample data is fictional. &ldquo;Sent&rdquo; and
        &ldquo;skipped&rdquo; marks are remembered on this device.
      </footer>
    </div>
  )
}

function Stat({ label, value, unit, note }: { label: string; value: React.ReactNode; unit: string; note: string }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <div className="font-mono text-3xl font-semibold tracking-tight tabular-nums">
          {value}
          <span className="ml-1.5 font-sans text-sm font-normal tracking-normal text-muted-foreground">{unit}</span>
        </div>
      </CardHeader>
      <CardContent className="text-xs text-muted-foreground">{note}</CardContent>
    </Card>
  )
}

function MorningCard({
  c,
  rank,
  asOf,
  text,
  onText,
  onCopy,
  onMark,
}: {
  c: Customer
  rank: number
  asOf: number
  text: string
  onText: (v: string) => void
  onCopy: () => void
  onMark: (m: Mark) => void
}) {
  const id = `msg-${rank}`
  return (
    <Card>
      <CardContent className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-muted-foreground">#{rank}</span>
            <h3 className="text-lg font-semibold tracking-tight">{c.name}</h3>
            <Badge variant="outline" className="gap-1.5 border-transparent bg-danger-soft text-destructive">
              <span className="size-1.5 rounded-full bg-current" aria-hidden />
              {c.ratio.toFixed(1)}× past their usual
            </Badge>
          </div>
          <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
            <Fact k="usually every" v={`${Math.round(c.median)}d`} />
            <Fact k="gone" v={`${c.goneFor}d`} />
            <Fact k="per visit" v={money(c.avgSpend)} />
            <Fact k="regular since" v={fmtMonth(c.first)} />
          </dl>
          <div className="mt-2">
            <RhythmStrip c={c} asOf={asOf} />
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <Label htmlFor={id} className="text-muted-foreground">
              Draft text, edit before sending
            </Label>
            <span className="font-mono text-xs text-muted-foreground">{c.n} visits</span>
          </div>
          <Textarea id={id} value={text} onChange={(e) => onText(e.target.value)} className="min-h-28 flex-1 text-sm leading-relaxed" />
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={onCopy}>
              <Copy data-icon="inline-start" />
              Copy text
            </Button>
            <Button variant="outline" onClick={() => onMark("sent")}>
              <Check data-icon="inline-start" />
              Mark sent
            </Button>
            <Button variant="ghost" className="ml-auto" onClick={() => onMark("skip")}>
              Skip
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function Fact({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex gap-1.5">
      <dt>{k}</dt>
      <dd className="font-mono text-foreground tabular-nums">{v}</dd>
    </div>
  )
}
