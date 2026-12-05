/**
 * 🔁 Most Repeated (exit exam): Department → Course → topics asked again and again in past exit exams.
 *
 * Sections (one small component each):
 *   StatsRow    – numbers at a glance
 *   RulesCard   – menu on/off, topics per course for free / PRO students, add-on price
 *   UnlockCard  – give or remove the add-on by Telegram ID
 *   TopicsCard  – find topics; open one in TopicDialog to rename, hide, or move a wrong question out
 *
 * Backend: /admin/most-repeated/* (see TeleExam-AI app/admin/most_repeated.py).
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Repeat, RefreshCw, Save, Search, Eye, EyeOff, Layers, BookOpen, Unlock, Clock, ArrowRightLeft, Loader2,
} from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { StatCard } from "@/components/StatCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

// ─── Types (match the backend schemas) ──────────────────────────────────────

interface Rules {
  enabled: boolean;
  free_courses: number;
  pro_courses: number;
  free_per_course: number;
  pro_per_course: number;
  addon_price_birr: number;
  updated_at?: string | null;
}

interface Stats {
  topics: number;
  repeated_topics: number;
  hidden_topics: number;
  courses_with_repeats: number;
  unlocked_students: number;
  pending_addon_payments: number;
  by_department: Record<string, number>;
}

interface Topic {
  topic_id: string;
  department: string;
  course_id: string;
  course: string;
  rank: number;
  title: string;
  summary: string;
  question_count: number;
  exam_count: number;
  exams: string[];
  sure: boolean;
  is_active: boolean;
  repeated: boolean;
}

interface TopicQuestion { question_id: string; prompt: string; correct_choice: string; exams: string[]; }
interface TopicDetail extends Topic { questions: TopicQuestion[]; }
interface Department { id: string; name: string; }
interface Course { id: string; department_id: string; name: string; }

const ALL = "all";
const OWN_TOPIC = "own";

/** The backend sends {detail: {error: {message}}} or {detail: "..."}; show the readable part. */
function errorMessage(err: unknown, fallback: string): string {
  const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  if (typeof detail === "string") return detail;
  const message = (detail as { error?: { message?: string } } | undefined)?.error?.message;
  return message || fallback;
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function MostRepeatedPage() {
  const { isSuperAdmin } = useAuth();
  const [stats, setStats] = useState<Stats | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const loadStats = useCallback(async () => {
    try {
      setStats((await api.get("/admin/most-repeated/stats")).data);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to load Most Repeated stats"));
    }
  }, []);

  useEffect(() => { loadStats(); }, [loadStats, refreshKey]);
  const refresh = () => setRefreshKey((k) => k + 1);

  return (
    <div className="max-w-6xl mx-auto space-y-6 p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Repeat className="h-6 w-6" /> Most Repeated
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Topics asked again and again in past exit exams. Students see the topics of their own department:
            Department → Course → topics, most repeated first.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={refresh}>
          <RefreshCw className="h-4 w-4 mr-1" /> Refresh
        </Button>
      </div>

      <StatsRow stats={stats} />

      <div className="grid gap-6 lg:grid-cols-2">
        <RulesCard canEdit={isSuperAdmin} />
        {isSuperAdmin && <UnlockCard onChanged={loadStats} />}
      </div>

      <TopicsCard refreshKey={refreshKey} onChanged={loadStats} />
    </div>
  );
}

// ─── Stats ───────────────────────────────────────────────────────────────────

function StatsRow({ stats }: { stats: Stats | null }) {
  const value = (n?: number) => (stats ? n ?? 0 : "…");
  const byDepartment = stats ? Object.entries(stats.by_department).sort((a, b) => b[1] - a[1]) : [];
  return (
    <div className="space-y-3">
      <div className="grid gap-4 grid-cols-2 md:grid-cols-5">
        <StatCard title="Repeated topics" value={value(stats?.repeated_topics)} icon={<Repeat className="h-4 w-4" />}
                  description="Shown to students (2+ exams)" />
        <StatCard title="Courses" value={value(stats?.courses_with_repeats)} icon={<BookOpen className="h-4 w-4" />}
                  description="With repeated topics" />
        <StatCard title="Hidden" value={value(stats?.hidden_topics)} icon={<EyeOff className="h-4 w-4" />}
                  description="Topics hidden by admins" />
        <StatCard title="Unlocked students" value={value(stats?.unlocked_students)} icon={<Unlock className="h-4 w-4" />}
                  description="Bought or were given the add-on" />
        <StatCard title="Pending add-on payments" value={value(stats?.pending_addon_payments)}
                  icon={<Clock className="h-4 w-4" />}
                  description={<Link to="/payments" className="underline">Review on Payments</Link>} />
      </div>
      {byDepartment.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {byDepartment.map(([name, count]) => (
            <Badge key={name} variant="secondary" className="font-normal">{name}: {count}</Badge>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Rules ───────────────────────────────────────────────────────────────────

function RulesCard({ canEdit }: { canEdit: boolean }) {
  const [rules, setRules] = useState<Rules | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get("/admin/most-repeated/rules")
      .then((r) => setRules(r.data))
      .catch((err) => toast.error(errorMessage(err, "Failed to load the rules")));
  }, []);

  const problems = useMemo(() => {
    if (!rules) return [];
    const out: string[] = [];
    if (!Number.isInteger(rules.free_courses) || rules.free_courses < 0 || rules.free_courses > 100)
      out.push("Free courses must be a whole number between 0 and 100.");
    if (!Number.isInteger(rules.pro_courses) || rules.pro_courses < 0 || rules.pro_courses > 500)
      out.push("PRO courses must be a whole number between 0 and 500.");
    if (rules.pro_courses < rules.free_courses)
      out.push("PRO should open at least as many courses as free students.");
    if (!Number.isInteger(rules.free_per_course) || rules.free_per_course < 0 || rules.free_per_course > 50)
      out.push("Free topics per course must be a whole number between 0 and 50.");
    if (!Number.isInteger(rules.pro_per_course) || rules.pro_per_course < 0 || rules.pro_per_course > 200)
      out.push("PRO topics per course must be a whole number between 0 and 200.");
    if (rules.pro_per_course < rules.free_per_course)
      out.push("PRO should see at least as many topics as free students.");
    if (!Number.isInteger(rules.addon_price_birr) || rules.addon_price_birr < 0 || rules.addon_price_birr > 100000)
      out.push("Add-on price must be a whole number of Birr between 0 and 100,000.");
    return out;
  }, [rules]);

  const save = async () => {
    if (!rules || problems.length) return;
    setSaving(true);
    try {
      const { enabled, free_courses, pro_courses, free_per_course, pro_per_course, addon_price_birr } = rules;
      setRules((await api.put("/admin/most-repeated/rules",
        { enabled, free_courses, pro_courses, free_per_course, pro_per_course, addon_price_birr })).data);
      toast.success("Most Repeated rules saved. The bot uses them within a minute.");
    } catch (err) {
      toast.error(errorMessage(err, "Failed to save the rules"));
    } finally {
      setSaving(false);
    }
  };

  const number = (key: keyof Rules) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setRules((r) => (r ? { ...r, [key]: e.target.value === "" ? 0 : Number(e.target.value) } : r));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Rules</CardTitle>
        <CardDescription>
          How many courses and topics each plan can open, and the add-on price. The open courses are the ones with the
          most repeated topics in the student's department.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!rules ? (
          <div className="h-40 rounded-lg bg-muted animate-pulse" />
        ) : (
          <>
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <Label htmlFor="mr-enabled" className="font-medium">Show the Most Repeated menu</Label>
                <p className="text-xs text-muted-foreground">Off: the bot says "not available right now".</p>
              </div>
              <Switch id="mr-enabled" checked={rules.enabled} disabled={!canEdit}
                      onCheckedChange={(enabled) => setRules({ ...rules, enabled })} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="mr-free-courses">Free: courses</Label>
                <Input id="mr-free-courses" type="number" min={0} max={100} step={1} disabled={!canEdit}
                       value={rules.free_courses} onChange={number("free_courses")} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="mr-pro-courses">PRO: courses</Label>
                <Input id="mr-pro-courses" type="number" min={0} max={500} step={1} disabled={!canEdit}
                       value={rules.pro_courses} onChange={number("pro_courses")} />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="mr-free">Free: topics per course</Label>
                <Input id="mr-free" type="number" min={0} max={50} step={1} disabled={!canEdit}
                       value={rules.free_per_course} onChange={number("free_per_course")} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="mr-pro">PRO: topics per course</Label>
                <Input id="mr-pro" type="number" min={0} max={200} step={1} disabled={!canEdit}
                       value={rules.pro_per_course} onChange={number("pro_per_course")} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="mr-price">Add-on price (Birr)</Label>
                <Input id="mr-price" type="number" min={0} max={100000} step={1} disabled={!canEdit}
                       value={rules.addon_price_birr} onChange={number("addon_price_birr")} />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              PRO + the add-on (only PRO students can buy it) opens every course and topic. Admin full access opens
              everything. Locked courses still show in the bot with 🔒, so students see what they can unlock.
            </p>
            {problems.map((p) => <p key={p} className="text-xs text-destructive">{p}</p>)}
            {canEdit ? (
              <Button size="sm" onClick={save} disabled={saving || problems.length > 0}>
                {saving ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Save className="h-4 w-4 mr-1" />}
                Save rules
              </Button>
            ) : (
              <p className="text-xs text-muted-foreground">Only a super admin can change the rules.</p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Give / remove the add-on ────────────────────────────────────────────────

function UnlockCard({ onChanged }: { onChanged: () => void }) {
  const [telegramId, setTelegramId] = useState("");
  const [busy, setBusy] = useState<"grant" | "revoke" | null>(null);
  const validId = /^\d{4,15}$/.test(telegramId.trim());

  const run = async (action: "grant" | "revoke") => {
    if (!validId) return;
    setBusy(action);
    try {
      const res = await api.post(`/admin/most-repeated/${action}`, { telegram_id: Number(telegramId.trim()) });
      toast.success(res.data?.message || "Done");
      setTelegramId("");
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err, "Failed to update the student"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Give or remove the add-on</CardTitle>
        <CardDescription>
          For special cases (gifts, support). Normal purchases are approved on the Payments page.
          The add-on only works while the student is PRO.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1">
          <Label htmlFor="mr-tg">Student Telegram ID</Label>
          <Input id="mr-tg" inputMode="numeric" placeholder="e.g. 123456789" value={telegramId}
                 onChange={(e) => setTelegramId(e.target.value)} />
        </div>
        <div className="flex gap-2">
          <Button size="sm" onClick={() => run("grant")} disabled={!validId || busy !== null}>
            {busy === "grant" ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Unlock className="h-4 w-4 mr-1" />}
            Give add-on
          </Button>
          <Button size="sm" variant="outline" onClick={() => run("revoke")} disabled={!validId || busy !== null}>
            {busy === "revoke" && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
            Remove add-on
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">Giving it sends the student a Telegram message.</p>
      </CardContent>
    </Card>
  );
}

// ─── Topics ──────────────────────────────────────────────────────────────────

const PAGE_SIZE = 50;

function TopicsCard({ refreshKey, onChanged }: { refreshKey: number; onChanged: () => void }) {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [departmentId, setDepartmentId] = useState(ALL);
  const [courseId, setCourseId] = useState(ALL);
  const [search, setSearch] = useState("");
  const [repeatedOnly, setRepeatedOnly] = useState(true);
  const [page, setPage] = useState(0);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [loading, setLoading] = useState(true);
  const [openTopicId, setOpenTopicId] = useState<string | null>(null);

  useEffect(() => {
    api.get("/admin/exams/departments").then((r) => setDepartments(r.data)).catch(() => {});
    api.get("/admin/exams/courses").then((r) => setCourses(r.data)).catch(() => {});
  }, []);

  const courseChoices = courses
    .filter((c) => departmentId === ALL || c.department_id === departmentId)
    .sort((a, b) => a.name.localeCompare(b.name));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number | boolean> = {
        repeated_only: repeatedOnly, limit: PAGE_SIZE, offset: page * PAGE_SIZE,
      };
      if (departmentId !== ALL) params.department_id = departmentId;
      if (courseId !== ALL) params.course_id = courseId;
      if (search.trim()) params.search = search.trim();
      setTopics((await api.get("/admin/most-repeated/topics", { params })).data);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to load topics"));
    } finally {
      setLoading(false);
    }
  }, [departmentId, courseId, search, repeatedOnly, page]);

  // Typing in the search box waits a moment before loading
  useEffect(() => {
    const timer = setTimeout(load, search ? 300 : 0);
    return () => clearTimeout(timer);
  }, [load, search, refreshKey]);

  const resetPage = <T,>(setter: (v: T) => void) => (v: T) => { setter(v); setPage(0); };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2"><Layers className="h-4 w-4" /> Topics</CardTitle>
        <CardDescription>
          Open a topic to rename it, fix its summary, hide it from students, or move a wrongly grouped question out.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 md:grid-cols-4">
          <Select value={departmentId} onValueChange={(v) => { setDepartmentId(v); setCourseId(ALL); setPage(0); }}>
            <SelectTrigger><SelectValue placeholder="Department" /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All departments</SelectItem>
              {departments.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={courseId} onValueChange={resetPage(setCourseId)}>
            <SelectTrigger><SelectValue placeholder="Course" /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All courses</SelectItem>
              {courseChoices.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input className="pl-8" placeholder="Search title or course" value={search}
                   onChange={(e) => { setSearch(e.target.value); setPage(0); }} />
          </div>
          <div className="flex items-center gap-2 rounded-md border px-3">
            <Switch id="mr-repeated" checked={repeatedOnly} onCheckedChange={resetPage(setRepeatedOnly)} />
            <Label htmlFor="mr-repeated" className="text-sm">Only repeated (2+ exams)</Label>
          </div>
        </div>

        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">#</TableHead>
                <TableHead>Topic</TableHead>
                <TableHead className="hidden md:table-cell">Course</TableHead>
                <TableHead className="text-center">Exams</TableHead>
                <TableHead className="text-center">Questions</TableHead>
                <TableHead className="w-24">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={6} className="text-center py-10 text-muted-foreground">
                  <Loader2 className="h-5 w-5 animate-spin inline mr-2" /> Loading topics...
                </TableCell></TableRow>
              ) : topics.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="text-center py-10 text-muted-foreground">
                  No topics match these filters.
                </TableCell></TableRow>
              ) : topics.map((t) => (
                <TableRow key={t.topic_id} className="cursor-pointer" onClick={() => setOpenTopicId(t.topic_id)}>
                  <TableCell className="text-muted-foreground">{t.rank}</TableCell>
                  <TableCell>
                    <div className="font-medium">{t.title}</div>
                    <div className="text-xs text-muted-foreground md:hidden">{t.course}</div>
                    {!t.sure && <Badge variant="outline" className="mt-1 text-[10px]">check grouping</Badge>}
                  </TableCell>
                  <TableCell className="hidden md:table-cell text-sm">
                    <div>{t.course}</div>
                    <div className="text-xs text-muted-foreground">{t.department}</div>
                  </TableCell>
                  <TableCell className="text-center" title={t.exams.join(", ")}>{t.exam_count}</TableCell>
                  <TableCell className="text-center">{t.question_count}</TableCell>
                  <TableCell>
                    {t.is_active
                      ? <Badge variant="secondary" className="gap-1"><Eye className="h-3 w-3" /> Shown</Badge>
                      : <Badge variant="outline" className="gap-1 text-muted-foreground"><EyeOff className="h-3 w-3" /> Hidden</Badge>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">Page {page + 1}</span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={page === 0 || loading} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <Button size="sm" variant="outline" disabled={topics.length < PAGE_SIZE || loading}
                    onClick={() => setPage((p) => p + 1)}>
              Next
            </Button>
          </div>
        </div>
      </CardContent>

      <TopicDialog
        topicId={openTopicId}
        onClose={() => setOpenTopicId(null)}
        onChanged={() => { load(); onChanged(); }}
        onOpenTopic={setOpenTopicId}
      />
    </Card>
  );
}

// ─── One topic ───────────────────────────────────────────────────────────────

function TopicDialog({ topicId, onClose, onChanged, onOpenTopic }: {
  topicId: string | null;
  onClose: () => void;
  onChanged: () => void;
  onOpenTopic: (id: string) => void;
}) {
  const [topic, setTopic] = useState<TopicDetail | null>(null);
  const [siblings, setSiblings] = useState<Topic[]>([]);
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [saving, setSaving] = useState(false);
  const [moveTarget, setMoveTarget] = useState<Record<string, string>>({});
  const [moving, setMoving] = useState<string | null>(null);

  const load = useCallback(async (id: string) => {
    try {
      const detail: TopicDetail = (await api.get(`/admin/most-repeated/topics/${id}`)).data;
      setTopic(detail);
      setTitle(detail.title);
      setSummary(detail.summary);
      setMoveTarget({});
      const all: Topic[] = (await api.get("/admin/most-repeated/topics", {
        params: { course_id: detail.course_id, repeated_only: false, limit: 200 },
      })).data;
      setSiblings(all.filter((t) => t.topic_id !== id));
    } catch (err) {
      toast.error(errorMessage(err, "Failed to load the topic"));
      onClose();
    }
  }, [onClose]);

  useEffect(() => {
    setTopic(null);
    if (topicId) load(topicId);
  }, [topicId, load]);

  const save = async (changes: { title?: string; summary?: string; is_active?: boolean }) => {
    if (!topic) return;
    setSaving(true);
    try {
      const updated: TopicDetail = (await api.patch(`/admin/most-repeated/topics/${topic.topic_id}`, changes)).data;
      setTopic(updated);
      toast.success(changes.is_active === undefined ? "Topic saved"
        : changes.is_active ? "Topic is shown to students again" : "Topic hidden from students");
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err, "Failed to save the topic"));
    } finally {
      setSaving(false);
    }
  };

  const move = async (questionId: string) => {
    if (!topic) return;
    const target = moveTarget[questionId] || OWN_TOPIC;
    setMoving(questionId);
    try {
      const res = await api.post(`/admin/most-repeated/topics/${topic.topic_id}/questions/${questionId}/move`,
        { target_topic_id: target === OWN_TOPIC ? null : target });
      toast.success(target === OWN_TOPIC ? "Question moved to a topic of its own" : "Question moved");
      onChanged();
      // If the last question left, the topic was removed: open the topic the question went to.
      if (topic.questions.length <= 1) onOpenTopic(res.data.to_topic_id);
      else await load(topic.topic_id);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to move the question"));
    } finally {
      setMoving(null);
    }
  };

  const changed = topic && (title.trim() !== topic.title || summary.trim() !== topic.summary);

  return (
    <Dialog open={topicId !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        {!topic ? (
          <div className="flex items-center justify-center py-16 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading topic...
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Repeat className="h-4 w-4" /> {topic.title}
              </DialogTitle>
              <DialogDescription>
                {topic.department} · {topic.course} · asked in {topic.exam_count} exam{topic.exam_count === 1 ? "" : "s"}
                {topic.exams.length > 0 && `: ${topic.exams.join(" · ")}`}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <Label htmlFor="mr-active" className="font-medium">Shown to students</Label>
                  <p className="text-xs text-muted-foreground">
                    {topic.repeated ? "Hide it if it is wrong or not useful." : "Only topics asked in 2+ exams are shown."}
                  </p>
                </div>
                <Switch id="mr-active" checked={topic.is_active} disabled={saving}
                        onCheckedChange={(is_active) => save({ is_active })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="mr-title">Title</Label>
                <Input id="mr-title" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="mr-summary">Summary (what the student must know)</Label>
                <Textarea id="mr-summary" maxLength={600} rows={2} value={summary}
                          onChange={(e) => setSummary(e.target.value)} />
                <p className="text-xs text-muted-foreground">Never write the answer of a specific question here.</p>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-sm font-semibold">Questions ({topic.questions.length})</h4>
              <p className="text-xs text-muted-foreground">
                If a question tests something else, move it to the right topic of this course or to a topic of its own.
                Counts and exam lists update automatically.
              </p>
              <ul className="divide-y rounded-lg border">
                {topic.questions.map((q) => (
                  <li key={q.question_id} className="p-3 space-y-2">
                    <p className="text-sm">{q.prompt}</p>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Badge variant="outline">Answer {q.correct_choice}</Badge>
                      {q.exams.map((e) => <Badge key={e} variant="secondary" className="font-normal">{e}</Badge>)}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Select value={moveTarget[q.question_id] || OWN_TOPIC}
                              onValueChange={(v) => setMoveTarget((m) => ({ ...m, [q.question_id]: v }))}>
                        <SelectTrigger className="h-8 w-72 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value={OWN_TOPIC}>➕ A topic of its own</SelectItem>
                          {siblings.map((s) => (
                            <SelectItem key={s.topic_id} value={s.topic_id}>
                              {s.title} ({s.question_count})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button size="sm" variant="outline" className="h-8" disabled={moving !== null}
                              onClick={() => move(q.question_id)}>
                        {moving === q.question_id
                          ? <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                          : <ArrowRightLeft className="h-3 w-3 mr-1" />}
                        Move
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={onClose}>Close</Button>
              <Button disabled={!changed || saving || title.trim().length < 2}
                      onClick={() => save({ title: title.trim(), summary: summary.trim() })}>
                {saving ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Save className="h-4 w-4 mr-1" />}
                Save title & summary
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
