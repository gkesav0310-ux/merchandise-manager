
import { useEffect, useState } from "react";
import {
  ArrowRight, BarChart3, ClipboardList, CreditCard, LogOut,
  Package, ShieldCheck, Shirt, Users, UserRound, KeyRound,
  Settings, Plus, RefreshCw, Power, Tag, Search, Download, Trash2, FileSpreadsheet
} from "lucide-react";

type User = {
  id: string;
  full_name: string;
  username: string;
  role: "owner" | "sales_representative";
};

type Event = {
  id: string;
  name: string;
  event_year: number;
  is_active: number;
};

type Order = {
  id: string;
  student_name: string;
  phone_number: string;
  department: string;
  study_year: string;
  registration_number: string;
  size: string;
  quantity: number;
  total_amount_minor: number;
  payment_method: string;
  pitching_location: string;
  pitching_time_slot: string;
  sales_representative: string;
  created_at: string;
  event_name: string;
};

type Price = {
  id: string;
  size: string;
  price_minor: number;
  currency: string;
  effective_from: string;
  set_by: string;
};

const SIZES = ["XS", "S", "M", "L", "XL", "XXL", "XXXL"];

const money = (minor: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(minor / 100);

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init?.headers || {}),
    },
    credentials: "include",
  });

  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
  };

  if (!response.ok) throw new Error(data.error || "Request failed");
  return data as T;
}

