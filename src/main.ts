import './style.css';

type ServiceCategory = 'Tax' | 'Accounting' | 'Compliance' | 'Corporate';
type Service = {
  key: string;
  title: string;
  short: string;
  priceFrom: number;
  category: ServiceCategory;
  details: string[];
};
type Partner = {
  id: number;
  name: string;
  website: string;
  category: string;
  logo_url: string;
};
type Faq = {
  id: number;
  question: string;
  answer: string;
  tags: string;
};

const services: Service[] = [
  { key: 'tax', title: 'Tax Planning and Strategies', short: 'Tax optimization, return filing readiness, and compliance strategy.', priceFrom: 120, category: 'Tax', details: ['Calculating business tax obligations accurately', 'Finding legal ways to reduce tax liability', 'Preparing and filing returns with ZIMRA', 'Tax-efficient structuring guidance', 'Tax law change and deadline monitoring'] },
  { key: 'bookkeeping', title: 'Bookkeeping & Accounting', short: 'Daily records, reconciliations, ledgers, and receivable/payable control.', priceFrom: 90, category: 'Accounting', details: ['Daily recording of income and expenses', 'Bank statement reconciliation', 'General ledger maintenance', 'Trial balance preparation', 'Accounts payable and receivable tracking'] },
  { key: 'registration', title: 'Company Registrations', short: 'Business registration and incorporation support from start to finish.', priceFrom: 180, category: 'Corporate', details: ['New business registration support (CIPRO/CIPA)', 'Business structure advisory (Pvt Ltd, Sole Trader, etc.)', 'Incorporation document preparation and filing', 'Share certificate issuance process', 'Company register setup and maintenance'] },
  { key: 'praz', title: 'PRAZ Registration & Renewals', short: 'Tender compliance support for government procurement readiness.', priceFrom: 130, category: 'Compliance', details: ['PRAZ registration guidance and submission', 'Tender participation readiness', 'Annual PRAZ renewal tracking', 'Procurement compliance support'] },
  { key: 'payroll', title: 'Payroll & Compliance', short: 'Accurate payroll processing with PAYE/NSSA and labour compliance.', priceFrom: 150, category: 'Compliance', details: ['Salary, overtime, and deduction calculations', 'PAYE and NSSA processing', 'Payslip generation workflows', 'Payroll return submission readiness', 'Labour law compliance checks'] },
  { key: 'statements', title: 'Financial Statements', short: 'Complete statement preparation for audits, loans, and investor reporting.', priceFrom: 200, category: 'Accounting', details: ['Income statement preparation', 'Balance sheet preparation', 'Cash flow statement preparation', 'Bank loan and investor reporting packs'] },
];

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('Unable to render app');

const THEME_KEY = 'able-theme';
const ACCESS_TOKEN_KEY = 'able-access-token';
const REFRESH_TOKEN_KEY = 'able-refresh-token';
const escapeHtml = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const getPath = () => window.location.pathname.replace(/\/+$/, '') || '/';
const applyTheme = (theme: 'dark' | 'light') => {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(THEME_KEY, theme);
};
applyTheme((localStorage.getItem(THEME_KEY) as 'dark' | 'light') ?? 'dark');

const navActiveClass = (path: string, target: string) => (path === target || (target !== '/' && path.startsWith(target)) ? 'active' : '');
const navigate = (path: string) => {
  window.history.pushState({}, '', path);
  renderRoute();
};

