import { useCallback, useEffect, useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, HelpCircle, Loader2, RefreshCw, XCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import api from "@/lib/api";

type HealthStatus = "ok" | "warning" | "critical" | "unknown";

interface UsageMeter {
  label: string;
  used: number;
  limit: number | null;
  unit: string;
  note: string | null;
}

interface ServiceHealth {
  key: string;
  name: string;
  provider: string;
  status: HealthStatus;
  summary: string;
  latency_ms: number | null;
  usage: UsageMeter[];
  details: { label: string; value: string }[];
  hint: string | null;
}

interface SystemHealth {
  checked_at: string;
  overall: HealthStatus;
  services: ServiceHealth[];
}

const REFRESH_MS = 60_000;

const STATUS: Record<
  HealthStatus,
  { label: string; meaning: string; icon: React.ElementType; badge: string; bar: string; text: string; edge: string; tint: string }
> = {
  critical: {
    label: "Problem", meaning: "Down, or about to hit its free limit. Fix now.", icon: XCircle,
    badge: "bg-destructive/15 text-destructive border-destructive/30", bar: "bg-destructive",
    text: "text-destructive", edge: "border-l-destructive", tint: "bg-destructive/5 border-destructive/40",
  },
  warning: {
    label: "Attention", meaning: "Working, but check it soon.", icon: AlertTriangle,
    badge: "bg-warning/15 text-warning border-warning/30", bar: "bg-warning",
    text: "text-warning", edge: "border-l-warning", tint: "bg-warning/5 border-warning/40",
  },
  unknown: {
    label: "Not checked", meaning: "Can't be checked yet (usually a missing API key).", icon: HelpCircle,
    badge: "bg-muted text-muted-foreground border-border", bar: "bg-muted-foreground",
    text: "text-muted-foreground", edge: "border-l-muted-foreground/40", tint: "bg-muted/40 border-border",
  },
  ok: {
    label: "Healthy", meaning: "Working normally.", icon: CheckCircle2,
    badge: "bg-success/15 text-success border-success/30", bar: "bg-success",
    text: "text-success", edge: "border-l-success", tint: "bg-success/5 border-success/40",
  },
};

const ORDER: HealthStatus[] = ["critical", "warning", "unknown", "ok"];

const OVERALL_TEXT: Record<HealthStatus, string> = {
  ok: "Everything is working.",
  warning: "Everything works, but something needs a look soon.",
  critical: "Something is broken or about to run out.",
  unknown: "Everything checked is working. Some services can't be checked yet.",
};

function meterStatus(used: number, limit: number | null): HealthStatus {
  if (!limit) return "ok";
  const share = used / limit;
  return share >= 0.9 ? "critical" : share >= 0.75 ? "warning" : "ok";
}

function formatNumber(n: number): string {
  return Number.isInteger(n) ? n.toLocaleString() : n.toLocaleString(undefined, { maximumFractionDigits: 1 });
}

function StatusBadge({ status }: { status: HealthStatus }) {
  const s = STATUS[status];
  return (
    <Badge variant="outline" title={s.meaning} className={cn("gap-1 font-medium", s.badge)}>
      <s.icon className="h-3.5 w-3.5" />
      {s.label}
    </Badge>
  );
}

function Meter({ meter }: { meter: UsageMeter }) {
  const share = meter.limit ? Math.min(meter.used / meter.limit, 1) : 0;
  const remaining = meter.limit != null ? Math.max(meter.limit - meter.used, 0) : null;
  const unit = meter.unit ? ` ${meter.unit}` : "";
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-muted-foreground">{meter.label}</span>
        <span className="font-medium tabular-nums">
          {formatNumber(meter.used)}
          {meter.limit != null && <span className="text-muted-foreground"> / {formatNumber(meter.limit)}</span>}
          {unit}
        </span>
      </div>
      {meter.limit != null && (
        <>
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={cn("h-full rounded-full transition-all", STATUS[meterStatus(meter.used, meter.limit)].bar)}
              style={{ width: `${Math.max(share * 100, share > 0 ? 2 : 0)}%` }}
            />
          </div>
          <div className="flex justify-between gap-2 text-xs text-muted-foreground">
            <span>{Math.round(share * 100)}% used</span>
            <span className="tabular-nums">
              {formatNumber(Math.round(remaining! * 10) / 10)}
              {unit} left
            </span>
          </div>
        </>
      )}
      {meter.note && <p className="text-xs text-muted-foreground">{meter.note}</p>}
    </div>
  );
}

