import { Button } from "@/components/ui/button";
import { g12Api } from "../api";
import { Loading, useLoad } from "./kit";

// Value of repeated.free_subjects / repeated.pro_subjects: per stream, "all" or a list of subject codes
export type StreamSubjects = Record<"natural" | "social", "all" | string[]>;

interface AdminSubject {
  code: string;
  name: string;
  streams: string[];
  is_active: boolean;
}

const STREAMS: { key: "natural" | "social"; label: string }[] = [
  { key: "natural", label: "🔬 Natural Science" },
  { key: "social", label: "🌍 Social Science" },
];

export default function StreamSubjectsPicker({ value, onChange }: {
  value: StreamSubjects; onChange: (value: StreamSubjects) => void;
}) {
  const { data, loading } = useLoad(async () => (await g12Api.get<AdminSubject[]>("/subjects")).data);
  if (loading && !data) return <Loading />;
  if (!data) return <p className="text-xs text-destructive">Could not load the subjects.</p>;

  const set = (stream: "natural" | "social", codes: "all" | string[]) => onChange({ ...value, [stream]: codes });

  return (
    <div className="space-y-3 w-full md:min-w-[28rem]">
      {STREAMS.map(({ key, label }) => {
        const subjects = data.filter((s) => s.streams.includes(key));
        const chosen = value?.[key] ?? [];
        const all = chosen === "all";
        const toggle = (code: string) => {
          const list = all ? subjects.map((s) => s.code) : chosen;
          set(key, list.includes(code) ? list.filter((c) => c !== code) : [...list, code].sort());
        };
        return (
          <div key={key} className="space-y-1.5">
            <p className="text-xs font-medium">{label}</p>
            <div className="flex flex-wrap gap-1.5">
              <Button type="button" size="sm" variant={all ? "default" : "outline"} onClick={() => set(key, all ? [] : "all")}>
                All subjects
              </Button>
              {subjects.map((s) => {
                const on = all || chosen.includes(s.code);
                return (
                  <Button key={s.code} type="button" size="sm" variant={on ? "default" : "outline"} onClick={() => toggle(s.code)}>
                    {on ? "✓ " : ""}{s.name}
                  </Button>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground">
              {all ? "Every subject of this stream opens." : chosen.length ? `${chosen.length} subject(s) open, the rest show 🔒.`
                : "No subject opens: every subject shows 🔒."}
            </p>
          </div>
        );
      })}
    </div>
  );
}
