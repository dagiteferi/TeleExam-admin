import { useCallback, useEffect, useState } from "react";
import { Activity, ChevronDown, Loader2, RefreshCw } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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

// Colour is kept to small dots, short labels and bars so the page stays calm.
const STATUS: Record<HealthStatus, { label: string; dot: string; text: string; bar: string }> = {
  critical: { label: "Problem", dot: "bg-destructive", text: "text-destructive", bar: "bg-destructive" },
  warning: { label: "Check soon", dot: "bg-warning", text: "text-warning", bar: "bg-warning" },
  unknown: { label: "Not set up", dot: "bg-muted-foreground/40", text: "text-muted-foreground", bar: "bg-muted-foreground/50" },
  ok: { label: "Healthy", dot: "bg-success", text: "text-success", bar: "bg-primary/70" },
};

const ORDER: HealthStatus[] = ["critical", "warning", "unknown", "ok"];

const OVERALL_TEXT: Record<HealthStatus, string> = {
  ok: "All services are working",
  warning: "All services work. One needs a look soon",
  critical: "A service needs your attention",
  unknown: "All checked services are working",
};

function meterStatus(used: number, limit: number | null): HealthStatus {
  if (!limit) return "ok";
  const share = used / limit;
  return share >= 0.9 ? "critical" : share >= 0.75 ? "warning" : "ok";
}

function formatNumber(n: number): string {
  if (Math.abs(n) >= 100_000) return n.toLocaleString(undefined, { notation: "compact", maximumFractionDigits: 1 });
  return Number.isInteger(n) ? n.toLocaleString() : n.toLocaleString(undefined, { maximumFractionDigits: 1 });
}

function Dot({ status, className }: { status: HealthStatus; className?: string }) {
  return <span className={cn("inline-block h-2.5 w-2.5 shrink-0 rounded-full", STATUS[status].dot, className)} />;
}

function Bar({ meter, className }: { meter: UsageMeter; className?: string }) {
  const share = meter.limit ? Math.min(meter.used / meter.limit, 1) : 0;
  return (
    <div className={cn("h-1.5 overflow-hidden rounded-full bg-muted", className)}>
      <div
        className={cn("h-full rounded-full", STATUS[meterStatus(meter.used, meter.limit)].bar)}
        style={{ width: `${Math.max(share * 100, share > 0 ? 2 : 0)}%` }}
      />
    </div>
  );
}

function MeterRow({ meter }: { meter: UsageMeter }) {
  const unit = meter.unit ? ` ${meter.unit}` : "";
  const remaining = meter.limit != null ? Math.max(meter.limit - meter.used, 0) : null;
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-muted-foreground">{meter.label}</span>
        <span className="tabular-nums">
          {formatNumber(meter.used)}
          {meter.limit != null && <span className="text-muted-foreground"> / {formatNumber(meter.limit)}</span>}
          {unit}
        </span>
      </div>
      {meter.limit != null && (
        <>
          <Bar meter={meter} />
          <p className="text-xs text-muted-foreground">
            {Math.round(Math.min(meter.used / meter.limit, 1) * 100)}% used · {formatNumber(Math.round(remaining! * 10) / 10)}
            {unit} left
          </p>
        </>
      )}
      {meter.note && <p className="text-xs text-muted-foreground">{meter.note}</p>}
    </div>
  );
}

function ServiceRow({ service, defaultOpen }: { service: ServiceHealth; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const st = STATUS[service.status];
  const main = service.usage.find((m) => m.limit != null);
  const share = main?.limit ? Math.round(Math.min(main.used / main.limit, 1) * 100) : null;
  const hasMore = service.usage.length > 0 || service.details.length > 0 || !!service.hint;

  return (
    <div>
      <button
        type="button"
        onClick={() => hasMore && setOpen((o) => !o)}
        className={cn(
          "flex w-full items-center gap-3 px-4 py-3 text-left transition-colors",
          hasMore && "hover:bg-muted/50",
        )}
      >
        <Dot status={service.status} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-sm font-medium">{service.name}</span>
            <span className="text-xs text-muted-foreground">{service.provider}</span>
          </div>
          <p className="truncate text-xs text-muted-foreground">{service.summary}</p>
        </div>
        {main && share != null && (
          <div className="hidden w-32 shrink-0 sm:block">
            <Bar meter={main} />
            <p className="mt-1 text-right text-[11px] tabular-nums text-muted-foreground">{share}% used</p>
          </div>
        )}
        <span className={cn("hidden w-20 shrink-0 text-right text-xs font-medium md:block", st.text)}>{st.label}</span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180",
            !hasMore && "invisible",
          )}
        />
      </button>

      {open && hasMore && (
        <div className="space-y-3 px-4 pb-4 pl-9">
          {service.hint && (
            <p className="rounded-md bg-muted/60 px-3 py-2 text-xs text-muted-foreground">{service.hint}</p>
          )}
          {service.usage.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {service.usage.map((m) => (
                <MeterRow key={m.label} meter={m} />
              ))}
            </div>
          )}
          {(service.details.length > 0 || service.latency_ms != null) && (
            <dl className="grid gap-x-6 gap-y-1 text-xs sm:grid-cols-2">
              {service.latency_ms != null && (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Response time</dt>
                  <dd className="tabular-nums">{service.latency_ms} ms</dd>
                </div>
              )}
              {service.details.map((d) => (
                <div key={d.label} className="flex justify-between gap-3">
                  <dt className="shrink-0 text-muted-foreground">{d.label}</dt>
                  <dd className="min-w-0 break-words text-right">{d.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}
    </div>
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

  const services = [...(data?.services ?? [])].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
  const counts = services.reduce<Record<HealthStatus, number>>(
    (acc, s) => ({ ...acc, [s.status]: acc[s.status] + 1 }),
    { ok: 0, warning: 0, critical: 0, unknown: 0 },
  );

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Activity className="h-6 w-6" /> System Health
          </h1>
          <p className="text-sm text-muted-foreground">Service status and free-plan usage. Click a row for details.</p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
          Refresh
        </Button>
      </div>

      {error && (
        <Card>
          <CardContent className="flex items-center gap-2 py-3 text-sm">
            <Dot status="critical" /> {error}
          </CardContent>
        </Card>
      )}

      {!data && !error && <Skeleton className="h-96 rounded-lg" />}

      {data && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/30 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <Dot status={data.overall} className="h-3 w-3" />
              <span className="text-sm font-semibold">{OVERALL_TEXT[data.overall]}</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {ORDER.filter((s) => counts[s] > 0).map((s) => (
                <span key={s} className="flex items-center gap-1.5">
                  <Dot status={s} className="h-2 w-2" />
                  {counts[s]} {STATUS[s].label.toLowerCase()}
                </span>
              ))}
              <span>· {new Date(data.checked_at).toLocaleTimeString()}</span>
            </div>
          </div>
          <div className="divide-y">
            {services.map((s) => (
              <ServiceRow key={s.key} service={s} defaultOpen={s.status === "critical" || s.status === "warning"} />
            ))}
          </div>
        </Card>
      )}

      {data && (
        <p className="text-xs text-muted-foreground">
          Usage bars turn yellow at 75% of a free limit and red at 90%. Refreshes every minute.
        </p>
      )}
    </div>
  );
}
