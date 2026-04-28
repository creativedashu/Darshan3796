import { Link } from "react-router-dom";
import { Button } from "../components/ui/button";
import { ArrowRight, Sparkles, Moon, Baby, Pill, ShieldCheck, Truck, Star, MapPin, Users, FileSpreadsheet } from "lucide-react";

const SLIDE = "https://vitabitz.com/cdn/shop/files/Slide1_jpg.jpg?v=1773142420&width=1920";
const BIOTIN = "https://vitabitz.com/cdn/shop/files/Slide1Biotin_jpg.jpg?v=1772513632&width=800";
const MELATONIN = "https://vitabitz.com/cdn/shop/files/Slide1Melatonin_jpg_2f7c233d-63f4-4b3f-886a-6191a3c853e1.jpg?v=1772778155&width=800";
const KIDS = "https://vitabitz.com/cdn/shop/files/Slide1KidsMultiVitaminGummies_jpg.jpg?v=1772513731&width=800";
const MAGNESIUM = "https://vitabitz.com/cdn/shop/files/Slide1UltimateRest_RestoreDuo_jpg_b7606fdc-daf9-4ebe-aa7d-29d644f8925b.jpg?v=1772777751&width=800";

function Logo({ className = "" }) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <span className="w-9 h-9 rounded-full bg-vb-primary flex items-center justify-center">
        <span className="font-display text-vb-bg text-lg font-bold leading-none">V</span>
      </span>
      <div className="leading-tight">
        <div className="font-display text-xl tracking-tight text-vb-text">Vitabitz</div>
        <div className="text-[9px] uppercase tracking-[0.25em] text-vb-text-muted font-body -mt-0.5">CRM · Sales OS</div>
      </div>
    </div>
  );
}

