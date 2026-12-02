import { useState } from "react";
import { Check, ExternalLink, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { errorMessage, g12Api } from "../api";
import { Empty, Loading, PageHeader, StatusBadge, run, useLoad, when } from "../components/kit";

interface Payment {
  id: string;
  telegram_id: number;
  first_name: string | null;
  last_name: string | null;
  username: string | null;
  stream: string | null;
  // "pro" / "full" = PRO upgrade, "repeated" = the Most Repeated add-on
  plan?: string | null;
  amount: string;
  currency: string;
  reference: string | null;
  bank_name: string | null;
  status: string;
  rejection_reason: string | null;
  created_at: string;
  reviewed_at: string | null;
  receipt_url?: string | null;
  // Times the student tried to send another receipt while this one was pending
  blocked_attempts?: number;
}

// One line of GET /payments/{id}/history: everything the student did with payments
interface PaymentEvent {
  id: number;
  payment_id: string | null;
  action: string;
  actor: string;
  detail: string | null;
  created_at: string;
}

const EVENT_LABELS: Record<string, { label: string; className: string }> = {
  submitted: { label: "Sent a receipt", className: "text-primary" },
  cancelled: { label: "Cancelled their receipt", className: "text-muted-foreground" },
  blocked_pending: { label: "Tried to send again while pending", className: "text-amber-600" },
  blocked_limit: { label: "Blocked: daily receipt limit reached", className: "text-destructive" },
  approved: { label: "Approved", className: "text-green-600" },
  rejected: { label: "Rejected", className: "text-destructive" },
};

interface Bank {
  id: string;
  bank_name: string;
  account_name: string;
  account_number: string;
  is_active: boolean;
  sort: number;
}

const REJECT_REASONS = [
  "This is not a payment receipt",
  "The amount paid is incorrect",
  "The screenshot is unclear or cropped",
  "Payment was sent to the wrong account",
  "This receipt was already used",
];

const STREAMS: Record<string, string> = { natural: "Natural Science", social: "Social Science" };
const student = (p: Payment) => [p.first_name, p.last_name].filter(Boolean).join(" ")
  || (p.username ? `@${p.username}` : String(p.telegram_id));
const handle = (p: Payment) => `${p.username ? `@${p.username} · ` : ""}ID ${p.telegram_id}`;

function StreamBadge({ stream }: { stream: string | null }) {
  if (!stream) return <span className="text-muted-foreground">Not chosen</span>;
  return <Badge variant={stream === "natural" ? "default" : "secondary"}>{STREAMS[stream] ?? stream}</Badge>;
}

const isAddon = (p: Payment) => p.plan === "repeated";

function PlanBadge({ plan }: { plan?: string | null }) {
  if (plan === "repeated") return <Badge variant="outline" className="border-orange-400 text-orange-600 whitespace-nowrap">🔁 Most Repeated add-on</Badge>;
  return <Badge variant="default">PRO</Badge>;
}

function ReviewDialog({ payment, onClose, onDone }: { payment: Payment; onClose: () => void; onDone: () => void }) {
  const { data, loading } = useLoad(async () => (await g12Api.get<Payment>(`/payments/${payment.id}`)).data, [payment.id]);
  const history = useLoad(async () =>
    (await g12Api.get<PaymentEvent[]>(`/payments/${payment.id}/history`)).data, [payment.id]);
  const [until, setUntil] = useState("");
  const [lifetime, setLifetime] = useState(true);
  const [reason, setReason] = useState("");
  const [zoom, setZoom] = useState(false);
  const pending = payment.status === "pending";

  const addon = isAddon(data ?? payment);

  const approve = async () => {
    if (addon) {
      // The server gives the add-on the student's current PRO end date; it answers 409 PRO_REQUIRED if PRO has ended
      if (await run(() => g12Api.post(`/payments/${payment.id}/approve`, {}),
        "Approved. Most Repeated is unlocked for as long as the student's PRO lasts.")) onDone();
      return;
    }
    const body = lifetime ? { lifetime: true } : { pro_until: new Date(`${until}T23:59:59`).toISOString() };
    const done = lifetime ? "Approved. The student now has lifetime PRO." : "Approved. The student is now PRO.";
    if (await run(() => g12Api.post(`/payments/${payment.id}/approve`, body), done)) onDone();
  };
  const reject = async () => {
    if (await run(() => g12Api.post(`/payments/${payment.id}/reject`, { reason }), "Rejected. The student was told why.")) onDone();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      {/* Header and buttons stay put; only the middle scrolls, so Approve/Reject are always on screen */}
      <DialogContent className="max-w-lg max-h-[90vh] flex flex-col">
        <DialogHeader><DialogTitle>Payment from {student(payment)}</DialogTitle></DialogHeader>
        {loading || !data ? <Loading /> : (
          <div className="space-y-3 text-sm flex-1 min-h-0 overflow-y-auto -mx-6 px-6">
            <div className="grid grid-cols-2 gap-2">
              <span className="text-muted-foreground">Student</span><span className="font-medium">{student(data)}</span>
              <span className="text-muted-foreground">Telegram</span><span>{handle(data)}</span>
              <span className="text-muted-foreground">Stream</span><span><StreamBadge stream={data.stream} /></span>
              <span className="text-muted-foreground">For</span><span><PlanBadge plan={data.plan} /></span>
              <span className="text-muted-foreground">Amount</span><span>{data.amount} {data.currency}</span>
              <span className="text-muted-foreground">Bank</span><span>{data.bank_name ?? "—"}</span>
              {data.reference && <><span className="text-muted-foreground">Reference</span><span className="font-mono">{data.reference}</span></>}
              <span className="text-muted-foreground">Sent</span><span>{when(data.created_at)}</span>
              <span className="text-muted-foreground">Status</span><span><StatusBadge value={data.status} /></span>
            </div>
            {data.receipt_url ? (
              <div>
                <button type="button" className="block w-full cursor-zoom-in" onClick={() => setZoom(true)}>
                  <img src={data.receipt_url} alt="Receipt" className="max-h-64 w-full object-contain rounded border" />
                </button>
                <div className="flex justify-between text-xs mt-1">
                  <button type="button" className="text-primary" onClick={() => setZoom(true)}>Tap to see full size</button>
                  <a href={data.receipt_url} target="_blank" rel="noreferrer" className="text-muted-foreground inline-flex items-center gap-1">
                    New tab <ExternalLink className="h-3 w-3" /></a>
                </div>
                {/* A dialog inside the review dialog: a click anywhere (empty space or the picture) closes only this one */}
                <Dialog open={zoom} onOpenChange={setZoom}>
                  <DialogContent className="max-w-[95vw] w-auto p-2 bg-transparent border-0 shadow-none cursor-zoom-out"
                    onClick={() => setZoom(false)}>
                    <DialogTitle className="sr-only">Receipt full size</DialogTitle>
                    <img src={data.receipt_url} alt="Receipt full size" className="max-h-[90vh] max-w-[90vw] object-contain rounded" />
                  </DialogContent>
                </Dialog>
              </div>
            ) : <p className="text-muted-foreground">Receipt picture is not available.</p>}
            {pending && (
              <div className="space-y-3 border-t pt-3">
                {addon ? (
                  <div className="space-y-1">
                    <Label>Add-on length</Label>
                    <p className="text-xs text-muted-foreground">
                      Lasts as long as the student's PRO. The student must still be PRO to approve this.
                    </p>
                  </div>
                ) : (
                <div className="space-y-2">
                  <Label>PRO length</Label>
                  <div className="flex gap-2">
                    <Button type="button" size="sm" variant={lifetime ? "default" : "outline"} onClick={() => setLifetime(true)}>Lifetime</Button>
                    <Button type="button" size="sm" variant={lifetime ? "outline" : "default"} onClick={() => setLifetime(false)}>Until a date</Button>
                  </div>
                  {lifetime ? <p className="text-xs text-muted-foreground">PRO never ends for this student.</p>
                    : <Input type="date" value={until} onChange={(e) => setUntil(e.target.value)} />}
                </div>
                )}
                <div className="space-y-2">
                  <Label>Reason (needed to reject; the student sees it)</Label>
                  <div className="flex flex-wrap gap-2">
                    {REJECT_REASONS.map((r) => (
                      <Button key={r} type="button" size="sm" variant={reason === r ? "default" : "outline"} onClick={() => setReason(r)}>{r}</Button>
                    ))}
                  </div>
                  <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Choose one above or type your own" />
                </div>
              </div>
            )}
            {data.rejection_reason && <p className="text-destructive">Rejected: {data.rejection_reason}</p>}
            {data.status === "cancelled" && (
              <p className="text-muted-foreground">The student cancelled this receipt to send a new one.</p>
            )}
            <div className="space-y-1 border-t pt-3">
              <Label>Payment history of this student</Label>
              {history.loading ? <Loading /> : !history.data?.length ? (
                <p className="text-xs text-muted-foreground">No recorded actions yet.</p>
              ) : (
                <ul className="rounded border divide-y text-xs max-h-48 overflow-y-auto">
                  {history.data.map((ev) => {
                    const meta = EVENT_LABELS[ev.action] ?? { label: ev.action, className: "" };
                    const byAdmin = ev.actor.startsWith("admin:");
                    return (
                      <li key={ev.id} className="px-2 py-1.5">
                        <div className="flex justify-between gap-2">
                          <span className={`font-medium ${meta.className}`}>
                            {meta.label}{ev.payment_id === payment.id ? " · this receipt" : ""}
                          </span>
                          <span className="text-muted-foreground shrink-0">{when(ev.created_at)}</span>
                        </div>
                        {(byAdmin || ev.detail) && (
                          <p className="text-muted-foreground">
                            {byAdmin ? `By ${ev.actor.slice(6)}` : ""}{byAdmin && ev.detail ? " · " : ""}{ev.detail}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}
        {pending && (
          <DialogFooter className="gap-2 border-t pt-3 shrink-0">
            <Button variant="destructive" disabled={reason.trim().length < 3} onClick={reject}><X className="h-4 w-4 mr-1" />Reject</Button>
            <Button disabled={!addon && !lifetime && !until} onClick={approve}><Check className="h-4 w-4 mr-1" />Approve</Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}

const EMPTY_BANK = { bank_name: "", account_name: "", account_number: "" };

function BankAccounts() {
  const { data, loading, reload } = useLoad(async () => (await g12Api.get<Bank[]>("/bank-accounts")).data);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(EMPTY_BANK);
  const [editing, setEditing] = useState<Bank | null>(null);
  const [removing, setRemoving] = useState<Bank | null>(null);

  const add = async () => {
    if (await run(() => g12Api.post("/bank-accounts", form), "Bank account added. Students see it on the Upgrade screen.")) {
      setForm(EMPTY_BANK);
      setAdding(false);
      reload();
    }
  };
  const save = async () => {
    if (!editing) return;
    const { bank_name, account_name, account_number, sort } = editing;
    if (await run(() => g12Api.patch(`/bank-accounts/${editing.id}`, { bank_name, account_name, account_number, sort }),
      "Bank account saved.")) {
      setEditing(null);
      reload();
    }
  };
  const toggle = async (bank: Bank) => {
    if (await run(() => g12Api.patch(`/bank-accounts/${bank.id}`, { is_active: !bank.is_active }),
      bank.is_active ? "Hidden from students." : "Shown to students.")) reload();
  };
  const remove = async () => {
    if (!removing) return;
    try {
      const { data: result } = await g12Api.delete<{ deleted: boolean }>(`/bank-accounts/${removing.id}`);
      toast.success(result.deleted ? "Bank account deleted." : "This account has payments, so it was hidden instead of deleted.");
      setRemoving(null);
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  const field = (key: keyof typeof EMPTY_BANK, label: string, placeholder: string) => (
    <div className="space-y-1"><Label>{label}</Label>
      <Input placeholder={placeholder} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></div>
  );

  return (
    <Card className="mt-6">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-base">Bank accounts shown on the Upgrade screen</CardTitle>
        <Button size="sm" onClick={() => setAdding(true)}><Plus className="h-4 w-4 mr-1" />Add bank account</Button>
      </CardHeader>
      <CardContent>
        {loading && !data ? <Loading /> : !data?.length ? <Empty text="No bank accounts yet. Students cannot pay until you add one." /> : (
          <Table>
            <TableHeader><TableRow><TableHead>Bank</TableHead><TableHead>Account name</TableHead><TableHead>Number</TableHead>
              <TableHead>Order</TableHead><TableHead>Shown</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {data.map((bank) => editing?.id === bank.id ? (
                <TableRow key={bank.id}>
                  <TableCell><Input value={editing.bank_name} onChange={(e) => setEditing({ ...editing, bank_name: e.target.value })} /></TableCell>
                  <TableCell><Input value={editing.account_name} onChange={(e) => setEditing({ ...editing, account_name: e.target.value })} /></TableCell>
                  <TableCell><Input value={editing.account_number} onChange={(e) => setEditing({ ...editing, account_number: e.target.value })} /></TableCell>
                  <TableCell><Input type="number" className="w-20" value={editing.sort} onChange={(e) => setEditing({ ...editing, sort: Number(e.target.value) })} /></TableCell>
                  <TableCell />
                  <TableCell className="space-x-2 whitespace-nowrap"><Button size="sm" onClick={save}>Save</Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button></TableCell>
                </TableRow>
              ) : (
                <TableRow key={bank.id}>
                  <TableCell className="font-medium">{bank.bank_name}</TableCell>
                  <TableCell>{bank.account_name}</TableCell>
                  <TableCell className="font-mono">{bank.account_number}</TableCell>
                  <TableCell>{bank.sort}</TableCell>
                  <TableCell><Switch checked={bank.is_active} onCheckedChange={() => toggle(bank)} /></TableCell>
                  <TableCell className="space-x-2 whitespace-nowrap">
                    <Button size="sm" variant="outline" onClick={() => setEditing(bank)}>Edit</Button>
                    <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setRemoving(bank)}>
                      <Trash2 className="h-4 w-4 mr-1" />Delete</Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Add bank account</DialogTitle>
            <DialogDescription>Students see this account on the Upgrade to PRO screen.</DialogDescription></DialogHeader>
          <div className="space-y-3">
            {field("bank_name", "Bank", "CBE")}
            {field("account_name", "Account holder name", "Full name on the account")}
            {field("account_number", "Account number", "1000…")}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAdding(false)}>Cancel</Button>
            <Button disabled={!form.bank_name || !form.account_name || !form.account_number} onClick={add}>Add account</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!removing} onOpenChange={(open) => !open && setRemoving(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Delete {removing?.bank_name} account?</DialogTitle>
            <DialogDescription>
              {removing?.account_name} · {removing?.account_number}. Students will no longer see it.
              If payments already used this account, it is hidden instead of deleted.
            </DialogDescription></DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoving(null)}>Cancel</Button>
            <Button variant="destructive" onClick={remove}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

export default function G12PaymentsPage() {
  const [status, setStatus] = useState("pending");
  const [open, setOpen] = useState<Payment | null>(null);
  const { data, loading, reload } = useLoad(async () =>
    (await g12Api.get<{ items: Payment[] }>("/payments", { params: { status, limit: 100 } })).data.items, [status]);

  return (
    <>
      <PageHeader title="Payments" description="Check receipts, approve PRO and the 🔁 Most Repeated add-on, and manage the bank accounts students pay to." />
      <Tabs value={status} onValueChange={setStatus}>
        <TabsList><TabsTrigger value="pending">Pending</TabsTrigger><TabsTrigger value="approved">Approved</TabsTrigger>
          <TabsTrigger value="rejected">Rejected</TabsTrigger><TabsTrigger value="cancelled">Cancelled</TabsTrigger></TabsList>
      </Tabs>
      <Card className="mt-4">
        <CardContent className="p-0">
          {loading ? <Loading /> : !data?.length ? <Empty text={`No ${status} payments.`} /> : (
            <Table>
              <TableHeader><TableRow><TableHead>Student</TableHead><TableHead>Stream</TableHead><TableHead>For</TableHead><TableHead>Amount</TableHead>
                <TableHead>Bank</TableHead><TableHead>Sent</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {data.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>
                      <p className="font-medium">{student(p)}</p><p className="text-xs text-muted-foreground">{handle(p)}</p>
                      {!!p.blocked_attempts && p.status === "pending" && (
                        <p className="text-xs font-medium text-amber-600">Tried to send again {p.blocked_attempts}×: waiting for review</p>
                      )}
                    </TableCell>
                    <TableCell><StreamBadge stream={p.stream} /></TableCell>
                    <TableCell><PlanBadge plan={p.plan} /></TableCell>
                    <TableCell>{p.amount} {p.currency}</TableCell>
                    <TableCell>{p.bank_name ?? "—"}</TableCell>
                    <TableCell>{when(p.created_at)}</TableCell>
                    <TableCell><StatusBadge value={p.status} /></TableCell>
                    <TableCell><Button size="sm" variant="outline" onClick={() => setOpen(p)}>{p.status === "pending" ? "Review" : "View"}</Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      <BankAccounts />
      {open && <ReviewDialog payment={open} onClose={() => setOpen(null)} onDone={() => { setOpen(null); reload(); }} />}
    </>
  );
}
