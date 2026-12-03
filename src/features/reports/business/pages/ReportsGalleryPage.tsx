import { useState } from "react";
import { Link } from "react-router";

interface ReportCard {
  to: string;
  title: string;
  description: string;
}

interface ReportGroup {
  key: string;
  title: string;
  tone: "brand" | "info" | "warn" | "good";
  reports: ReportCard[];
}

// Every report in the Report Hub, grouped by the question it answers. The links are the same pages the
// Reports menu lists (AppShell REPORT_ITEMS); this page only adds a short description of each.
const GROUPS: ReportGroup[] = [
  {
    key: "production",
    title: "Production & business",
    tone: "brand",
    reports: [
      { to: "/reports/monthly-production", title: "Monthly Production", description: "Premium and brokerage written each month, by class and insurer." },
      { to: "/reports/weekly-summary", title: "Weekly Summary", description: "The week's new business, renewals and collections at a glance." },
      { to: "/reports/weekly-business", title: "Weekly Business", description: "Every policy placed in a week, line by line." },
      { to: "/reports/monthly-business", title: "Monthly Business", description: "Every policy placed in a month, with totals per class." },
      { to: "/reports/annual-report", title: "Annual Business", description: "The year's premium, brokerage and growth against last year." },
      { to: "/reports/client-business", title: "Client Business", description: "What each client has placed with us, and with which insurers." },
      { to: "/reports/marine-declaration", title: "Marine Declaration", description: "Marine cargo certificates declared per client, ready to send." },
    ],
  },
  {
    key: "money",
    title: "Collections & remittance",
    tone: "good",
    reports: [
      { to: "/reports/cash-receipt", title: "Cash Receipt", description: "Payments received from clients over a period." },
      { to: "/reports/premium-age", title: "Premium Age Analysis", description: "Unpaid premium by how long it has been outstanding." },
      { to: "/reports/remittance", title: "Remittance", description: "Premium due to each insurer, net of brokerage." },
      { to: "/reports/debit-notes", title: "Debit Notes", description: "Debit notes raised to clients, with their balances." },
      { to: "/reports/credit-notes", title: "Credit Notes", description: "Credit notes raised to insurers for brokerage." },
      { to: "/reports/cancelled-transactions", title: "Cancelled Transactions", description: "Policies and notes cancelled, and the premium lost." },
    ],
  },
  {
    key: "renewals",
    title: "Renewals & risk",
    tone: "warn",
    reports: [
      { to: "/reports/upcoming-renewals", title: "Upcoming Renewals", description: "Policies coming up for renewal, soonest first." },
      { to: "/reports/renewal-notices", title: "Renewal Notices", description: "Renewal notices to print or send to clients." },
      { to: "/reports/loss-experience", title: "Loss Experience", description: "Claims against premium: loss ratios by client and class." },
      { to: "/reports/risk-matrix", title: "Risk Matrix", description: "Cover held by class and state, to spot gaps." },
    ],
  },
  {
    key: "compliance",
    title: "Compliance & statutory",
    tone: "info",
    reports: [
      { to: "/compliance/reports", title: "NAICOM Statutory Reports", description: "The regulator's periodic reports, prepared from the books." },
      { to: "/compliance/returns", title: "NAICOM Returns Workbench", description: "Prepare, check and file statutory returns." },
      { to: "/compliance/statutory-registers", title: "Board & AML Registers", description: "The statutory registers the board and AML rules require." },
      { to: "/compliance/sanctions", title: "Sanctions Screening", description: "Screening results for clients and parties." },
      { to: "/compliance/data-protection", title: "Data Protection", description: "Consent, requests and data-protection records." },
    ],
  },
];

const TOTAL = GROUPS.reduce((n, g) => n + g.reports.length, 0);

export function ReportsGalleryPage() {
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const groups = GROUPS.map((g) => ({
    ...g,
    reports: needle ? g.reports.filter((r) => `${r.title} ${r.description}`.toLowerCase().includes(needle)) : g.reports,
  })).filter((g) => g.reports.length);

  return (
    <div className="report-gallery">
      <div className="page-header">
        <div>
          <p className="eyebrow">Report Hub</p>
          <h1>Reports</h1>
          <p>{TOTAL} reports on production, collections, renewals and compliance. Pick one to open it.</p>
        </div>
      </div>

      <div className="toolbar">
        <input type="search" aria-label="Find a report" placeholder="Find a report…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {groups.length === 0 && <p className="empty-state">No report matches “{q}”.</p>}
      {groups.map((g) => (
        <section key={g.key} className="report-group" aria-labelledby={`rg-${g.key}`}>
          <h2 id={`rg-${g.key}`}>{g.title}</h2>
          <div className="report-cards">
            {g.reports.map((r) => (
              <Link key={r.to} to={r.to} className={`report-card tone-${g.tone}`}>
                <span className="report-card-icon" aria-hidden="true">
                  {r.title.charAt(0)}
                </span>
                <span className="report-card-body">
                  <b>{r.title}</b>
                  <span>{r.description}</span>
                </span>
                <span className="report-card-go" aria-hidden="true">→</span>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
