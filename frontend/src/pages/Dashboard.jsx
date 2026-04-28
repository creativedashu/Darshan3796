import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import api, { API, formatApiError } from "../lib/api";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";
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
import {
  Sprout, LogOut, Plus, Search, Download, MapPin, Users, Activity,
  Pencil, Trash2, MoreHorizontal, Filter, X
} from "lucide-react";
import { toast } from "sonner";

const EMPTY_PATIENT = {
  name: "", age: "", gender: "", phone: "", city: "", address: "",
  medical_condition: "", blood_pressure: "", sugar_level: "",
  weight: "", height: "", medications: "", allergies: "",
  doctor_referral: "", notes: "",
};

function StatCard({ label, value, icon: Icon, accent }) {
  return (
    <div className="bg-white border border-vb-border rounded-2xl p-6" data-testid={`stat-${label.toLowerCase().replace(/\s+/g, "-")}`}>
      <div className="flex items-start justify-between">
        <div>
          <div className="text-xs uppercase tracking-[0.2em] text-vb-text-muted font-body">{label}</div>
          <div className="font-display text-4xl text-vb-text mt-2 tabular-nums">{value}</div>
        </div>
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${accent}`}>
          <Icon className="w-5 h-5" strokeWidth={1.6} />
        </div>
      </div>
    </div>
  );
}

function PatientDialog({ open, onOpenChange, initial, onSaved }) {
  const [form, setForm] = useState(EMPTY_PATIENT);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(initial ? { ...EMPTY_PATIENT, ...initial, age: initial.age ?? "" } : EMPTY_PATIENT);
    }
  }, [open, initial]);

  const update = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.city.trim()) {
      toast.error("Name and City are required");
      return;
    }
    setSubmitting(true);
    try {
      const payload = { ...form, age: form.age === "" ? null : Number(form.age) };
      if (initial?.id) {
        await api.patch(`/patients/${initial.id}`, payload);
        toast.success("Record updated");
      } else {
        await api.post(`/patients`, payload);
        toast.success("Record added");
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
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto bg-vb-bg border-vb-border" data-testid="patient-dialog">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl text-vb-text">
            {initial?.id ? "Edit patient record" : "New patient record"}
          </DialogTitle>
          <DialogDescription className="font-body text-vb-text-muted">
            Capture personal details, vitals and notes.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-6 mt-2">
          <div>
            <div className="text-xs uppercase tracking-[0.2em] text-vb-primary font-body mb-3">Personal</div>
            <div className="grid md:grid-cols-2 gap-4">
              <div><Label className="font-body text-xs">Full name *</Label>
                <Input data-testid="patient-name" value={form.name} onChange={update("name")} className="mt-1 bg-white border-vb-border" required /></div>
              <div><Label className="font-body text-xs">Phone</Label>
                <Input data-testid="patient-phone" value={form.phone} onChange={update("phone")} className="mt-1 bg-white border-vb-border" /></div>
              <div><Label className="font-body text-xs">Age</Label>
                <Input data-testid="patient-age" type="number" min="0" value={form.age} onChange={update("age")} className="mt-1 bg-white border-vb-border" /></div>
              <div>
                <Label className="font-body text-xs">Gender</Label>
                <Select value={form.gender || ""} onValueChange={(v) => setForm({ ...form, gender: v })}>
                  <SelectTrigger data-testid="patient-gender" className="mt-1 bg-white border-vb-border"><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Male">Male</SelectItem>
                    <SelectItem value="Female">Female</SelectItem>
                    <SelectItem value="Other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div><Label className="font-body text-xs">City *</Label>
                <Input data-testid="patient-city" value={form.city} onChange={update("city")} className="mt-1 bg-white border-vb-border" required /></div>
              <div><Label className="font-body text-xs">Address</Label>
                <Input data-testid="patient-address" value={form.address} onChange={update("address")} className="mt-1 bg-white border-vb-border" /></div>
            </div>
          </div>

          <div>
            <div className="text-xs uppercase tracking-[0.2em] text-vb-primary font-body mb-3">Vitals & Medical</div>
            <div className="grid md:grid-cols-2 gap-4">
              <div><Label className="font-body text-xs">Medical condition</Label>
                <Input data-testid="patient-medical-condition" value={form.medical_condition} onChange={update("medical_condition")} className="mt-1 bg-white border-vb-border" placeholder="e.g. Diabetes Type 2" /></div>
              <div><Label className="font-body text-xs">Blood pressure</Label>
                <Input data-testid="patient-bp" value={form.blood_pressure} onChange={update("blood_pressure")} className="mt-1 bg-white border-vb-border" placeholder="e.g. 120/80" /></div>
              <div><Label className="font-body text-xs">Sugar level</Label>
                <Input data-testid="patient-sugar" value={form.sugar_level} onChange={update("sugar_level")} className="mt-1 bg-white border-vb-border" placeholder="e.g. 110 mg/dL" /></div>
              <div><Label className="font-body text-xs">Weight</Label>
                <Input data-testid="patient-weight" value={form.weight} onChange={update("weight")} className="mt-1 bg-white border-vb-border" placeholder="e.g. 72 kg" /></div>
              <div><Label className="font-body text-xs">Height</Label>
                <Input data-testid="patient-height" value={form.height} onChange={update("height")} className="mt-1 bg-white border-vb-border" placeholder="e.g. 170 cm" /></div>
              <div><Label className="font-body text-xs">Doctor referral</Label>
                <Input data-testid="patient-doctor" value={form.doctor_referral} onChange={update("doctor_referral")} className="mt-1 bg-white border-vb-border" /></div>
              <div className="md:col-span-2"><Label className="font-body text-xs">Existing medications</Label>
                <Textarea data-testid="patient-medications" value={form.medications} onChange={update("medications")} className="mt-1 bg-white border-vb-border" rows={2} /></div>
              <div className="md:col-span-2"><Label className="font-body text-xs">Allergies</Label>
                <Textarea data-testid="patient-allergies" value={form.allergies} onChange={update("allergies")} className="mt-1 bg-white border-vb-border" rows={2} /></div>
              <div className="md:col-span-2"><Label className="font-body text-xs">Notes</Label>
                <Textarea data-testid="patient-notes" value={form.notes} onChange={update("notes")} className="mt-1 bg-white border-vb-border" rows={3} /></div>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} data-testid="patient-cancel-button" className="rounded-xl border-vb-border bg-white">Cancel</Button>
            <Button type="submit" disabled={submitting} data-testid="patient-save-button" className="bg-vb-primary hover:bg-vb-primary-hover text-white rounded-xl">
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
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [salesmanFilter, setSalesmanFilter] = useState("");
  const [salesmen, setSalesmen] = useState([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const isAdmin = user?.role === "admin";

  const loadAll = async () => {
    setLoading(true);
    try {
      const params = {};
      if (search) params.search = search;
      if (cityFilter) params.city = cityFilter;
      if (isAdmin && salesmanFilter) params.salesman_id = salesmanFilter;

      const [{ data: pts }, { data: st }] = await Promise.all([
        api.get("/patients", { params }),
        api.get("/stats"),
      ]);
      setPatients(pts);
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

  useEffect(() => { loadAll(); /* eslint-disable-next-line */ }, [search, cityFilter, salesmanFilter]);

  const onLogout = async () => {
    await logout();
    navigate("/");
  };

  const onDelete = async () => {
    if (!confirmDelete) return;
    try {
      await api.delete(`/patients/${confirmDelete.id}`);
      toast.success("Record deleted");
      setConfirmDelete(null);
      loadAll();
    } catch (err) {
      toast.error("Delete failed");
    }
  };

  const exportCsv = async () => {
    try {
      const token = localStorage.getItem("vb_token");
      const res = await fetch(`${API}/patients/export/csv`, {
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "vitabitz-patients.csv";
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Exported CSV");
    } catch (err) {
      toast.error("Export failed");
    }
  };

  const cityOptions = useMemo(() => {
    const all = new Set(patients.map((p) => p.city).filter(Boolean));
    return Array.from(all).sort();
  }, [patients]);

  return (
    <div className="min-h-screen bg-vb-bg" data-testid="dashboard-page">
      <header className="sticky top-0 z-20 backdrop-blur-xl bg-[#F9F8F3]/80 border-b border-vb-border/60">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2" data-testid="dashboard-brand">
            <span className="w-8 h-8 rounded-full bg-vb-primary flex items-center justify-center">
              <Sprout className="w-4 h-4 text-vb-bg" strokeWidth={1.8} />
            </span>
            <span className="font-display text-xl text-vb-text">Vitabitz</span>
            <span className="hidden md:inline text-xs uppercase tracking-[0.2em] text-vb-text-muted ml-1 font-body">CRM</span>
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
        {/* Heading */}
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <span className="text-xs uppercase tracking-[0.2em] text-vb-primary font-body">{isAdmin ? "Administrator" : "Salesman"}</span>
            <h1 className="font-display text-3xl sm:text-4xl text-vb-text mt-1">
              {isAdmin ? "All field records" : "Your collection"}
            </h1>
            <p className="text-sm text-vb-text-muted font-body mt-1">
              {isAdmin ? "Every patient captured by your team, across cities." : "Records you've added in the field."}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button onClick={exportCsv} variant="outline" data-testid="export-csv-button" className="rounded-full border-vb-border bg-white h-11 px-5 font-body">
              <Download className="w-4 h-4 mr-2" strokeWidth={1.6} /> Export CSV
            </Button>
            <Button onClick={() => { setEditing(null); setDialogOpen(true); }} data-testid="new-record-button" className="bg-vb-primary hover:bg-vb-primary-hover text-white rounded-full h-11 px-5 font-body">
              <Plus className="w-4 h-4 mr-2" strokeWidth={1.8} /> New record
            </Button>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Total records" value={stats?.total_records ?? "—"} icon={Activity} accent="bg-vb-primary/10 text-vb-primary" />
          <StatCard label="Cities covered" value={stats?.cities_covered ?? "—"} icon={MapPin} accent="bg-vb-secondary/15 text-vb-secondary" />
          {isAdmin ? (
            <StatCard label="Active salesmen" value={stats?.total_salesmen ?? "—"} icon={Users} accent="bg-vb-primary/10 text-vb-primary" />
          ) : (
            <StatCard label="Top city" value={stats?.top_cities?.[0]?.city || "—"} icon={MapPin} accent="bg-vb-primary/10 text-vb-primary" />
          )}
          <StatCard label="Top entries" value={stats?.top_cities?.[0]?.count ?? "—"} icon={Activity} accent="bg-vb-secondary/15 text-vb-secondary" />
        </div>

        {/* Salesman performance (admin) */}
        {isAdmin && stats?.salesman_performance?.length > 0 && (
          <div className="mt-10 bg-white border border-vb-border rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <span className="text-xs uppercase tracking-[0.2em] text-vb-primary font-body">Performance</span>
                <h2 className="font-display text-2xl text-vb-text mt-1">Top salesmen</h2>
              </div>
            </div>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
              {stats.salesman_performance.map((s, idx) => (
                <div key={s.salesman_id} data-testid={`salesman-perf-${idx}`} className="flex items-center justify-between border border-vb-border rounded-xl p-4">
                  <div>
                    <div className="font-display text-lg text-vb-text">{s.salesman_name}</div>
                    <div className="text-xs uppercase tracking-[0.2em] text-vb-text-muted font-body">#{idx + 1}</div>
                  </div>
                  <div className="font-display text-3xl text-vb-primary tabular-nums">{s.count}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Filters */}
        <div className="mt-10 bg-white border border-vb-border rounded-2xl p-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-vb-text-muted" strokeWidth={1.6} />
            <Input data-testid="search-input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, phone, condition…" className="pl-10 h-11 bg-white border-vb-border focus-visible:ring-vb-primary/30" />
          </div>
          <div className="min-w-[180px]">
            <Select value={cityFilter || "__all__"} onValueChange={(v) => setCityFilter(v === "__all__" ? "" : v)}>
              <SelectTrigger data-testid="city-filter" className="h-11 bg-white border-vb-border"><SelectValue placeholder="All cities" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">All cities</SelectItem>
                {cityOptions.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {isAdmin && (
            <div className="min-w-[200px]">
              <Select value={salesmanFilter || "__all__"} onValueChange={(v) => setSalesmanFilter(v === "__all__" ? "" : v)}>
                <SelectTrigger data-testid="salesman-filter" className="h-11 bg-white border-vb-border"><SelectValue placeholder="All salesmen" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">All salesmen</SelectItem>
                  {salesmen.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
          {(search || cityFilter || salesmanFilter) && (
            <Button variant="ghost" onClick={() => { setSearch(""); setCityFilter(""); setSalesmanFilter(""); }} data-testid="clear-filters" className="h-11 text-vb-text-muted">
              <X className="w-4 h-4 mr-1" /> Clear
            </Button>
          )}
        </div>

        {/* Table */}
        <div className="mt-6 bg-white border border-vb-border rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm font-body" data-testid="patients-table">
              <thead className="bg-vb-surface/60">
                <tr className="text-left text-xs uppercase tracking-[0.18em] text-vb-text-muted">
                  <th className="px-6 py-4">Patient</th>
                  <th className="px-4 py-4">City</th>
                  <th className="px-4 py-4">Condition</th>
                  <th className="px-4 py-4">Vitals</th>
                  {isAdmin && <th className="px-4 py-4">Salesman</th>}
                  <th className="px-4 py-4">Added</th>
                  <th className="px-4 py-4 text-right pr-6">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={isAdmin ? 7 : 6} className="px-6 py-12 text-center text-vb-text-muted">Loading…</td></tr>
                ) : patients.length === 0 ? (
                  <tr><td colSpan={isAdmin ? 7 : 6} className="px-6 py-16 text-center">
                    <Filter className="w-6 h-6 text-vb-text-muted mx-auto mb-3" strokeWidth={1.5} />
                    <div className="font-display text-lg text-vb-text">No records yet</div>
                    <p className="text-sm text-vb-text-muted mt-1">Click "New record" to add your first patient.</p>
                  </td></tr>
                ) : patients.map((p, idx) => (
                  <tr key={p.id} data-testid={`patient-row-${idx}`} className={`border-t border-vb-border/60 ${idx % 2 ? "bg-vb-surface/30" : ""}`}>
                    <td className="px-6 py-4">
                      <div className="font-display text-base text-vb-text">{p.name}</div>
                      <div className="text-xs text-vb-text-muted">{p.phone || "—"}{p.age ? ` · ${p.age}y` : ""}{p.gender ? ` · ${p.gender}` : ""}</div>
                    </td>
                    <td className="px-4 py-4 text-vb-text">{p.city || "—"}</td>
                    <td className="px-4 py-4 text-vb-text-muted">{p.medical_condition || "—"}</td>
                    <td className="px-4 py-4 text-vb-text-muted">
                      <div className="text-xs">BP: {p.blood_pressure || "—"}</div>
                      <div className="text-xs">Sugar: {p.sugar_level || "—"}</div>
                    </td>
                    {isAdmin && <td className="px-4 py-4 text-vb-text">{p.salesman_name || "—"}</td>}
                    <td className="px-4 py-4 text-xs text-vb-text-muted">
                      {p.created_at ? new Date(p.created_at).toLocaleDateString() : "—"}
                    </td>
                    <td className="px-4 py-4 text-right pr-6">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" data-testid={`patient-actions-${idx}`} className="h-8 w-8">
                            <MoreHorizontal className="w-4 h-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="bg-white border-vb-border">
                          <DropdownMenuItem onClick={() => { setEditing(p); setDialogOpen(true); }} data-testid={`edit-patient-${idx}`}>
                            <Pencil className="w-4 h-4 mr-2" /> Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setConfirmDelete(p)} data-testid={`delete-patient-${idx}`} className="text-vb-destructive">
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
      </main>

      <PatientDialog open={dialogOpen} onOpenChange={setDialogOpen} initial={editing} onSaved={loadAll} />

      <AlertDialog open={!!confirmDelete} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent className="bg-vb-bg border-vb-border" data-testid="delete-confirm-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Delete this record?</AlertDialogTitle>
            <AlertDialogDescription className="font-body">
              {confirmDelete?.name} from {confirmDelete?.city || "—"} will be permanently removed. This cannot be undone.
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
