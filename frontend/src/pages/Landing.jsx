import { Link } from "react-router-dom";
import { Button } from "../components/ui/button";
import { Leaf, MapPin, Users, ShieldCheck, FileSpreadsheet, ArrowRight, Sprout } from "lucide-react";

const HERO_IMG = "https://images.unsplash.com/photo-1642339800099-921df1a0a958?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NTYxODd8MHwxfHNlYXJjaHwyfHxoZWFsdGh5JTIwZm9vZCUyMGJvd2x8ZW58MHx8fHwxNzc3MzYyODg4fDA&ixlib=rb-4.1.0&q=85";
const FEAT1 = "https://images.unsplash.com/photo-1625926947483-f00340a198dd?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1NzV8MHwxfHNlYXJjaHwxfHxudXRyaXRpb24lMjB3ZWxsbmVzcyUyMHBsYW50fGVufDB8fHx8MTc3NzM3OTk2NHww&ixlib=rb-4.1.0&q=85";
const FEAT2 = "https://images.unsplash.com/photo-1666819691822-29a09f0992e5?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NTYxODd8MHwxfHNlYXJjaHwxfHxoZWFsdGh5JTIwZm9vZCUyMGJvd2x8ZW58MHx8fHwxNzc3MzYyODg4fDA&ixlib=rb-4.1.0&q=85";

