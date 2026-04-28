import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { toast } from "sonner";
import { Sprout, ArrowRight } from "lucide-react";

const SIDE_IMG = "https://vitabitz.com/cdn/shop/files/Slide1_jpg.jpg?v=1773142420&width=1500";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handle = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    const res = await login(email, password);
    setSubmitting(false);
    if (res.ok) {
      toast.success("Welcome back");
      navigate("/dashboard");
    } else {
      toast.error(res.error || "Login failed");
    }
  };

  return (
    <div className="min-h-screen grid md:grid-cols-2 bg-vb-bg" data-testid="login-page">
      <div className="hidden md:block relative">
        <img src={SIDE_IMG} alt="Vitabitz Wellness Gummies" className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-br from-vb-text/70 via-vb-text/40 to-vb-text/60" />
        <div className="absolute inset-0 p-12 flex flex-col justify-between text-vb-bg">
          <Link to="/" className="flex items-center gap-2" data-testid="login-brand-link">
            <span className="w-9 h-9 rounded-full bg-vb-bg flex items-center justify-center font-display text-vb-primary font-bold">V</span>
            <div className="leading-tight">
              <div className="font-display text-xl">Vitabitz</div>
              <div className="text-[9px] uppercase tracking-[0.25em] text-vb-bg/70 font-body">CRM · Sales OS</div>
            </div>
          </Link>
          <div>
            <div className="inline-flex items-center gap-2 bg-white/10 backdrop-blur border border-white/20 px-3 py-1.5 rounded-full mb-5">
              <span className="text-[10px] uppercase tracking-[0.25em] font-body">India's Leading Wellness Brand</span>
            </div>
            <h2 className="font-display text-4xl leading-tight">Track every gummy.<br/><span className="italic">Every chemist. Every city.</span></h2>
            <p className="font-body text-sm mt-3 text-vb-bg/80 max-w-md">Biotin, Melatonin, Kids Multivitamin & more — your team's field activity, captured live.</p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center p-8 md:p-12">
        <form onSubmit={handle} className="w-full max-w-sm" data-testid="login-form">
          <div className="md:hidden mb-8">
            <Link to="/" className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-full bg-vb-primary flex items-center justify-center font-display text-vb-bg text-sm font-bold">V</span>
              <span className="font-display text-lg text-vb-text">Vitabitz</span>
            </Link>
          </div>
          <span className="text-xs uppercase tracking-[0.2em] text-vb-primary font-body">Welcome back</span>
          <h1 className="font-display text-3xl sm:text-4xl mt-2 text-vb-text">Sign in to continue</h1>
          <p className="text-sm font-body text-vb-text-muted mt-2">Enter your credentials to access the dashboard.</p>

          <div className="mt-8 space-y-5">
            <div>
              <Label htmlFor="email" className="text-xs uppercase tracking-[0.2em] font-body text-vb-text-muted">Email</Label>
              <Input id="email" data-testid="login-email-input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-2 h-12 bg-white border-vb-border focus-visible:ring-vb-primary/30" placeholder="you@vitabitz.com" />
            </div>
            <div>
              <Label htmlFor="password" className="text-xs uppercase tracking-[0.2em] font-body text-vb-text-muted">Password</Label>
              <Input id="password" data-testid="login-password-input" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-2 h-12 bg-white border-vb-border focus-visible:ring-vb-primary/30" placeholder="••••••••" />
            </div>

            <Button type="submit" data-testid="login-submit-button" disabled={submitting} className="w-full h-12 bg-vb-primary hover:bg-vb-primary-hover text-white rounded-xl font-body">
              {submitting ? "Signing in…" : (<>Sign in <ArrowRight className="ml-2 w-4 h-4" strokeWidth={1.6} /></>)}
            </Button>
          </div>

          <p className="mt-8 text-sm text-vb-text-muted font-body">
            New to Vitabitz?{" "}
            <Link to="/register" data-testid="login-to-register-link" className="text-vb-primary font-medium underline-offset-4 hover:underline">Create an account</Link>
          </p>

          <div className="mt-8 p-4 rounded-xl bg-vb-surface border border-vb-border">
            <p className="text-xs font-body text-vb-text-muted">
              <span className="uppercase tracking-[0.2em]">Admin demo</span><br />
              admin@vitabitz.com · admin123
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}
