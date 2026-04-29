import { useEffect, useState } from "react";
import api, { formatApiError } from "../lib/api";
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
import { Plus, Search, Pencil, Trash2, MoreHorizontal, X, UserCircle2, Filter } from "lucide-react";
import { toast } from "sonner";

const EMPTY_PARTY = {
  name: "", mobile: "", email: "", gstin: "",
  party_type: "customer", billing_address: "", city: "", state: "",
  opening_balance: "", notes: "",
};

function PartyDialog({ open, onOpenChange, initial, onSaved }) {
  const [form, setForm] = useState(EMPTY_PARTY);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(initial ? { ...EMPTY_PARTY, ...initial, opening_balance: initial.opening_balance ?? "" } : EMPTY_PARTY);
    }
  }, [open, initial]);

  const upd = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) { toast.error("Party name is required"); return; }
    setSubmitting(true);
    try {
      const payload = { ...form, opening_balance: form.opening_balance === "" ? 0 : Number(form.opening_balance) };
      if (initial?.id) {
        await api.patch(`/parties/${initial.id}`, payload);
        toast.success("Party updated");
      } else {
        await api.post(`/parties`, payload);
        toast.success("Party created");
      }
      onSaved();
      onOpenChange(false);
    } catch (err) {
      toast.error(formatApiError(err.response?.data?.detail) || "Save failed");
    } finally { setSubmitting(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto bg-vb-bg border-vb-border" data-testid="party-dialog">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl text-vb-text">
            {initial?.id ? "Edit party" : "Create party"}
          </DialogTitle>
          <DialogDescription className="font-body text-vb-text-muted">
            Customer or supplier master record.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5 mt-2">
          <div className="grid md:grid-cols-2 gap-4">
            <div><Label className="font-body text-xs">Party name *</Label>
              <Input data-testid="party-name" value={form.name} onChange={upd("name")} className="mt-1 bg-white border-vb-border" required /></div>
            <div>
              <Label className="font-body text-xs">Type</Label>
              <Select value={form.party_type} onValueChange={(v) => setForm({ ...form, party_type: v })}>
                <SelectTrigger data-testid="party-type" className="mt-1 bg-white border-vb-border"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="customer">Customer (Medical Store)</SelectItem>
                  <SelectItem value="supplier">Supplier</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label className="font-body text-xs">Mobile</Label>
              <Input data-testid="party-mobile" value={form.mobile} onChange={upd("mobile")} className="mt-1 bg-white border-vb-border" /></div>
            <div><Label className="font-body text-xs">Email</Label>
              <Input data-testid="party-email" type="email" value={form.email} onChange={upd("email")} className="mt-1 bg-white border-vb-border" /></div>
            <div><Label className="font-body text-xs">GSTIN</Label>
              <Input data-testid="party-gstin" value={form.gstin} onChange={upd("gstin")} className="mt-1 bg-white border-vb-border" placeholder="22AAAAA0000A1Z5" /></div>
            <div><Label className="font-body text-xs">Opening balance (₹)</Label>
              <Input data-testid="party-balance" type="number" step="0.01" value={form.opening_balance} onChange={upd("opening_balance")} className="mt-1 bg-white border-vb-border" /></div>
            <div><Label className="font-body text-xs">City</Label>
              <Input data-testid="party-city" value={form.city} onChange={upd("city")} className="mt-1 bg-white border-vb-border" /></div>
            <div><Label className="font-body text-xs">State</Label>
              <Input data-testid="party-state" value={form.state} onChange={upd("state")} className="mt-1 bg-white border-vb-border" /></div>
            <div className="md:col-span-2"><Label className="font-body text-xs">Billing address</Label>
              <Textarea data-testid="party-address" value={form.billing_address} onChange={upd("billing_address")} rows={2} className="mt-1 bg-white border-vb-border" /></div>
            <div className="md:col-span-2"><Label className="font-body text-xs">Notes</Label>
              <Textarea data-testid="party-notes" value={form.notes} onChange={upd("notes")} rows={2} className="mt-1 bg-white border-vb-border" /></div>
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="rounded-xl border-vb-border bg-white">Cancel</Button>
            <Button type="submit" disabled={submitting} data-testid="party-save-button" className="bg-vb-primary hover:bg-vb-primary-hover text-white rounded-xl">
              {submitting ? "Saving…" : initial?.id ? "Update party" : "Create party"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Parties() {
  const [parties, setParties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const params = {};
      if (search) params.search = search;
      if (typeFilter) params.party_type = typeFilter;
      const { data } = await api.get("/parties", { params });
      setParties(data);
    } catch { toast.error("Failed to load parties"); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [search, typeFilter]);

  const onDelete = async () => {
    if (!confirmDelete) return;
    try {
      await api.delete(`/parties/${confirmDelete.id}`);
      toast.success("Party deleted");
      setConfirmDelete(null);
      load();
    } catch { toast.error("Delete failed"); }
  };

  return (
    <div data-testid="parties-page">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <span className="text-xs uppercase tracking-[0.2em] text-vb-primary font-body">Master</span>
          <h1 className="font-display text-3xl sm:text-4xl text-vb-text mt-1">Parties</h1>
          <p className="text-sm text-vb-text-muted font-body mt-1">Customers (medical stores) & suppliers — reused across sales invoices.</p>
        </div>
        <Button onClick={() => { setEditing(null); setDialogOpen(true); }} data-testid="new-party-button" className="bg-vb-primary hover:bg-vb-primary-hover text-white rounded-full h-11 px-5 font-body">
          <Plus className="w-4 h-4 mr-2" strokeWidth={1.8} /> Create party
        </Button>
      </div>

      <div className="bg-white border border-vb-border rounded-2xl p-4 flex flex-wrap items-center gap-3 mb-4">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-vb-text-muted" />
          <Input data-testid="party-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, mobile, GSTIN, city…" className="pl-10 h-11 bg-white border-vb-border" />
        </div>
        <div className="min-w-[180px]">
          <Select value={typeFilter || "__all__"} onValueChange={(v) => setTypeFilter(v === "__all__" ? "" : v)}>
            <SelectTrigger data-testid="party-type-filter" className="h-11 bg-white border-vb-border"><SelectValue placeholder="All types" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">All types</SelectItem>
              <SelectItem value="customer">Customer</SelectItem>
              <SelectItem value="supplier">Supplier</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {(search || typeFilter) && (
          <Button variant="ghost" onClick={() => { setSearch(""); setTypeFilter(""); }} className="h-11 text-vb-text-muted">
            <X className="w-4 h-4 mr-1" /> Clear
          </Button>
        )}
      </div>

      <div className="bg-white border border-vb-border rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm font-body" data-testid="parties-table">
            <thead className="bg-vb-surface/60">
              <tr className="text-left text-xs uppercase tracking-[0.18em] text-vb-text-muted">
                <th className="px-6 py-4">Party</th>
                <th className="px-4 py-4">Type</th>
                <th className="px-4 py-4">Contact</th>
                <th className="px-4 py-4">GSTIN</th>
                <th className="px-4 py-4">Location</th>
                <th className="px-4 py-4 text-right pr-6">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="px-6 py-12 text-center text-vb-text-muted">Loading…</td></tr>
              ) : parties.length === 0 ? (
                <tr><td colSpan={6} className="px-6 py-16 text-center">
                  <Filter className="w-6 h-6 text-vb-text-muted mx-auto mb-3" />
                  <div className="font-display text-lg text-vb-text">No parties yet</div>
                  <p className="text-sm text-vb-text-muted mt-1">Click "Create party" to add your first customer or supplier.</p>
                </td></tr>
              ) : parties.map((p, idx) => (
                <tr key={p.id} data-testid={`party-row-${idx}`} className={`border-t border-vb-border/60 ${idx % 2 ? "bg-vb-surface/30" : ""}`}>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-vb-primary/10 text-vb-primary flex items-center justify-center font-display text-sm">
                        {(p.name || "?").slice(0, 1).toUpperCase()}
                      </div>
                      <div>
                        <div className="font-display text-base text-vb-text">{p.name}</div>
                        <div className="text-xs text-vb-text-muted">{p.email || "—"}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-4">
                    <span className={`text-[10px] uppercase tracking-[0.18em] px-2 py-1 rounded-full border ${p.party_type === "supplier" ? "bg-vb-secondary/15 text-vb-secondary border-vb-secondary/30" : "bg-vb-primary/15 text-vb-primary border-vb-primary/30"}`}>
                      {p.party_type || "customer"}
                    </span>
                  </td>
                  <td className="px-4 py-4 text-vb-text">{p.mobile || "—"}</td>
                  <td className="px-4 py-4 text-vb-text-muted text-xs">{p.gstin || "—"}</td>
                  <td className="px-4 py-4 text-vb-text-muted">{[p.city, p.state].filter(Boolean).join(", ") || "—"}</td>
                  <td className="px-4 py-4 text-right pr-6">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" data-testid={`party-actions-${idx}`} className="h-8 w-8">
                          <MoreHorizontal className="w-4 h-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="bg-white border-vb-border">
                        <DropdownMenuItem onClick={() => { setEditing(p); setDialogOpen(true); }} data-testid={`edit-party-${idx}`}>
                          <Pencil className="w-4 h-4 mr-2" /> Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setConfirmDelete(p)} data-testid={`delete-party-${idx}`} className="text-vb-destructive">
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

      <PartyDialog open={dialogOpen} onOpenChange={setDialogOpen} initial={editing} onSaved={load} />

      <AlertDialog open={!!confirmDelete} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent className="bg-vb-bg border-vb-border" data-testid="party-delete-confirm">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Delete party?</AlertDialogTitle>
            <AlertDialogDescription className="font-body">
              {confirmDelete?.name} will be removed permanently. Existing sales linked to this party are not deleted.
            </AlertDialogDescription>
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
