import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Home, CreditCard, PlusCircle, Users, Trash2, Check, ChevronLeft, ChevronRight,
  AlertTriangle, Wallet, Landmark, Utensils, Smartphone, PiggyBank, ShoppingBag,
  Plane, HeartPulse, MoreHorizontal, ArrowDownLeft, ArrowUpRight, X, Loader2, Pencil, Save
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";

/* ---------------------------------- THEME ---------------------------------- */
const C = {
  bg: "#0A0C10",
  bgElevated: "#0F1218",
  surface: "#151920",
  surface2: "#1C222B",
  border: "#242A33",
  borderSoft: "#1B212A",
  text: "#ECEEF1",
  textDim: "#98A2B3",
  textFaint: "#5B6472",
  gold: "#D3A34E",
  goldSoft: "rgba(211,163,78,0.14)",
  emerald: "#35C48B",
  emeraldSoft: "rgba(53,196,139,0.13)",
  rose: "#E5566B",
  roseSoft: "rgba(229,86,107,0.13)",
  amber: "#F0A868",
  amberSoft: "rgba(240,168,104,0.13)",
  teal: "#4ECDC4",
  tealSoft: "rgba(78,205,196,0.13)",
  red: "#EF4444",
};

const CATEGORY_META = {
  Food: { icon: Utensils, color: C.amber },
  Recharge: { icon: Smartphone, color: C.teal },
  Savings: { icon: PiggyBank, color: C.emerald },
  Shopping: { icon: ShoppingBag, color: "#B98CE0" },
  Travel: { icon: Plane, color: "#5FA8E0" },
  Medical: { icon: HeartPulse, color: C.rose },
  Other: { icon: MoreHorizontal, color: C.textDim },
  EMI: { icon: Landmark, color: C.gold },
};
const EXPENSE_CATEGORIES = ["Food", "Recharge", "Savings", "Shopping", "Travel", "Medical", "Other"];

/* --------------------------------- HELPERS --------------------------------- */
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const todayStr = () => new Date().toISOString().slice(0, 10);
const monthKeyOf = (dateStr) => (dateStr || todayStr()).slice(0, 7);
const currentMonthKey = () => monthKeyOf(todayStr());
const fmtINR = (n) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
    Math.round(n || 0)
  );