type Page = "overview" | "records" | "reports" | "profile" | "controls";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [events, setEvents] = useState<Event[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [activeEvent, setActiveEvent] = useState("");
  const [error, setError] = useState("");
  const [activePage, setActivePage] = useState<Page>("overview");

  async function refresh() {
    if (!user) return;

    try {
      const [eventData, orderData] = await Promise.all([
        api<{ events: Event[] }>("/api/events"),
        api<{ orders: Order[] }>("/api/orders"),
      ]);

      setEvents(eventData.events);
      setOrders(orderData.orders);

      if (!activeEvent && eventData.events.length) {
        setActiveEvent(eventData.events[0].id);
      }
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load dashboard");
    }
  }

  useEffect(() => {
    api<{ user: User }>("/api/auth/me")
      .then((data) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (user) refresh();
  }, [user]);

  async function login(username: string, password: string) {
    setError("");

    const data = await api<{ user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });

    setUser(data.user);
    setActivePage("overview");
  }

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    setUser(null);
    setOrders([]);
    setEvents([]);
    setActivePage("overview");
  }

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="brand-mark"><Shirt size={25} /></div>
        <span>Loading Merchandise Manager…</span>
      </div>
    );
  }

  if (!user) return <Login onLogin={login} error={error} />;

  const totalShirts = orders.reduce((sum, order) => sum + order.quantity, 0);
  const totalAmount = orders.reduce((sum, order) => sum + order.total_amount_minor, 0);
  const cash = orders
    .filter(o => o.payment_method === "Cash")
    .reduce((s, o) => s + o.total_amount_minor, 0);
  const upi = orders
    .filter(o => o.payment_method === "UPI")
    .reduce((s, o) => s + o.total_amount_minor, 0);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><Shirt size={22} /></div>
          <div>
            <strong>Merchandise Manager</strong>
            <small>MERCHANDISE PORTAL</small>
          </div>
        </div>

        <div className="side-label">WORKSPACE</div>

        <button
          className={`nav-item ${activePage === "overview" ? "active" : ""}`}
          onClick={() => setActivePage("overview")}
        >
          <BarChart3 size={18} /> Overview
        </button>

        <button
          className={`nav-item ${activePage === "records" ? "active" : ""}`}
          onClick={() => setActivePage("records")}
        >
          <Users size={18} /> Student records
        </button>

        {user.role === "owner" && (
          <>
            <button
              className={`nav-item ${activePage === "controls" ? "active" : ""}`}
              onClick={() => setActivePage("controls")}
            >
              <Settings size={18} /> Owner controls
            </button>

            <button
              className={`nav-item ${activePage === "reports" ? "active" : ""}`}
              onClick={() => setActivePage("reports")}
            >
              <ClipboardList size={18} /> Reports
            </button>

            <div className="side-label">ACCOUNT</div>

            <button
              className={`nav-item ${activePage === "profile" ? "active" : ""}`}
              onClick={() => setActivePage("profile")}
            >
              <UserRound size={18} /> Profile & Security
            </button>
          </>
        )}

        <div className="sidebar-bottom">
          <div className="user-chip">
            <div className="avatar">
              {user.full_name.slice(0, 1).toUpperCase()}
            </div>
            <div>
              <strong>{user.full_name}</strong>
              <small>{user.role === "owner" ? "Merchandise Manager Owner" : "Sales Representative"}</small>
            </div>
          </div>

          <button className="logout" onClick={logout}>
            <LogOut size={17} /> Sign out
          </button>
        </div>
      </aside>

      <main className="main">
        {activePage === "profile" && user.role === "owner" ? (
          <ProfilePage user={user} setUser={setUser} />
        ) : activePage === "controls" && user.role === "owner" ? (
          <EventManagement />
        ) : activePage === "records" ? (
          <StudentRecords orders={orders} refresh={refresh} user={user} />
        ) : activePage === "reports" && user.role === "owner" ? (
          <Reports orders={orders} events={events} />
        ) : (
          <>
            <header className="topbar">
              <div>
                <span className="eyebrow">MERCHANDISE MANAGEMENT</span>
                <h1>Good day, {user.full_name.split(" ")[0]}</h1>
                <p>Here’s your merchandise activity at a glance.</p>
              </div>
              <div className="top-actions">
                <span className="event-pill">
                  <span className="live-dot" /> Sales Representative portal
                </span>
              </div>
            </header>

            {error && <div className="notice error">{error}</div>}

            <section className="event-strip">
              <div>
                <span className="eyebrow">CURRENT EVENT</span>
                <strong>
                  {events.find(e => e.id === activeEvent)?.name || "No event configured"}
                </strong>
                <small>
                  {events.find(e => e.id === activeEvent)?.event_year ||
                    "Ask a owner to configure an event"}
                </small>
              </div>

              <select
                value={activeEvent}
                onChange={e => setActiveEvent(e.target.value)}
              >
                <option value="">All available events</option>
                {events.map(e => (
                  <option key={e.id} value={e.id}>
                    {e.name} {e.event_year}
                  </option>
                ))}
              </select>
            </section>

            <section className="stats-grid">
              <Stat
                icon={<Shirt />}
                label="T-shirts recorded"
                value={totalShirts.toString()}
                tone="blue"
              />
              <Stat
                icon={<CreditCard />}
                label="Recorded sales value"
                value={money(totalAmount)}
                tone="green"
              />
              <Stat
                icon={<Package />}
                label="Student orders"
                value={orders.length.toString()}
                tone="violet"
              />
              <Stat
                icon={<BarChart3 />}
                label="Payment split"
                value={`${money(cash)} / ${money(upi)}`}
                sub="Cash / UPI"
                tone="amber"
              />
            </section>

            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>Recent student orders</h2>
                  <p>Latest entries visible to your account.</p>
                </div>
                <button className="secondary-button" onClick={refresh}>
                  Refresh data
                </button>
              </div>

              {orders.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon">
                    <ClipboardList size={25} />
                  </div>
                  <strong>No orders yet</strong>
                  <p>
                    Once events, prices and time slots are configured,
                    student orders will appear here.
                  </p>
                </div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Student</th>
                        <th>Event</th>
                        <th>Size / Qty</th>
                        <th>Pitching slot</th>
                        <th>Payment</th>
                        <th>Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.slice(0, 10).map(o => (
                        <tr key={o.id}>
                          <td>
                            <strong>{o.student_name}</strong>
                            <small>{o.registration_number}</small>
                          </td>
                          <td>{o.event_name}</td>
                          <td>{o.size} / {o.quantity}</td>
                          <td>
                            {o.pitching_location}
                            <small>{o.pitching_time_slot}</small>
                          </td>
                          <td>
                            <span className={`payment ${o.payment_method.toLowerCase()}`}>
                              {o.payment_method}
                            </span>
                          </td>
                          <td className="amount">{money(o.total_amount_minor)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <footer>
              Merchandise Manager · Winter Event × Summer Event
              <span>Authorised sales_representative access</span>
            </footer>
          </>
        )}
      </main>
    </div>
  );
}


function exportCsv(filename: string, rows: string[][]) {
  const csv = rows.map(row => row.map(value => `"${String(value ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function StudentRecords({ orders, refresh, user }: { orders: Order[]; refresh: () => Promise<void>; user: User }) {
  const [query, setQuery] = useState("");
  const [eventFilter, setEventFilter] = useState("all");
  const [busyId, setBusyId] = useState("");
  const [notice, setNotice] = useState("");
  const events = Array.from(new Set(orders.map(o => o.event_name).filter(Boolean)));
  const filtered = orders.filter(o => {
    const q = query.trim().toLowerCase();
    const matches = !q || [o.student_name, o.registration_number, o.phone_number, o.department, o.sales_representative].some(v => String(v || "").toLowerCase().includes(q));
    return matches && (eventFilter === "all" || o.event_name === eventFilter);
  });

  async function removeRecord(order: Order) {
    if (!window.confirm(`Delete the record for ${order.student_name}? This is a soft delete and will remove it from normal views.`)) return;
    setBusyId(order.id); setNotice("");
    try {
      await api(`/api/orders/${order.id}`, { method: "DELETE" });
      setNotice("Student record deleted.");
      await refresh();
    } catch (e) { setNotice(e instanceof Error ? e.message : "Unable to delete record."); }
    finally { setBusyId(""); }
  }

  return <>
    <header className="topbar"><div><span className="eyebrow">STUDENT DATABASE</span><h1>Student records</h1><p>Search and review merchandise registrations and order details.</p></div><span className="event-pill"><Users size={15}/> {filtered.length} records</span></header>
    {notice && <div className="notice">{notice}</div>}
    <section className="panel records-panel">
      <div className="records-toolbar">
        <label className="search-field"><Search size={17}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search name, registration no., phone, department…" /></label>
        <select value={eventFilter} onChange={e => setEventFilter(e.target.value)}><option value="all">All events</option>{events.map(name => <option key={name} value={name}>{name}</option>)}</select>
        <button className="secondary-button" onClick={() => exportCsv("student-records.csv", [["Student name","Registration number","Phone","Department","Study year","Event","Size","Quantity","Amount INR","Payment","Sales representative","Pitching location","Time slot","Created at"], ...filtered.map(o => [o.student_name,o.registration_number,o.phone_number,o.department,o.study_year,o.event_name,o.size,String(o.quantity),String(o.total_amount_minor/100),o.payment_method,o.sales_representative,o.pitching_location,o.pitching_time_slot,o.created_at])])}><Download size={14}/> Export CSV</button>
        <button className="secondary-button" onClick={refresh}><RefreshCw size={14}/> Refresh</button>
      </div>
      <div className="table-wrap"><table><thead><tr><th>Student</th><th>Contact / department</th><th>Event</th><th>Size / Qty</th><th>Pitching</th><th>Sales rep</th><th>Payment</th><th>Amount</th>{user.role === "owner" && <th>Action</th>}</tr></thead><tbody>
        {filtered.map(o => <tr key={o.id}><td><strong>{o.student_name}</strong><small>{o.registration_number}</small></td><td>{o.phone_number || "—"}<small>{o.department || "—"} · {o.study_year || "—"}</small></td><td>{o.event_name}</td><td>{o.size} / {o.quantity}</td><td>{o.pitching_location}<small>{o.pitching_time_slot}</small></td><td>{o.sales_representative}</td><td><span className={`payment ${o.payment_method.toLowerCase()}`}>{o.payment_method}</span></td><td className="amount">{money(o.total_amount_minor)}</td>{user.role === "owner" && <td><button className="icon-danger" title="Delete record" disabled={busyId === o.id} onClick={() => removeRecord(o)}><Trash2 size={15}/></button></td>}</tr>)}
        {filtered.length === 0 && <tr><td colSpan={user.role === "owner" ? 9 : 8}><div className="empty-state"><strong>No matching student records</strong><p>Try another search term or event filter.</p></div></td></tr>}
      </tbody></table></div>
      <div className="records-foot">Showing {filtered.length} of {orders.length} loaded records. The server currently returns the latest 500 active orders.</div>
    </section>
    <footer>Merchandise Manager <span>Student records</span></footer>
  </>;
}

function Reports({ orders, events }: { orders: Order[]; events: Event[] }) {
  const [eventId, setEventId] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const selected = orders.filter(o => (eventId === "all" || events.some(e => e.id === eventId && `${e.name} ${e.event_year}` === o.event_name)) && (!fromDate || o.created_at.slice(0,10) >= fromDate) && (!toDate || o.created_at.slice(0,10) <= toDate));
  const total = selected.reduce((sum,o) => sum + o.total_amount_minor, 0);
  const units = selected.reduce((sum,o) => sum + o.quantity, 0);
  const cash = selected.filter(o => o.payment_method === "Cash").reduce((sum,o) => sum + o.total_amount_minor, 0);
  const upi = selected.filter(o => o.payment_method === "UPI").reduce((sum,o) => sum + o.total_amount_minor, 0);
  const bySize = SIZES.map(size => ({ size, qty: selected.filter(o => o.size === size).reduce((sum,o) => sum + o.quantity,0) })).filter(x => x.qty > 0);
  const byRep = Array.from(new Set(selected.map(o => o.sales_representative))).map(name => ({ name, orders: selected.filter(o => o.sales_representative === name).length, amount: selected.filter(o => o.sales_representative === name).reduce((sum,o) => sum + o.total_amount_minor,0) })).sort((a,b) => b.amount-a.amount);
  const maxSize = Math.max(1, ...bySize.map(x => x.qty));
  return <>
    <header className="topbar"><div><span className="eyebrow">BUSINESS INTELLIGENCE</span><h1>Reports & analytics</h1><p>Sales performance, payment collection and merchandise demand.</p></div><span className="event-pill"><FileSpreadsheet size={15}/> Owner reports</span></header>
    <section className="panel report-filters"><label>Event<select value={eventId} onChange={e => setEventId(e.target.value)}><option value="all">All events</option>{events.map(e => <option key={e.id} value={e.id}>{e.name} {e.event_year}</option>)}</select></label><label>From date<input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)}/></label><label>To date<input type="date" value={toDate} min={fromDate || undefined} onChange={e => setToDate(e.target.value)}/></label><button className="secondary-button" onClick={() => {setEventId("all");setFromDate("");setToDate("");}}>Clear filters</button></section>
    <section className="stats-grid"><Stat icon={<CreditCard/>} label="Recorded sales" value={money(total)} tone="green"/><Stat icon={<Package/>} label="Student orders" value={String(selected.length)} tone="violet"/><Stat icon={<Shirt/>} label="T-shirts sold" value={String(units)} tone="blue"/><Stat icon={<BarChart3/>} label="Average order value" value={money(selected.length ? Math.round(total/selected.length) : 0)} tone="amber"/></section>
    <div className="report-grid"><section className="panel"><div className="panel-heading"><div><h2>Payment collection</h2><p>Collected amount by payment method.</p></div></div><div className="report-payment"><div><span>Cash</span><strong>{money(cash)}</strong><div className="meter"><i style={{width:`${total ? cash/total*100 : 0}%`}}/></div></div><div><span>UPI</span><strong>{money(upi)}</strong><div className="meter upi-meter"><i style={{width:`${total ? upi/total*100 : 0}%`}}/></div></div></div></section>
    <section className="panel"><div className="panel-heading"><div><h2>Size demand</h2><p>Quantity sold by T-shirt size.</p></div></div>{bySize.length ? <div className="bar-list">{bySize.map(item=><div className="bar-row" key={item.size}><b>{item.size}</b><div className="meter"><i style={{width:`${item.qty/maxSize*100}%`}}/></div><strong>{item.qty}</strong></div>)}</div> : <div className="management-empty">No sales in this filter.</div>}</section></div>
    <section className="panel report-table"><div className="panel-heading"><div><h2>Sales representative performance</h2><p>Order count and recorded sales by representative.</p></div><button className="secondary-button" onClick={() => exportCsv("merchandise-report.csv", [["Sales representative","Orders","Sales INR"], ...byRep.map(r=>[r.name,String(r.orders),String(r.amount/100)])])}><Download size={14}/> Export report</button></div><div className="table-wrap"><table><thead><tr><th>Sales representative</th><th>Orders</th><th>Recorded sales</th></tr></thead><tbody>{byRep.map(r=><tr key={r.name}><td><strong>{r.name}</strong></td><td>{r.orders}</td><td className="amount">{money(r.amount)}</td></tr>)}{!byRep.length && <tr><td colSpan={3}>No sales data for the selected filters.</td></tr>}</tbody></table></div></section>
    <div className="report-export"><button className="profile-save-button" onClick={() => exportCsv("merchandise-full-report.csv", [["Student","Registration number","Phone","Department","Study year","Event","Size","Quantity","Amount INR","Payment","Sales representative","Pitching location","Time slot","Date"], ...selected.map(o=>[o.student_name,o.registration_number,o.phone_number,o.department,o.study_year,o.event_name,o.size,String(o.quantity),String(o.total_amount_minor/100),o.payment_method,o.sales_representative,o.pitching_location,o.pitching_time_slot,o.created_at])])}><Download size={16}/> Download detailed report (CSV)</button></div>
    <footer>Merchandise Manager <span>Reports use the latest 500 active orders.</span></footer>
  </>;
}

function EventManagement() {
  const [events, setEvents] = useState<Event[]>([]);
  const [selectedEvent, setSelectedEvent] = useState("");
  const [prices, setPrices] = useState<Price[]>([]);
  const [eventName, setEventName] = useState<"Winter Event" | "Summer Event">("Winter Event");
  const [eventYear, setEventYear] = useState(String(new Date().getFullYear()));
  const [priceSize, setPriceSize] = useState("M");
  const [priceAmount, setPriceAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [loadingPrices, setLoadingPrices] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function loadEvents() {
    setLoadingEvents(true);
    setError("");

    try {
      const data = await api<{ events: Event[] }>("/api/events");
      setEvents(data.events);
      setSelectedEvent(current =>
        data.events.some(e => e.id === current)
          ? current
          : data.events[0]?.id || ""
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load events");
    } finally {
      setLoadingEvents(false);
    }
  }

  async function loadPrices(eventId: string) {
    if (!eventId) {
      setPrices([]);
      return;
    }

    setLoadingPrices(true);
    try {
      const data = await api<{ prices: Price[] }>(
        `/api/admin/prices?eventId=${encodeURIComponent(eventId)}`
      );
      setPrices(data.prices || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load prices");
    } finally {
      setLoadingPrices(false);
    }
  }

  useEffect(() => {
    loadEvents();
  }, []);

  useEffect(() => {
    if (selectedEvent) loadPrices(selectedEvent);
    else setPrices([]);
  }, [selectedEvent]);

  async function createEvent(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");

    const year = Number(eventYear);

    if (!Number.isInteger(year) || year < 2020 || year > 2100) {
      setError("Enter a valid event year between 2020 and 2100.");
      setBusy(false);
      return;
    }

    try {
      await api("/api/admin/events", {
        method: "POST",
        body: JSON.stringify({
          name: eventName,
          eventYear: year,
          active: false,
        }),
      });

      setMessage(`${eventName} ${year} created successfully.`);
      await loadEvents();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to create event");
    } finally {
      setBusy(false);
    }
  }

  async function toggleEvent(event: Event) {
    setBusy(true);
    setError("");
    setMessage("");

    try {
      await api(`/api/admin/events/${event.id}`, {
        method: "PATCH",
        body: JSON.stringify({ active: event.is_active !== 1 }),
      });

      setMessage(
        `${event.name} ${event.event_year} ${
          event.is_active === 1 ? "deactivated" : "activated"
        }.`
      );
      await loadEvents();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to update event");
    } finally {
      setBusy(false);
    }
  }

  async function savePrice(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedEvent) {
      setError("Select an event first.");
      return;
    }

    const amount = Number(priceAmount);

    if (!Number.isFinite(amount) || amount < 0 || amount > 1000000) {
      setError("Enter a valid price.");
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");

    try {
      await api("/api/admin/prices", {
        method: "POST",
        body: JSON.stringify({
          eventId: selectedEvent,
          size: priceSize,
          amount,
        }),
      });

      setMessage(`Price for size ${priceSize} updated successfully.`);
      setPriceAmount("");
      await loadPrices(selectedEvent);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save price");
    } finally {
      setBusy(false);
    }
  }

  const latestPrices = SIZES.map(size => ({
    size,
    price: prices.find(p => p.size === size),
  }));

  const selected = events.find(e => e.id === selectedEvent);

  return (
    <>
      <header className="topbar">
        <div>
          <span className="eyebrow">ADMINISTRATION</span>
          <h1>Owner controls</h1>
          <p>Manage merchandise events and T-shirt pricing.</p>
        </div>
        <div className="top-actions">
          <span className="event-pill">
            <ShieldCheck size={16} /> Owner access
          </span>
        </div>
      </header>

      {error && <div className="notice error">{error}</div>}
      {message && <div className="profile-message success"><ShieldCheck size={18} />{message}</div>}

      <section className="panel management-panel">
        <div className="panel-heading">
          <div>
            <h2><Settings size={18} /> Event management</h2>
            <p>Create and manage Winter Event and Summer Event events.</p>
          </div>
          <button className="secondary-button" onClick={loadEvents} disabled={loadingEvents}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>

        <div className="event-management-list">
          {loadingEvents ? (
            <div className="management-loading">Loading events…</div>
          ) : events.length === 0 ? (
            <div className="management-empty">No events have been created yet.</div>
          ) : (
            events.map(event => (
              <div className="managed-event" key={event.id}>
                <div className="managed-event-icon"><Shirt size={20} /></div>
                <div className="managed-event-info">
                  <strong>{event.name} {event.event_year}</strong>
                  <span>
                    {event.is_active === 1 ? "Active event" : "Inactive event"}
                  </span>
                </div>
                <span className={`status-label ${event.is_active === 1 ? "status-active" : "status-inactive"}`}>
                  {event.is_active === 1 ? "Active" : "Inactive"}
                </span>
                <button
                  className={`event-toggle ${event.is_active === 1 ? "deactivate" : "activate"}`}
                  onClick={() => toggleEvent(event)}
                  disabled={busy}
                >
                  <Power size={14} />
                  {event.is_active === 1 ? "Deactivate" : "Activate"}
                </button>
              </div>
            ))
          )}
        </div>

        <div className="management-divider" />

        <div className="subsection-heading">
          <div>
            <h3><Plus size={17} /> Create a new event</h3>
            <p>Each event is stored separately by name and year.</p>
          </div>
        </div>

        <form className="management-form event-create-form" onSubmit={createEvent}>
          <label>
            Event name
            <select value={eventName} onChange={e => setEventName(e.target.value as "Winter Event" | "Summer Event")}>
              <option value="Winter Event">Winter Event</option>
              <option value="Summer Event">Summer Event</option>
            </select>
          </label>
          <label>
            Event year
            <input
              type="number"
              min="2020"
              max="2100"
              value={eventYear}
              onChange={e => setEventYear(e.target.value)}
              required
            />
          </label>
          <button className="profile-save-button" type="submit" disabled={busy}>
            {busy ? "Please wait…" : "Create event"} <ArrowRight size={15} />
          </button>
        </form>
        <p className="management-note">
          New events are created as inactive. Activate an event when it is ready for sales.
        </p>
      </section>

      <section className="panel management-panel">
        <div className="panel-heading">
          <div>
            <h2><Tag size={18} /> T-shirt pricing</h2>
            <p>Configure prices separately for each event and shirt size.</p>
          </div>
        </div>

        <div className="price-event-select">
          <label>
            Select event
            <select
              value={selectedEvent}
              onChange={e => setSelectedEvent(e.target.value)}
              disabled={!events.length}
            >
              {events.length === 0 && <option value="">No events available</option>}
              {events.map(event => (
                <option key={event.id} value={event.id}>
                  {event.name} {event.event_year}
                </option>
              ))}
            </select>
          </label>
        </div>

        {selected && (
          <>
            <div className="selected-event-banner">
              <div>
                <span className="eyebrow">SELECTED EVENT</span>
                <strong>{selected.name} {selected.event_year}</strong>
              </div>
              <span className={`status-label ${selected.is_active === 1 ? "status-active" : "status-inactive"}`}>
                {selected.is_active === 1 ? "Active" : "Inactive"}
              </span>
            </div>

            <div className="subsection-heading price-heading">
              <div>
                <h3>Current prices</h3>
                <p>Latest configured price for each size.</p>
              </div>
            </div>

            {loadingPrices ? (
              <div className="management-loading">Loading prices…</div>
            ) : (
              <div className="price-grid">
                {latestPrices.map(item => (
                  <div className="price-size-card" key={item.size}>
                    <span className="size-label">{item.size}</span>
                    <strong>
                      {item.price ? money(item.price.price_minor) : "Not set"}
                    </strong>
                    <small>{item.price ? "Current price" : "Awaiting price"}</small>
                  </div>
                ))}
              </div>
            )}

            <div className="management-divider" />

            <div className="subsection-heading">
              <div>
                <h3><Plus size={17} /> Set a price</h3>
                <p>Adding a price creates a new price-history entry.</p>
              </div>
            </div>

            <form className="management-form price-form" onSubmit={savePrice}>
              <label>
                T-shirt size
                <select value={priceSize} onChange={e => setPriceSize(e.target.value)}>
                  {SIZES.map(size => <option key={size} value={size}>{size}</option>)}
                </select>
              </label>
              <label>
                Price (₹)
                <input
                  type="number"
                  min="0"
                  max="1000000"
                  step="0.01"
                  value={priceAmount}
                  onChange={e => setPriceAmount(e.target.value)}
                  placeholder="Enter amount"
                  required
                />
              </label>
              <button className="profile-save-button" type="submit" disabled={busy}>
                {busy ? "Saving…" : "Save price"} <ArrowRight size={15} />
              </button>
            </form>

            <p className="management-note">
              Price changes apply to new orders only. Existing orders retain the price recorded when they were created.
            </p>

            <div className="management-divider" />

            <div className="subsection-heading">
              <div>
                <h3>Price history</h3>
                <p>Previous price entries for this event.</p>
              </div>
            </div>

            {prices.length === 0 ? (
              <div className="management-empty">No prices have been configured for this event.</div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Size</th>
                      <th>Price</th>
                      <th>Effective from</th>
                      <th>Set by</th>
                    </tr>
                  </thead>
                  <tbody>
                    {prices.map(price => (
                      <tr key={price.id}>
                        <td><strong>{price.size}</strong></td>
                        <td className="amount">{money(price.price_minor)}</td>
                        <td>{new Date(price.effective_from).toLocaleString("en-IN")}</td>
                        <td>{price.set_by}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {!selected && !loadingEvents && (
          <div className="management-empty">
            Create an event first to configure its T-shirt prices.
          </div>
        )}
      </section>

      <footer>
        Merchandise Manager · Winter Event × Summer Event
        <span>Owner administration</span>
      </footer>
    </>
  );
}

function ProfilePage({
  user,
  setUser,
}: {
  user: User;
  setUser: (user: User | null) => void;
}) {
  const [mode, setMode] = useState<"none" | "username" | "password">("none");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [formError, setFormError] = useState("");

  function openForm(nextMode: "username" | "password") {
    setMode(nextMode);
    setCurrentPassword("");
    setNewUsername("");
    setNewPassword("");
    setConfirmPassword("");
    setMessage("");
    setFormError("");
  }

  function cancelForm() {
    setMode("none");
    setCurrentPassword("");
    setNewUsername("");
    setNewPassword("");
    setConfirmPassword("");
    setFormError("");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMessage("");
    setFormError("");

    if (!currentPassword) {
      setFormError("Please enter your current password.");
      return;
    }

    if (mode === "username" && !newUsername.trim()) {
      setFormError("Please enter your new username.");
      return;
    }

    if (mode === "password") {
      if (newPassword.length < 12) {
        setFormError("Your new password must contain at least 12 characters.");
        return;
      }

      if (newPassword !== confirmPassword) {
        setFormError("Your new passwords do not match.");
        return;
      }
    }

    setBusy(true);

    try {
      const result = await api<{ ok: boolean; message: string }>("/api/account", {
        method: "PATCH",
        body: JSON.stringify({
          currentPassword,
          ...(mode === "username" ? { newUsername: newUsername.trim() } : {}),
          ...(mode === "password" ? { newPassword } : {}),
        }),
      });

      if (mode === "password") {
        alert("Password changed successfully. Please sign in again.");
        setUser(null);
        return;
      }

      setUser({ ...user, username: newUsername.trim() });
      setMode("none");
      setCurrentPassword("");
      setNewUsername("");
      setMessage(result.message || "Username updated successfully.");
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Unable to update account."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="topbar">
        <div>
          <span className="eyebrow">ACCOUNT MANAGEMENT</span>
          <h1>Profile & Security</h1>
          <p>Manage your personal details and account security.</p>
        </div>
        <div className="top-actions">
          <span className="event-pill">
            <ShieldCheck size={16} /> Owner account
          </span>
        </div>
      </header>

      {message && (
        <div className="profile-message success">
          <ShieldCheck size={18} />
          {message}
        </div>
      )}

      <section className="profile-card">
        <div className="profile-card-heading">
          <div className="profile-heading-icon"><UserRound size={21} /></div>
          <div>
            <h2>Profile information</h2>
            <p>Your registered Merchandise Manager account details.</p>
          </div>
        </div>

        <div className="profile-details">
          <div className="profile-detail">
            <span>FULL NAME</span>
            <strong>{user.full_name}</strong>
          </div>
          <div className="profile-detail">
            <span>USERNAME</span>
            <strong>{user.username}</strong>
          </div>
          <div className="profile-detail">
            <span>ACCOUNT ROLE</span>
            <strong>Merchandise Manager Owner</strong>
          </div>
        </div>
      </section>

      <section className="profile-card">
        <div className="profile-card-heading">
          <div className="profile-heading-icon"><KeyRound size={21} /></div>
          <div>
            <h2>Login & security</h2>
            <p>Choose what you would like to update.</p>
          </div>
        </div>

        <div className="security-actions">
          <div className="security-action">
            <div className="security-action-icon"><UserRound size={20} /></div>
            <div className="security-action-info">
              <strong>Change username</strong>
              <span>Update the username used to sign in.</span>
            </div>
            <button type="button" className="profile-action-button" onClick={() => openForm("username")}>
              Change username <ArrowRight size={15} />
            </button>
          </div>

          <div className="profile-separator" />

          <div className="security-action">
            <div className="security-action-icon"><KeyRound size={20} /></div>
            <div className="security-action-info">
              <strong>Change password</strong>
              <span>Update your password and protect your account.</span>
            </div>
            <button type="button" className="profile-action-button" onClick={() => openForm("password")}>
              Change password <ArrowRight size={15} />
            </button>
          </div>
        </div>

        {mode !== "none" && (
          <div className="profile-edit-panel">
            <div className="profile-edit-heading">
              <div>
                <span className="eyebrow">ACCOUNT SETTINGS</span>
                <h3>{mode === "username" ? "Update username" : "Update password"}</h3>
                <p>
                  {mode === "username"
                    ? "Enter your current password to confirm this change."
                    : "Verify your current password before choosing a new one."}
                </p>
              </div>
            </div>

            {formError && <div className="notice error">{formError}</div>}

            <form onSubmit={submit} className="profile-form">
              <label>
                Current password
                <input
                  type="password"
                  value={currentPassword}
                  onChange={e => setCurrentPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                  placeholder="Enter current password"
                />
              </label>

              {mode === "username" && (
                <label>
                  New username
                  <input
                    value={newUsername}
                    onChange={e => setNewUsername(e.target.value)}
                    autoComplete="username"
                    required
                    minLength={3}
                    maxLength={32}
                    placeholder="Enter new username"
                  />
                </label>
              )}

              {mode === "password" && (
                <>
                  <label>
                    New password
                    <input
                      type="password"
                      value={newPassword}
                      onChange={e => setNewPassword(e.target.value)}
                      autoComplete="new-password"
                      required
                      minLength={12}
                      placeholder="Enter new password"
                    />
                  </label>
                  <label>
                    Confirm new password
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={e => setConfirmPassword(e.target.value)}
                      autoComplete="new-password"
                      required
                      minLength={12}
                      placeholder="Confirm new password"
                    />
                  </label>
                  <p className="profile-hint">
                    Your new password must contain at least 12 characters.
                    You will need to sign in again after changing it.
                  </p>
                </>
              )}

              <div className="profile-form-actions">
                <button type="button" className="profile-cancel-button" onClick={cancelForm} disabled={busy}>
                  Cancel
                </button>
                <button type="submit" className="profile-save-button" disabled={busy}>
                  {busy ? "Saving…" : "Save changes"}
                  {!busy && <ArrowRight size={16} />}
                </button>
              </div>
            </form>
          </div>
        )}
      </section>

      <section className="profile-card">
        <div className="profile-card-heading">
          <div className="profile-heading-icon security-green"><ShieldCheck size={21} /></div>
          <div>
            <h2>Security status</h2>
            <p>Account protection information.</p>
          </div>
        </div>

        <div className="security-status">
          <ShieldCheck size={19} />
          <div>
            <strong>Your account is protected</strong>
            <span>
              Passwords are securely hashed and login sessions use
              HttpOnly cookies.
            </span>
          </div>
        </div>
      </section>

      <footer>
        Merchandise Manager · Winter Event × Summer Event
        <span>Account settings</span>
      </footer>
    </>
  );
}

function Stat({
  icon,
  label,
  value,
  sub,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
  tone: string;
}) {
  return (
    <div className="stat-card">
      <div className={`stat-icon ${tone}`}>{icon}</div>
      <span>{label}</span>
      <strong>{value}</strong>
      {sub && <small>{sub}</small>}
    </div>
  );
}

function Login({
  onLogin,
  error,
}: {
  onLogin: (u: string, p: string) => Promise<void>;
  error: string;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState("");
  const [needsOwner, setNeedsOwner] = useState(false);
  const [showSetup, setShowSetup] = useState(false);

  useEffect(() => {
    api<{ needsInitialOwner: boolean }>("/api/setup/status")
      .then((d) => setNeedsOwner(d.needsInitialOwner))
      .catch(() => setNeedsOwner(false));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    setSuccess("");

    try {
      await onLogin(username, password);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Unable to sign in");
    } finally {
      setBusy(false);
    }
  }

  if (showSetup) {
    return (
      <OwnerSetup
        onCancel={() => setShowSetup(false)}
        onCreated={() => {
          setShowSetup(false);
          setNeedsOwner(false);
          setSuccess("Owner account created. You can now sign in.");
        }}
      />
    );
  }

  return (
    <div className="login-page">
      <div className="login-decoration"></div>
      <div className="login-card">
        <div className="login-brand">
          <div className="brand-mark"><Shirt size={25} /></div>
          <div>
            <strong>Merchandise Manager</strong>
            <small>SALES & INVENTORY MANAGEMENT SYSTEM</small>
          </div>
        </div>

        <div className="login-title">
          <span className="eyebrow">SIGN IN</span>
          <h1>Welcome back.</h1>
          <p>Sign in with your username and password.</p>
        </div>

        {success && <div className="profile-message success"><ShieldCheck size={18} />{success}</div>}
        {(message || error) && <div className="notice error">{message || error}</div>}

        <form onSubmit={submit}>
          <label>
            Username
            <input
              value={username}
              onChange={e => setUsername(e.target.value)}
              autoComplete="username"
              required
              placeholder="Enter your username"
            />
          </label>

          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoComplete="current-password"
              required
              placeholder="Enter your password"
            />
          </label>

          <button className="primary-button" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
            <ArrowRight size={17} />
          </button>
        </form>

        {needsOwner && (
          <button type="button" className="profile-cancel-button" style={{ marginTop: 14, width: "100%" }} onClick={() => setShowSetup(true)}>
            First time? Create the owner account
          </button>
        )}

        <div className="login-foot">
          <ShieldCheck size={16} />
          Access is limited to authorised sales representatives and owners.
        </div>

        <div className="event-brand">
          WINTER EVENT <span>×</span> SUMMER EVENT
        </div>
      </div>
    </div>
  );
}

function OwnerSetup({
  onCancel,
  onCreated,
}: {
  onCancel: () => void;
  onCreated: () => void;
}) {
  const [setupCode, setSetupCode] = useState("");
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");

    if (password.length < 12) {
      setFormError("Your password must contain at least 12 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setFormError("The passwords do not match.");
      return;
    }

    setBusy(true);

    try {
      await api("/api/setup/initial-owner", {
        method: "POST",
        body: JSON.stringify({
          setupSecret: setupCode,
          fullName,
          username,
          password,
        }),
      });

      onCreated();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Unable to create the owner account.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-decoration"></div>
      <div className="login-card">
        <div className="login-brand">
          <div className="brand-mark"><KeyRound size={25} /></div>
          <div>
            <strong>Merchandise Manager</strong>
            <small>FIRST-TIME SETUP</small>
          </div>
        </div>

        <div className="login-title">
          <span className="eyebrow">OWNER ACCOUNT</span>
          <h1>Create owner.</h1>
          <p>Enter the setup code given by your deployment administrator, then choose your login details.</p>
        </div>

        {formError && <div className="notice error">{formError}</div>}

        <form onSubmit={submit}>
          <label>
            Setup code
            <input
              type="password"
              value={setupCode}
              onChange={e => setSetupCode(e.target.value)}
              autoComplete="off"
              required
              placeholder="Enter setup code"
            />
          </label>

          <label>
            Full name
            <input
              value={fullName}
              onChange={e => setFullName(e.target.value)}
              autoComplete="name"
              required
              placeholder="Enter your full name"
            />
          </label>

          <label>
            Username
            <input
              value={username}
              onChange={e => setUsername(e.target.value)}
              autoComplete="username"
              required
              minLength={3}
              maxLength={32}
              placeholder="Choose a username"
            />
          </label>

          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoComplete="new-password"
              required
              minLength={12}
              placeholder="At least 12 characters"
            />
          </label>

          <label>
            Confirm password
            <input
              type="password"
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              required
              minLength={12}
              placeholder="Re-enter password"
            />
          </label>

          <button className="primary-button" disabled={busy}>
            {busy ? "Creating…" : "Create owner account"}
            {!busy && <ArrowRight size={17} />}
          </button>
        </form>

        <button type="button" className="profile-cancel-button" style={{ marginTop: 14, width: "100%" }} onClick={onCancel} disabled={busy}>
          Back to sign in
        </button>
      </div>
    </div>
  );
}