function Nav() {
  return (
    <header className="sticky top-0 z-30 backdrop-blur-xl bg-[#F9F8F3]/75 border-b border-vb-border/60">
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
        <Link to="/" data-testid="brand-logo"><Logo /></Link>
        <nav className="hidden md:flex items-center gap-8 text-sm font-body text-vb-text-muted">
          <a href="#products" data-testid="nav-products" className="hover:text-vb-text transition">Products</a>
          <a href="#workflow" data-testid="nav-workflow" className="hover:text-vb-text transition">Workflow</a>
          <a href="#features" data-testid="nav-features" className="hover:text-vb-text transition">Features</a>
        </nav>
        <div className="flex items-center gap-3">
          <Link to="/login" data-testid="nav-login-link" className="text-sm font-body text-vb-text hover:text-vb-primary transition">Login</Link>
          <Link to="/register" data-testid="nav-register-cta">
            <Button className="bg-vb-primary hover:bg-vb-primary-hover text-white rounded-full px-5 h-10 font-body">Get Started</Button>
          </Link>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="relative">
      <div className="max-w-7xl mx-auto px-6 pt-14 pb-20 grid lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-7 animate-fade-up">
          <div className="inline-flex items-center gap-2 bg-vb-surface border border-vb-border px-3 py-1.5 rounded-full mb-6">
            <Sparkles className="w-3.5 h-3.5 text-vb-primary" strokeWidth={1.6} />
            <span className="text-xs uppercase tracking-[0.2em] font-body text-vb-text-muted">India's Leading Wellness Brand</span>
          </div>
          <h1 className="font-display text-4xl sm:text-5xl lg:text-[64px] tracking-tight leading-[1.02] text-vb-text">
            From the Vitabitz shelf
            <br />
            to every medical store —
            <br />
            <span className="italic text-vb-primary">tracked, city by city.</span>
          </h1>
          <p className="mt-6 text-base sm:text-lg leading-relaxed text-vb-text-muted max-w-xl font-body">
            A field-sales workspace built for the Vitabitz team. Salesmen log every
            chemist visit — products supplied, order value, payment status — and the
            office sees performance across cities in real time.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-4">
            <Link to="/register" data-testid="hero-primary-cta">
              <Button className="bg-vb-primary hover:bg-vb-primary-hover text-white rounded-full h-12 px-7 font-body">
                Start logging visits <ArrowRight className="ml-2 w-4 h-4" strokeWidth={1.6} />
              </Button>
            </Link>
            <Link to="/login" data-testid="hero-secondary-cta" className="text-sm font-body text-vb-text underline-offset-4 hover:underline">
              Salesman login →
            </Link>
          </div>
          <div className="mt-12 grid grid-cols-3 gap-6 max-w-md">
            <div data-testid="trust-1">
              <div className="font-display text-2xl text-vb-text">5+</div>
              <div className="text-xs uppercase tracking-[0.18em] text-vb-text-muted font-body mt-1">SKUs tracked</div>
            </div>
            <div data-testid="trust-2">
              <div className="font-display text-2xl text-vb-text">All-India</div>
              <div className="text-xs uppercase tracking-[0.18em] text-vb-text-muted font-body mt-1">Coverage</div>
            </div>
            <div data-testid="trust-3">
              <div className="font-display text-2xl text-vb-text flex items-center gap-1">4.8 <Star className="w-4 h-4 fill-vb-secondary text-vb-secondary" /></div>
              <div className="text-xs uppercase tracking-[0.18em] text-vb-text-muted font-body mt-1">Customer rating</div>
            </div>
          </div>
        </div>
        <div className="lg:col-span-5 relative">
          <div className="aspect-[4/5] w-full rounded-[2rem] overflow-hidden border border-vb-border shadow-[0_8px_40px_rgba(85,122,70,0.12)] bg-vb-surface">
            <img src={SLIDE} alt="Vitabitz wellness gummies" className="w-full h-full object-cover" />
          </div>
          <div className="absolute -bottom-6 -left-6 bg-white border border-vb-border rounded-2xl p-5 w-64 shadow-[0_8px_24px_rgba(85,122,70,0.08)]">
            <div className="text-xs uppercase tracking-[0.2em] text-vb-text-muted font-body">Today</div>
            <div className="font-display text-3xl text-vb-text mt-1">₹ 48,200</div>
            <div className="text-xs text-vb-text-muted font-body">collected from 22 outlets in Mumbai</div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Products() {
  const list = [
    { img: BIOTIN, name: "Biotin 3-in-1 Gummies", tag: "Hair · Skin · Nails", icon: Sparkles },
    { img: MELATONIN, name: "Melatonin Ashwagandha", tag: "Sleep · Stress Relief", icon: Moon },
    { img: KIDS, name: "Kids Multivitamin", tag: "Growth · Immunity", icon: Baby },
    { img: MAGNESIUM, name: "Magnesium Glycinate", tag: "Recovery · Calm", icon: Pill },
  ];
  return (
    <section id="products" className="bg-vb-surface/60 border-y border-vb-border/60 py-24">
      <div className="max-w-7xl mx-auto px-6">
        <div className="flex flex-wrap items-end justify-between gap-6 mb-12">
          <div className="max-w-xl">
            <span className="text-xs uppercase tracking-[0.2em] text-vb-primary font-body">Our SKUs in the field</span>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl tracking-tight text-vb-text mt-3 leading-tight">
              Every gummy. Every store.
              <br /><span className="italic">Every transaction.</span>
            </h2>
          </div>
          <p className="text-sm text-vb-text-muted font-body max-w-sm">
            Each visit is tagged with the products supplied. The dashboard rolls them up by SKU, city and salesman.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {list.map((p) => (
            <div key={p.name} data-testid={`product-${p.name.split(" ")[0].toLowerCase()}`}
              className="group bg-white rounded-2xl border border-vb-border overflow-hidden hover:-translate-y-1 transition">
              <div className="aspect-square bg-vb-muted overflow-hidden">
                <img src={p.img} alt={p.name} className="w-full h-full object-cover group-hover:scale-105 transition duration-500" />
              </div>
              <div className="p-5">
                <div className="flex items-center gap-2">
                  <p.icon className="w-4 h-4 text-vb-primary" strokeWidth={1.6} />
                  <span className="text-[10px] uppercase tracking-[0.2em] text-vb-text-muted font-body">{p.tag}</span>
                </div>
                <div className="font-display text-lg text-vb-text mt-2 leading-snug">{p.name}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Features() {
  return (
    <section id="features" className="py-24">
      <div className="max-w-7xl mx-auto px-6">
        <div className="max-w-2xl mb-14">
          <span className="text-xs uppercase tracking-[0.2em] text-vb-primary font-body">What the CRM does</span>
          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl tracking-tight text-vb-text mt-3">
            Built for the Vitabitz field team.
          </h2>
        </div>

        <div className="grid md:grid-cols-6 gap-5">
          <div className="md:col-span-3 bg-white rounded-2xl border border-vb-border p-8 hover:-translate-y-1 transition" data-testid="feature-outlets">
            <MapPin className="w-6 h-6 text-vb-primary" strokeWidth={1.5} />
            <h3 className="font-display text-2xl mt-4 text-vb-text">Medical-store database</h3>
            <p className="text-sm leading-relaxed text-vb-text-muted mt-3 font-body">
              Capture chemist name, owner, GST, address — all city-tagged and instantly searchable.
            </p>
          </div>
          <div className="md:col-span-3 bg-vb-text text-vb-bg rounded-2xl p-8 relative overflow-hidden" data-testid="feature-payments">
            <div className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-vb-primary/30 blur-3xl" />
            <FileSpreadsheet className="w-6 h-6 text-vb-bg/80" strokeWidth={1.5} />
            <h3 className="font-display text-2xl mt-4">Order value & dues</h3>
            <p className="text-sm leading-relaxed text-vb-bg/70 mt-3 font-body">
              Mark each visit as Paid · Pending · Partial. The dashboard totals receivables in real time.
            </p>
          </div>
          <div className="md:col-span-2 bg-white rounded-2xl border border-vb-border p-8" data-testid="feature-salesman">
            <Users className="w-6 h-6 text-vb-secondary" strokeWidth={1.5} />
            <h3 className="font-display text-xl mt-4 text-vb-text">Salesman tracking</h3>
            <p className="text-sm leading-relaxed text-vb-text-muted mt-2 font-body">Performance, city coverage and order value — automatic, per rep.</p>
          </div>
          <div className="md:col-span-2 bg-white rounded-2xl border border-vb-border p-8" data-testid="feature-secure">
            <ShieldCheck className="w-6 h-6 text-vb-primary" strokeWidth={1.5} />
            <h3 className="font-display text-xl mt-4 text-vb-text">Role-based access</h3>
            <p className="text-sm leading-relaxed text-vb-text-muted mt-2 font-body">Salesmen see their own. Admin sees the full network.</p>
          </div>
          <div className="md:col-span-2 bg-white rounded-2xl border border-vb-border p-8" data-testid="feature-export">
            <Truck className="w-6 h-6 text-vb-secondary" strokeWidth={1.5} />
            <h3 className="font-display text-xl mt-4 text-vb-text">CSV exports</h3>
            <p className="text-sm leading-relaxed text-vb-text-muted mt-2 font-body">Hand-off-ready file for accounts, distribution, or analytics.</p>
          </div>
        </div>
      </div>
    </section>
  );
}

function Workflow() {
  const steps = [
    { n: "01", t: "Salesman visits the chemist", d: "Walks into the medical store with a Vitabitz sample kit." },
    { n: "02", t: "Logs the visit on the spot", d: "Outlet name, owner, products supplied, quantity, order value, payment status." },
    { n: "03", t: "Office sees it instantly", d: "City-wise sales, top performers, pending dues — all in one dashboard." },
  ];
  return (
    <section id="workflow" className="py-24 bg-vb-surface/60 border-y border-vb-border/60">
      <div className="max-w-7xl mx-auto px-6">
        <div className="grid lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5">
            <span className="text-xs uppercase tracking-[0.2em] text-vb-primary font-body">How it works</span>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl tracking-tight text-vb-text mt-3 leading-tight">
              From a chemist's counter
              <br /><span className="italic">to a clean spreadsheet.</span>
            </h2>
            <p className="mt-5 text-vb-text-muted font-body leading-relaxed">
              No more WhatsApp screenshots or paper notes. Every Vitabitz visit
              becomes a structured record the moment it happens.
            </p>
          </div>
          <div className="lg:col-span-7 space-y-3">
            {steps.map((s) => (
              <div key={s.n} data-testid={`step-${s.n}`}
                className="bg-white border border-vb-border rounded-2xl p-8 flex gap-8 items-start hover:border-vb-primary/40 transition">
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
    <section className="py-20">
      <div className="max-w-5xl mx-auto px-6">
        <div className="rounded-3xl bg-vb-text text-vb-bg p-12 md:p-16 relative overflow-hidden">
          <div className="absolute -right-20 -top-20 w-80 h-80 rounded-full bg-vb-primary/20 blur-3xl" />
          <div className="relative">
            <span className="text-xs uppercase tracking-[0.2em] text-vb-bg/60 font-body">Ready when you are</span>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl mt-3 leading-tight">
              Bring your Vitabitz field operations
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
          <span className="w-5 h-5 rounded-full bg-vb-primary flex items-center justify-center text-vb-bg text-[10px] font-bold">V</span>
          <span>Vitabitz Sales CRM · {new Date().getFullYear()}</span>
        </div>
        <div className="flex items-center gap-6 text-xs uppercase tracking-[0.2em] font-body text-vb-text-muted">
          <a href="https://vitabitz.com" target="_blank" rel="noreferrer" className="hover:text-vb-text">vitabitz.com</a>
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
      <Products />
      <Features />
      <Workflow />
      <CTA />
      <Footer />
    </div>
  );
}
