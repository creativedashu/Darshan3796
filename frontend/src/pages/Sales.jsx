import { useEffect, useMemo, useState } from "react";
import api, { API, formatApiError } from "../lib/api";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "../components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "../components/ui/alert-dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "../components/ui/select";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "../components/ui/dropdown-menu";
import { Plus, Search, Pencil, Trash2, MoreHorizontal, X, Receipt, Filter, Download } from "lucide-react";
import { toast } from "sonner";

const PRODUCTS = [
  "Biotin 3-in-1 Gummies",
  "Melatonin Ashwagandha Gummies",
  "Kids Multivitamin Gummies",
  "Magnesium Glycinate Tablets",
  "Glow + Sleep Combo",
  "Biotin Beauty Duo",
  "Family Wellness Combo",
];

const PAYMENT_STATUSES = ["Paid", "Pending", "Partial"];
const EMPTY_LINE = { name: "", rate: "", qty: "", gst: 18, discount: 0 };
const EMPTY_SALE = {
  party_id: "", sale_date: new Date().toISOString().slice(0, 10), due_date: "",
  line_items: [{ ...EMPTY_LINE }],
  payment_status: "Pending", payment_received: "", notes: "",
};

function inr(n) {
  if (n == null || isNaN(n)) return "₹ 0";
  return "₹ " + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

function SaleDialog({ open, onOpenChange, initial, parties, onSaved }) {
  const [form, setForm] = useState(EMPTY_SALE);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      if (initial) {
        const lines = Array.isArray(initial.line_items) && initial.line_items.length > 0
          ? initial.line_items.map((l) => ({
              name: l.name || "", rate: l.rate ?? "", qty: l.qty ?? "", gst: l.gst ?? 18, discount: l.discount ?? 0,
            }))
          : [{ ...EMPTY_LINE }];
        setForm({
          ...EMPTY_SALE, ...initial, line_items: lines,
          payment_received: initial.payment_received ?? "",
          sale_date: initial.sale_date || EMPTY_SALE.sale_date,
        });
      } else {
        setForm({ ...EMPTY_SALE, line_items: [{ ...EMPTY_LINE }] });
      }
    }
  }, [open, initial]);

  const updLine = (idx, key, value) => {
    const lines = form.line_items.map((l, i) => (i === idx ? { ...l, [key]: value } : l));
    setForm({ ...form, line_items: lines });
  };
  const addLine = () => setForm({ ...form, line_items: [...form.line_items, { ...EMPTY_LINE }] });
  const removeLine = (idx) => {
    const lines = form.line_items.filter((_, i) => i !== idx);
    setForm({ ...form, line_items: lines.length ? lines : [{ ...EMPTY_LINE }] });
  };

  const lineAmt = (l) => {
    const sub = Number(l.rate || 0) * Number(l.qty || 0);
    const disc = sub * Number(l.discount || 0) / 100;
    const taxable = sub - disc;
    return taxable + taxable * Number(l.gst || 0) / 100;
  };
  const grand = form.line_items.reduce((s, l) => s + lineAmt(l), 0);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.party_id) { toast.error("Select a party"); return; }
    setSubmitting(true);
    try {
      const cleanLines = form.line_items
        .filter((l) => (l.name && l.name.trim()) || Number(l.rate) > 0 || Number(l.qty) > 0)
        .map((l) => ({
          name: l.name || "",
          rate: l.rate === "" ? 0 : Number(l.rate),
          qty: l.qty === "" ? 0 : Number(l.qty),
          gst: l.gst === "" ? 0 : Number(l.gst),
          discount: l.discount === "" ? 0 : Number(l.discount),
        }));
      const payload = {
        party_id: form.party_id,
        sale_date: form.sale_date,
        due_date: form.due_date,
        line_items: cleanLines,
        payment_status: form.payment_status,
        payment_received: form.payment_received === "" ? 0 : Number(form.payment_received),
        notes: form.notes,
      };
      if (initial?.id) {
        await api.patch(`/sales/${initial.id}`, payload);
        toast.success("Invoice updated");
      } else {
        await api.post(`/sales`, payload);
        toast.success("Invoice created");
      }
      onSaved();
      onOpenChange(false);
    } catch (err) {
      toast.error(formatApiError(err.response?.data?.detail) || "Save failed");
    } finally { setSubmitting(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto bg-vb-bg border-vb-border" data-testid="sale-dialog">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl text-vb-text">
            {initial?.id ? `Edit invoice ${initial.invoice_no || ""}` : "Create sales invoice"}
          </DialogTitle>
          <DialogDescription className="font-body text-vb-text-muted">
            Pick a party, add line items, and the totals + invoice number generate automatically.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-6 mt-2">
          <div className="grid md:grid-cols-3 gap-4">
            <div className="md:col-span-1">
              <Label className="font-body text-xs">Party *</Label>
              <Select value={form.party_id} onValueChange={(v) => setForm({ ...form, party_id: v })}>
                <SelectTrigger data-testid="sale-party" className="mt-1 bg-white border-vb-border h-11"><SelectValue placeholder="Select party" /></SelectTrigger>
                <SelectContent>
                  {parties.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}{p.city ? ` · ${p.city}` : ""}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div><Label className="font-body text-xs">Sale date</Label>
              <Input data-testid="sale-date" type="date" value={form.sale_date} onChange={(e) => setForm({ ...form, sale_date: e.target.value })} className="mt-1 bg-white border-vb-border" /></div>
            <div><Label className="font-body text-xs">Due date</Label>
              <Input data-testid="sale-due-date" type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} className="mt-1 bg-white border-vb-border" /></div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="text-xs uppercase tracking-[0.2em] text-vb-primary font-body">Line items</div>
              <Button type="button" onClick={addLine} variant="ghost" data-testid="add-line" className="h-8 text-xs text-vb-primary hover:bg-vb-primary/10">
                <Plus className="w-3.5 h-3.5 mr-1" /> Add item
              </Button>
            </div>
            <div className="bg-white border border-vb-border rounded-xl divide-y divide-vb-border/60">
              <div className="hidden md:grid grid-cols-12 gap-2 px-4 py-2 text-[10px] uppercase tracking-[0.18em] text-vb-text-muted font-body">
                <div className="col-span-3">Item</div>
                <div className="col-span-2">Rate</div>
                <div className="col-span-1">Qty</div>
                <div className="col-span-2">Disc %</div>
                <div className="col-span-2">GST %</div>
                <div className="col-span-2 text-right">Amount</div>
              </div>
              {form.line_items.map((line, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 px-4 py-3 items-center" data-testid={`sale-line-${idx}`}>
                  <div className="col-span-12 md:col-span-3">
                    <Select value={line.name || ""} onValueChange={(v) => updLine(idx, "name", v)}>
                      <SelectTrigger data-testid={`sale-line-name-${idx}`} className="h-10 bg-white border-vb-border"><SelectValue placeholder="Select item" /></SelectTrigger>
                      <SelectContent>{PRODUCTS.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="col-span-4 md:col-span-2">
                    <Input data-testid={`sale-line-rate-${idx}`} type="number" min="0" step="0.01" placeholder="Rate" value={line.rate} onChange={(e) => updLine(idx, "rate", e.target.value)} className="h-10 bg-white border-vb-border" />
                  </div>
                  <div className="col-span-2 md:col-span-1">
                    <Input data-testid={`sale-line-qty-${idx}`} type="number" min="0" placeholder="Qty" value={line.qty} onChange={(e) => updLine(idx, "qty", e.target.value)} className="h-10 bg-white border-vb-border" />
                  </div>
                  <div className="col-span-3 md:col-span-2">
                    <Input data-testid={`sale-line-disc-${idx}`} type="number" min="0" max="100" step="0.01" placeholder="Disc" value={line.discount} onChange={(e) => updLine(idx, "discount", e.target.value)} className="h-10 bg-white border-vb-border" />
                  </div>
                  <div className="col-span-3 md:col-span-2">
                    <Input data-testid={`sale-line-gst-${idx}`} type="number" min="0" max="100" step="0.01" placeholder="GST" value={line.gst} onChange={(e) => updLine(idx, "gst", e.target.value)} className="h-10 bg-white border-vb-border" />
                  </div>
                  <div className="col-span-12 md:col-span-2 flex items-center justify-end gap-2">
                    <span className="font-display text-sm text-vb-text tabular-nums" data-testid={`sale-line-amt-${idx}`}>{inr(lineAmt(line))}</span>
                    {form.line_items.length > 1 && (
                      <Button type="button" variant="ghost" size="icon" onClick={() => removeLine(idx)} className="h-7 w-7 text-vb-text-muted hover:text-vb-destructive">
                        <X className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
              <div className="flex items-center justify-end px-4 py-3 bg-vb-surface/40">
                <div className="text-xs uppercase tracking-[0.2em] text-vb-text-muted font-body">
                  Grand Total: <span className="text-vb-primary font-display text-lg ml-2 tabular-nums" data-testid="sale-grand-total">{inr(grand)}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="grid md:grid-cols-3 gap-4">
            <div>
              <Label className="font-body text-xs">Payment status</Label>
              <Select value={form.payment_status} onValueChange={(v) => setForm({ ...form, payment_status: v })}>
                <SelectTrigger data-testid="sale-payment-status" className="mt-1 bg-white border-vb-border"><SelectValue /></SelectTrigger>
                <SelectContent>{PAYMENT_STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label className="font-body text-xs">Payment received (₹)</Label>
              <Input data-testid="sale-payment-received" type="number" min="0" step="0.01" value={form.payment_received} onChange={(e) => setForm({ ...form, payment_received: e.target.value })} className="mt-1 bg-white border-vb-border" /></div>
            <div className="md:col-span-1"><Label className="font-body text-xs">Notes</Label>
              <Input data-testid="sale-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="mt-1 bg-white border-vb-border" placeholder="Optional remark" /></div>
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="rounded-xl border-vb-border bg-white">Cancel</Button>
            <Button type="submit" disabled={submitting} data-testid="sale-save-button" className="bg-vb-primary hover:bg-vb-primary-hover text-white rounded-xl">
              {submitting ? "Saving…" : initial?.id ? "Update invoice" : "Create invoice"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Sales() {
  const [sales, setSales] = useState([]);
  const [parties, setParties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const params = {};
      if (search) params.search = search;
      if (paymentFilter) params.payment_status = paymentFilter;
      const [{ data: s }, { data: p }] = await Promise.all([
        api.get("/sales", { params }),
        api.get("/parties"),
      ]);
      setSales(s);
      setParties(p);
    } catch { toast.error("Failed to load sales"); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [search, paymentFilter]);

  const onDelete = async () => {
    if (!confirmDelete) return;
    try {
      await api.delete(`/sales/${confirmDelete.id}`);
      toast.success("Invoice deleted");
      setConfirmDelete(null);
      load();
    } catch { toast.error("Delete failed"); }
  };

  const downloadInvoice = async (saleId, invoiceNo) => {
    try {
      const token = localStorage.getItem("vb_token");
      const res = await fetch(`${API}/sales/${saleId}/invoice`, {
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Invoice failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${invoiceNo || "invoice"}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Invoice downloaded");
    } catch { toast.error("Could not generate invoice"); }
  };

  const totals = useMemo(() => {
    const t = sales.reduce((acc, s) => {
      acc.grand += Number(s.grand_total || 0);
      acc.received += Number(s.payment_received || 0);
      return acc;
    }, { grand: 0, received: 0 });
    t.outstanding = Math.max(0, t.grand - t.received);
    return t;
  }, [sales]);

  return (
    <div data-testid="sales-page">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <span className="text-xs uppercase tracking-[0.2em] text-vb-primary font-body">Transactions</span>
          <h1 className="font-display text-3xl sm:text-4xl text-vb-text mt-1">Sales invoices</h1>
          <p className="text-sm text-vb-text-muted font-body mt-1">Create GST-compliant invoices for any party in seconds.</p>
        </div>
        <Button onClick={() => { setEditing(null); setDialogOpen(true); }} data-testid="new-sale-button" disabled={parties.length === 0} className="bg-vb-primary hover:bg-vb-primary-hover text-white rounded-full h-11 px-5 font-body">
          <Plus className="w-4 h-4 mr-2" strokeWidth={1.8} /> New invoice
        </Button>
      </div>

      {parties.length === 0 && (
        <div className="bg-vb-accent/30 border border-vb-accent rounded-2xl p-4 mb-4 text-sm font-body text-vb-text">
          You need at least one party before creating an invoice. Go to the <b>Parties</b> tab and create one.
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="bg-white border border-vb-border rounded-2xl p-5">
          <div className="text-xs uppercase tracking-[0.2em] text-vb-text-muted font-body">Invoiced</div>
          <div className="font-display text-2xl text-vb-text mt-1" data-testid="sales-invoiced">{inr(totals.grand)}</div>
        </div>
        <div className="bg-white border border-vb-border rounded-2xl p-5">
          <div className="text-xs uppercase tracking-[0.2em] text-vb-text-muted font-body">Received</div>
          <div className="font-display text-2xl text-[color:var(--vb-success)] mt-1" data-testid="sales-received">{inr(totals.received)}</div>
        </div>
        <div className="bg-white border border-vb-border rounded-2xl p-5">
          <div className="text-xs uppercase tracking-[0.2em] text-vb-text-muted font-body">Outstanding</div>
          <div className="font-display text-2xl text-vb-destructive mt-1" data-testid="sales-outstanding">{inr(totals.outstanding)}</div>
        </div>
      </div>

      <div className="bg-white border border-vb-border rounded-2xl p-4 flex flex-wrap items-center gap-3 mb-4">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-vb-text-muted" />
          <Input data-testid="sale-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search invoice no, party…" className="pl-10 h-11 bg-white border-vb-border" />
        </div>
        <div className="min-w-[160px]">
          <Select value={paymentFilter || "__all__"} onValueChange={(v) => setPaymentFilter(v === "__all__" ? "" : v)}>
            <SelectTrigger data-testid="sale-payment-filter" className="h-11 bg-white border-vb-border"><SelectValue placeholder="All payments" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">All payments</SelectItem>
              {PAYMENT_STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {(search || paymentFilter) && (
          <Button variant="ghost" onClick={() => { setSearch(""); setPaymentFilter(""); }} className="h-11 text-vb-text-muted">
            <X className="w-4 h-4 mr-1" /> Clear
          </Button>
        )}
      </div>

      <div className="bg-white border border-vb-border rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm font-body" data-testid="sales-table">
            <thead className="bg-vb-surface/60">
              <tr className="text-left text-xs uppercase tracking-[0.18em] text-vb-text-muted">
                <th className="px-6 py-4">Invoice</th>
                <th className="px-4 py-4">Party</th>
                <th className="px-4 py-4">Items</th>
                <th className="px-4 py-4">Total</th>
                <th className="px-4 py-4">Payment</th>
                <th className="px-4 py-4">Date</th>
                <th className="px-4 py-4 text-right pr-6">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="px-6 py-12 text-center text-vb-text-muted">Loading…</td></tr>
              ) : sales.length === 0 ? (
                <tr><td colSpan={7} className="px-6 py-16 text-center">
                  <Receipt className="w-6 h-6 text-vb-text-muted mx-auto mb-3" />
                  <div className="font-display text-lg text-vb-text">No invoices yet</div>
                  <p className="text-sm text-vb-text-muted mt-1">Click "New invoice" to create your first sales invoice.</p>
                </td></tr>
              ) : sales.map((s, idx) => (
                <tr key={s.id} data-testid={`sale-row-${idx}`} className={`border-t border-vb-border/60 ${idx % 2 ? "bg-vb-surface/30" : ""}`}>
                  <td className="px-6 py-4">
                    <div className="font-display text-base text-vb-text">{s.invoice_no}</div>
                    <div className="text-xs text-vb-text-muted">{s.notes || "—"}</div>
                  </td>
                  <td className="px-4 py-4">
                    <div className="text-vb-text">{s.party_name}</div>
                    <div className="text-xs text-vb-text-muted">{s.party_mobile || "—"}</div>
                  </td>
                  <td className="px-4 py-4 text-vb-text-muted">{(s.line_items || []).length} items</td>
                  <td className="px-4 py-4">
                    <div className="font-display text-base text-vb-text">{inr(s.grand_total)}</div>
                    <div className="text-xs text-vb-text-muted">incl. GST {inr(s.tax_total)}</div>
                  </td>
                  <td className="px-4 py-4">
                    <span className={`text-[10px] uppercase tracking-[0.18em] px-2 py-1 rounded-full border ${s.payment_status === "Paid" ? "bg-[color:var(--vb-success)]/15 text-[color:var(--vb-success)] border-[color:var(--vb-success)]/30" : s.payment_status === "Pending" ? "bg-vb-destructive/10 text-vb-destructive border-vb-destructive/30" : "bg-vb-accent/30 text-vb-secondary border-vb-secondary/30"}`}>{s.payment_status}</span>
                    {s.payment_received > 0 && <div className="text-xs text-vb-text-muted mt-1">{inr(s.payment_received)} recvd</div>}
                  </td>
                  <td className="px-4 py-4 text-xs text-vb-text-muted">
                    {s.sale_date || (s.created_at ? new Date(s.created_at).toLocaleDateString() : "—")}
                  </td>
                  <td className="px-4 py-4 text-right pr-6">
                    <div className="flex items-center justify-end gap-1">
                      <Button variant="ghost" size="icon" onClick={() => downloadInvoice(s.id, s.invoice_no)} data-testid={`sale-invoice-${idx}`} className="h-8 w-8 text-vb-primary hover:bg-vb-primary/10" title="Download invoice">
                        <Download className="w-4 h-4" />
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" data-testid={`sale-actions-${idx}`} className="h-8 w-8">
                            <MoreHorizontal className="w-4 h-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="bg-white border-vb-border">
                          <DropdownMenuItem onClick={() => { setEditing(s); setDialogOpen(true); }} data-testid={`edit-sale-${idx}`}>
                            <Pencil className="w-4 h-4 mr-2" /> Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setConfirmDelete(s)} data-testid={`delete-sale-${idx}`} className="text-vb-destructive">
                            <Trash2 className="w-4 h-4 mr-2" /> Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <SaleDialog open={dialogOpen} onOpenChange={setDialogOpen} initial={editing} parties={parties} onSaved={load} />

      <AlertDialog open={!!confirmDelete} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent className="bg-vb-bg border-vb-border" data-testid="sale-delete-confirm">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Delete invoice {confirmDelete?.invoice_no}?</AlertDialogTitle>
            <AlertDialogDescription className="font-body">This action cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={onDelete} className="bg-vb-destructive hover:opacity-90 rounded-xl text-white">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
