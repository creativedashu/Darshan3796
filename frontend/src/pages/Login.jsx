import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { toast } from "sonner";
import { Sprout, ArrowRight } from "lucide-react";

const SIDE_IMG = "https://images.unsplash.com/photo-1625926947483-f00340a198dd?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1NzV8MHwxfHNlYXJjaHwxfHxudXRyaXRpb24lMjB3ZWxsbmVzcyUyMHBsYW50fGVufDB8fHx8MTc3NzM3OTk2NHww&ixlib=rb-4.1.0&q=85";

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
        <img src={SIDE_IMG} alt="Vitabitz" className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0 bg-vb-text/50" />
        <div className="absolute inset-0 p-12 flex flex-col justify-between text-vb-bg">
          <Link to="/" className="flex items-center gap-2" data-testid="login-brand-link">
            <span className="w-8 h-8 rounded-full bg-vb-bg flex items-center justify-center">
              <Sprout className="w-4 h-4 text-vb-primary" strokeWidth={1.8} />
            </span>
            <span className="font-display text-xl">Vitabitz</span>
          </Link>
          <div>
            <h2 className="font-display text-4xl leading-tight">A calm CRM for the field.</h2>
            <p className="font-body text-sm mt-3 text-vb-bg/80 max-w-md">Track every patient, every city, every salesman — in one private workspace.</p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center p-8 md:p-12">
        <form onSubmit={handle} className="w-full max-w-sm" data-testid="login-form">
          <div className="md:hidden mb-8">
            <Link to="/" className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-full bg-vb-primary flex items-center justify-center">
                <Sprout className="w-3.5 h-3.5 text-vb-bg" strokeWidth={1.8} />
              </span>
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