function ServiceCard({ service }: { service: ServiceHealth }) {
  const st = STATUS[service.status];
  const needsAction = service.status === "critical" || service.status === "warning";
  return (
    <Card className={cn("flex flex-col border-l-4", st.edge)}>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <CardTitle className="text-base">{service.name}</CardTitle>
            <CardDescription>{service.provider}</CardDescription>
          </div>
          <StatusBadge status={service.status} />
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        <p className={cn("text-sm font-medium", needsAction && st.text)}>
          {service.summary}
          {service.latency_ms != null && (
            <span className="font-normal text-muted-foreground"> · responds in {service.latency_ms} ms</span>
          )}
        </p>
        {service.hint && (
          <div className={cn("rounded-md border px-3 py-2 text-xs", st.tint)}>
            <span className="font-semibold">{needsAction ? "What to do: " : "Note: "}</span>
            {service.hint}
          </div>
        )}
        {service.usage.length > 0 && (
          <div className="space-y-3">
            {service.usage.map((m) => (
              <Meter key={m.label} meter={m} />
            ))}
          </div>
        )}
        {service.details.length > 0 && (
          <dl className="mt-auto space-y-1 border-t pt-3 text-sm">
            {service.details.map((d) => (
              <div key={d.label} className="flex justify-between gap-3">
                <dt className="shrink-0 text-muted-foreground">{d.label}</dt>
                <dd className="min-w-0 break-words text-right">{d.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </CardContent>
    </Card>
  );
}

function Section({ title, description, services }: { title: string; description: string; services: ServiceHealth[] }) {
  if (services.length === 0) return null;
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold">
          {title} <span className="text-muted-foreground">({services.length})</span>
        </h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {services.map((s) => (
          <ServiceCard key={s.key} service={s} />
        ))}
      </div>
    </section>
  );
}

export default function SystemHealthPage() {
  const [data, setData] = useState<SystemHealth | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<SystemHealth>("/admin/system/health");
      setData(res.data);
      setError(null);
    } catch (e: any) {
      const detail = e?.response?.data?.detail;
      setError(typeof detail === "string" ? detail : e?.message || "Could not load system health.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const id = window.setInterval(load, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [load]);

  const counts = data?.services.reduce<Record<HealthStatus, number>>(
    (acc, s) => ({ ...acc, [s.status]: acc[s.status] + 1 }),
    { ok: 0, warning: 0, critical: 0, unknown: 0 },
  );
  const attention = (data?.services ?? [])
    .filter((s) => s.status === "critical" || s.status === "warning")
    .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Activity className="h-6 w-6" /> System Health
          </h1>
          <p className="text-sm text-muted-foreground">
            Status of every service and how much of each free plan is used. Refreshes every minute.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
          Refresh
        </Button>
      </div>

      {error && (
        <Card className="border-destructive/50">
          <CardContent className="py-4 text-sm text-destructive">{error}</CardContent>
        </Card>
      )}

      {data && counts && (
        <Card className={cn("border-2", STATUS[data.overall].tint)}>
          <CardContent className="space-y-3 py-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {(() => {
                  const Icon = STATUS[data.overall].icon;
                  return <Icon className={cn("h-8 w-8 shrink-0", STATUS[data.overall].text)} />;
                })()}
                <div>
                  <p className="text-lg font-semibold">{OVERALL_TEXT[data.overall]}</p>
                  <p className="text-xs text-muted-foreground">
                    Last checked {new Date(data.checked_at).toLocaleTimeString()}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {ORDER.filter((st) => counts[st] > 0).map((st) => (
                  <Badge key={st} variant="outline" className={cn("gap-1", STATUS[st].badge)}>
                    {counts[st]} {STATUS[st].label.toLowerCase()}
                  </Badge>
                ))}
              </div>
            </div>
            {attention.length > 0 && (
              <ul className="space-y-1 border-t pt-3 text-sm">
                {attention.map((s) => (
                  <li key={s.key} className="flex gap-2">
                    <span className={cn("font-semibold", STATUS[s.status].text)}>{s.name}:</span>
                    <span>{s.summary}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {!data && !error ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-48 rounded-lg" />
          ))}
        </div>
      ) : (
        data && (
          <>
            <Section
              title="Needs attention"
              description="Fix these first. Each card says what is wrong and what to do."
              services={attention}
            />
            <Section
              title="Not checked"
              description="Working as far as we know, but there is no way to check them yet. The card says what to add."
              services={data.services.filter((s) => s.status === "unknown")}
            />
            <Section
              title="Working"
              description="These are fine. The bars show how much of each free plan is used."
              services={data.services.filter((s) => s.status === "ok")}
            />
            <p className="text-xs text-muted-foreground">
              Bars turn yellow at 75% of a free limit and red at 90%.
            </p>
          </>
        )
      )}
    </div>
  );
}
