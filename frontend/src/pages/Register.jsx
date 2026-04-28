import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { toast } from "sonner";
import { Sprout, ArrowRight } from "lucide-react";

const SIDE_IMG = "https://vitabitz.com/cdn/shop/files/slide2_jpg.jpg?v=1773142525&width=1500";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "", city: "" });
  const [submitting, setSubmitting] = useState(false);

  const update = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const handle = async (e) => {
    e.preventDefault();
    if (form.password.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }
    setSubmitting(true);
    const res = await register(form);
    setSubmitting(false);
    if (res.ok) {
      toast.success("Account created");
      navigate("/dashboard");
    } else {
      toast.error(res.error || "Sign up failed");
    }
  };

  return (
    <div className="min-h-screen grid md:grid-cols-2 bg-vb-bg" data-testid="register-page">
      <div className="flex items-center justify-center p-8 md:p-12 order-2 md:order-1">
        <form onSubmit={handle} className="w-full max-w-sm" data-testid="register-form">
          <div className="md:hidden mb-8">
            <Link to="/" className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-full bg-vb-primary flex items-center justify-center font-display text-vb-bg text-sm font-bold">V</span>
              <span className="font-display text-lg text-vb-text">Vitabitz</span>
            </Link>
          </div>
          <span className="text-xs uppercase tracking-[0.2em] text-vb-primary font-body">Salesman onboarding</span>
          <h1 className="font-display text-3xl sm:text-4xl mt-2 text-vb-text">Create your account</h1>
          <p className="text-sm font-body text-vb-text-muted mt-2">Start adding patient records to the city-wise database.</p>

          <div className="mt-8 space-y-5">
            <div>
              <Label htmlFor="name" className="text-xs uppercase tracking-[0.2em] font-body text-vb-text-muted">Full name</Label>
              <Input id="name" data-testid="register-name-input" required value={form.name} onChange={update("name")} className="mt-2 h-12 bg-white border-vb-border focus-visible:ring-vb-primary/30" />
            </div>
            <div>
              <Label htmlFor="email" className="text-xs uppercase tracking-[0.2em] font-body text-vb-text-muted">Email</Label>
              <Input id="email" data-testid="register-email-input" type="email" required value={form.email} onChange={update("email")} className="mt-2 h-12 bg-white border-vb-border focus-visible:ring-vb-primary/30" />
            </div>
            <div>
              <Label htmlFor="city" className="text-xs uppercase tracking-[0.2em] font-body text-vb-text-muted">Primary city</Label>
              <Input id="city" data-testid="register-city-input" value={form.city} onChange={update("city")} className="mt-2 h-12 bg-white border-vb-border focus-visible:ring-vb-primary/30" placeholder="e.g. Mumbai" />
            </div>
            <div>
              <Label htmlFor="password" className="text-xs uppercase tracking-[0.2em] font-body text-vb-text-muted">Password</Label>
              <Input id="password" data-testid="register-password-input" type="password" required value={form.password} onChange={update("password")} className="mt-2 h-12 bg-white border-vb-border focus-visible:ring-vb-primary/30" />
            </div>

            <Button type="submit" data-testid="register-submit-button" disabled={submitting} className="w-full h-12 bg-vb-primary hover:bg-vb-primary-hover text-white rounded-xl font-body">
              {submitting ? "Creating…" : (<>Create account <ArrowRight className="ml-2 w-4 h-4" strokeWidth={1.6} /></>)}
            </Button>
          </div>

          <p className="mt-8 text-sm text-vb-text-muted font-body">
            Already a member?{" "}
            <Link to="/login" data-testid="register-to-login-link" className="text-vb-primary font-medium underline-offset-4 hover:underline">Sign in</Link>
          </p>
        </form>
      </div>

      <div className="hidden md:block relative order-1 md:order-2">
        <img src={SIDE_IMG} alt="Vitabitz Wellness" className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-br from-vb-primary/50 via-vb-text/30 to-vb-secondary/40" />
        <div className="absolute inset-0 p-12 flex flex-col justify-between text-vb-bg">
          <div className="flex items-center gap-2">
            <span className="w-9 h-9 rounded-full bg-vb-bg flex items-center justify-center font-display text-vb-primary font-bold">V</span>
            <div className="leading-tight">
              <div className="font-display text-xl">Vitabitz</div>
              <div className="text-[9px] uppercase tracking-[0.25em] text-vb-bg/70 font-body">Sales OS</div>
            </div>
          </div>
          <div>
            <div className="inline-flex items-center gap-2 bg-white/10 backdrop-blur border border-white/20 px-3 py-1.5 rounded-full mb-5">
              <span className="text-[10px] uppercase tracking-[0.25em] font-body">For Vitabitz field reps</span>
            </div>
            <h2 className="font-display text-4xl leading-tight">Every chemist visit,<br/><span className="italic">a clean record.</span></h2>
            <p className="font-body text-sm mt-3 text-vb-bg/90 max-w-md">Log products supplied, GST-inclusive order value, and payment status. The dashboard does the math.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
