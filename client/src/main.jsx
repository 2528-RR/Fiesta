import React, {
  lazy,
  Suspense,
  useState as state,
  useEffect as effect,
  useRef,
  createContext,
  useContext,
} from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  HashRouter,
  Routes,
  Route,
  Link,
  NavLink,
  useParams,
  useNavigate,
  useLocation,
  Navigate,
} from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { motion, MotionConfig, useReducedMotion } from "framer-motion";
import {
  Asterisk,
  ArrowUpRight,
  ArrowRight,
  Bell,
  Moon,
  Sun,
  Ticket,
  ChevronRight,
  ChevronLeft,
  Menu,
  X,
  Calendar,
  MapPin,
  Check,
  Search,
} from "lucide-react";
import Lenis from "lenis";
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import "@fontsource/space-grotesk/700.css";
import "./style.css";
import { cache, request, useData, preview, date } from "./api";
const Desk = lazy(() => import("./Desk")),
  Pass = lazy(() => import("./Ticket"));
const Router = preview ? HashRouter : BrowserRouter;
const Context = createContext();
const useApp = () => useContext(Context);
const form = (e) => {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget));
};
function Pending({ query }) {
  const [slow, set] = state(false);
  effect(() => {
    const t = setTimeout(() => set(true), 3000);
    return () => clearTimeout(t);
  }, []);
  if (query?.error)
    return (
      <div role="alert">
        {query.error.message}{" "}
        <button onClick={() => query.refetch()}>Retry</button>
      </div>
    );
  return (
    <div className="skeleton" role="status">
      {slow ? "Waking up the server… this can take a minute." : "Loading…"}
    </div>
  );
}
function Hero() {
  const el = useRef(),
    reduce = useReducedMotion(),
    [visible, set] = state(false);
  const capable = React.useMemo(
    () =>
      !reduce &&
      innerWidth > 800 &&
      (navigator.hardwareConcurrency || 4) >= 4 &&
      !!window.WebGL2RenderingContext &&
      !!document.createElement("canvas").getContext("webgl2"),
    [reduce],
  );
  effect(() => {
    if (!capable) return;
    const o = new IntersectionObserver(([e]) => set(e.isIntersecting));
    o.observe(el.current);
    const scroller = new Lenis({ autoRaf: true });
    return () => {
      o.disconnect();
      scroller.destroy();
    };
  }, [capable]);
  return (
    <section className="hero">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <small>
          <i /> CAMPUS EVENTS
        </small>
        <h1>
          Make plans.
          <br />
          Find your <em>people.</em>
        </h1>
        <p>
          From open mics to all-night builds, discover what’s happening on
          campus and save your spot.
        </p>
        <div className="row">
          <Link className="primary" to="/explore">
            Explore events <ArrowUpRight />
          </Link>
          <a
            href="#clubs"
            onClick={(e) => {
              e.preventDefault();
              document.getElementById("clubs")?.scrollIntoView();
            }}
          >
            Meet the clubs <ArrowRight size={17} />
          </a>
        </div>
        {!navigator.userAgent.includes('RaghavaMobile/') && <a href="https://portfolio-one-black-39.vercel.app/android/Fiesta.apk" style={{display:'inline-block',fontSize:14,fontWeight:600,color:'inherit',padding:'10px 0',textDecoration:'underline'}}>Download Android app ↓</a>}
      </motion.div>
      <div ref={el} className="scene" aria-hidden="true">
        {capable ? (
          <Suspense fallback={<Ticket size={110} />}>
            <Pass visible={visible} />
          </Suspense>
        ) : (
          <div className="paperpass">
            ✳ Fiesta
            <br />
            Admit one
          </div>
        )}
      </div>
    </section>
  );
}
function Poster({ e }) {
  const n = ["Music", "Tech", "Art", "Sports", "Film", "Culture"].indexOf(
    e.category,
  );
  if (e.poster)
    return <img loading="lazy" className="art" src={e.poster} alt={e.title} />;
  return (
    <div className={"art art" + Math.max(0, n)} aria-hidden="true">
      <svg viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice">
        {n === 1 || n === 4
          ? Array.from({ length: 15 }, (_, i) => (
              <rect
                key={i}
                x={55 + i * 8}
                y={-30 + i * 8}
                width={280 - i * 16}
                height={280 - i * 16}
                stroke="currentColor"
                strokeWidth={4}
                fill="none"
                transform={"rotate(" + i * 4 + " 200 110)"}
              />
            ))
          : Array.from({ length: 24 }, (_, i) => (
              <ellipse
                key={i}
                cx={n === 2 ? 265 : 220}
                cy="110"
                rx={n === 3 ? 110 : 158}
                ry={n === 0 ? 15 : 46}
                fill={n === 0 ? "currentColor" : "none"}
                stroke="currentColor"
                strokeWidth="3"
                transform={"rotate(" + i * 15 + " 200 110)"}
              />
            ))}
      </svg>
      <b>{e.category}</b>
      <Asterisk size={36} />
    </div>
  );
}
function Cards({ events }) {
  return events.length ? (
    <div className="cards">
      {events.map((e, i) => (
        <motion.article
          key={e._id}
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ delay: Math.min(i, 5) * 0.045 }}
          whileHover={{ y: -5 }}
        >
          <Link to={"/event/" + e._id}>
            <Poster e={e} />
            <div className="pad">
              <small>
                {date(e.startTime)} · {e.fee ? "₹" + e.fee : "Free"}
              </small>
              <h3>{e.title}</h3>
              <p>
                {e.venue?.name} · {e.club?.name}
              </p>
            </div>
          </Link>
        </motion.article>
      ))}
    </div>
  ) : (
    <p>No events here yet. Try another date or category.</p>
  );
}
function Landing() {
  const q = useData("events", { upcoming: "1" }),
    clubs = useData("clubs"),
    [i, set] = state(0),
    events = q.data || [];
  return (
    <>
      <Hero />
      <section>
        <div className="between">
          <h2>Coming up</h2>
          <div className="row">
            <button
              aria-label="Previous events"
              disabled={!i}
              onClick={() => set(i - 1)}
            >
              <ChevronLeft />
            </button>
            <button
              aria-label="Next events"
              disabled={i + 3 >= events.length}
              onClick={() => set(i + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
        {q.data ? (
          <Cards events={events.slice(i, i + 3)} />
        ) : (
          <Pending query={q} />
        )}
      </section>
      <section className="band">
        <h2>How it works</h2>
        <div className="cards">
          {["Find an event", "Reserve your seat", "Show your QR ticket"].map(
            (t, i) => (
              <div key={t}>
                <small>0{i + 1}</small>
                <h3>{t}</h3>
              </div>
            ),
          )}
        </div>
      </section>
      <section id="clubs">
        <h2>Meet the clubs</h2>
        <p>
          {clubs.data?.length || 0} clubs featured · {events.length} upcoming
          events in this selection
        </p>
        <div className="row">
          {clubs.data?.map((c) => (
            <Link className="pill" key={c._id} to={"/explore?club=" + c._id}>
              {c.name} ↗
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
function Explore() {
  const location = useLocation();
  const [filters, set] = state({
      club: new URLSearchParams(location.search).get("club") || "",
      upcoming: "1",
    }),
    [list, toggle] = state(false);
  const change = (k, v) =>
    set({ ...filters, [k]: v || undefined, page: k === "page" ? v : 1 });
  const q = useData("events", filters),
    clubs = useData("clubs"),
    { user, act } = useApp();
  return (
    <section>
      <h2>Explore events</h2>
      <div className="row">
        <Search />
        <input
          aria-label="Search events"
          placeholder="Search events"
          onChange={(e) => change("search", e.target.value)}
        />
        <input
          aria-label="Event date"
          type="date"
          onChange={(e) => change("date", e.target.value)}
        />
        <select
          aria-label="Club"
          value={filters.club || ""}
          onChange={(e) => change("club", e.target.value)}
        >
          <option value="">All clubs</option>
          {clubs.data?.map((c) => (
            <option key={c._id} value={c._id}>
              {c.name}
            </option>
          ))}
        </select>
        <button onClick={() => toggle(!list)}>
          <Calendar />
          {list ? "Cards" : "Calendar"}
        </button>
        {user && filters.club && (
          <button onClick={() => act("clubs/" + filters.club + "/join", {})}>
            Request to join / accept invite
          </button>
        )}
      </div>
      <div className="row">
        {["All", "Music", "Tech", "Art", "Sports", "Film", "Culture"].map(
          (x) => (
            <button
              key={x}
              className={(filters.category || "All") === x ? "selected" : ""}
              onClick={() => change("category", x === "All" ? "" : x)}
            >
              {x}
            </button>
          ),
        )}
      </div>
      {!q.data ? (
        <Pending query={q} />
      ) : list ? (
        q.data.map((e) => (
          <Link className="line" key={e._id} to={"/event/" + e._id}>
            {date(e.startTime)} <b>{e.title}</b> {e.venue?.name}
          </Link>
        ))
      ) : (
        <Cards events={q.data} />
      )}
      <div className="row">
        {filters.page > 1 && (
          <button onClick={() => change("page", filters.page - 1)}>
            Previous
          </button>
        )}
        {q.data?.length === 20 && (
          <button onClick={() => change("page", (filters.page || 1) + 1)}>
            Next
          </button>
        )}
      </div>
    </section>
  );
}
function Details() {
  const { id } = useParams(),
    q = useData("events/" + id),
    { user, act } = useApp(),
    [saving, set] = state(false),
    [status, done] = state(""),
    [now, time] = state(Date.now());
  effect(() => {
    const t = setInterval(() => time(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  if (!q.data) return <Pending query={q} />;
  const e = q.data,
    left = e.capacity - e.seatsTaken,
    minutes = Math.ceil((Date.parse(e.registrationDeadline) - now) / 60000);
  async function register() {
    set(true);
    const r = await act("events/" + id + "/register", {});
    set(false);
    if (r) done(r.status);
  }
  return (
    <section className="detail">
      <div>
        <Link to="/explore">← Explore</Link>
        <Poster e={e} />
        <h2>{e.title}</h2>
        <p>{e.description}</p>
        <b>{e.club.name}</b>
      </div>
      <aside>
        <h3>{e.fee ? "₹" + e.fee : "Free entry"}</h3>
        <p>
          <Calendar />
          {date(e.startTime)}
        </p>
        <p>
          <MapPin />
          {e.venue.name} {e.venue.location}
        </p>
        <progress
          max={e.capacity}
          value={e.seatsTaken + (saving && left ? 1 : 0)}
        />
        <p>{Math.max(0, left - Number(saving))} seats left</p>
        <p>
          {minutes > 0
            ? "Registration closes in " +
              Math.floor(minutes / 60) +
              "h " +
              (minutes % 60) +
              "m"
            : "Registration closed"}
        </p>
        {status ? (
          <motion.div initial={{ scale: 0.85 }} animate={{ scale: 1 }}>
            <Check /> {status} · <Link to="/tickets">My events</Link>
          </motion.div>
        ) : preview ? (
          <b>Preview · Registration offline</b>
        ) : user ? (
          <button
            disabled={saving || minutes <= 0}
            className="primary"
            onClick={register}
          >
            {saving ? "Saving…" : left ? "Register now" : "Join waitlist"}
          </button>
        ) : (
          <Link className="primary" to="/login">
            Sign in to register
          </Link>
        )}
      </aside>
    </section>
  );
}
function Auth() {
  const [signup, toggle] = state(false),
    { act, user } = useApp();
  if (user) return <Navigate to="/explore" />;
  return (
    <section className="narrow">
      <h2>{signup ? "Join Fiesta" : "Welcome back"}</h2>
      {preview ? (
        <p>
          Preview mode. Sign-in is unavailable until the campus database is
          connected.
        </p>
      ) : (
        <form
          onSubmit={(e) =>
            act("auth/" + (signup ? "register" : "login"), form(e))
          }
        >
          {signup && (
            <label>
              Full name
              <input name="name" required />
            </label>
          )}
          <label>
            Email
            <input type="email" name="email" required />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              required
              minLength={10}
              placeholder="10 or more characters"
            />
          </label>
          <button className="primary">
            {signup ? "Create account" : "Sign in"}
          </button>
          <button type="button" onClick={() => toggle(!signup)}>
            {signup ? "Already registered? Sign in" : "Create an account"}
          </button>
        </form>
      )}
    </section>
  );
}
function MyTicket({ r }) {
  const { act } = useApp(),
    [flip, set] = state(false);
  return (
    <article className="pad">
      <small>{r.status}</small>
      <h3>{r.event.title}</h3>
      <p>{date(r.event.startTime)}</p>
      {r.qr && (
        <button onClick={() => set(!flip)}>
          <Ticket />
          {flip ? "Hide" : "Show"} ticket
        </button>
      )}
      {flip && (
        <motion.img
          initial={{ rotateY: 90 }}
          animate={{ rotateY: 0 }}
          src={r.qr}
          alt="Entry QR code"
        />
      )}
      {r.checkedIn ? (
        <form
          onSubmit={(e) => {
            const f = form(e);
            act("events/" + r.event._id + "/feedback", {
              rating: +f.rating,
              comment: f.comment,
            });
          }}
        >
          <label>
            Rating
            <select name="rating">
              {[5, 4, 3, 2, 1].map((i) => (
                <option key={i}>{i}</option>
              ))}
            </select>
          </label>
          <textarea aria-label="Feedback" name="comment" />
          <button>Send feedback</button>
        </form>
      ) : (
        <button
          onClick={() =>
            confirm("Cancel this booking?") &&
            act("events/" + r.event._id + "/register", {}, "delete")
          }
        >
          Cancel booking
        </button>
      )}
    </article>
  );
}
function Account({ path }) {
  const { user, act } = useApp(),
    [page, set] = state(1),
    q = useData(path === "profile" ? null : path, { page });
  if (path === "profile")
    return (
      <section className="narrow">
        <h2>Profile</h2>
        <p>{user.email}</p>
        <form
          onSubmit={(e) => {
            const f = form(e);
            act(
              "profile",
              {
                name: f.name,
                department: f.department || undefined,
                year: +f.year || undefined,
                notificationPrefs: { email: !!f.email, inApp: !!f.inApp },
              },
              "patch",
            );
          }}
        >
          {["name", "department", "year"].map((k) => (
            <label key={k}>
              {k}
              <input
                name={k}
                defaultValue={user[k]}
                type={k === "year" ? "number" : "text"}
              />
            </label>
          ))}
          {["email", "inApp"].map((k) => (
            <label key={k}>
              <input
                type="checkbox"
                name={k}
                defaultChecked={user.notificationPrefs[k]}
              />{" "}
              {k} alerts
            </label>
          ))}
          <button>Save profile</button>
          <button type="button" onClick={() => act("auth/logout", {})}>
            Sign out
          </button>
        </form>
      </section>
    );
  return (
    <section>
      <h2>{path === "tickets" ? "My events" : "Notifications"}</h2>
      {path === "notifications" && (
        <button onClick={() => act("notifications/read", {})}>
          Mark all read
        </button>
      )}
      {!q.data ? (
        <Pending query={q} />
      ) : !q.data.length ? (
        <p>Nothing here yet.</p>
      ) : (
        <div className="cards">
          {q.data.map((r) =>
            path === "tickets" ? (
              <MyTicket key={r._id} r={r} />
            ) : (
              <article className="pad" key={r._id}>
                {!r.read && "● "}
                {r.message}
                <p>{date(r.createdAt)}</p>
              </article>
            ),
          )}
        </div>
      )}
      <div className="row">
        {page > 1 && <button onClick={() => set(page - 1)}>Previous</button>}
        {q.data?.length === 20 && (
          <button onClick={() => set(page + 1)}>Next</button>
        )}
      </div>
    </section>
  );
}

function ProtectedRoute({ children }) {
  const { user, me } = useApp();
  return me.isPending || me.error ? (
    <Pending query={me} />
  ) : user ? (
    children
  ) : (
    <Navigate to="/login" />
  );
}
function App() {
  const me = useData("auth/me"),
    user = me.data,
    members = useData(user ? "memberships" : null, { limit: 100 }),
    unread = useData(user ? "unread" : null, undefined, {
      refetchInterval: 60000,
    });
  const roles =
    members.data?.rows?.filter((m) =>
      ["leader", "co_leader"].includes(m.role),
    ) || [];
  const admin = user && (user.role !== "member" || roles.length > 0);
  const [dark, set] = state(localStorage.theme === "dark"),
    [menu, open] = state(false),
    [toast, say] = state("");
  const { pathname } = useLocation(),
    nav = useNavigate();
  effect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.theme = dark ? "dark" : "light";
  }, [dark]);
  effect(() => {
    open(false);
    window.scrollTo(0, 0);
  }, [pathname]);
  effect(() => {
    if (toast) {
      const t = setTimeout(() => say(""), 3500);
      return () => clearTimeout(t);
    }
  }, [toast]);
  async function act(path, data, method = "post") {
    try {
      const result = await request(path, method, data);
      if (path.startsWith("auth/")) {
        cache.clear();
        cache.setQueryData(
          ["auth/me", undefined],
          path.endsWith("logout") ? null : result,
        );
        nav("/");
      }
      await cache.invalidateQueries();
      say("Saved");
      return result;
    } catch (e) {
      say(e.message);
    }
  }
  return (
    <Context.Provider value={{ user, me, roles, act }}>
      <header>
        <nav>
          <Link to="/" className="brand">
            <Asterisk strokeWidth={3} />
            fiesta
          </Link>
          <div className={menu ? "links opened" : "links"}>
            <NavLink to="/explore">Explore</NavLink>
            <NavLink to="/tickets">My events</NavLink>
            {admin && <NavLink to="/desk">Organizer</NavLink>}
            <Link
              to="/#clubs"
              onClick={() =>
                setTimeout(
                  () => document.getElementById("clubs")?.scrollIntoView(),
                  150,
                )
              }
            >
              Clubs
            </Link>
          </div>
          <div className="row actions">
            <button aria-label="Toggle theme" onClick={() => set(!dark)}>
              {dark ? <Sun /> : <Moon />}
            </button>
            {user && (
              <Link to="/notifications" aria-label="Notifications">
                <Bell />
                {unread.data || ""}
              </Link>
            )}
            <Link
              className="primary"
              to={user ? "/profile" : preview ? "/explore" : "/login"}
            >
              {user ? user.name.split(" ")[0] : preview ? "Browse" : "Sign in"}
            </Link>
            <button
              className="hamb"
              aria-label="Menu"
              onClick={() => open(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </nav>
      </header>
      {preview && (
        <div className="notice">
          Preview · Sample events only. Sign-in and registration are offline.
        </div>
      )}
      <motion.main
        key={pathname}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
      >
        <Suspense fallback={<Pending />}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/explore" element={<Explore />} />
            <Route path="/event/:id" element={<Details />} />
            <Route path="/login" element={<Auth />} />
            {["tickets", "profile", "notifications"].map((path) => (
              <Route
                key={path}
                path={"/" + path}
                element={
                  <ProtectedRoute>
                    <Account path={path} />
                  </ProtectedRoute>
                }
              />
            ))}
            <Route
              path="/desk"
              element={
                <ProtectedRoute>
                  {admin ? (
                    <Desk user={user} roles={roles} act={act} />
                  ) : members.isPending ? (
                    <Pending />
                  ) : (
                    <p>Organizer access required.</p>
                  )}
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </Suspense>
      </motion.main>
      <footer className="between">
        <b>✳ fiesta</b>
        <span>Made for campus life</span>
      </footer>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </Context.Provider>
  );
}
createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <QueryClientProvider client={cache}>
      <MotionConfig reducedMotion="user">
        <Router>
          <App />
        </Router>
      </MotionConfig>
    </QueryClientProvider>
  </React.StrictMode>,
);