const monthLabel = (key) => {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
};
const shiftMonth = (key, delta) => {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const addMonths = (monthKey, n) => shiftMonth(monthKey, n);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

function emiActiveInMonth(emi, monthKey) {
  const start = emi.startMonth;
  const end = addMonths(start, emi.tenureMonths - 1);
  return monthKey >= start && monthKey <= end;
}
function emiStatusForMonth(emi, monthKey) {
  if (emi.paidMonths.includes(monthKey)) return "paid";
  const dueDate = `${monthKey}-${String(emi.dueDay).padStart(2, "0")}`;
  if (monthKey === currentMonthKey() && dueDate < todayStr()) return "overdue";
  if (monthKey < currentMonthKey()) return "overdue";
  return "upcoming";
}

/* ---------------------------------- STORAGE --------------------------------- */
const STORAGE_KEY = "kanakku-data-v1";
const emptyData = { emis: [], transactions: [], borrowLend: [] };

/* ----------------------------------- APP ------------------------------------ */
export default function App() {
  const [data, setData] = useState(emptyData);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [page, setPage] = useState("dashboard");
  const skipFirstSave = useRef(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await window.storage.get(STORAGE_KEY, false);
        if (res && res.value) {
          const parsed = JSON.parse(res.value);
          setData({
            emis: parsed.emis || [],
            transactions: parsed.transactions || [],
            borrowLend: parsed.borrowLend || [],
          });
        }
      } catch (e) {
        setLoadError(false); // key just doesn't exist yet, that's fine
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  useEffect(() => {
    if (!loaded) return;
    if (skipFirstSave.current) {
      skipFirstSave.current = false;
      return;
    }
    (async () => {
      try {
        await window.storage.set(STORAGE_KEY, JSON.stringify(data), false);
      } catch (e) {
        setLoadError(true);
      }
    })();
  }, [data, loaded]);

  const addTransaction = (t) => setData((d) => ({ ...d, transactions: [{ id: uid(), ...t }, ...d.transactions] }));
  const deleteTransaction = (id) =>
    setData((d) => ({ ...d, transactions: d.transactions.filter((t) => t.id !== id) }));

  const addEmi = (emiInput) => {
    const emi = { id: uid(), paidMonths: [], ...emiInput };
    const backfillTx = (emi.paidMonths || []).map((month) => ({
      id: uid(),
      type: "expense",
      category: "EMI",
      amount: emi.monthlyAmount,
      date: `${month}-${String(emi.dueDay).padStart(2, "0")}`,
      note: `EMI - ${emi.name}`,
      emiId: emi.id,
      month,
    }));
    setData((d) => ({ ...d, emis: [emi, ...d.emis], transactions: [...backfillTx, ...d.transactions] }));
  };
  const deleteEmi = (id) =>
    setData((d) => ({
      ...d,
      emis: d.emis.filter((e) => e.id !== id),
      transactions: d.transactions.filter((t) => t.emiId !== id),
    }));

  const toggleEmiPaid = (emi, monthKey) => {
    const isPaid = emi.paidMonths.includes(monthKey);
    const txDate = monthKey === currentMonthKey() ? todayStr() : `${monthKey}-${String(emi.dueDay).padStart(2, "0")}`;
    setData((d) => ({
      ...d,
      emis: d.emis.map((e) =>
        e.id === emi.id
          ? { ...e, paidMonths: isPaid ? e.paidMonths.filter((m) => m !== monthKey) : [...e.paidMonths, monthKey] }
          : e
      ),
      transactions: isPaid
        ? d.transactions.filter((t) => !(t.emiId === emi.id && t.month === monthKey))
        : [
            {
              id: uid(),
              type: "expense",
              category: "EMI",
              amount: emi.monthlyAmount,
              date: txDate,
              note: `EMI - ${emi.name}`,
              emiId: emi.id,
              month: monthKey,
            },
            ...d.transactions,
          ],
    }));
  };

  const updateEmi = (id, updates) =>
    setData((d) => {
      const existing = d.emis.find((e) => e.id === id);
      if (!existing) return d;
      const merged = { ...existing, ...updates };
      let transactions = d.transactions;

      if (updates.paidMonths !== undefined) {
        // Paid-installment count changed: drop old auto-generated EMI transactions
        // for this loan and regenerate them for the new set of paid months.
        transactions = transactions.filter((t) => t.emiId !== id);
        const dd = merged.dueDay;
        const newTx = updates.paidMonths.map((month) => ({
          id: uid(),
          type: "expense",
          category: "EMI",
          amount: merged.monthlyAmount,
          date: month === currentMonthKey() ? todayStr() : `${month}-${String(dd).padStart(2, "0")}`,
          note: `EMI - ${merged.name}`,
          emiId: id,
          month,
        }));
        transactions = [...newTx, ...transactions];
      } else if (updates.monthlyAmount !== undefined) {
        transactions = transactions.map((t) => (t.emiId === id ? { ...t, amount: updates.monthlyAmount } : t));
      }

      return { ...d, emis: d.emis.map((e) => (e.id === id ? merged : e)), transactions };
    }); const addBorrowLend = (item) => setData((d) => ({ ...d, borrowLend: [{ id: uid(), settled: false, ...item }, ...d.borrowLend] }));
  const toggleSettled = (id) =>
    setData((d) => ({ ...d, borrowLend: d.borrowLend.map((b) => (b.id === id ? { ...b, settled: !b.settled } : b)) }));
  const deleteBorrowLend = (id) => setData((d) => ({ ...d, borrowLend: d.borrowLend.filter((b) => b.id !== id) }));

  if (!loaded) {
    return (
      <div style={{ background: C.bg, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ color: C.textDim, display: "flex", flexDirection: "column", alignItems: "center", gap: 12, fontFamily: "Inter, sans-serif" }}>
          <Loader2 className="spin" size={28} color={C.gold} />
          <span>Opening your ledger…</span>
        </div>
      </div>
    );
  }

  return (
    <div className="kanakku-root">
      <GlobalStyle />
      <SideNav page={page} setPage={setPage} />
      <main className="main-area">
        <TopBar page={page} />
        <div className="page-body">
          {page === "dashboard" && <Dashboard data={data} onDeleteTransaction={deleteTransaction} setPage={setPage} />}
          {page === "emis" && <EmisPage emis={data.emis} onTogglePaid={toggleEmiPaid} onDelete={deleteEmi} onEdit={updateEmi} />}
          {page === "add" && <AddNewPage onAddTransaction={addTransaction} onAddEmi={addEmi} onAddBorrowLend={addBorrowLend} setPage={setPage} />}
          {page === "borrow" && <BorrowLendPage items={data.borrowLend} onToggleSettled={toggleSettled} onDelete={deleteBorrowLend} />}
        </div>
      </main>
      <MobileNav page={page} setPage={setPage} />
      {loadError && (
        <div className="save-error-toast">
          <AlertTriangle size={16} color={C.red} />
          <span>Couldn't save changes. Check your connection.</span>
        </div>
      )}
    </div>
  );
}

/* --------------------------------- NAV BARS --------------------------------- */
const NAV_ITEMS = [
  { key: "dashboard", label: "Dashboard", icon: Home },
  { key: "emis", label: "EMIs", icon: CreditCard },
  { key: "borrow", label: "Borrow / Lend", icon: Users },
  { key: "add", label: "Add New", icon: PlusCircle },
];

function SideNav({ page, setPage }) {
  return (
    <aside className="side-nav">
      <div className="brand">
        <div className="brand-mark">ക</div>
        <div>
          <div className="brand-name">Kanakku</div>
          <div className="brand-tag">every rupee, tracked</div>
        </div>
      </div>
      <nav className="side-nav-links">
        {NAV_ITEMS.map((item) => (
          <button key={item.key} className={`side-nav-link ${page === item.key ? "active" : ""}`} onClick={() => setPage(item.key)}>
            <item.icon size={18} strokeWidth={2} />
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
      <div className="side-nav-footer">Stored securely on this device</div>
    </aside>
  );
}

function MobileNav({ page, setPage }) {
  return (
    <nav className="mobile-nav">
      {NAV_ITEMS.map((item) => (
        <button key={item.key} className={`mobile-nav-link ${page === item.key ? "active" : ""}`} onClick={() => setPage(item.key)}>
          <item.icon size={20} strokeWidth={2} />
          <span>{item.label === "Borrow / Lend" ? "Borrow" : item.label}</span>
        </button>
      ))}
    </nav>
  );
}

function TopBar({ page }) {
  const titles = { dashboard: "Dashboard", emis: "EMI Tracker", add: "Add New Entry", borrow: "Borrow & Lend" };
  const subs = {
    dashboard: "Your money, at a glance",
    emis: "Track every installment, on time",
    add: "Log an EMI, expense, income, or a borrowed/lent amount",
    borrow: "Who owes whom, and how much",
  };
  return (
    <header className="top-bar">
      <div>
        <h1>{titles[page]}</h1>
        <p>{subs[page]}</p>
      </div>
    </header>
  );
}

/* --------------------------------- DASHBOARD --------------------------------- */
function Dashboard({ data, onDeleteTransaction, setPage }) {
  const [month, setMonth] = useState(currentMonthKey());

  const monthTx = useMemo(() => data.transactions.filter((t) => monthKeyOf(t.date) === month), [data.transactions, month]);
  const income = useMemo(() => monthTx.filter((t) => t.type === "income").reduce((s, t) => s + Number(t.amount), 0), [monthTx]);
  const expenses = useMemo(() => monthTx.filter((t) => t.type === "expense").reduce((s, t) => s + Number(t.amount), 0), [monthTx]);
  const balance = income - expenses;
  const spendRatio = income > 0 ? clamp(expenses / income, 0, 1.5) : expenses > 0 ? 1.5 : 0;

  const chartData = useMemo(() => {
    const months = [];
    for (let i = 5; i >= 0; i--) months.push(shiftMonth(currentMonthKey(), -i));
    return months.map((mk) => {
      const tx = data.transactions.filter((t) => monthKeyOf(t.date) === mk);
      return {
        month: monthLabel(mk).split(" ")[0],
        Salary: tx.filter((t) => t.type === "income").reduce((s, t) => s + Number(t.amount), 0),
        Expenses: tx.filter((t) => t.type === "expense").reduce((s, t) => s + Number(t.amount), 0),
      };
    });
  }, [data.transactions]);

  const categoryBreakdown = useMemo(() => {
    const map = {};
    monthTx.filter((t) => t.type === "expense").forEach((t) => {
      map[t.category] = (map[t.category] || 0) + Number(t.amount);
    });
    return Object.entries(map)
      .map(([cat, amt]) => ({ cat, amt }))
      .sort((a, b) => b.amt - a.amt);
  }, [monthTx]);
  const maxCat = categoryBreakdown.length ? categoryBreakdown[0].amt : 0;

  const emisDueSoon = useMemo(() => {
    return data.emis
      .filter((e) => emiActiveInMonth(e, currentMonthKey()))
      .map((e) => ({ emi: e, status: emiStatusForMonth(e, currentMonthKey()) }))
      .sort((a, b) => a.emi.dueDay - b.emi.dueDay);
  }, [data.emis]);

  const owedByMe = data.borrowLend.filter((b) => b.kind === "borrow" && !b.settled).reduce((s, b) => s + Number(b.amount), 0);
  const owedToMe = data.borrowLend.filter((b) => b.kind === "lend" && !b.settled).reduce((s, b) => s + Number(b.amount), 0);

  const recent = monthTx.slice(0, 8);

  return (
    <div className="dash">
      {/* Hero */}
      <section className="hero-card">
        <div className="hero-stitch" />
        <div className="hero-top">
          <button className="month-arrow" onClick={() => setMonth((m) => shiftMonth(m, -1))}><ChevronLeft size={18} /></button>
          <div className="hero-month">{monthLabel(month)}</div>
          <button className="month-arrow" onClick={() => setMonth((m) => shiftMonth(m, 1))}><ChevronRight size={18} /></button>
        </div>
        <div className="hero-balance-label">Balance this month</div>
        <div className="hero-balance" style={{ color: balance >= 0 ? C.emerald : C.rose }}>{fmtINR(balance)}</div>
        <div className="hero-bar-track">
          <div className="hero-bar-fill" style={{ width: `${clamp(spendRatio, 0, 1) * 100}%`, background: spendRatio > 1 ? C.rose : spendRatio > 0.75 ? C.amber : C.emerald }} />
        </div>
        <div className="hero-bar-caption">
          {income > 0 ? `${Math.round(clamp(spendRatio,0,1.5)*100)}% of salary spent` : "No salary logged for this month yet"}
        </div>
        <div className="hero-stats">
          <div className="hero-stat">
            <ArrowDownLeft size={16} color={C.emerald} />
            <div><div className="hs-label">Salary</div><div className="hs-val" style={{ color: C.emerald }}>{fmtINR(income)}</div></div>
          </div>
          <div className="hero-stat">
            <ArrowUpRight size={16} color={C.rose} />
            <div><div className="hs-label">Expenses</div><div className="hs-val" style={{ color: C.rose }}>{fmtINR(expenses)}</div></div>
          </div>
        </div>
      </section>

      {/* Owed summary */}
      <section className="owed-row">
        <div className="owed-card" style={{ borderColor: C.amber + "55" }}>
          <div className="owed-label" style={{ color: C.amber }}>You owe</div>
          <div className="owed-val">{fmtINR(owedByMe)}</div>
        </div>
        <div className="owed-card" style={{ borderColor: C.teal + "55" }}>
          <div className="owed-label" style={{ color: C.teal }}>Owed to you</div>
          <div className="owed-val">{fmtINR(owedToMe)}</div>
        </div>
      </section>

      <div className="dash-grid">
        {/* Chart */}
        <section className="panel">
          <div className="panel-head"><h3>Salary vs Expenses</h3><span>Last 6 months</span></div>
          <div style={{ width: "100%", height: 220 }}>
            <ResponsiveContainer>
              <BarChart data={chartData} margin={{ top: 4, right: 4, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={C.borderSoft} vertical={false} />
                <XAxis dataKey="month" tick={{ fill: C.textFaint, fontSize: 12 }} axisLine={{ stroke: C.border }} tickLine={false} />
                <YAxis tick={{ fill: C.textFaint, fontSize: 11 }} axisLine={false} tickLine={false} width={46} />
                <Tooltip
                  contentStyle={{ background: C.surface2, border: `1px solid ${C.border}`, borderRadius: 10, fontSize: 12, color: C.text }}
                  formatter={(v) => fmtINR(v)}
                  cursor={{ fill: "rgba(255,255,255,0.03)" }}
                />
                <Bar dataKey="Salary" fill={C.emerald} radius={[4, 4, 0, 0]} maxBarSize={18} />
                <Bar dataKey="Expenses" fill={C.rose} radius={[4, 4, 0, 0]} maxBarSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Category breakdown */}
        <section className="panel">
          <div className="panel-head"><h3>Where it went</h3><span>{monthLabel(month)}</span></div>
          {categoryBreakdown.length === 0 ? (
            <EmptyState text="No expenses logged this month yet." />
          ) : (
            <div className="cat-list">
              {categoryBreakdown.map(({ cat, amt }) => {
                const meta = CATEGORY_META[cat] || CATEGORY_META.Other;
                const Icon = meta.icon;
                return (
                  <div className="cat-row" key={cat}>
                    <div className="cat-icon" style={{ background: meta.color + "22", color: meta.color }}><Icon size={14} /></div>
                    <div className="cat-info">
                      <div className="cat-top"><span>{cat}</span><span>{fmtINR(amt)}</span></div>
                      <div className="cat-track"><div className="cat-fill" style={{ width: `${maxCat ? (amt / maxCat) * 100 : 0}%`, background: meta.color }} /></div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* EMIs due */}
        <section className="panel">
          <div className="panel-head"><h3>EMIs this month</h3><span onClick={() => setPage("emis")} className="link">View all</span></div>
          {emisDueSoon.length === 0 ? (
            <EmptyState text="No active EMIs. Add one from Add New." />
          ) : (
            <div className="mini-emi-list">
              {emisDueSoon.slice(0, 4).map(({ emi, status }) => (
                <div className="mini-emi-row" key={emi.id}>
                  <div>
                    <div className="mini-emi-name">{emi.name}</div>
                    <div className="mini-emi-due">Due {String(emi.dueDay).padStart(2, "0")}{ordinalSuffix(emi.dueDay)}</div>
                  </div>
                  <div className="mini-emi-right">
                    <span>{fmtINR(emi.monthlyAmount)}</span>
                    <StatusBadge status={status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent activity */}
        <section className="panel">
          <div className="panel-head"><h3>Recent activity</h3><span>{monthLabel(month)}</span></div>
          {recent.length === 0 ? (
            <EmptyState text="Nothing logged this month yet." />
          ) : (
            <div className="tx-list">
              {recent.map((t) => {
                const meta = CATEGORY_META[t.category] || CATEGORY_META.Other;
                const Icon = t.type === "income" ? Wallet : meta.icon;
                return (
                  <div className="tx-row" key={t.id}>
                    <div className="cat-icon" style={{ background: (t.type === "income" ? C.emerald : meta.color) + "22", color: t.type === "income" ? C.emerald : meta.color }}>
                      <Icon size={14} />
                    </div>
                    <div className="tx-info">
                      <div className="tx-top">{t.note || t.category}</div>
                      <div className="tx-sub">{new Date(t.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</div>
                    </div>
                    <div className="tx-amt" style={{ color: t.type === "income" ? C.emerald : C.text }}>
                      {t.type === "income" ? "+" : "−"}{fmtINR(t.amount)}
                    </div>
                    <button className="tx-del" onClick={() => onDeleteTransaction(t.id)}><Trash2 size={14} /></button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function ordinalSuffix(n) {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return s[(v - 20) % 10] || s[v] || s[0];
}

function StatusBadge({ status }) {
  const map = {
    paid: { label: "Paid", bg: C.emeraldSoft, color: C.emerald },
    overdue: { label: "Overdue", bg: "rgba(239,68,68,0.15)", color: C.red },
    upcoming: { label: "Upcoming", bg: C.goldSoft, color: C.gold },
  };
  const m = map[status];
  return <span className="status-badge" style={{ background: m.bg, color: m.color }}>{m.label}</span>;
}

function EmptyState({ text }) {
  return <div className="empty-state">{text}</div>;
}

/* --------------------------------- EMIs PAGE --------------------------------- */
function EmisPage({ emis, onTogglePaid, onDelete, onEdit }) {
  const mk = currentMonthKey();
  const [confirmDelete, setConfirmDelete] = useState(null);
  const sorted = [...emis].sort((a, b) => {
    const sa = emiStatusForMonth(a, mk), sb = emiStatusForMonth(b, mk);
    const rank = { overdue: 0, upcoming: 1, paid: 2 };
    return rank[sa] - rank[sb] || a.dueDay - b.dueDay;
  });

  if (emis.length === 0) {
    return (
      <div className="emis-page">
        <EmptyState text="No EMIs added yet. Head to Add New to log your first EMI." />
      </div>
    );
  }

  return (
    <div className="emis-page">
      {sorted.map((emi) => (
        <EmiCard
          key={emi.id}
          emi={emi}
          mk={mk}
          onTogglePaid={onTogglePaid}
          confirmDelete={confirmDelete}
          setConfirmDelete={setConfirmDelete}
          onDelete={onDelete}
          onEdit={onEdit}
        />
      ))}
    </div>
  );
}

function EmiCard({ emi, mk, onTogglePaid, confirmDelete, setConfirmDelete, onDelete, onEdit }) {
  const [showGrid, setShowGrid] = useState(false);
  const [editing, setEditing] = useState(false);
  const status = emiActiveInMonth(emi, mk) ? emiStatusForMonth(emi, mk) : "upcoming";
  const paidCount = emi.paidMonths.length;
  const progress = clamp(paidCount / emi.tenureMonths, 0, 1);
  const remaining = Math.max(emi.tenureMonths - paidCount, 0);
  const isPaidThisMonth = emi.paidMonths.includes(mk);
  const active = emiActiveInMonth(emi, mk);

  const allMonths = useMemo(() => {
    const arr = [];
    for (let i = 0; i < emi.tenureMonths; i++) arr.push(addMonths(emi.startMonth, i));
    return arr;
  }, [emi.startMonth, emi.tenureMonths]);

  if (editing) {
    return (
      <div className="emi-card editing">
        <div className="emi-perf" />
        <div className="emi-top">
          <div className="emi-name">Edit EMI</div>
          <button className="icon-btn" onClick={() => setEditing(false)}><X size={16} /></button>
        </div>
        <EmiEditForm
          emi={emi}
          onCancel={() => setEditing(false)}
          onSave={(updates) => { onEdit(emi.id, updates); setEditing(false); }}
        />
      </div>
    );
  }

  return (
    <div className={`emi-card ${isPaidThisMonth ? "stamped" : ""}`}>
      <div className="emi-perf" />
      {isPaidThisMonth && <div className="paid-stamp">PAID</div>}
      <div className="emi-top">
        <div>
          <div className="emi-name">{emi.name}</div>
          {emi.lender && <div className="emi-lender">{emi.lender}</div>}
        </div>
        <div className="emi-top-actions">
          <button className="icon-btn" onClick={() => setEditing(true)}><Pencil size={15} /></button>
          <button className="icon-btn danger" onClick={() => setConfirmDelete(emi.id)}><Trash2 size={15} /></button>
        </div>
      </div>

      <div className="emi-amount-row">
        <div className="emi-amount">{fmtINR(emi.monthlyAmount)}<span>/month</span></div>
        {active && <StatusBadge status={status} />}
        {!active && <span className="status-badge" style={{ background: C.surface2, color: C.textFaint }}>Not active</span>}
      </div>

      <div className="emi-progress-wrap">
        <div className="emi-progress-track"><div className="emi-progress-fill" style={{ width: `${progress * 100}%` }} /></div>
        <div className="emi-progress-caption">
          <span className="emi-installment-count">{paidCount} of {emi.tenureMonths} installments paid</span>
          <span>{remaining} left</span>
        </div>
      </div>

      <button className="grid-toggle" onClick={() => setShowGrid((s) => !s)}>
        {showGrid ? "Hide installment history" : "View / edit installment history"}
      </button>

      {showGrid && (
        <div className="installment-grid">
          {allMonths.map((m, idx) => {
            const paid = emi.paidMonths.includes(m);
            const isOverdue = !paid && emiStatusForMonth(emi, m) === "overdue" && m <= currentMonthKey();
            return (
              <button
                key={m}
                className={`inst-cell ${paid ? "paid" : ""} ${isOverdue ? "overdue" : ""}`}
                title={`${monthLabel(m)} — installment ${idx + 1}${paid ? " (paid)" : ""}`}
                onClick={() => onTogglePaid(emi, m)}
              >
                {paid ? <Check size={11} /> : idx + 1}
              </button>
            );
          })}
        </div>
      )}

      <div className="emi-bottom">
        <div className="emi-due-info">
          Due day: <strong>{emi.dueDay}{ordinalSuffix(emi.dueDay)}</strong>
          {emi.totalAmount ? <> · Total: <strong>{fmtINR(emi.totalAmount)}</strong></> : null}
        </div>
        {active && (
          <button
            className={`paid-btn ${isPaidThisMonth ? "undo" : ""}`}
            onClick={() => onTogglePaid(emi, mk)}
          >
            {isPaidThisMonth ? <>Undo</> : <><Check size={15} /> Mark Paid</>}
          </button>
        )}
      </div>

      {confirmDelete === emi.id && (
        <div className="confirm-row">
          <span>Delete this EMI and its payment history?</span>
          <div>
            <button className="mini-btn" onClick={() => setConfirmDelete(null)}>Cancel</button>
            <button className="mini-btn danger" onClick={() => { onDelete(emi.id); setConfirmDelete(null); }}>Delete</button>
          </div>
        </div>
      )}
    </div>
  );
}

function EmiEditForm({ emi, onSave, onCancel }) {
  const [name, setName] = useState(emi.name);
  const [lender, setLender] = useState(emi.lender || "");
  const [monthlyAmount, setMonthlyAmount] = useState(String(emi.monthlyAmount));
  const [totalAmount, setTotalAmount] = useState(emi.totalAmount ? String(emi.totalAmount) : "");
  const [tenureMonths, setTenureMonths] = useState(String(emi.tenureMonths));
  const [startMonth, setStartMonth] = useState(emi.startMonth);
  const [dueDay, setDueDay] = useState(String(emi.dueDay));
  const [alreadyPaid, setAlreadyPaid] = useState(String(emi.paidMonths.length));
  const [errors, setErrors] = useState({});

  const submit = (e) => {
    e.preventDefault();
    const errs = {};
    if (!name.trim()) errs.name = "Give this EMI a name";
    if (!monthlyAmount || Number(monthlyAmount) <= 0) errs.monthlyAmount = "Enter a valid monthly amount";
    const tenureNum = Number(tenureMonths);
    if (!tenureMonths || tenureNum <= 0 || !Number.isInteger(tenureNum)) errs.tenureMonths = "Enter total number of months";
    if (tenureNum && tenureNum < emi.paidMonths.length) errs.tenureMonths = `Can't be less than ${emi.paidMonths.length} already-paid installments`;
    const dd = Number(dueDay);
    if (!dueDay || dd < 1 || dd > 31 || !Number.isInteger(dd)) errs.dueDay = "Due day must be between 1 and 31";
    if (!startMonth) errs.startMonth = "Start month is required";
    const paidNum = alreadyPaid === "" ? 0 : Number(alreadyPaid);
    if (alreadyPaid !== "" && (!Number.isInteger(paidNum) || paidNum < 0)) errs.alreadyPaid = "Enter a whole number, 0 or more";
    else if (tenureNum && paidNum > tenureNum) errs.alreadyPaid = `Can't exceed the tenure (${tenureNum} months)`;
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const updates = {
      name: name.trim(),
      lender: lender.trim(),
      monthlyAmount: Number(monthlyAmount),
      totalAmount: totalAmount ? Number(totalAmount) : null,
      tenureMonths: tenureNum,
      startMonth,
      dueDay: dd,
    };
    if (paidNum !== emi.paidMonths.length) {
      const paidMonths = [];
      for (let i = 0; i < paidNum; i++) paidMonths.push(addMonths(startMonth, i));
      updates.paidMonths = paidMonths;
    }
    onSave(updates);
  };

  return (
    <form onSubmit={submit} className="entry-form">
      <Field label="EMI name" error={errors.name}>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Bank / Lender (optional)">
        <input className="input" value={lender} onChange={(e) => setLender(e.target.value)} />
      </Field>
      <div className="field-row">
        <Field label="Monthly EMI (₹)" error={errors.monthlyAmount}>
          <input inputMode="numeric" className="input" value={monthlyAmount} onChange={(e) => setMonthlyAmount(e.target.value.replace(/[^0-9.]/g, ""))} />
        </Field>
        <Field label="Total loan amount (optional)">
          <input inputMode="numeric" className="input" value={totalAmount} onChange={(e) => setTotalAmount(e.target.value.replace(/[^0-9.]/g, ""))} />
        </Field>
      </div>
      <div className="field-row">
        <Field label="Tenure (months)" error={errors.tenureMonths}>
          <input inputMode="numeric" className="input" value={tenureMonths} onChange={(e) => setTenureMonths(e.target.value.replace(/[^0-9]/g, ""))} />
        </Field>
        <Field label="Due day of month (1-31)" error={errors.dueDay}>
          <input inputMode="numeric" className="input" value={dueDay} onChange={(e) => setDueDay(e.target.value.replace(/[^0-9]/g, ""))} />
        </Field>
      </div>
      <Field label="Start month" error={errors.startMonth}>
        <input type="month" className="input" value={startMonth} onChange={(e) => setStartMonth(e.target.value)} />
      </Field>
      <Field label="Already paid installments" error={errors.alreadyPaid}>
        <input inputMode="numeric" className="input" value={alreadyPaid} onChange={(e) => setAlreadyPaid(e.target.value.replace(/[^0-9]/g, ""))} />
        <span className="field-hint">
          Currently <strong>{emi.paidMonths.length}</strong> of {emi.tenureMonths} marked paid. Change this to correct the count —
          it fills paid months from the start month, or use the installment grid on the card for month-by-month control.
        </span>
      </Field>
      <div className="edit-actions">
        <button type="button" className="mini-btn" onClick={onCancel}>Cancel</button>
        <button type="submit" className="paid-btn"><Save size={14} /> Save changes</button>
      </div>
    </form>
  );
}

/* -------------------------------- ADD NEW PAGE -------------------------------- */
const ENTRY_TYPES = [
  { key: "expense", label: "Expense" },
  { key: "income", label: "Salary / Income" },
  { key: "emi", label: "EMI" },
  { key: "borrow", label: "I Borrowed" },
  { key: "lend", label: "I Lent" },
];

function AddNewPage({ onAddTransaction, onAddEmi, onAddBorrowLend, setPage }) {
  const [type, setType] = useState("expense");
  const [toast, setToast] = useState(false);

  const flash = () => {
    setToast(true);
    setTimeout(() => setToast(false), 1800);
  };

  return (
    <div className="add-page">
      <div className="type-tabs">
        {ENTRY_TYPES.map((t) => (
          <button key={t.key} className={`type-tab ${type === t.key ? "active" : ""}`} onClick={() => setType(t.key)}>
            {t.label}
          </button>
        ))}
      </div>

      <div className="form-card">
        {type === "expense" && <ExpenseForm onSubmit={(t) => { onAddTransaction(t); flash(); }} />}
        {type === "income" && <IncomeForm onSubmit={(t) => { onAddTransaction(t); flash(); }} />}
        {type === "emi" && <EmiForm onSubmit={(e) => { onAddEmi(e); flash(); }} />}
        {(type === "borrow" || type === "lend") && (
          <BorrowLendForm kind={type} onSubmit={(b) => { onAddBorrowLend(b); flash(); }} />
        )}
      </div>

      {toast && (
        <div className="success-toast">
          <Check size={16} color={C.emerald} /> Saved to your ledger
        </div>
      )}
    </div>
  );
}

function Field({ label, error, children }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {error && <span className="field-error"><AlertTriangle size={12} /> {error}</span>}
    </label>
  );
}

function ExpenseForm({ onSubmit }) {
  const [category, setCategory] = useState("Food");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayStr());
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState({});

  const submit = (e) => {
    e.preventDefault();
    const errs = {};
    if (!amount || Number(amount) <= 0) errs.amount = "Enter an amount greater than 0";
    if (!date) errs.date = "Date is required";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    onSubmit({ type: "expense", category, amount: Number(amount), date, note: note.trim() });
    setAmount(""); setNote(""); setDate(todayStr());
  };

  return (
    <form onSubmit={submit} className="entry-form">
      <Field label="Category">
        <div className="chip-row">
          {EXPENSE_CATEGORIES.map((c) => (
            <button type="button" key={c} className={`chip ${category === c ? "active" : ""}`} onClick={() => setCategory(c)}>{c}</button>
          ))}
        </div>
      </Field>
      <div className="field-row">
        <Field label="Amount (₹)" error={errors.amount}>
          <input inputMode="numeric" className="input" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} />
        </Field>
        <Field label="Date" error={errors.date}>
          <input type="date" className="input" value={date} max={todayStr()} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
      <Field label="Note (optional)">
        <input className="input" placeholder="e.g. Groceries, mobile recharge…" value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <button className="submit-btn" type="submit">Add Expense</button>
    </form>
  );
}

function IncomeForm({ onSubmit }) {
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayStr());
  const [note, setNote] = useState("Salary");
  const [errors, setErrors] = useState({});

  const submit = (e) => {
    e.preventDefault();
    const errs = {};
    if (!amount || Number(amount) <= 0) errs.amount = "Enter an amount greater than 0";
    if (!date) errs.date = "Date is required";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    onSubmit({ type: "income", category: "Income", amount: Number(amount), date, note: note.trim() || "Salary" });
    setAmount("");
  };

  return (
    <form onSubmit={submit} className="entry-form">
      <div className="field-row">
        <Field label="Amount (₹)" error={errors.amount}>
          <input inputMode="numeric" className="input" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} />
        </Field>
        <Field label="Date" error={errors.date}>
          <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
      <Field label="Source">
        <input className="input" placeholder="Salary" value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <button className="submit-btn income" type="submit">Add Income</button>
    </form>
  );
}

function EmiForm({ onSubmit }) {
  const [name, setName] = useState("");
  const [lender, setLender] = useState("");
  const [monthlyAmount, setMonthlyAmount] = useState("");
  const [totalAmount, setTotalAmount] = useState("");
  const [tenureMonths, setTenureMonths] = useState("");
  const [startMonth, setStartMonth] = useState(currentMonthKey());
  const [dueDay, setDueDay] = useState("5");
  const [alreadyPaid, setAlreadyPaid] = useState("0");
  const [errors, setErrors] = useState({});

  const submit = (e) => {
    e.preventDefault();
    const errs = {};
    if (!name.trim()) errs.name = "Give this EMI a name";
    if (!monthlyAmount || Number(monthlyAmount) <= 0) errs.monthlyAmount = "Enter a valid monthly amount";
    const tenureNum = Number(tenureMonths);
    if (!tenureMonths || tenureNum <= 0 || !Number.isInteger(tenureNum)) errs.tenureMonths = "Enter total number of months";
    const dd = Number(dueDay);
    if (!dueDay || dd < 1 || dd > 31 || !Number.isInteger(dd)) errs.dueDay = "Due day must be between 1 and 31";
    if (!startMonth) errs.startMonth = "Start month is required";
    const paidNum = alreadyPaid === "" ? 0 : Number(alreadyPaid);
    if (alreadyPaid !== "" && (!Number.isInteger(paidNum) || paidNum < 0)) errs.alreadyPaid = "Enter a whole number, 0 or more";
    else if (tenureNum && paidNum > tenureNum) errs.alreadyPaid = `Can't exceed the tenure (${tenureNum} months)`;
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const paidMonths = [];
    for (let i = 0; i < paidNum; i++) paidMonths.push(addMonths(startMonth, i));
    onSubmit({
      name: name.trim(),
      lender: lender.trim(),
      monthlyAmount: Number(monthlyAmount),
      totalAmount: totalAmount ? Number(totalAmount) : null,
      tenureMonths: tenureNum,
      startMonth,
      dueDay: dd,
      paidMonths,
    });
    setName(""); setLender(""); setMonthlyAmount(""); setTotalAmount(""); setTenureMonths(""); setDueDay("5"); setStartMonth(currentMonthKey()); setAlreadyPaid("0");
  };

  return (
    <form onSubmit={submit} className="entry-form">
      <Field label="EMI name" error={errors.name}>
        <input className="input" placeholder="e.g. Home Loan, Bike Loan" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Bank / Lender (optional)">
        <input className="input" placeholder="e.g. SBI, HDFC" value={lender} onChange={(e) => setLender(e.target.value)} />
      </Field>
      <div className="field-row">
        <Field label="Monthly EMI (₹)" error={errors.monthlyAmount}>
          <input inputMode="numeric" className="input" placeholder="0" value={monthlyAmount} onChange={(e) => setMonthlyAmount(e.target.value.replace(/[^0-9.]/g, ""))} />
        </Field>
        <Field label="Total loan amount (optional)">
          <input inputMode="numeric" className="input" placeholder="0" value={totalAmount} onChange={(e) => setTotalAmount(e.target.value.replace(/[^0-9.]/g, ""))} />
        </Field>
      </div>
      <div className="field-row">
        <Field label="Tenure (months)" error={errors.tenureMonths}>
          <input inputMode="numeric" className="input" placeholder="e.g. 24" value={tenureMonths} onChange={(e) => setTenureMonths(e.target.value.replace(/[^0-9]/g, ""))} />
        </Field>
        <Field label="Due day of month (1-31)" error={errors.dueDay}>
          <input inputMode="numeric" className="input" placeholder="5" value={dueDay} onChange={(e) => setDueDay(e.target.value.replace(/[^0-9]/g, ""))} />
        </Field>
      </div>
      <Field label="Start month" error={errors.startMonth}>
        <input type="month" className="input" value={startMonth} onChange={(e) => setStartMonth(e.target.value)} />
      </Field>
      <Field label="Already paid installments (if any)" error={errors.alreadyPaid}>
        <input inputMode="numeric" className="input" placeholder="0" value={alreadyPaid} onChange={(e) => setAlreadyPaid(e.target.value.replace(/[^0-9]/g, ""))} />
        <span className="field-hint">
          e.g. already paid 15 of a 24-month tenure? Enter <strong>15</strong> — those months get marked paid automatically.
        </span>
      </Field>
      <button className="submit-btn" type="submit">Add EMI</button>
    </form>
  );
}

function BorrowLendForm({ kind, onSubmit }) {
  const [person, setPerson] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayStr());
  const [dueDate, setDueDate] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState({});

  const submit = (e) => {
    e.preventDefault();
    const errs = {};
    if (!person.trim()) errs.person = "Who is this with?";
    if (!amount || Number(amount) <= 0) errs.amount = "Enter an amount greater than 0";
    if (!date) errs.date = "Date is required";
    if (dueDate && date && dueDate < date) errs.dueDate = "Due date can't be before the transaction date";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    onSubmit({ kind, person: person.trim(), amount: Number(amount), date, dueDate: dueDate || null, note: note.trim() });
    setPerson(""); setAmount(""); setDueDate(""); setNote(""); setDate(todayStr());
  };

  return (
    <form onSubmit={submit} className="entry-form">
      <Field label={kind === "borrow" ? "Borrowed from" : "Lent to"} error={errors.person}>
        <input className="input" placeholder="Person's name" value={person} onChange={(e) => setPerson(e.target.value)} />
      </Field>
      <div className="field-row">
        <Field label="Amount (₹)" error={errors.amount}>
          <input inputMode="numeric" className="input" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} />
        </Field>
        <Field label="Date" error={errors.date}>
          <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
      <Field label="Due date (optional)" error={errors.dueDate}>
        <input type="date" className="input" value={dueDate} min={date} onChange={(e) => setDueDate(e.target.value)} />
      </Field>
      <Field label="Note (optional)">
        <input className="input" placeholder="What's this for?" value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <button className={`submit-btn ${kind === "lend" ? "income" : ""}`} type="submit">
        {kind === "borrow" ? "Log Borrowed Amount" : "Log Lent Amount"}
      </button>
    </form>
  );
}

/* ------------------------------ BORROW/LEND PAGE ------------------------------ */
function BorrowLendPage({ items, onToggleSettled, onDelete }) {
  const borrowed = items.filter((i) => i.kind === "borrow");
  const lent = items.filter((i) => i.kind === "lend");

  return (
    <div className="bl-page">
      <BorrowLendColumn
        title="You owe"
        color={C.amber}
        items={borrowed}
        emptyText="You haven't borrowed anything. Nice."
        onToggleSettled={onToggleSettled}
        onDelete={onDelete}
      />
      <BorrowLendColumn
        title="Owed to you"
        color={C.teal}
        items={lent}
        emptyText="Nobody owes you money right now."
        onToggleSettled={onToggleSettled}
        onDelete={onDelete}
      />
    </div>
  );
}

function BorrowLendColumn({ title, color, items, emptyText, onToggleSettled, onDelete }) {
  const outstanding = items.filter((i) => !i.settled).reduce((s, i) => s + Number(i.amount), 0);
  const today = todayStr();
  return (
    <section className="panel bl-col">
      <div className="panel-head">
        <h3 style={{ color }}>{title}</h3>
        <span style={{ color, fontFamily: "'JetBrains Mono', monospace" }}>{fmtINR(outstanding)}</span>
      </div>
      {items.length === 0 ? (
        <EmptyState text={emptyText} />
      ) : (
        <div className="bl-list">
          {items.map((i) => {
            const overdue = !i.settled && i.dueDate && i.dueDate < today;
            return (
              <div className={`bl-row ${i.settled ? "settled" : ""}`} key={i.id}>
                <div className="bl-avatar" style={{ background: color + "22", color }}>{i.person.charAt(0).toUpperCase()}</div>
                <div className="bl-info">
                  <div className="bl-top">
                    <span className="bl-person">{i.person}</span>
                    <span className="bl-amt" style={{ color }}>{fmtINR(i.amount)}</span>
                  </div>
                  <div className="bl-sub">
                    {new Date(i.date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                    {i.dueDate && <> · due {new Date(i.dueDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</>}
                    {i.note && <> · {i.note}</>}
                  </div>
                  {overdue && <div className="bl-overdue"><AlertTriangle size={11} /> Past due date</div>}
                </div>
                <div className="bl-actions">
                  <button className={`mini-btn ${i.settled ? "" : "success"}`} onClick={() => onToggleSettled(i.id)}>
                    {i.settled ? "Settled" : "Settle"}
                  </button>
                  <button className="icon-btn danger" onClick={() => onDelete(i.id)}><Trash2 size={13} /></button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

/* ---------------------------------- STYLES ---------------------------------- */
function GlobalStyle() {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&display=swap');

      .kanakku-root, .kanakku-root * { box-sizing: border-box; }
      .kanakku-root {
        font-family: 'Inter', sans-serif;
        background: ${C.bg};
        color: ${C.text};
        min-height: 100vh;
        display: flex;
        width: 100%;
      }
      .spin { animation: spin 1s linear infinite; }
      @keyframes spin { to { transform: rotate(360deg); } }

      /* ---- Side nav (desktop) ---- */
      .side-nav {
        width: 232px;
        flex-shrink: 0;
        background: ${C.bgElevated};
        border-right: 1px solid ${C.borderSoft};
        padding: 24px 16px;
        display: flex;
        flex-direction: column;
        position: sticky;
        top: 0;
        height: 100vh;
      }
      .brand { display: flex; align-items: center; gap: 10px; padding: 4px 8px 28px; }
      .brand-mark {
        width: 36px; height: 36px; border-radius: 10px;
        background: ${C.goldSoft}; color: ${C.gold};
        display: flex; align-items: center; justify-content: center;
        font-family: 'Fraunces', serif; font-size: 18px; font-weight: 600;
        border: 1px solid ${C.gold}33;
      }
      .brand-name { font-family: 'Fraunces', serif; font-weight: 600; font-size: 17px; letter-spacing: 0.2px; }
      .brand-tag { font-size: 11px; color: ${C.textFaint}; margin-top: 1px; }
      .side-nav-links { display: flex; flex-direction: column; gap: 4px; flex: 1; }
      .side-nav-link {
        display: flex; align-items: center; gap: 12px;
        padding: 10px 12px; border-radius: 10px;
        background: transparent; border: none; color: ${C.textDim};
        font-size: 14px; font-weight: 500; cursor: pointer; text-align: left;
        transition: background .15s ease, color .15s ease;
        font-family: 'Inter', sans-serif;
      }
      .side-nav-link:hover { background: ${C.surface}; color: ${C.text}; }
      .side-nav-link.active { background: ${C.goldSoft}; color: ${C.gold}; }
      .side-nav-footer { font-size: 11px; color: ${C.textFaint}; padding: 8px; border-top: 1px solid ${C.borderSoft}; padding-top: 16px; }

      /* ---- Mobile nav ---- */
      .mobile-nav { display: none; }

      /* ---- Main area ---- */
      .main-area { flex: 1; min-width: 0; display: flex; flex-direction: column; }
      .top-bar { padding: 28px 32px 8px; }
      .top-bar h1 { font-family: 'Fraunces', serif; font-size: 26px; font-weight: 600; margin: 0; }
      .top-bar p { color: ${C.textFaint}; font-size: 13px; margin: 4px 0 0; }
      .page-body { padding: 20px 32px 100px; flex: 1; }

      /* ---- Dashboard ---- */
      .dash { display: flex; flex-direction: column; gap: 18px; }
      .hero-card {
        position: relative;
        background: linear-gradient(160deg, ${C.surface}, ${C.bgElevated});
        border: 1px solid ${C.borderSoft};
        border-radius: 18px;
        padding: 24px 28px 26px;
        overflow: hidden;
      }
      .hero-stitch {
        position: absolute; left: 0; top: 0; bottom: 0; width: 3px;
        background-image: repeating-linear-gradient(to bottom, ${C.gold}88 0 6px, transparent 6px 12px);
      }
      .hero-top { display: flex; align-items: center; gap: 12px; margin-bottom: 14px; }
      .hero-month { font-family: 'JetBrains Mono', monospace; font-size: 13px; color: ${C.textDim}; letter-spacing: 0.5px; }
      .month-arrow { width: 26px; height: 26px; border-radius: 7px; border: 1px solid ${C.border}; background: ${C.surface2}; color: ${C.textDim}; display: flex; align-items: center; justify-content: center; cursor: pointer; }
      .month-arrow:hover { color: ${C.text}; border-color: ${C.gold}66; }
      .hero-balance-label { font-size: 12px; color: ${C.textFaint}; margin-bottom: 4px; }
      .hero-balance { font-family: 'Fraunces', serif; font-size: 42px; font-weight: 600; line-height: 1.1; }
      .hero-bar-track { height: 6px; border-radius: 4px; background: ${C.surface2}; margin-top: 18px; overflow: hidden; }
      .hero-bar-fill { height: 100%; border-radius: 4px; transition: width .4s ease; }
      .hero-bar-caption { font-size: 11.5px; color: ${C.textFaint}; margin-top: 6px; }
      .hero-stats { display: flex; gap: 28px; margin-top: 20px; }
      .hero-stat { display: flex; align-items: center; gap: 8px; }
      .hs-label { font-size: 11px; color: ${C.textFaint}; }
      .hs-val { font-family: 'JetBrains Mono', monospace; font-size: 15px; font-weight: 600; }

      .owed-row { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
      .owed-card { background: ${C.surface}; border: 1px solid; border-radius: 14px; padding: 14px 18px; }
      .owed-label { font-size: 12px; font-weight: 600; margin-bottom: 6px; }
      .owed-val { font-family: 'JetBrains Mono', monospace; font-size: 20px; font-weight: 600; }

      .dash-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
      .panel { background: ${C.surface}; border: 1px solid ${C.borderSoft}; border-radius: 16px; padding: 18px 20px; }
      .panel-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; }
      .panel-head h3 { font-family: 'Fraunces', serif; font-size: 15.5px; font-weight: 600; margin: 0; }
      .panel-head span { font-size: 11.5px; color: ${C.textFaint}; }
      .panel-head span.link { color: ${C.gold}; cursor: pointer; }

      .cat-list { display: flex; flex-direction: column; gap: 12px; }
      .cat-row { display: flex; align-items: center; gap: 10px; }
      .cat-icon { width: 28px; height: 28px; border-radius: 8px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
      .cat-info { flex: 1; min-width: 0; }
      .cat-top { display: flex; justify-content: space-between; font-size: 12.5px; margin-bottom: 5px; }
      .cat-top span:last-child { font-family: 'JetBrains Mono', monospace; color: ${C.textDim}; }
      .cat-track { height: 5px; border-radius: 3px; background: ${C.surface2}; overflow: hidden; }
      .cat-fill { height: 100%; border-radius: 3px; }

      .mini-emi-list { display: flex; flex-direction: column; gap: 12px; }
      .mini-emi-row { display: flex; justify-content: space-between; align-items: center; padding-bottom: 12px; border-bottom: 1px solid ${C.borderSoft}; }
      .mini-emi-row:last-child { border-bottom: none; padding-bottom: 0; }
      .mini-emi-name { font-size: 13.5px; font-weight: 500; }
      .mini-emi-due { font-size: 11px; color: ${C.textFaint}; margin-top: 2px; }
      .mini-emi-right { display: flex; align-items: center; gap: 10px; }
      .mini-emi-right span:first-child { font-family: 'JetBrains Mono', monospace; font-size: 13px; }

      .tx-list { display: flex; flex-direction: column; gap: 10px; }
      .tx-row { display: flex; align-items: center; gap: 10px; }
      .tx-info { flex: 1; min-width: 0; }
      .tx-top { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .tx-sub { font-size: 11px; color: ${C.textFaint}; margin-top: 1px; }
      .tx-amt { font-family: 'JetBrains Mono', monospace; font-size: 13px; font-weight: 600; }
      .tx-del { background: none; border: none; color: ${C.textFaint}; cursor: pointer; padding: 4px; opacity: 0; transition: opacity .15s; }
      .tx-row:hover .tx-del { opacity: 1; }
      .tx-del:hover { color: ${C.red}; }

      .status-badge { font-size: 10.5px; font-weight: 600; padding: 3px 8px; border-radius: 20px; white-space: nowrap; }
      .empty-state { color: ${C.textFaint}; font-size: 13px; padding: 20px 0; text-align: center; }

      /* ---- EMI page ---- */
      .emis-page { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; }
      .emi-card {
        position: relative;
        background: ${C.surface}; border: 1px solid ${C.borderSoft}; border-radius: 16px;
        padding: 20px 22px 18px 26px; overflow: hidden;
      }
      .emi-card.stamped { border-color: ${C.gold}44; }
      .emi-perf { position: absolute; left: 0; top: 0; bottom: 0; width: 4px; background-image: repeating-linear-gradient(to bottom, ${C.border} 0 5px, transparent 5px 10px); }
      .paid-stamp {
        position: absolute; top: 16px; right: 18px;
        border: 2px solid ${C.gold}; color: ${C.gold};
        font-family: 'JetBrains Mono', monospace; font-weight: 700; font-size: 11px;
        letter-spacing: 1.5px; padding: 4px 9px; border-radius: 6px;
        transform: rotate(8deg); opacity: 0.9;
        animation: stampIn .25s ease-out;
      }
      @keyframes stampIn { from { transform: rotate(8deg) scale(1.6); opacity: 0; } to { transform: rotate(8deg) scale(1); opacity: .9; } }
      .emi-top { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 14px; }
      .emi-top-actions { display: flex; gap: 4px; }
      .emi-card.editing { padding-bottom: 20px; }
      .edit-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 2px; }
      .emi-name { font-family: 'Fraunces', serif; font-size: 17px; font-weight: 600; }
      .emi-lender { font-size: 12px; color: ${C.textFaint}; margin-top: 2px; }
      .emi-amount-row { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; }
      .emi-amount { font-family: 'JetBrains Mono', monospace; font-size: 20px; font-weight: 600; }
      .emi-amount span { font-size: 12px; color: ${C.textFaint}; font-weight: 400; margin-left: 3px; }
      .emi-progress-wrap { margin-bottom: 16px; }
      .emi-progress-track { height: 7px; border-radius: 4px; background: ${C.surface2}; overflow: hidden; }
      .emi-progress-fill { height: 100%; background: linear-gradient(90deg, ${C.gold}, #E8C179); border-radius: 4px; transition: width .4s ease; }
      .emi-progress-caption { display: flex; justify-content: space-between; font-size: 11px; color: ${C.textFaint}; margin-top: 6px; }

      .grid-toggle {
        background: none; border: none; color: ${C.gold}; font-size: 11.5px; font-weight: 600;
        padding: 0; margin-bottom: 14px; cursor: pointer; font-family: 'Inter', sans-serif;
      }
      .grid-toggle:hover { text-decoration: underline; }
      .installment-grid {
        display: grid; grid-template-columns: repeat(auto-fill, minmax(30px, 1fr));
        gap: 6px; margin-bottom: 16px; padding: 12px; background: ${C.bgElevated};
        border: 1px solid ${C.borderSoft}; border-radius: 10px;
      }
      .inst-cell {
        aspect-ratio: 1; border-radius: 6px; border: 1px solid ${C.border}; background: ${C.surface2};
        color: ${C.textFaint}; font-size: 10px; font-family: 'JetBrains Mono', monospace; font-weight: 600;
        display: flex; align-items: center; justify-content: center; cursor: pointer; transition: transform .1s ease;
      }
      .inst-cell:hover { transform: scale(1.08); border-color: ${C.gold}88; }
      .inst-cell.paid { background: ${C.gold}; color: #1A1406; border-color: ${C.gold}; }
      .inst-cell.overdue { border-color: ${C.red}88; color: ${C.red}; }

      .field-hint { font-size: 11px; color: ${C.textFaint}; margin-top: 2px; }
      .field-hint strong { color: ${C.gold}; }

      .emi-bottom { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
      .emi-due-info { font-size: 12px; color: ${C.textDim}; }
      .emi-due-info strong { color: ${C.text}; font-weight: 600; }

      .paid-btn {
        display: flex; align-items: center; gap: 6px;
        background: ${C.gold}; color: #1A1406; border: none;
        font-size: 12.5px; font-weight: 700; padding: 8px 14px; border-radius: 9px;
        cursor: pointer; transition: opacity .15s;
      }
      .paid-btn:hover { opacity: 0.88; }
      .paid-btn.undo { background: ${C.surface2}; color: ${C.textDim}; border: 1px solid ${C.border}; }

      .icon-btn { background: none; border: none; color: ${C.textFaint}; cursor: pointer; padding: 4px; }
      .icon-btn.danger:hover { color: ${C.red}; }

      .confirm-row { margin-top: 14px; padding-top: 12px; border-top: 1px solid ${C.borderSoft}; display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 12px; color: ${C.textDim}; }
      .confirm-row > div { display: flex; gap: 8px; }
      .mini-btn { background: ${C.surface2}; border: 1px solid ${C.border}; color: ${C.textDim}; font-size: 11.5px; font-weight: 600; padding: 6px 10px; border-radius: 7px; cursor: pointer; }
      .mini-btn.danger { color: ${C.red}; border-color: ${C.red}44; }
      .mini-btn.success { color: ${C.emerald}; border-color: ${C.emerald}44; }

      /* ---- Add New page ---- */
      .add-page { max-width: 560px; }
      .type-tabs { display: flex; gap: 6px; margin-bottom: 18px; flex-wrap: wrap; }
      .type-tab {
        background: ${C.surface}; border: 1px solid ${C.borderSoft}; color: ${C.textDim};
        font-size: 12.5px; font-weight: 600; padding: 8px 14px; border-radius: 20px; cursor: pointer;
        font-family: 'Inter', sans-serif;
      }
      .type-tab.active { background: ${C.goldSoft}; border-color: ${C.gold}66; color: ${C.gold}; }
      .form-card { background: ${C.surface}; border: 1px solid ${C.borderSoft}; border-radius: 16px; padding: 24px; }
      .entry-form { display: flex; flex-direction: column; gap: 16px; }
      .field-row { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
      .field { display: flex; flex-direction: column; gap: 6px; }
      .field-label { font-size: 12px; color: ${C.textDim}; font-weight: 500; }
      .field-error { font-size: 11px; color: ${C.red}; display: flex; align-items: center; gap: 4px; }
      .input {
        background: ${C.bgElevated}; border: 1px solid ${C.border}; color: ${C.text};
        border-radius: 10px; padding: 10px 12px; font-size: 13.5px; font-family: 'Inter', sans-serif;
        outline: none; width: 100%;
      }
      .input:focus { border-color: ${C.gold}88; }
      .input::-webkit-calendar-picker-indicator { filter: invert(0.7); }
      .chip-row { display: flex; flex-wrap: wrap; gap: 8px; }
      .chip { background: ${C.bgElevated}; border: 1px solid ${C.border}; color: ${C.textDim}; font-size: 12.5px; padding: 7px 12px; border-radius: 20px; cursor: pointer; font-family: 'Inter', sans-serif; }
      .chip.active { background: ${C.goldSoft}; border-color: ${C.gold}88; color: ${C.gold}; }
      .submit-btn {
        background: ${C.rose}; color: #fff; border: none; font-weight: 700; font-size: 14px;
        padding: 12px; border-radius: 10px; cursor: pointer; margin-top: 4px;
      }
      .submit-btn.income { background: ${C.emerald}; }
      .submit-btn:hover { opacity: 0.9; }

      .success-toast, .save-error-toast {
        position: fixed; bottom: 90px; left: 50%; transform: translateX(-50%);
        background: ${C.surface2}; border: 1px solid ${C.border}; border-radius: 30px;
        padding: 10px 18px; display: flex; align-items: center; gap: 8px; font-size: 12.5px;
        box-shadow: 0 8px 24px rgba(0,0,0,0.4); z-index: 50;
      }
      .save-error-toast { bottom: 20px; }

      /* ---- Borrow/Lend page ---- */
      .bl-page { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
      .bl-list { display: flex; flex-direction: column; gap: 12px; }
      .bl-row { display: flex; align-items: flex-start; gap: 10px; padding-bottom: 12px; border-bottom: 1px solid ${C.borderSoft}; }
      .bl-row:last-child { border-bottom: none; padding-bottom: 0; }
      .bl-row.settled { opacity: 0.5; }
      .bl-avatar { width: 30px; height: 30px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 13px; flex-shrink: 0; }
      .bl-info { flex: 1; min-width: 0; }
      .bl-top { display: flex; justify-content: space-between; align-items: center; }
      .bl-person { font-size: 13.5px; font-weight: 500; }
      .bl-amt { font-family: 'JetBrains Mono', monospace; font-weight: 600; font-size: 13.5px; }
      .bl-sub { font-size: 11px; color: ${C.textFaint}; margin-top: 2px; }
      .bl-overdue { display: flex; align-items: center; gap: 4px; font-size: 11px; color: ${C.red}; margin-top: 4px; }
      .bl-actions { display: flex; flex-direction: column; gap: 6px; align-items: flex-end; }

      /* ---- Responsive ---- */
      @media (max-width: 980px) {
        .dash-grid { grid-template-columns: 1fr; }
        .emis-page { grid-template-columns: 1fr; }
        .bl-page { grid-template-columns: 1fr; }
      }
      @media (max-width: 768px) {
        .side-nav { display: none; }
        .mobile-nav {
          display: flex; position: fixed; bottom: 0; left: 0; right: 0;
          background: ${C.bgElevated}; border-top: 1px solid ${C.borderSoft};
          padding: 8px 6px calc(8px + env(safe-area-inset-bottom));
          justify-content: space-around; z-index: 40;
        }
        .mobile-nav-link {
          background: none; border: none; color: ${C.textFaint}; display: flex; flex-direction: column;
          align-items: center; gap: 3px; font-size: 10px; padding: 4px 8px; cursor: pointer; font-family: 'Inter', sans-serif;
        }
        .mobile-nav-link.active { color: ${C.gold}; }
        .top-bar { padding: 20px 16px 4px; }
        .top-bar h1 { font-size: 21px; }
        .page-body { padding: 14px 16px 90px; }
        .hero-balance { font-size: 32px; }
        .owed-row { grid-template-columns: 1fr 1fr; }
        .field-row { grid-template-columns: 1fr; }
      }
    `}</style>
  );
}