const getAccessToken = () => localStorage.getItem(ACCESS_TOKEN_KEY) ?? '';
const getRefreshToken = () => localStorage.getItem(REFRESH_TOKEN_KEY) ?? '';
const refreshAccessToken = async () => {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return false;
  const response = await fetch('/api/admin-refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken }) });
  if (!response.ok) return false;
  const data = (await response.json()) as { accessToken: string };
  localStorage.setItem(ACCESS_TOKEN_KEY, data.accessToken);
  return true;
};
const authedFetch = async (url: string, init: RequestInit = {}) => {
  const headers = new Headers(init.headers);
  if (getAccessToken()) headers.set('Authorization', `Bearer ${getAccessToken()}`);
  let response = await fetch(url, { ...init, headers });
  if (response.status !== 401) return response;
  const refreshed = await refreshAccessToken();
  if (!refreshed) return response;
  const retriedHeaders = new Headers(init.headers);
  retriedHeaders.set('Authorization', `Bearer ${getAccessToken()}`);
  response = await fetch(url, { ...init, headers: retriedHeaders });
  return response;
};

const breadcrumb = (path: string) => {
  const parts = path.split('/').filter(Boolean);
  const items = [{ label: 'Home', href: '/' }];
  if (parts[0] === 'services') {
    items.push({ label: 'Services', href: '/services' });
    if (parts[1]) {
      const service = services.find((s) => s.key === parts[1]);
      items.push({ label: service?.title ?? 'Detail', href: path });
    }
  } else if (parts[0] === 'contact') {
    items.push({ label: 'Contact', href: '/contact' });
  } else if (parts[0] === 'booking') {
    items.push({ label: 'Booking', href: '/booking' });
  } else if (parts[0] === 'admin') {
    items.push({ label: 'Admin', href: '/admin' });
  }
  return `<nav class="breadcrumb">${items.map((item, idx) => (idx === items.length - 1 ? `<span>${item.label}</span>` : `<a href="${item.href}" data-nav="1">${item.label}</a>`)).join('<span class="sep">/</span>')}</nav>`;
};

const appShell = (path: string, content: string) => `
  <header class="nav-shell">
    <a class="brand" href="/" data-nav="1"><span class="brand-mark">A</span><span><strong>Able Accounting</strong><small>Modern Accounting Platform</small></span></a>
    <nav class="future-nav">
      <a class="${navActiveClass(path, '/')}" href="/" data-nav="1">Home</a>
      <a class="${navActiveClass(path, '/services')}" href="/services" data-nav="1">Services</a>
      <a class="${navActiveClass(path, '/booking')}" href="/booking" data-nav="1">Booking</a>
      <a class="${navActiveClass(path, '/contact')}" href="/contact" data-nav="1">Contact</a>
      <a class="${navActiveClass(path, '/admin')}" href="/admin" data-nav="1">Admin</a>
    </nav>
    <div class="nav-actions">
      <button class="theme-btn" id="theme-toggle" type="button">Theme</button>
      <button class="menu-btn" id="menu-btn" type="button">Menu</button>
    </div>
  </header>
  <main class="route-fade">${breadcrumb(path)}${content}</main>
  <footer class="footer">Able Accounting & Consulting • Harare, Zimbabwe</footer>
  <button class="chat-toggle" id="chat-toggle" type="button">LiveChat</button>
  <section class="chat-panel hidden" id="chat-panel">
    <h3>LiveChat Assistant</h3>
    <div class="chat-log" id="chat-log"><p><strong>Assistant:</strong> Ask me about Able Accounting services, tax, compliance, or business basics.</p></div>
    <form id="chat-form" class="chat-form">
      <input id="chat-input" type="text" placeholder="Type your question..." required>
      <button class="btn primary" type="submit">Send</button>
    </form>
  </section>
`;

const marquee = () => `<div class="marquee"><div class="marquee-track">Able Accounting • Tax Planning • Bookkeeping • Company Registrations • PRAZ Renewals • Payroll Compliance • Financial Statements • Strategic Business Support •</div></div>`;
const partnersSection = (partners: Partner[]) => `
  <section class="page-section">
    <h2>Partnering Companies</h2>
    <p class="lead">Trusted collaborators supporting business transformation.</p>
    <div class="stats-grid">
      ${partners
        .map(
          (partner) => `
          <article>
            <h3>${partner.name}</h3>
            <p>${partner.category || 'Partner'}</p>
            ${partner.website ? `<a class="btn" href="${escapeHtml(partner.website)}" target="_blank" rel="noreferrer">Visit</a>` : ''}
          </article>`,
        )
        .join('')}
    </div>
  </section>
`;

const homePage = (partners: Partner[]) => `
  ${marquee()}
  <section class="hero-modern">
    <div>
      <p class="kicker">Trusted Accounting Partner</p>
      <h1>Advanced financial operations for growing businesses.</h1>
      <p>From tax planning to payroll compliance, we deliver fast, accurate, and modern finance workflows with technology-enabled support.</p>
      <div class="hero-actions">
        <a class="btn primary" href="/services" data-nav="1">Explore Services</a>
        <a class="btn" href="/contact" data-nav="1">Request Consultation</a>
      </div>
    </div>
    <img src="/flyer-guide.png" alt="Able Accounting brochure">
  </section>
  <section class="page-section">
    <h2>Why clients choose Able</h2>
    <div class="stats-grid">
      <article><h3>Accurate</h3><p>Reliable records, reconciliations, and statements.</p></article>
      <article><h3>Compliant</h3><p>ZIMRA, PRAZ, payroll, and legal-ready operations.</p></article>
      <article><h3>Strategic</h3><p>Tax-efficient structures and financial clarity.</p></article>
    </div>
  </section>
  <section class="page-section">
    <h2>Smart Service Planner</h2>
    <p class="lead">Select your business stage to get a recommended service stack.</p>
    <div class="filter-chips" id="planner-chips">
      <button class="filter-chip" type="button" data-stage="startup">Startup</button>
      <button class="filter-chip" type="button" data-stage="growing">Growing</button>
      <button class="filter-chip" type="button" data-stage="established">Established</button>
    </div>
    <p class="form-result" id="planner-result">Choose a stage to view recommendation.</p>
  </section>
  <section class="page-section">
    <h2>Instant Cost Estimator</h2>
    <p class="lead">Estimate your likely monthly package instantly.</p>
    <div class="contact-layout">
      <article class="panel-modern">
        <label>Employees <input id="est-employees" type="range" min="1" max="100" value="5"></label>
        <label>Compliance Complexity <input id="est-complexity" type="range" min="1" max="5" value="2"></label>
      </article>
      <article class="panel-modern">
        <h3>Estimate</h3>
        <p class="lead">Employees: <strong id="est-employees-value">5</strong></p>
        <p class="lead">Complexity: <strong id="est-complexity-value">2</strong></p>
        <h2 id="est-total">$270 / month</h2>
      </article>
    </div>
  </section>
  <section class="page-section">
    <h2>Live Demand Insights</h2>
    <p class="lead">Current inbound demand from your lead database.</p>
    <div class="stats-grid">
      <article><h3>Total Leads</h3><p id="insight-total">--</p></article>
      <article><h3>Tax</h3><p id="insight-tax">--</p></article>
      <article><h3>Bookkeeping</h3><p id="insight-bookkeeping">--</p></article>
      <article><h3>Payroll</h3><p id="insight-payroll">--</p></article>
    </div>
  </section>
  ${partnersSection(partners)}
`;

const serviceCard = (service: Service) => `<article class="service-card-modern" data-category="${service.category.toLowerCase()}" data-title="${escapeHtml(service.title)}" data-short="${escapeHtml(service.short)}" data-price="${service.priceFrom}"><h3>${service.title}</h3><p>${service.short}</p><div class="card-bottom"><span>From $${service.priceFrom}/month</span><a class="btn primary" href="/services/${service.key}" data-nav="1">View Details</a></div></article>`;
const servicesPage = () => `
  <section class="page-section">
    <h1>Our Services</h1>
    <p class="lead">Choose any service to view full details and submit a request instantly.</p>
    <div class="service-toolbar">
      <div class="filter-chips"><button class="filter-chip active" data-filter="all" type="button">All</button><button class="filter-chip" data-filter="tax" type="button">Tax</button><button class="filter-chip" data-filter="accounting" type="button">Accounting</button><button class="filter-chip" data-filter="compliance" type="button">Compliance</button><button class="filter-chip" data-filter="corporate" type="button">Corporate</button></div>
      <label class="search-wrap"><span>Search</span><input id="service-search" type="search" placeholder="Search services..."></label>
      <label class="search-wrap"><span>Sort</span><select id="service-sort"><option value="default">Default</option><option value="price-asc">Price: Low to High</option><option value="price-desc">Price: High to Low</option><option value="title-asc">Title: A-Z</option></select></label>
    </div>
    <div class="service-grid-modern">${services.map(serviceCard).join('')}</div>
    <p class="form-result hidden" id="service-empty-state">No services match your current filter.</p>
  </section>
`;
const serviceDetailPage = (service: Service) => `<section class="page-section"><a class="back-link" href="/services" data-nav="1">← Back to Services</a><h1>${service.title}</h1><p class="lead">${service.short}</p><div class="detail-layout"><article class="panel-modern"><h2>What is included</h2><ul>${service.details.map((d) => `<li>${d}</li>`).join('')}</ul></article><form class="panel-modern request-form" id="request-form"><h2>Request This Service</h2><label>Full Name <input required name="name" type="text"></label><label>Email <input required name="email" type="email" autocomplete="email"></label><label>Phone <input required name="phone" type="tel" pattern="^\\+?[0-9][0-9\\s\\-()]{7,19}$" title="Use a valid phone number, e.g. +263771652047"></label><label>Selected Service <input name="serviceLabel" value="${escapeHtml(service.title)}" readonly></label><label>Message <textarea name="message" rows="4"></textarea></label><button class="btn primary" type="submit">Request Service</button><p class="form-result" id="request-result">Your request is submitted to our team.</p></form></div></section>`;
const contactPage = () => `<section class="page-section"><h1>Contact Us</h1><p class="lead">Speak to our team for tailored accounting and compliance support.</p><div class="contact-layout"><article class="panel-modern"><h2>Office</h2><p>20 Culverwell Road, Arcadia, Harare</p><p>Phone: 0771 652 047</p><p>Email: ableconsultantzw@gmail.com</p><p>Website: www.ableconsulting.com</p><a class="btn" href="https://maps.google.com/?q=20+Culverwell+Road+Arcadia+Harare" target="_blank" rel="noreferrer">Open in Maps</a></article><form class="panel-modern request-form" id="contact-form"><h2>Send Message</h2><label>Full Name <input required name="name" type="text"></label><label>Email <input required name="email" type="email" autocomplete="email"></label><label>Phone <input required name="phone" type="tel" pattern="^\\+?[0-9][0-9\\s\\-()]{7,19}$" title="Use a valid phone number, e.g. +263771652047"></label><label>Service <select name="service" required>${services.map((s) => `<option value="${s.key}">${s.title}</option>`).join('')}</select></label><label>Message <textarea name="message" rows="4"></textarea></label><button class="btn primary" type="submit">Submit Inquiry</button><p class="form-result" id="contact-result">We will contact you shortly.</p></form></div></section>`;
const bookingPage = () => `<section class="page-section"><h1>Book Consultation</h1><p class="lead">Choose your date and available slot, then submit your details.</p><div class="contact-layout"><article class="panel-modern"><h2>Booking Process</h2><ul><li>Select your preferred date</li><li>Pick an available consultation slot</li><li>Submit details and receive confirmation</li><li>Our team will follow up with preparation notes</li></ul></article><form class="panel-modern request-form" id="booking-form"><h2>Reserve Your Slot</h2><label>Date <input required id="booking-date" name="date" type="date"></label><label>Available Slot <select required id="booking-slot" name="slot"><option value="">Select date first</option></select></label><label>Full Name <input required name="name" type="text"></label><label>Email <input required name="email" type="email" autocomplete="email"></label><label>Phone <input required name="phone" type="tel" pattern="^\\+?[0-9][0-9\\s\\-()]{7,19}$" title="Use a valid phone number, e.g. +263771652047"></label><label>Notes <textarea name="notes" rows="4"></textarea></label><button class="btn primary" type="submit">Reserve Slot</button><p class="form-result" id="booking-result">Choose date to load available slots.</p></form></div></section>`;
const adminPage = () => `<section class="page-section"><h1>Admin Portal</h1><p class="lead">Manage partnering companies and LiveChat knowledge base.</p><div class="contact-layout"><form class="panel-modern request-form" id="admin-login-form"><h2>Admin Login</h2><label>Email <input required type="email" name="email"></label><label>Password <input required type="password" name="password"></label><button class="btn primary" type="submit">Login</button><button class="btn" id="admin-logout" type="button">Logout</button><p class="form-result" id="admin-result">Login to manage admin content.</p></form><form class="panel-modern request-form" id="partner-form"><h2>Upload / Update Partner</h2><label>Company Name <input required name="name" type="text"></label><label>Website <input name="website" type="url" placeholder="https://..."></label><label>Category <input name="category" type="text" placeholder="Technology"></label><label>Logo URL <input name="logoUrl" type="url" placeholder="https://..."></label><button class="btn primary" type="submit">Save Partner</button><p class="form-result" id="partner-result">Use admin token to save partner companies.</p></form></div><div class="contact-layout"><form class="panel-modern request-form" id="faq-form"><h2>Add LiveChat FAQ</h2><label>Question <input required name="question" type="text" placeholder="What services do you provide?"></label><label>Answer <textarea required name="answer" rows="4"></textarea></label><label>Tags <input name="tags" type="text" placeholder="services,tax,payroll"></label><button class="btn primary" type="submit">Save FAQ</button><p class="form-result" id="faq-result">Use admin token to save FAQs.</p></form><article class="panel-modern"><h2>Current FAQs</h2><div class="faq-toolbar"><input id="faq-search" type="search" placeholder="Search FAQs..."><div class="faq-toolbar-actions"><button class="btn" id="faq-template" type="button">Template JSON</button><button class="btn" id="faq-export" type="button">Export JSON</button><label class="btn" for="faq-import-file">Import JSON</label><input id="faq-import-file" type="file" accept="application/json" class="hidden"></div></div><div id="admin-faq-list"></div></article></div><div class="page-section"><h2>Current Partners</h2><div id="admin-partners-list" class="stats-grid"></div></div></section>`;
const notFoundPage = () => `<section class="page-section"><h1>Page Not Found</h1><p class="lead">The page you requested does not exist.</p><a class="btn primary" href="/" data-nav="1">Go Home</a></section>`;

const submitLead = async (payload: Record<string, string>, selector: string) => {
  const result = document.querySelector<HTMLParagraphElement>(selector);
  if (!result) return;
  result.textContent = 'Sending request...';
  try {
    const response = await fetch('/api/leads', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    if (!response.ok) throw new Error('failed');
    const data = (await response.json()) as { whatsappUrl?: string };
    result.textContent = 'Request submitted successfully.';
    if (data.whatsappUrl) window.open(data.whatsappUrl, '_blank', 'noopener,noreferrer');
  } catch {
    result.textContent = 'Could not submit now. Please try again.';
  }
};

const setupLiveChat = () => {
  const toggle = document.querySelector<HTMLButtonElement>('#chat-toggle');
  const panel = document.querySelector<HTMLElement>('#chat-panel');
  const form = document.querySelector<HTMLFormElement>('#chat-form');
  const input = document.querySelector<HTMLInputElement>('#chat-input');
  const log = document.querySelector<HTMLDivElement>('#chat-log');
  toggle?.addEventListener('click', () => panel?.classList.toggle('hidden'));
  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!input || !log || !input.value.trim()) return;
    const q = input.value.trim();
    log.innerHTML += `<p><strong>You:</strong> ${escapeHtml(q)}</p>`;
    try {
      const response = await fetch('/api/chat-answer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: q }),
      });
      const data = response.ok
        ? ((await response.json()) as { answer: string; source?: string; faqId?: number; confidence?: number })
        : { answer: 'Sorry, I cannot access the knowledge base right now.' };
      const badge =
        data.source === 'faq'
          ? ` <small>(FAQ #${data.faqId ?? '-'}, confidence ${(Math.round((data.confidence ?? 0) * 100))}%)</small>`
          : '';
      log.innerHTML += `<p><strong>Assistant:</strong> ${escapeHtml(data.answer)}${badge}</p>`;
    } catch {
      log.innerHTML += `<p><strong>Assistant:</strong> ${escapeHtml('Could not fetch answer now. Please try again.')}</p>`;
    }
    input.value = '';
    log.scrollTop = log.scrollHeight;
  });
};

