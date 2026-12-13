import { useState, useEffect, useRef, lazy, Suspense } from "react";
import { motion } from "framer-motion";
import { useData, can, date } from "./api";
import { X } from "lucide-react";
const Chart = lazy(() => import("./Report"));
const permissions = [
  "approve_events",
  "manage_users",
  "manage_clubs",
  "manage_venues",
  "send_announcements",
  "view_analytics",
];
function Dialog({ title, close, children }) {
  const ref = useRef();
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} onCancel={close}>
      <motion.div
        initial={{ opacity: 0, x: 16 }}
        animate={{ opacity: 1, x: 0 }}
      >
        <div className="between">
          <h3>{title}</h3>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </motion.div>
    </dialog>
  );
}
function Table({ rows, headers, render }) {
  return rows?.length ? (
    <div className="panel">
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r._id || i}>
              {render(r).map((c, j) => (
                <td key={j}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p>No matching records.</p>
  );
}
function Form({ fields, submit, button = "Save", initial = {} }) {
  const [busy, set] = useState(false);
  return (
    <form
      className="panel"
      onSubmit={async (e) => {
        e.preventDefault();
        const el = e.currentTarget,
          data = new FormData(el),
          b = {};
        for (const [k, type] of Object.entries(fields)) {
          let v = data.get(k);
          if (type === "checkbox") v = !!v;
          else if (type === "number") v = +v;
          else if (type === "datetime-local") v = new Date(v).toISOString();
          else if (type === "file" && !v.size) continue;
          b[k] = v;
        }
        set(true);
        try {
          if (await submit(b)) el.reset();
        } finally {
          set(false);
        }
      }}
    >
      {Object.entries(fields).map(([k, type]) => (
        <label key={k}>
          {k.replace(/([A-Z])/g, " $1")}
          {Array.isArray(type) ? (
            <select name={k} required defaultValue={initial[k]}>
              {type.map((x) => (
                <option key={x._id || x} value={x._id || x}>
                  {x.name || x}
                </option>
              ))}
            </select>
          ) : type === "textarea" ? (
            <textarea
              required
              maxLength={k === "message" ? 350 : 500}
              name={k}
              defaultValue={initial[k]}
            />
          ) : (
            <input
              name={k}
              type={type}
              accept={
                type === "file" ? "image/jpeg,image/png,image/webp" : undefined
              }
              defaultValue={
                type === "datetime-local" && initial[k]
                  ? new Date(
                      Date.parse(initial[k]) -
                        new Date().getTimezoneOffset() * 60000,
                    )
                      .toISOString()
                      .slice(0, 16)
                  : initial[k]
              }
              required={!["checkbox", "file"].includes(type)}
            />
          )}
        </label>
      ))}
      <button disabled={busy} className="primary">
        {busy ? "Saving…" : button}
      </button>
    </form>
  );
}
function Scanner({ event, act }) {
  const [message, set] = useState("Point the camera at a ticket");
  useEffect(() => {
    let closed = false,
      busy = false,
      scanner;
    async function start() {
      const { Html5Qrcode } = await import("html5-qrcode");
      if (closed) return;
      scanner = new Html5Qrcode("reader");
      await scanner.start(
        { facingMode: "environment" },
        { fps: 8 },
        async (token) => {
          if (busy || closed) return;
          busy = true;
          const r = await act("events/" + event + "/checkin", { token });
          set(r ? "Checked in • " + r.user.name : "Ticket rejected");
          setTimeout(() => {
            busy = false;
          }, 2500);
        },
      );
      if (closed && scanner.isScanning) await scanner.stop();
    }
    start().catch(() =>
      set("Camera unavailable. Allow camera access over HTTPS."),
    );
    return () => {
      closed = true;
      if (scanner?.isScanning) scanner.stop().catch(() => {});
    };
  }, [event]);
  return (
    <>
      <div id="reader" />
      <motion.h3
        key={message}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        role="status"
      >
        {message}
      </motion.h3>
    </>
  );
}
function Access({ r, act }) {
  const [items, set] = useState(r.permissions);
  return (
    <>
      <div className="row">
        {permissions.map((p) => (
          <label className="check" key={p}>
            <input
              type="checkbox"
              checked={items.includes(p)}
              onChange={() =>
                set(
                  items.includes(p)
                    ? items.filter((x) => x !== p)
                    : [...items, p],
                )
              }
            />{" "}
            {p.replaceAll("_", " ")}
          </label>
        ))}
      </div>
      <button
        onClick={() => act("users/" + r._id, { permissions: items }, "patch")}
      >
        Save access
      </button>
    </>
  );
}
function Guests({ r, act }) {
  const [page, set] = useState(1),
    [scan, open] = useState(false);
  const path = "events/" + r._id,
    q = useData(path + "/registrants", { page });
  return (
    <>
      <div className="row">
        <button onClick={() => open(!scan)}>
          {scan ? "Stop camera" : "Scan QR"}
        </button>
        <a className="pill" href={"/api/v1/" + path + "/registrants?csv=1"}>
          Export CSV
        </a>
      </div>
      {scan && <Scanner event={r._id} act={act} />}
      <Form
        fields={{ message: "textarea" }}
        submit={(b) => act(path + "/announce", b)}
        button="Notify registrants"
      />
      {q.error?.message}
      <Table
        rows={q.data}
        headers={["Name", "Email", "Ticket", "Attendance"]}
        render={(x) => [
          x.user.name,
          x.user.email,
          x.status,
          x.checkedIn ? "Here" : "—",
        ]}
      />
      <Pages {...{ page, set, rows: q.data }} />
    </>
  );
}
function Pages({ page, set, rows }) {
  return (
    <div className="row">
      <button disabled={page === 1} onClick={() => set(page - 1)}>
        Previous
      </button>
      {page}
      <button disabled={rows?.length !== 20} onClick={() => set(page + 1)}>
        Next
      </button>
    </div>
  );
}
function Share({ groups, act, initial }) {
  const [link, set] = useState("");
  return (
    <>
      <Form
        fields={{ group: groups, message: "textarea" }}
        initial={{ message: initial }}
        button="Prepare share"
        submit={async (b) => {
          const r = await act("groups/" + b.group + "/share", {
            message: b.message,
          });
          set(r?.url);
        }}
      />
      {link && (
        <a className="primary" href={link} target="_blank" rel="noreferrer">
          Open share sheet and choose group ↗
        </a>
      )}
    </>
  );
}
export default function Desk({ user, roles, act }) {
  const allowed = (p) => can(user, p),
    root = user.role === "super_admin";
  const tabs = [
    ["Events", true],
    ["Approvals", allowed("approve_events")],
    ["Clubs", allowed("manage_clubs")],
    ["Members", roles.length || allowed("manage_clubs")],
    ["Users", allowed("manage_users")],
    ["Permissions", root],
    ["Venues", allowed("manage_venues")],
    ["Groups", allowed("send_announcements")],
    ["Reports", allowed("view_analytics")],
    ["Activity", user.role !== "member"],
  ];
  const [tab, go] = useState("Events"),
    [club, choose] = useState(""),
    [status, change] = useState("approved"),
    [page, set] = useState(1),
    [term, search] = useState(""),
    [modal, show] = useState(null),
    [checked, mark] = useState([]),
    input = useRef();
  const clubs = useData("clubs", { limit: 100 }).data || [],
    venues = useData("venues", { limit: 100 }).data || [],
    groups =
      useData(allowed("send_announcements") ? "groups" : null, { limit: 100 })
        .data || [];
  const mine = clubs.filter((c) => roles.some((m) => m.club === c._id) || root),
    available = (
      tab === "Members" ? allowed("manage_clubs") : allowed("approve_events")
    )
      ? clubs
      : mine;
  const current = club || available[0]?._id;
  const url = {
    Events: "events",
    Approvals: "events",
    Clubs: "clubs",
    Members: current ? "clubs/" + current + "/members" : null,
    Users: "users",
    Permissions: "users",
    Venues: "venues",
    Groups: "groups",
    Reports: "analytics",
    Activity: "audit",
  }[tab];
  const q = useData(url, {
    page,
    ...(tab === "Events"
      ? { club: current, status }
      : tab === "Approvals"
        ? { status: "pending" }
        : {}),
  });
  const data = q.data?.rows || q.data?.events || q.data || [],
    rows = data.filter((x) =>
      JSON.stringify(x).toLowerCase().includes(term.toLowerCase()),
    );
  const tables = {
    Events: [
      ["Event", "Time", "Seats", "Actions"],
      (r) => [
        r.title,
        date(r.startTime),
        r.seatsTaken + "/" + r.capacity,
        <div className="row">
          {mine.some((c) => c._id === r.club?._id) && (
            <button onClick={() => show({ kind: "Registrants", r })}>
              Registrants
            </button>
          )}
          <button onClick={() => show({ kind: "Edit event", r })}>Edit</button>
          <button
            onClick={() =>
              confirm("Cancel event and all bookings?") &&
              act("events/" + r._id, {}, "delete")
            }
          >
            Cancel
          </button>
          {allowed("send_announcements") && (
            <button onClick={() => show({ kind: "Share", r })}>Share</button>
          )}
        </div>,
      ],
    ],
    Approvals: [
      ["Select", "Event", "Club", "Review"],
      (r) => [
        <input
          aria-label={"Select " + r.title}
          type="checkbox"
          checked={checked.includes(r._id)}
          onChange={() =>
            mark(
              checked.includes(r._id)
                ? checked.filter((k) => k !== r._id)
                : [...checked, r._id],
            )
          }
        />,
        <details>
          <summary>{r.title}</summary>
          {r.description} · {date(r.startTime)} · {r.venue.name}
        </details>,
        r.club.name,
        <>
          {["approved", "rejected"].map((status) => (
            <button
              key={status}
              onClick={() => act("events/" + r._id, { status }, "patch")}
            >
              {status === "approved" ? "Approve" : "Reject"}
            </button>
          ))}
        </>,
      ],
    ],
    Clubs: [
      ["Club", "Approval", "Leadership"],
      (r) => [
        r.name,
        r.isTrusted ? "Trusted" : "Review",
        <button onClick={() => show({ kind: "Transfer leadership", r })}>
          Transfer
        </button>,
      ],
    ],
    Members: [
      ["Member", "Email", "Role", "Manage"],
      (r) => [
        r.user.name,
        r.user.email,
        r.role,
        r.role !== "leader" &&
          ["member", "co_leader", "remove"].map((role) => (
            <button
              key={role}
              onClick={() => act(url, { email: r.user.email, role })}
            >
              {role}
            </button>
          )),
      ],
    ],
    Users: [
      ["Name", "Email", "Role", "Access"],
      (r) => [
        r.name,
        r.email,
        r.role,
        r.role !== "super_admin" && (
          <button
            onClick={() =>
              act("users/" + r._id, { isActive: !r.isActive }, "patch")
            }
          >
            {r.isActive ? "Disable" : "Enable"}
          </button>
        ),
      ],
    ],
    Permissions: [
      ["User", "Permissions"],
      (r) => [
        r.email,
        r.role === "super_admin" ? "Full access" : <Access r={r} act={act} />,
      ],
    ],
    Venues: [
      ["Venue", "Location", "Capacity"],
      (r) => [r.name, r.location, r.capacity],
    ],
    Groups: [
      ["Group", "Channel", "Invite"],
      (r) => [
        r.name,
        r.channel,
        <a href={r.inviteLink} target="_blank" rel="noreferrer">
          Open ↗
        </a>,
      ],
    ],
    Reports: [
      ["Event", "Confirmed", "Checked in", "Attendance"],
      (r) => [r.title, r.count, r.attended, Math.round(r.rate * 100) + "%"],
    ],
    Activity: [
      ["When", "Actor", "Change", "Target", "Details"],
      (r) => [
        date(r.createdAt),
        r.actor,
        r.action,
        r.target,
        JSON.stringify(r.details),
      ],
    ],
  };
  const forms = {
    Clubs: {
      name: "text",
      description: "textarea",
      leader: "email",
      isTrusted: "checkbox",
    },
    Venues: { name: "text", location: "text", capacity: "number" },
    Groups: {
      name: "text",
      channel: ["whatsapp", "telegram"],
      inviteLink: "url",
    },
  };
  const eventForm = {
    title: "text",
    description: "textarea",
    category: ["Music", "Tech", "Art", "Sports", "Film", "Culture"],
    venue: venues,
    startTime: "datetime-local",
    endTime: "datetime-local",
    registrationDeadline: "datetime-local",
    capacity: "number",
    fee: "number",
    image: "file",
  };
  const close = () => show(null);
  async function saveEvent(b) {
    const edit = modal.r;
    if (b.image) {
      b.poster = await act("poster", b.image);
      delete b.image;
      if (!b.poster) return;
    } else if (edit?.poster) b.poster = edit.poster;
    if (!edit) b.club = current;
    const r = await act(
      edit ? "events/" + edit._id : "events",
      b,
      edit ? "put" : "post",
    );
    if (r) {
      change(r.status);
      if (groups.length) show({ kind: "Share", r });
      else close();
    }
  }
  useEffect(() => {
    const on = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        input.current.focus();
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
  return (
    <section className="desk">
      <aside>
        {tabs
          .filter((t) => t[1])
          .map(([k]) => (
            <button
              key={k}
              className={tab === k ? "selected" : ""}
              onClick={() => {
                go(k);
                choose("");
                search("");
                mark([]);
                set(1);
              }}
            >
              {k}
            </button>
          ))}
      </aside>
      <div>
        <div className="between">
          <h2>{tab}</h2>
          <input
            aria-label="Filter current page"
            ref={input}
            placeholder="Filter page · Ctrl K"
            value={term}
            onChange={(e) => search(e.target.value)}
          />
        </div>
        {["Events", "Members"].includes(tab) && (
          <div className="row">
            <select
              aria-label="Club"
              value={current || ""}
              onChange={(e) => {
                choose(e.target.value);
                set(1);
              }}
            >
              {available.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
            {tab === "Events" && (
              <>
                <select
                  aria-label="Status"
                  value={status}
                  onChange={(e) => {
                    change(e.target.value);
                    set(1);
                  }}
                >
                  {["approved", "pending", "rejected", "cancelled"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                <button
                  disabled={!current || !venues.length}
                  onClick={() => show({ kind: "New event" })}
                >
                  New event
                </button>
              </>
            )}
          </div>
        )}
        {forms[tab] && (
          <Form
            key={tab}
            fields={forms[tab]}
            submit={(b) => act(url, b)}
            button={"Add " + tab.slice(0, -1)}
          />
        )}
        {tab === "Members" && current && (
          <>
            <Form
              fields={{ email: "email" }}
              button="Invite"
              submit={(b) => act(url, { ...b, role: "invited" })}
            />
            <Form
              fields={{ message: "textarea" }}
              button="Club announcement"
              submit={(b) => act("clubs/" + current + "/announce", b)}
            />
          </>
        )}
        {tab === "Groups" && groups.length > 0 && (
          <Share groups={groups} act={act} />
        )}
        {tab === "Approvals" && !!checked.length && (
          <button
            onClick={async () => {
              for (const k of checked)
                await act("events/" + k, { status: "approved" }, "patch");
              mark([]);
            }}
          >
            Approve selected ({checked.length})
          </button>
        )}
        {tab === "Reports" && q.data && (
          <Suspense fallback="Loading charts…">
            <Chart data={q.data} />
          </Suspense>
        )}
        {q.error ? (
          <p role="alert">{q.error.message}</p>
        ) : q.isLoading ? (
          <p>Loading…</p>
        ) : (
          <Table rows={rows} headers={tables[tab][0]} render={tables[tab][1]} />
        )}
        <Pages {...{ page, set, rows: data }} />
      </div>
      {modal && (
        <Dialog title={modal.kind} close={close}>
          {modal.kind === "Registrants" ? (
            <Guests r={modal.r} act={act} />
          ) : modal.kind === "Transfer leadership" ? (
            <Form
              fields={{ email: "email" }}
              submit={async (b) => {
                if (await act("clubs/" + modal.r._id + "/transfer", b)) close();
              }}
            />
          ) : modal.kind === "Share" ? (
            <Share
              groups={groups}
              act={act}
              initial={
                modal.r.title +
                " · " +
                date(modal.r.startTime) +
                " " +
                location.origin +
                "/event/" +
                modal.r._id
              }
            />
          ) : (
            <Form
              fields={eventForm}
              initial={{
                ...modal.r,
                venue: modal.r?.venue?._id,
                fee: modal.r?.fee || 0,
              }}
              submit={saveEvent}
            />
          )}
        </Dialog>
      )}
    </section>
  );
}