function Nav() {
  return (
    <header className="sticky top-0 z-30 backdrop-blur-xl bg-[#F9F8F3]/70 border-b border-vb-border/60">
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
        <Link to="/" data-testid="brand-logo" className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-full bg-vb-primary flex items-center justify-center">
            <Sprout className="w-4 h-4 text-vb-bg" strokeWidth={1.8} />
          </span>
          <span className="font-display text-xl tracking-tight text-vb-text">Vitabitz</span>
          <span className="text-xs uppercase tracking-[0.2em] text-vb-text-muted ml-1 font-body">Nutrition</span>
        </Link>
        <nav className="hidden md:flex items-center gap-8 text-sm font-body text-vb-text-muted">
          <a href="#features" data-testid="nav-features" className="hover:text-vb-text transition">Features</a>
          <a href="#workflow" data-testid="nav-workflow" className="hover:text-vb-text transition">How it works</a>
          <a href="#about" data-testid="nav-about" className="hover:text-vb-text transition">About</a>
        </nav>
        <div className="flex items-center gap-3">
          <Link to="/login" data-testid="nav-login-link" className="text-sm font-body text-vb-text hover:text-vb-primary transition">Login</Link>
          <Link to="/register" data-testid="nav-register-cta">
            <Button className="bg-vb-primary hover:bg-vb-primary-hover text-white rounded-full px-5 h-10 font-body">
              Get Started
            </Button>
          </Link>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="max-w-7xl mx-auto px-6 pt-16 pb-24 grid lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-7 animate-fade-up">
          <div className="inline-flex items-center gap-2 bg-vb-surface border border-vb-border px-3 py-1.5 rounded-full mb-6">
            <Leaf className="w-3.5 h-3.5 text-vb-primary" strokeWidth={1.6} />
            <span className="text-xs uppercase tracking-[0.2em] font-body text-vb-text-muted">Field-first CRM</span>
          </div>
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl tracking-tight leading-[1.02] text-vb-text">
            Collect medical
            <br />
            details from the field,
            <br />
            <span className="italic text-vb-primary">city by city.</span>
          </h1>
          <p className="mt-6 text-base sm:text-lg leading-relaxed text-vb-text-muted max-w-xl font-body">
            A purpose-built data collection workspace for Vitabitz Nutrition.
            Your salesmen capture vitals, conditions, and contact details offline —
            you get a clean, searchable record for every patient and every city.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-4">
            <Link to="/register" data-testid="hero-primary-cta">
              <Button className="bg-vb-primary hover:bg-vb-primary-hover text-white rounded-full h-12 px-7 font-body text-sm">
                Start collecting today
                <ArrowRight className="ml-2 w-4 h-4" strokeWidth={1.6} />
              </Button>
            </Link>
            <Link to="/login" data-testid="hero-secondary-cta" className="text-sm font-body text-vb-text underline-offset-4 hover:underline">
              Already on board? Login →
            </Link>
          </div>
          <div className="mt-12 flex items-center gap-8 text-xs font-body uppercase tracking-[0.2em] text-vb-text-muted">
            <div data-testid="trust-1">Salesman tracking</div>
            <div className="w-px h-4 bg-vb-border" />
            <div data-testid="trust-2">CSV exports</div>
            <div className="w-px h-4 bg-vb-border" />
            <div data-testid="trust-3">Role based access</div>
          </div>
        </div>
        <div className="lg:col-span-5 relative">
          <div className="aspect-[4/5] w-full rounded-[2rem] overflow-hidden border border-vb-border shadow-[0_8px_40px_rgba(85,122,70,0.12)]">
            <img src={HERO_IMG} alt="Healthy nutrition bowl" className="w-full h-full object-cover" />
          </div>
          <div className="absolute -bottom-6 -left-6 bg-white border border-vb-border rounded-2xl p-5 w-60 shadow-[0_8px_24px_rgba(85,122,70,0.08)]">
            <div className="text-xs uppercase tracking-[0.2em] text-vb-text-muted font-body">Today</div>
            <div className="font-display text-3xl text-vb-text mt-1">128</div>
            <div className="text-xs text-vb-text-muted font-body">records added across 14 cities</div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Features() {
  return (
    <section id="features" className="bg-vb-surface/60 border-y border-vb-border/60 py-24">
      <div className="max-w-7xl mx-auto px-6">
        <div className="max-w-2xl">
          <span className="text-xs uppercase tracking-[0.2em] text-vb-primary font-body">What you get</span>
          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl tracking-tight text-vb-text mt-3">
            Built for salesmen on the move,
            <br />designed for the back office.
          </h2>
        </div>

        <div className="mt-14 grid md:grid-cols-6 gap-6">
          <div className="md:col-span-3 bg-white rounded-2xl border border-vb-border p-8 hover:-translate-y-1 transition" data-testid="feature-city-wise">
            <MapPin className="w-6 h-6 text-vb-primary" strokeWidth={1.5} />
            <h3 className="font-display text-2xl mt-4 text-vb-text">City-wise organisation</h3>
            <p className="text-sm leading-relaxed text-vb-text-muted mt-3 font-body">
              Every record is geo-tagged by city. Filter, search, and export by location in a single click.
            </p>
          </div>
          <div className="md:col-span-3 rounded-2xl overflow-hidden border border-vb-border relative h-64" data-testid="feature-image-1">
            <img src={FEAT1} alt="Nutrition" className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-vb-text/50 to-transparent" />
            <div className="absolute bottom-6 left-6 text-white">
              <div className="text-xs uppercase tracking-[0.2em] font-body">Health data</div>
              <div className="font-display text-2xl">Captured with care</div>
            </div>
          </div>

          <div className="md:col-span-2 bg-white rounded-2xl border border-vb-border p-8" data-testid="feature-salesman">
            <Users className="w-6 h-6 text-vb-secondary" strokeWidth={1.5} />
            <h3 className="font-display text-xl mt-4 text-vb-text">Salesman tracking</h3>
            <p className="text-sm leading-relaxed text-vb-text-muted mt-2 font-body">Performance reports per salesman, automatically.</p>
          </div>
          <div className="md:col-span-2 bg-white rounded-2xl border border-vb-border p-8" data-testid="feature-secure">
            <ShieldCheck className="w-6 h-6 text-vb-primary" strokeWidth={1.5} />
            <h3 className="font-display text-xl mt-4 text-vb-text">Secure records</h3>
            <p className="text-sm leading-relaxed text-vb-text-muted mt-2 font-body">Role-based access for admins and field reps.</p>
          </div>
          <div className="md:col-span-2 bg-white rounded-2xl border border-vb-border p-8" data-testid="feature-export">
            <FileSpreadsheet className="w-6 h-6 text-vb-secondary" strokeWidth={1.5} />
            <h3 className="font-display text-xl mt-4 text-vb-text">CSV exports</h3>
            <p className="text-sm leading-relaxed text-vb-text-muted mt-2 font-body">One click, full history. Hand off to analytics anytime.</p>
          </div>
        </div>
      </div>
    </section>
  );
}

function Workflow() {
  const steps = [
    { n: "01", t: "Salesman logs in", d: "Each rep gets their own dashboard with the records they personally collected." },
    { n: "02", t: "Capture in the field", d: "A clean form for personal info, vitals, conditions, medications and notes." },
    { n: "03", t: "Admin gets the picture", d: "City-level breakdowns, top performers, and master tables — all in one place." },
  ];
  return (
    <section id="workflow" className="py-24">
      <div className="max-w-7xl mx-auto px-6">
        <div className="grid lg:grid-cols-12 gap-12">
          <div className="lg:col-span-4">
            <span className="text-xs uppercase tracking-[0.2em] text-vb-primary font-body">How it works</span>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl tracking-tight text-vb-text mt-3 leading-tight">
              From a knock on the door
              <br /><span className="italic">to a clean spreadsheet.</span>
            </h2>
            <div className="mt-8 rounded-2xl overflow-hidden border border-vb-border">
              <img src={FEAT2} alt="Workflow" className="w-full h-56 object-cover" />
            </div>
          </div>
          <div className="lg:col-span-8 space-y-3">
            {steps.map((s) => (
              <div key={s.n} data-testid={`step-${s.n}`} className="bg-white border border-vb-border rounded-2xl p-8 flex gap-8 items-start hover:border-vb-primary/40 transition">
                <div className="font-display text-4xl text-vb-primary tabular-nums">{s.n}</div>
                <div>
                  <div className="font-display text-2xl text-vb-text">{s.t}</div>
                  <p className="text-sm text-vb-text-muted leading-relaxed font-body mt-2 max-w-xl">{s.d}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function CTA() {
  return (
    <section id="about" className="py-20">
      <div className="max-w-5xl mx-auto px-6">
        <div className="rounded-3xl bg-vb-text text-vb-bg p-12 md:p-16 relative overflow-hidden">
          <div className="absolute inset-0 opacity-[0.06] bg-[radial-gradient(circle_at_top_right,#557A46,transparent_60%)]" />
          <div className="relative">
            <span className="text-xs uppercase tracking-[0.2em] text-vb-bg/60 font-body">Ready when you are</span>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl mt-3 leading-tight">
              Bring your field operations
              <br />into one calm workspace.
            </h2>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link to="/register" data-testid="footer-cta-register">
                <Button className="bg-vb-bg hover:bg-white text-vb-text rounded-full h-12 px-7 font-body">Create your account</Button>
              </Link>
              <Link to="/login" data-testid="footer-cta-login">
                <Button variant="outline" className="border-vb-bg/30 bg-transparent text-vb-bg hover:bg-vb-bg/10 rounded-full h-12 px-7 font-body">Sign in</Button>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-vb-border">
      <div className="max-w-7xl mx-auto px-6 py-10 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2 font-body text-sm text-vb-text-muted">
          <Sprout className="w-4 h-4 text-vb-primary" strokeWidth={1.6} />
          <span>Vitabitz Nutrition · {new Date().getFullYear()}</span>
        </div>
        <div className="flex items-center gap-6 text-xs uppercase tracking-[0.2em] font-body text-vb-text-muted">
          <span>Privacy</span>
          <span>Terms</span>
          <span>Support</span>
        </div>
      </div>
    </footer>
  );
}

export default function Landing() {
  return (
    <div className="min-h-screen bg-vb-bg" data-testid="landing-page">
      <Nav />
      <Hero />
      <Features />
      <Workflow />
      <CTA />
      <Footer />
    </div>
  );
}
