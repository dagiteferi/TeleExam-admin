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

const STATUS: Record<HealthStatus, { label: string; icon: React.ElementType; badge: string; bar: string }> = {
  ok: { label: "Healthy", icon: CheckCircle2, badge: "bg-success/15 text-success border-success/30", bar: "bg-success" },
  warning: { label: "Attention", icon: AlertTriangle, badge: "bg-warning/15 text-warning border-warning/30", bar: "bg-warning" },
  critical: { label: "Problem", icon: XCircle, badge: "bg-destructive/15 text-destructive border-destructive/30", bar: "bg-destructive" },
  unknown: { label: "Unknown", icon: HelpCircle, badge: "bg-muted text-muted-foreground border-border", bar: "bg-muted-foreground" },
};

const OVERALL_TEXT: Record<HealthStatus, string> = {
  ok: "All systems are working.",
  warning: "Something needs attention soon.",
  critical: "A service is down or about to hit its limit.",
  unknown: "Everything checked is working; some services can't be checked yet.",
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
    <Badge variant="outline" className={cn("gap-1 font-medium", s.badge)}>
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
  return (
    <Card className={cn("flex flex-col", service.status === "critical" && "border-destructive/50")}>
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
        <p className="text-sm">
          {service.summary}
          {service.latency_ms != null && (
            <span className="text-muted-foreground"> · {service.latency_ms} ms</span>
          )}
        </p>
        {service.usage.map((m) => (
          <Meter key={m.label} meter={m} />
        ))}
        {service.details.length > 0 && (
          <dl className="space-y-1 text-sm">
            {service.details.map((d) => (
              <div key={d.label} className="flex justify-between gap-3">
                <dt className="shrink-0 text-muted-foreground">{d.label}</dt>
                <dd className="min-w-0 break-words text-right">{d.value}</dd>
              </div>
            ))}
          </dl>
        )}
        {service.hint && (
          <p className="mt-auto rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">{service.hint}</p>
        )}
      </CardContent>
    </Card>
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
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="flex items-center gap-3">
              <StatusBadge status={data.overall} />
              <span className="text-sm">{OVERALL_TEXT[data.overall]}</span>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span>{counts.ok} healthy</span>
              {counts.warning > 0 && <span className="text-warning">{counts.warning} attention</span>}
              {counts.critical > 0 && <span className="text-destructive">{counts.critical} problem</span>}
              {counts.unknown > 0 && <span>{counts.unknown} unknown</span>}
              <span>Checked {new Date(data.checked_at).toLocaleTimeString()}</span>
            </div>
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
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {data.services.map((s) => (
              <ServiceCard key={s.key} service={s} />
            ))}
          </div>
        )
      )}
    </div>
  );
}