const bindGlobalNav = () => {
  document.querySelectorAll('a[data-nav="1"]').forEach((anchor) => {
    anchor.addEventListener('click', (event) => {
      event.preventDefault();
      navigate((event.currentTarget as HTMLAnchorElement).getAttribute('href') ?? '/');
    });
  });
  document.querySelector<HTMLButtonElement>('#theme-toggle')?.addEventListener('click', () => {
    applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
  });
  const menuBtn = document.querySelector<HTMLButtonElement>('#menu-btn');
  const nav = document.querySelector<HTMLElement>('.future-nav');
  menuBtn?.addEventListener('click', () => nav?.classList.toggle('open'));
  setupLiveChat();
};

const loadPartners = async (): Promise<Partner[]> => {
  try {
    const response = await fetch('/api/partners');
    if (!response.ok) return [];
    const data = (await response.json()) as { partners: Partner[] };
    return data.partners;
  } catch {
    return [];
  }
};

const bindPageActions = async (path: string) => {
  if (path === '/') {
    const plannerResult = document.querySelector<HTMLParagraphElement>('#planner-result');
    const recommendations: Record<string, string> = {
      startup: 'Recommended: Company Registration + Bookkeeping + Tax setup.',
      growing: 'Recommended: Bookkeeping + Payroll + Tax Planning + PRAZ readiness.',
      established: 'Recommended: Full package including Financial Statements and compliance audits.',
    };
    document.querySelectorAll<HTMLButtonElement>('#planner-chips button').forEach((button) => {
      button.addEventListener('click', () => {
        document.querySelectorAll('#planner-chips button').forEach((b) => b.classList.remove('active'));
        button.classList.add('active');
        if (plannerResult) plannerResult.textContent = recommendations[button.dataset.stage ?? 'startup'];
      });
    });

    const employees = document.querySelector<HTMLInputElement>('#est-employees');
    const complexity = document.querySelector<HTMLInputElement>('#est-complexity');
    const employeesValue = document.querySelector<HTMLElement>('#est-employees-value');
    const complexityValue = document.querySelector<HTMLElement>('#est-complexity-value');
    const total = document.querySelector<HTMLElement>('#est-total');
    const updateEstimator = () => {
      if (!employees || !complexity || !employeesValue || !complexityValue || !total) return;
      const emp = Number(employees.value);
      const comp = Number(complexity.value);
      const amount = 120 + emp * 12 + comp * 45;
      employeesValue.textContent = `${emp}`;
      complexityValue.textContent = `${comp}`;
      total.textContent = `$${amount} / month`;
    };
    employees?.addEventListener('input', updateEstimator);
    complexity?.addEventListener('input', updateEstimator);
    updateEstimator();

    try {
      const response = await fetch('/api/insights');
      if (response.ok) {
        const data = (await response.json()) as Record<string, number>;
        const set = (id: string, value: number) => {
          const el = document.querySelector<HTMLElement>(`#${id}`);
          if (el) el.textContent = `${value ?? 0}`;
        };
        set('insight-total', data.totalLeads ?? 0);
        set('insight-tax', data.tax ?? 0);
        set('insight-bookkeeping', data.bookkeeping ?? 0);
        set('insight-payroll', data.payroll ?? 0);
      }
    } catch {
      // Keep placeholders when insights are unavailable.
    }
  }

  if (path.startsWith('/services/')) {
    const key = path.split('/')[2] ?? '';
    const form = document.querySelector<HTMLFormElement>('#request-form');
    form?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const service = services.find((s) => s.key === key);
      if (!service) return;
      const fd = new FormData(form);
      await submitLead({ name: String(fd.get('name') ?? ''), email: String(fd.get('email') ?? ''), phone: String(fd.get('phone') ?? ''), service: service.key, message: String(fd.get('message') ?? '') }, '#request-result');
      form.reset();
    });
  }

  if (path === '/contact') {
    const form = document.querySelector<HTMLFormElement>('#contact-form');
    form?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const fd = new FormData(form);
      await submitLead({ name: String(fd.get('name') ?? ''), email: String(fd.get('email') ?? ''), phone: String(fd.get('phone') ?? ''), service: String(fd.get('service') ?? ''), message: String(fd.get('message') ?? '') }, '#contact-result');
      form.reset();
    });
  }

  if (path === '/booking') {
    const form = document.querySelector<HTMLFormElement>('#booking-form');
    const dateInput = document.querySelector<HTMLInputElement>('#booking-date');
    const slotSelect = document.querySelector<HTMLSelectElement>('#booking-slot');
    const result = document.querySelector<HTMLParagraphElement>('#booking-result');
    const renderSlots = (slots: string[]) => {
      if (!slotSelect) return;
      slotSelect.innerHTML = slots.length ? ['<option value="">Select a slot</option>', ...slots.map((s) => `<option value="${s}">${s}</option>`)].join('') : '<option value="">No slots available</option>';
    };
    const loadSlots = async (date: string) => {
      if (!result) return;
      result.textContent = 'Loading available slots...';
      const response = await fetch(`/api/slots?date=${encodeURIComponent(date)}`);
      if (!response.ok) return (result.textContent = 'Could not load slots.');
      const data = (await response.json()) as { slots: string[] };
      renderSlots(data.slots);
      result.textContent = data.slots.length ? 'Select one slot and submit booking.' : 'No slots left.';
    };
    dateInput?.addEventListener('change', () => {
      if (dateInput.value) void loadSlots(dateInput.value);
    });
    form?.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!form || !result) return;
      const fd = new FormData(form);
      const response = await fetch('/api/appointments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date: String(fd.get('date') ?? ''), slot: String(fd.get('slot') ?? ''), name: String(fd.get('name') ?? ''), email: String(fd.get('email') ?? ''), phone: String(fd.get('phone') ?? ''), notes: String(fd.get('notes') ?? '') }) });
      result.textContent = response.ok ? 'Booking successful.' : 'Booking failed. Try another slot.';
      if (response.ok) form.reset();
    });
  }

  if (path === '/services') {
    const chips = Array.from(document.querySelectorAll<HTMLButtonElement>('.filter-chip'));
    const search = document.querySelector<HTMLInputElement>('#service-search');
    const sort = document.querySelector<HTMLSelectElement>('#service-sort');
    const cards = Array.from(document.querySelectorAll<HTMLElement>('.service-card-modern'));
    const empty = document.querySelector<HTMLParagraphElement>('#service-empty-state');
    const grid = document.querySelector<HTMLElement>('.service-grid-modern');
    const params = new URLSearchParams(window.location.search);
    const category = (params.get('category') ?? 'all').toLowerCase();
    const q = params.get('q') ?? '';
    const sortValue = params.get('sort') ?? 'default';
    if (search) search.value = q;
    if (sort) sort.value = sortValue;
    const chip = chips.find((c) => c.dataset.filter === category);
    if (chip) {
      chips.forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
    }
    const syncUrl = () => {
      const activeChip = chips.find((c) => c.classList.contains('active'))?.dataset.filter ?? 'all';
      const next = new URLSearchParams();
      if (activeChip !== 'all') next.set('category', activeChip);
      if (search?.value.trim()) next.set('q', search.value.trim());
      if (sort?.value && sort.value !== 'default') next.set('sort', sort.value);
      const query = next.toString();
      window.history.replaceState({}, '', query ? `/services?${query}` : '/services');
    };
    const apply = () => {
      const activeChip = chips.find((c) => c.classList.contains('active'))?.dataset.filter ?? 'all';
      const term = (search?.value ?? '').toLowerCase().trim();
      const s = sort?.value ?? 'default';
      const sorted = [...cards];
      if (s === 'price-asc') sorted.sort((a, b) => Number(a.dataset.price ?? 0) - Number(b.dataset.price ?? 0));
      if (s === 'price-desc') sorted.sort((a, b) => Number(b.dataset.price ?? 0) - Number(a.dataset.price ?? 0));
      if (s === 'title-asc') sorted.sort((a, b) => String(a.dataset.title ?? '').localeCompare(String(b.dataset.title ?? '')));
      if (grid) sorted.forEach((card) => grid.appendChild(card));
      let count = 0;
      cards.forEach((card) => {
        const visible = (activeChip === 'all' || (card.dataset.category ?? '') === activeChip) && (term === '' || (card.dataset.title ?? '').toLowerCase().includes(term) || (card.dataset.short ?? '').toLowerCase().includes(term));
        card.classList.toggle('hidden', !visible);
        if (visible) count += 1;
      });
      empty?.classList.toggle('hidden', count > 0);
      syncUrl();
    };
    chips.forEach((c) => c.addEventListener('click', () => { chips.forEach((x) => x.classList.remove('active')); c.classList.add('active'); apply(); }));
    search?.addEventListener('input', apply);
    sort?.addEventListener('change', apply);
    apply();
  }

  if (path === '/admin') {
    const loginForm = document.querySelector<HTMLFormElement>('#admin-login-form');
    const logoutBtn = document.querySelector<HTMLButtonElement>('#admin-logout');
    const result = document.querySelector<HTMLParagraphElement>('#admin-result');
    const partnerForm = document.querySelector<HTMLFormElement>('#partner-form');
    const partnerResult = document.querySelector<HTMLParagraphElement>('#partner-result');
    const list = document.querySelector<HTMLDivElement>('#admin-partners-list');
    const faqForm = document.querySelector<HTMLFormElement>('#faq-form');
    const faqResult = document.querySelector<HTMLParagraphElement>('#faq-result');
    const faqList = document.querySelector<HTMLDivElement>('#admin-faq-list');
    const faqSearch = document.querySelector<HTMLInputElement>('#faq-search');
    const faqExport = document.querySelector<HTMLButtonElement>('#faq-export');
    const faqTemplate = document.querySelector<HTMLButtonElement>('#faq-template');
    const faqImportFile = document.querySelector<HTMLInputElement>('#faq-import-file');
    let cachedFaqs: Faq[] = [];
    const renderPartners = async () => {
      if (!list) return;
      const partners = await loadPartners();
      list.innerHTML = partners.length ? partners.map((p) => `<article><h3>${escapeHtml(p.name)}</h3><p>${escapeHtml(p.category || 'Partner')}</p>${p.website ? `<a class="btn" href="${escapeHtml(p.website)}" target="_blank" rel="noreferrer">Visit</a>` : ''}</article>`).join('') : '<p>No partners yet.</p>';
    };
    await renderPartners();
    const renderFaqs = async () => {
      if (!faqList) return;
      const response = await fetch('/api/faqs');
      if (!response.ok) {
        faqList.innerHTML = '<p>Unable to load FAQs.</p>';
        return;
      }
      const data = (await response.json()) as { faqs: Faq[] };
      cachedFaqs = data.faqs;
      const term = (faqSearch?.value ?? '').trim().toLowerCase();
      const filtered = term
        ? data.faqs.filter((item) =>
            `${item.question} ${item.answer} ${item.tags}`.toLowerCase().includes(term),
          )
        : data.faqs;
      faqList.innerHTML = filtered.length
        ? data.faqs
            .filter((item) =>
              term
                ? `${item.question} ${item.answer} ${item.tags}`
                    .toLowerCase()
                    .includes(term)
                : true,
            )
            .slice(0, 20)
            .map(
              (item) =>
                `<article data-faq-id="${item.id}"><h3>${escapeHtml(item.question)}</h3><p>${escapeHtml(item.answer)}</p><small>${escapeHtml(item.tags ?? '')}</small><div class="faq-actions"><button class="btn" type="button" data-faq-action="edit">Edit</button><button class="btn" type="button" data-faq-action="delete">Delete</button></div></article>`,
            )
            .join('')
        : '<p>No FAQs match your search.</p>';
    };
    await renderFaqs();
    faqSearch?.addEventListener('input', () => {
      void renderFaqs();
    });
    faqExport?.addEventListener('click', () => {
      const payload = cachedFaqs.map((item) => ({
        question: item.question,
        answer: item.answer,
        tags: item.tags,
      }));
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `able-faqs-${Date.now()}.json`;
      link.click();
      URL.revokeObjectURL(url);
    });
    faqTemplate?.addEventListener('click', () => {
      const template = [
        {
          question: 'What services does Able Accounting provide?',
          answer:
            'Able provides tax planning, bookkeeping, payroll compliance, registrations, PRAZ support, and financial statements.',
          tags: 'services,tax,bookkeeping,payroll',
        },
        {
          question: 'How can I request a service?',
          answer:
            'Go to Services, open a service detail page, and submit the Request This Service form.',
          tags: 'request,service,form',
        },
      ];
      const blob = new Blob([JSON.stringify(template, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'able-faq-template.json';
      link.click();
      URL.revokeObjectURL(url);
    });
    faqImportFile?.addEventListener('change', async () => {
      const file = faqImportFile.files?.[0];
      if (!file || !faqResult) return;
      const confirmImport = window.confirm(
        'Import FAQs from this JSON file? This will add all valid entries.',
      );
      if (!confirmImport) {
        faqImportFile.value = '';
        return;
      }
      faqResult.textContent = 'Importing FAQs...';
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as Array<{
          question?: string;
          answer?: string;
          tags?: string;
        }>;
        for (const item of parsed) {
          if (!item.question || !item.answer) continue;
          await authedFetch('/api/admin-faqs', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              question: item.question,
              answer: item.answer,
              tags: item.tags ?? '',
            }),
          });
        }
        faqResult.textContent = 'FAQ import complete.';
        faqImportFile.value = '';
        await renderFaqs();
      } catch {
        faqResult.textContent = 'Invalid JSON file.';
      }
    });
    loginForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!loginForm || !result) return;
      const fd = new FormData(loginForm);
      result.textContent = 'Logging in...';
      const response = await fetch('/api/admin-login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: String(fd.get('email') ?? ''), password: String(fd.get('password') ?? '') }) });
      if (!response.ok) return (result.textContent = 'Invalid credentials.');
      const data = (await response.json()) as { accessToken: string; refreshToken: string };
      localStorage.setItem(ACCESS_TOKEN_KEY, data.accessToken);
      localStorage.setItem(REFRESH_TOKEN_KEY, data.refreshToken);
      result.textContent = 'Authenticated.';
      loginForm.reset();
    });
    logoutBtn?.addEventListener('click', () => {
      localStorage.removeItem(ACCESS_TOKEN_KEY);
      localStorage.removeItem(REFRESH_TOKEN_KEY);
      if (result) result.textContent = 'Logged out.';
    });
    partnerForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!partnerForm || !partnerResult) return;
      const fd = new FormData(partnerForm);
      partnerResult.textContent = 'Saving partner...';
      const response = await authedFetch('/api/admin-partners', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: String(fd.get('name') ?? ''), website: String(fd.get('website') ?? ''), category: String(fd.get('category') ?? ''), logoUrl: String(fd.get('logoUrl') ?? '') }) });
      if (!response.ok) return (partnerResult.textContent = 'Could not save partner. Login first.');
      partnerResult.textContent = 'Partner saved.';
      partnerForm.reset();
      await renderPartners();
    });
    faqForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!faqForm || !faqResult) return;
      const fd = new FormData(faqForm);
      faqResult.textContent = 'Saving FAQ...';
      const response = await authedFetch('/api/admin-faqs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: String(fd.get('question') ?? ''),
          answer: String(fd.get('answer') ?? ''),
          tags: String(fd.get('tags') ?? ''),
        }),
      });
      if (!response.ok) return (faqResult.textContent = 'Could not save FAQ. Login first.');
      faqResult.textContent = 'FAQ saved.';
      faqForm.reset();
      await renderFaqs();
    });
    faqList?.addEventListener('click', async (event) => {
      const target = event.target as HTMLElement;
      const action = target.getAttribute('data-faq-action');
      const article = target.closest<HTMLElement>('article[data-faq-id]');
      const id = Number(article?.getAttribute('data-faq-id') ?? 0);
      if (!action || !id || !faqResult) return;

      if (action === 'delete') {
        const confirmDelete = window.confirm(
          'Delete this FAQ permanently? This action cannot be undone.',
        );
        if (!confirmDelete) return;
        faqResult.textContent = 'Deleting FAQ...';
        const response = await authedFetch('/api/admin-faqs-delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id }),
        });
        faqResult.textContent = response.ok ? 'FAQ deleted.' : 'Could not delete FAQ.';
        await renderFaqs();
        return;
      }

      if (action === 'edit') {
        const currentQuestion = article?.querySelector('h3')?.textContent ?? '';
        const currentAnswer = article?.querySelector('p')?.textContent ?? '';
        const currentTags = article?.querySelector('small')?.textContent ?? '';
        const question = window.prompt('Update question:', currentQuestion) ?? '';
        const answer = window.prompt('Update answer:', currentAnswer) ?? '';
        const tags = window.prompt('Update tags:', currentTags) ?? '';
        if (!question.trim() || !answer.trim()) return;
        faqResult.textContent = 'Updating FAQ...';
        const response = await authedFetch('/api/admin-faqs-update', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, question, answer, tags }),
        });
        faqResult.textContent = response.ok ? 'FAQ updated.' : 'Could not update FAQ.';
        await renderFaqs();
      }
    });
  }
};

const renderRoute = async () => {
  const path = getPath();
  const partners = path === '/' || path === '/admin' ? await loadPartners() : [];
  let content = '';
  if (path === '/') content = homePage(partners);
  else if (path === '/services') content = servicesPage();
  else if (path.startsWith('/services/')) {
    const service = services.find((s) => s.key === (path.split('/')[2] ?? ''));
    content = service ? serviceDetailPage(service) : notFoundPage();
  } else if (path === '/contact') content = contactPage();
  else if (path === '/booking') content = bookingPage();
  else if (path === '/admin') content = adminPage();
  else content = notFoundPage();
  app.innerHTML = appShell(path, content);
  bindGlobalNav();
  await bindPageActions(path);
};

window.addEventListener('popstate', () => {
  void renderRoute();
});
void renderRoute();
