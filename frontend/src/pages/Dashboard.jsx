import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import api, { API, formatApiError } from "../lib/api";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";
import { Checkbox } from "../components/ui/checkbox";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription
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
import { Badge } from "../components/ui/badge";
import {
  LogOut, Plus, Search, Download, MapPin, Users, Activity, IndianRupee,
  Pencil, Trash2, MoreHorizontal, Filter, X, Store, AlertCircle, FileSpreadsheet, FileText,
  Wallet, Receipt
} from "lucide-react";
import { toast } from "sonner";
import Parties from "./Parties";
import Sales from "./Sales";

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

const EMPTY_LINE = { name: "", rate: "", qty: "", gst: 18 };

const EMPTY_OUTLET = {
  medical_name: "", owner_name: "", phone: "", city: "", address: "", gst_number: "",
  product_lines: [{ ...EMPTY_LINE }],
  payment_status: "Pending", payment_received: "",
  visit_date: new Date().toISOString().slice(0, 10), follow_up_date: "",
  feedback: "", notes: "",
};

function inr(n) {
  if (n == null || isNaN(n)) return "₹ 0";
  return "₹ " + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

function StatCard({ label, value, icon: Icon, accent }) {
  return (
    <div className="bg-white border border-vb-border rounded-2xl p-6" data-testid={`stat-${label.toLowerCase().replace(/\s+/g, "-")}`}>
      <div className="flex items-start justify-between">
        <div>
          <div className="text-xs uppercase tracking-[0.2em] text-vb-text-muted font-body">{label}</div>
          <div className="font-display text-3xl text-vb-text mt-2 tabular-nums">{value}</div>
        </div>
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${accent}`}>
          <Icon className="w-5 h-5" strokeWidth={1.6} />
        </div>
      </div>
    </div>
  );
}

function PaymentBadge({ status }) {
  const map = {
    Paid: "bg-vb-success/15 text-[color:var(--vb-success)] border-vb-success/30",
    Pending: "bg-vb-destructive/10 text-vb-destructive border-vb-destructive/30",
    Partial: "bg-vb-accent/30 text-vb-secondary border-vb-secondary/30",
  };
  return <span className={`text-[10px] uppercase tracking-[0.18em] font-body px-2 py-1 rounded-full border ${map[status] || ""}`}>{status || "—"}</span>;
}

function OutletDialog({ open, onOpenChange, initial, onSaved }) {
  const [form, setForm] = useState(EMPTY_OUTLET);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      if (initial) {
        const lines = Array.isArray(initial.product_lines) && initial.product_lines.length > 0
          ? initial.product_lines.map((l) => ({
              name: l.name || "", rate: l.rate ?? "", qty: l.qty ?? "", gst: l.gst ?? 18,
            }))
          : [{ ...EMPTY_LINE }];
        setForm({
          ...EMPTY_OUTLET, ...initial,
          product_lines: lines,
          payment_received: initial.payment_received ?? "",
          visit_date: initial.visit_date || EMPTY_OUTLET.visit_date,
        });
      } else {
        setForm({ ...EMPTY_OUTLET, product_lines: [{ ...EMPTY_LINE }] });
      }
    }
  }, [open, initial]);

  const upd = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const updLine = (idx, key, value) => {
    const lines = form.product_lines.map((l, i) => (i === idx ? { ...l, [key]: value } : l));
    setForm({ ...form, product_lines: lines });
  };
  const addLine = () => setForm({ ...form, product_lines: [...form.product_lines, { ...EMPTY_LINE }] });
  const removeLine = (idx) => {
    const lines = form.product_lines.filter((_, i) => i !== idx);
    setForm({ ...form, product_lines: lines.length ? lines : [{ ...EMPTY_LINE }] });
  };

  const lineTotal = (l) => {
    const rate = Number(l.rate || 0);
    const qty = Number(l.qty || 0);
    const gst = Number(l.gst || 0);
    return rate * qty * (1 + gst / 100);
  };
  const grandTotal = form.product_lines.reduce((s, l) => s + lineTotal(l), 0);
  const totalQty = form.product_lines.reduce((s, l) => s + Number(l.qty || 0), 0);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.medical_name.trim() || !form.city.trim()) {
      toast.error("Medical name and City are required");
      return;
    }
    setSubmitting(true);
    try {
      const cleanLines = form.product_lines
        .filter((l) => (l.name && l.name.trim()) || Number(l.rate) > 0 || Number(l.qty) > 0)
        .map((l) => ({
          name: l.name || "",
          rate: l.rate === "" ? 0 : Number(l.rate),
          qty: l.qty === "" ? 0 : Number(l.qty),
          gst: l.gst === "" ? 0 : Number(l.gst),
        }));
      const payload = {
        ...form,
        product_lines: cleanLines,
        payment_received: form.payment_received === "" ? 0 : Number(form.payment_received),
      };
      delete payload.order_value; // server computes
      if (initial?.id) {
        await api.patch(`/outlets/${initial.id}`, payload);
        toast.success("Outlet record updated");
      } else {
        await api.post(`/outlets`, payload);
        toast.success("Outlet record added");
      }
      onSaved();
      onOpenChange(false);
    } catch (err) {
      toast.error(formatApiError(err.response?.data?.detail) || "Save failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto bg-vb-bg border-vb-border" data-testid="outlet-dialog">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl text-vb-text">
            {initial?.id ? "Edit medical store visit" : "New medical store visit"}
          </DialogTitle>
          <DialogDescription className="font-body text-vb-text-muted">
            Capture the chemist details, products supplied, and payment status.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-6 mt-2">
          <div>
            <div className="text-xs uppercase tracking-[0.2em] text-vb-primary font-body mb-3">Outlet</div>
            <div className="grid md:grid-cols-2 gap-4">
              <div><Label className="font-body text-xs">Medical / Pharmacy name *</Label>
                <Input data-testid="outlet-name" value={form.medical_name} onChange={upd("medical_name")} className="mt-1 bg-white border-vb-border" required /></div>
              <div><Label className="font-body text-xs">Owner / Contact</Label>
                <Input data-testid="outlet-owner" value={form.owner_name} onChange={upd("owner_name")} className="mt-1 bg-white border-vb-border" /></div>
              <div><Label className="font-body text-xs">Phone</Label>
                <Input data-testid="outlet-phone" value={form.phone} onChange={upd("phone")} className="mt-1 bg-white border-vb-border" /></div>
              <div><Label className="font-body text-xs">GST number</Label>
                <Input data-testid="outlet-gst" value={form.gst_number} onChange={upd("gst_number")} className="mt-1 bg-white border-vb-border" /></div>
              <div><Label className="font-body text-xs">City *</Label>
                <Input data-testid="outlet-city" value={form.city} onChange={upd("city")} className="mt-1 bg-white border-vb-border" required /></div>
              <div><Label className="font-body text-xs">Address</Label>
                <Input data-testid="outlet-address" value={form.address} onChange={upd("address")} className="mt-1 bg-white border-vb-border" /></div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="text-xs uppercase tracking-[0.2em] text-vb-primary font-body">Products supplied</div>
              <Button type="button" onClick={addLine} variant="ghost" data-testid="add-product-line" className="h-8 text-xs text-vb-primary hover:bg-vb-primary/10 font-body">
                <Plus className="w-3.5 h-3.5 mr-1" /> Add product
              </Button>
            </div>
            <div className="bg-white border border-vb-border rounded-xl divide-y divide-vb-border/60">
              <div className="hidden md:grid grid-cols-12 gap-3 px-4 py-2 text-[10px] uppercase tracking-[0.18em] text-vb-text-muted font-body">
                <div className="col-span-4">Product</div>
                <div className="col-span-2">Rate (₹)</div>
                <div className="col-span-2">Qty</div>
                <div className="col-span-2">GST %</div>
                <div className="col-span-2 text-right">Total</div>
              </div>
              {form.product_lines.map((line, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-3 px-4 py-3 items-center" data-testid={`product-line-${idx}`}>
                  <div className="col-span-12 md:col-span-4">
                    <Select value={line.name || ""} onValueChange={(v) => updLine(idx, "name", v)}>
                      <SelectTrigger data-testid={`line-name-${idx}`} className="h-10 bg-white border-vb-border"><SelectValue placeholder="Select product" /></SelectTrigger>
                      <SelectContent>
                        {PRODUCTS.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="col-span-4 md:col-span-2">
                    <Input data-testid={`line-rate-${idx}`} type="number" min="0" step="0.01" placeholder="Rate" value={line.rate} onChange={(e) => updLine(idx, "rate", e.target.value)} className="h-10 bg-white border-vb-border" />
                  </div>
                  <div className="col-span-4 md:col-span-2">
                    <Input data-testid={`line-qty-${idx}`} type="number" min="0" placeholder="Qty" value={line.qty} onChange={(e) => updLine(idx, "qty", e.target.value)} className="h-10 bg-white border-vb-border" />
                  </div>
                  <div className="col-span-4 md:col-span-2">
                    <Input data-testid={`line-gst-${idx}`} type="number" min="0" max="100" step="0.01" placeholder="GST %" value={line.gst} onChange={(e) => updLine(idx, "gst", e.target.value)} className="h-10 bg-white border-vb-border" />
                  </div>
                  <div className="col-span-12 md:col-span-2 flex items-center justify-end gap-2">
                    <span className="font-display text-sm text-vb-text tabular-nums" data-testid={`line-total-${idx}`}>{inr(lineTotal(line))}</span>
                    {form.product_lines.length > 1 && (
                      <Button type="button" variant="ghost" size="icon" onClick={() => removeLine(idx)} data-testid={`remove-line-${idx}`} className="h-7 w-7 text-vb-text-muted hover:text-vb-destructive">
                        <X className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
              <div className="flex items-center justify-between px-4 py-3 bg-vb-surface/40">
                <div className="text-xs uppercase tracking-[0.2em] text-vb-text-muted font-body">
                  Total qty: <span className="text-vb-text font-display tabular-nums" data-testid="total-qty">{totalQty}</span>
                </div>
                <div className="text-xs uppercase tracking-[0.2em] text-vb-text-muted font-body">
                  Order total: <span className="text-vb-primary font-display text-base ml-1 tabular-nums" data-testid="grand-total">{inr(grandTotal)}</span>
                </div>
              </div>
            </div>
          </div>

          <div>
            <div className="text-xs uppercase tracking-[0.2em] text-vb-primary font-body mb-3">Payment & visit</div>
            <div className="grid md:grid-cols-3 gap-4">
              <div>
                <Label className="font-body text-xs">Payment status</Label>
                <Select value={form.payment_status} onValueChange={(v) => setForm({ ...form, payment_status: v })}>
                  <SelectTrigger data-testid="outlet-payment-status" className="mt-1 bg-white border-vb-border"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {PAYMENT_STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div><Label className="font-body text-xs">Payment received (₹)</Label>
                <Input data-testid="outlet-payment-received" type="number" min="0" step="0.01" value={form.payment_received} onChange={upd("payment_received")} className="mt-1 bg-white border-vb-border" /></div>
              <div><Label className="font-body text-xs">Visit date</Label>
                <Input data-testid="outlet-visit-date" type="date" value={form.visit_date} onChange={upd("visit_date")} className="mt-1 bg-white border-vb-border" /></div>
              <div><Label className="font-body text-xs">Follow-up date</Label>
                <Input data-testid="outlet-followup-date" type="date" value={form.follow_up_date} onChange={upd("follow_up_date")} className="mt-1 bg-white border-vb-border" /></div>
            </div>
          </div>

          <div>
            <div className="text-xs uppercase tracking-[0.2em] text-vb-primary font-body mb-3">Notes</div>
            <div className="grid gap-3">
              <div><Label className="font-body text-xs">Feedback from chemist</Label>
                <Textarea data-testid="outlet-feedback" value={form.feedback} onChange={upd("feedback")} rows={2} className="mt-1 bg-white border-vb-border" /></div>
              <div><Label className="font-body text-xs">Internal notes</Label>
                <Textarea data-testid="outlet-notes" value={form.notes} onChange={upd("notes")} rows={3} className="mt-1 bg-white border-vb-border" /></div>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} data-testid="outlet-cancel-button" className="rounded-xl border-vb-border bg-white">Cancel</Button>
            <Button type="submit" disabled={submitting} data-testid="outlet-save-button" className="bg-vb-primary hover:bg-vb-primary-hover text-white rounded-xl">
              {submitting ? "Saving…" : initial?.id ? "Update record" : "Save record"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Dashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [outlets, setOutlets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [salesmanFilter, setSalesmanFilter] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [salesmen, setSalesmen] = useState([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [activeTab, setActiveTab] = useState("visits");

  const isAdmin = user?.role === "admin";

  const loadAll = async () => {
    setLoading(true);
    try {
      const params = {};
      if (search) params.search = search;
      if (cityFilter) params.city = cityFilter;
      if (paymentFilter) params.payment_status = paymentFilter;
      if (isAdmin && salesmanFilter) params.salesman_id = salesmanFilter;

      const [{ data: rows }, { data: st }] = await Promise.all([
        api.get("/outlets", { params }),
        api.get("/stats"),
      ]);
      setOutlets(rows);
      setStats(st);

      if (isAdmin && salesmen.length === 0) {
        const { data: us } = await api.get("/users");
        setSalesmen(us.filter((u) => u.role === "salesman"));
      }
    } catch (err) {
      toast.error("Failed to load data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadAll(); /* eslint-disable-next-line */ }, [search, cityFilter, salesmanFilter, paymentFilter]);

  const onLogout = async () => { await logout(); navigate("/"); };

  const onDelete = async () => {
    if (!confirmDelete) return;
    try {
      await api.delete(`/outlets/${confirmDelete.id}`);
      toast.success("Record deleted");
      setConfirmDelete(null);
      loadAll();
    } catch (err) {
      toast.error("Delete failed");
    }
  };

  const exportFile = async (format) => {
    try {
      const token = localStorage.getItem("vb_token");
      const res = await fetch(`${API}/outlets/export/${format}`, {
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `vitabitz-outlets.${format === "excel" ? "xlsx" : format}`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${format.toUpperCase()}`);
    } catch (err) {
      toast.error("Export failed");
    }
  };

  const downloadInvoice = async (outletId) => {
    try {
      const token = localStorage.getItem("vb_token");
      const res = await fetch(`${API}/outlets/${outletId}/invoice`, {
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Invoice failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Vitabitz-Invoice.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Invoice downloaded");
    } catch (err) {
      toast.error("Could not generate invoice");
    }
  };

  const cityOptions = useMemo(() => {
    const all = new Set(outlets.map((p) => p.city).filter(Boolean));
    return Array.from(all).sort();
  }, [outlets]);

  return (
    <div className="min-h-screen bg-vb-bg" data-testid="dashboard-page">
      <header className="sticky top-0 z-20 backdrop-blur-xl bg-[#F9F8F3]/80 border-b border-vb-border/60">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2" data-testid="dashboard-brand">
            <span className="w-8 h-8 rounded-full bg-vb-primary flex items-center justify-center text-vb-bg font-display font-bold leading-none">V</span>
            <span className="font-display text-xl text-vb-text">Vitabitz</span>
            <span className="hidden md:inline text-xs uppercase tracking-[0.2em] text-vb-text-muted ml-1 font-body">Sales CRM</span>
          </Link>
          <div className="flex items-center gap-4">
            <div className="hidden sm:flex flex-col items-end">
              <span className="font-display text-sm text-vb-text" data-testid="user-name">{user?.name}</span>
              <span className="text-[10px] uppercase tracking-[0.2em] text-vb-text-muted font-body">{user?.role}</span>
            </div>
            <Button variant="outline" onClick={onLogout} data-testid="logout-button" className="rounded-full border-vb-border bg-white h-9 px-4 font-body text-sm">
              <LogOut className="w-4 h-4 mr-2" strokeWidth={1.6} /> Logout
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-10">
        <div className="flex items-center gap-1 mb-8 border-b border-vb-border">
          {[
            { k: "visits", label: "Field Visits" },
            { k: "parties", label: "Parties" },
            { k: "sales", label: "Sales / Invoices" },
          ].map((t) => (
            <button
              key={t.k}
              onClick={() => setActiveTab(t.k)}
              data-testid={`tab-${t.k}`}
              className={`px-5 py-3 text-sm font-body relative transition ${
                activeTab === t.k
                  ? "text-vb-primary"
                  : "text-vb-text-muted hover:text-vb-text"
              }`}
            >
              {t.label}
              {activeTab === t.k && (
                <span className="absolute -bottom-px left-0 right-0 h-0.5 bg-vb-primary" />
              )}
            </button>
          ))}
        </div>

        {activeTab === "parties" && <Parties />}
        {activeTab === "sales" && <Sales />}
        {activeTab === "visits" && (<>
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <span className="text-xs uppercase tracking-[0.2em] text-vb-primary font-body">{isAdmin ? "Administrator" : "Salesman"}</span>
            <h1 className="font-display text-3xl sm:text-4xl text-vb-text mt-1">
              {isAdmin ? "All field visits" : "Your visits"}
            </h1>
            <p className="text-sm text-vb-text-muted font-body mt-1">
              {isAdmin ? "Every medical store visit, across cities and salesmen." : "Medical stores you've supplied to."}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" data-testid="export-menu-button" className="rounded-full border-vb-border bg-white h-11 px-5 font-body">
                  <Download className="w-4 h-4 mr-2" strokeWidth={1.6} /> Export
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="bg-white border-vb-border w-44">
                <DropdownMenuItem onClick={() => exportFile("excel")} data-testid="export-excel">
                  <FileSpreadsheet className="w-4 h-4 mr-2 text-vb-primary" /> Excel (.xlsx)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => exportFile("pdf")} data-testid="export-pdf">
                  <FileText className="w-4 h-4 mr-2 text-vb-secondary" /> PDF
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => exportFile("csv")} data-testid="export-csv">
                  <Download className="w-4 h-4 mr-2 text-vb-text-muted" /> CSV
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button onClick={() => { setEditing(null); setDialogOpen(true); }} data-testid="new-record-button" className="bg-vb-primary hover:bg-vb-primary-hover text-white rounded-full h-11 px-5 font-body">
              <Plus className="w-4 h-4 mr-2" strokeWidth={1.8} /> New visit
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <StatCard label="Total visits" value={stats?.total_outlets ?? "—"} icon={Store} accent="bg-vb-primary/15 text-vb-primary" />
          <StatCard label="Order value" value={stats ? inr(stats.total_order_value) : "—"} icon={IndianRupee} accent="bg-vb-secondary/15 text-vb-secondary" />
          <StatCard label="Payment received" value={stats ? inr(stats.total_received) : "—"} icon={Wallet} accent="bg-[color:var(--vb-success)]/15 text-[color:var(--vb-success)]" />
          <StatCard label="Outstanding dues" value={stats ? inr(stats.outstanding) : "—"} icon={AlertCircle} accent="bg-vb-destructive/15 text-vb-destructive" />
          {isAdmin ? (
            <StatCard label="Active salesmen" value={stats?.total_salesmen ?? "—"} icon={Users} accent="bg-vb-secondary/15 text-vb-secondary" />
          ) : (
            <StatCard label="Cities covered" value={stats?.cities_covered ?? "—"} icon={MapPin} accent="bg-vb-primary/15 text-vb-primary" />
          )}
        </div>

        {isAdmin && stats?.salesman_performance?.length > 0 && (
          <div className="mt-10 bg-white border border-vb-border rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <span className="text-xs uppercase tracking-[0.2em] text-vb-primary font-body">Performance</span>
                <h2 className="font-display text-2xl text-vb-text mt-1">Top salesmen by order value</h2>
              </div>
            </div>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
              {stats.salesman_performance.map((s, idx) => (
                <div key={s.salesman_id} data-testid={`salesman-perf-${idx}`} className="border border-vb-border rounded-xl p-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="font-display text-lg text-vb-text">{s.salesman_name}</div>
                      <div className="text-xs uppercase tracking-[0.2em] text-vb-text-muted font-body mt-0.5">#{idx + 1} · {s.count} visits</div>
                    </div>
                    <div className="font-display text-2xl text-vb-primary tabular-nums">{inr(s.value)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* City breakdown */}
        {stats?.top_cities?.length > 0 && (
          <div className="mt-6 bg-white border border-vb-border rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <span className="text-xs uppercase tracking-[0.2em] text-vb-primary font-body">Geography</span>
                <h2 className="font-display text-2xl text-vb-text mt-1">Top cities</h2>
              </div>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {stats.top_cities.map((c, idx) => (
                <div key={c.city + idx} data-testid={`city-${idx}`} className="border border-vb-border rounded-xl p-4">
                  <div className="text-xs uppercase tracking-[0.2em] text-vb-text-muted font-body">{c.city}</div>
                  <div className="font-display text-2xl text-vb-text mt-1">{c.count} <span className="text-sm font-body text-vb-text-muted">visits</span></div>
                  <div className="text-sm text-vb-primary font-body mt-1">{inr(c.value)}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-10 bg-white border border-vb-border rounded-2xl p-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-vb-text-muted" strokeWidth={1.6} />
            <Input data-testid="search-input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search store, owner, phone, city…" className="pl-10 h-11 bg-white border-vb-border focus-visible:ring-vb-primary/30" />
          </div>
          <div className="min-w-[160px]">
            <Select value={cityFilter || "__all__"} onValueChange={(v) => setCityFilter(v === "__all__" ? "" : v)}>
              <SelectTrigger data-testid="city-filter" className="h-11 bg-white border-vb-border"><SelectValue placeholder="All cities" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">All cities</SelectItem>
                {cityOptions.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="min-w-[160px]">
            <Select value={paymentFilter || "__all__"} onValueChange={(v) => setPaymentFilter(v === "__all__" ? "" : v)}>
              <SelectTrigger data-testid="payment-filter" className="h-11 bg-white border-vb-border"><SelectValue placeholder="All payments" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">All payments</SelectItem>
                {PAYMENT_STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {isAdmin && (
            <div className="min-w-[180px]">
              <Select value={salesmanFilter || "__all__"} onValueChange={(v) => setSalesmanFilter(v === "__all__" ? "" : v)}>
                <SelectTrigger data-testid="salesman-filter" className="h-11 bg-white border-vb-border"><SelectValue placeholder="All salesmen" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">All salesmen</SelectItem>
                  {salesmen.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
          {(search || cityFilter || salesmanFilter || paymentFilter) && (
            <Button variant="ghost" onClick={() => { setSearch(""); setCityFilter(""); setSalesmanFilter(""); setPaymentFilter(""); }} data-testid="clear-filters" className="h-11 text-vb-text-muted">
              <X className="w-4 h-4 mr-1" /> Clear
            </Button>
          )}
        </div>

        <div className="mt-6 bg-white border border-vb-border rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm font-body" data-testid="outlets-table">
              <thead className="bg-vb-surface/60">
                <tr className="text-left text-xs uppercase tracking-[0.18em] text-vb-text-muted">
                  <th className="px-6 py-4">Medical store</th>
                  <th className="px-4 py-4">City</th>
                  <th className="px-4 py-4">Products</th>
                  <th className="px-4 py-4">Order</th>
                  <th className="px-4 py-4">Payment</th>
                  {isAdmin && <th className="px-4 py-4">Salesman</th>}
                  <th className="px-4 py-4">Visit</th>
                  <th className="px-4 py-4 text-right pr-6">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={isAdmin ? 8 : 7} className="px-6 py-12 text-center text-vb-text-muted">Loading…</td></tr>
                ) : outlets.length === 0 ? (
                  <tr><td colSpan={isAdmin ? 8 : 7} className="px-6 py-16 text-center">
                    <Filter className="w-6 h-6 text-vb-text-muted mx-auto mb-3" strokeWidth={1.5} />
                    <div className="font-display text-lg text-vb-text">No visits yet</div>
                    <p className="text-sm text-vb-text-muted mt-1">Click "New visit" to log your first medical store.</p>
                  </td></tr>
                ) : outlets.map((o, idx) => (
                  <tr key={o.id} data-testid={`outlet-row-${idx}`} className={`border-t border-vb-border/60 ${idx % 2 ? "bg-vb-surface/30" : ""}`}>
                    <td className="px-6 py-4">
                      <div className="font-display text-base text-vb-text">{o.medical_name}</div>
                      <div className="text-xs text-vb-text-muted">{o.owner_name || "—"}{o.phone ? ` · ${o.phone}` : ""}</div>
                    </td>
                    <td className="px-4 py-4 text-vb-text">{o.city || "—"}</td>
                    <td className="px-4 py-4 text-vb-text-muted max-w-[260px]">
                      {Array.isArray(o.product_lines) && o.product_lines.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {o.product_lines.slice(0, 2).map((p, i) => (
                            <Badge key={i} variant="secondary" className="bg-vb-muted text-vb-text font-body text-[10px] font-normal">
                              {(p.name || "").split(" ")[0]} × {p.qty || 0}
                            </Badge>
                          ))}
                          {o.product_lines.length > 2 && (
                            <Badge variant="secondary" className="bg-vb-muted text-vb-text font-body text-[10px] font-normal">
                              +{o.product_lines.length - 2}
                            </Badge>
                          )}
                        </div>
                      ) : "—"}
                    </td>
                    <td className="px-4 py-4">
                      <div className="font-display text-base text-vb-text">{inr(o.order_value)}</div>
                      <div className="text-xs text-vb-text-muted">
                        {(o.product_lines || []).reduce((s, l) => s + Number(l.qty || 0), 0)} units
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <PaymentBadge status={o.payment_status} />
                      {o.payment_received > 0 && <div className="text-xs text-vb-text-muted mt-1">{inr(o.payment_received)} received</div>}
                    </td>
                    {isAdmin && <td className="px-4 py-4 text-vb-text">{o.salesman_name || "—"}</td>}
                    <td className="px-4 py-4 text-xs text-vb-text-muted">
                      {o.visit_date || (o.created_at ? new Date(o.created_at).toLocaleDateString() : "—")}
                    </td>
                    <td className="px-4 py-4 text-right pr-6">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" data-testid={`outlet-actions-${idx}`} className="h-8 w-8">
                            <MoreHorizontal className="w-4 h-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="bg-white border-vb-border">
                          <DropdownMenuItem onClick={() => downloadInvoice(o.id)} data-testid={`invoice-outlet-${idx}`}>
                            <Receipt className="w-4 h-4 mr-2 text-vb-primary" /> Download invoice
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => { setEditing(o); setDialogOpen(true); }} data-testid={`edit-outlet-${idx}`}>
                            <Pencil className="w-4 h-4 mr-2" /> Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setConfirmDelete(o)} data-testid={`delete-outlet-${idx}`} className="text-vb-destructive">
                            <Trash2 className="w-4 h-4 mr-2" /> Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        </>)}
      </main>

      <OutletDialog open={dialogOpen} onOpenChange={setDialogOpen} initial={editing} onSaved={loadAll} />

      <AlertDialog open={!!confirmDelete} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent className="bg-vb-bg border-vb-border" data-testid="delete-confirm-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Delete this record?</AlertDialogTitle>
            <AlertDialogDescription className="font-body">
              {confirmDelete?.medical_name} from {confirmDelete?.city || "—"} will be permanently removed. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="delete-cancel" className="rounded-xl">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={onDelete} data-testid="delete-confirm" className="bg-vb-destructive hover:opacity-90 rounded-xl text-white">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
