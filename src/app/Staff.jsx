import { useCallback, useEffect, useMemo, useState } from "react";
import { call } from "./api.js";
import { SECTION1_SHOTS, SECTIONS, SEVERITY, TIRES, TREAD_SHOTS, WHEEL_SHOTS } from "./model.js";

/* The staff code is checked by the server on every request. Nothing on this page shows without it. */
const CODE_KEY = "inspectd_staff_code";
const readCode = () => {
  try {
    return window.localStorage.getItem(CODE_KEY) || "";
  } catch {
    return "";
  }
};
const keepCode = (code) => {
  try {
    if (code) window.localStorage.setItem(CODE_KEY, code);
    else window.localStorage.removeItem(CODE_KEY);
  } catch {
    /* asked again next time */
  }
};
const PROBLEMS = {
  code: "That code is not right.",
  wait: "Too many wrong codes. Try again in 15 minutes.",
  "no-code": "The staff code has not been set in Supabase yet.",
  "ref-taken": "That inspection ID already has a link.",
  ref: "An inspection ID looks like INS-2612-C7K2.",
  name: "Add the vehicle.",
};
const say = (error) => PROBLEMS[error?.code] || "That did not go through. Check your connection and try again.";
const when = (iso) => (iso ? new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "");
const linkOf = (row) => `${window.location.origin}/i/${row.token}`;

export default function Staff() {
  const [code, setCode] = useState(readCode);
  const [rows, setRows] = useState(null);
  const [problem, setProblem] = useState("");
  const [open, setOpen] = useState(() => new URLSearchParams(window.location.search).get("id") || "");
  const [making, setMaking] = useState(false);

  const signOut = useCallback((message = "") => {
    keepCode("");
    setCode("");
    setRows(null);
    setProblem(message);
  }, []);
  const ask = useCallback(
    async (action, body = {}, wait) => {
      try {
        return await call(action, { ...body, code }, wait);
      } catch (error) {
        if (error?.code === "code") signOut(say(error));
        throw error;
      }
    },
    [code, signOut],
  );
  const load = useCallback(async () => {
    try {
      setRows((await ask("list")).inspections);
      setProblem("");
    } catch (error) {
      setProblem(say(error));
    }
  }, [ask]);

  useEffect(() => {
    if (!code) return undefined;
    load();
    const timer = setInterval(() => (document.visibilityState === "visible" ? load() : null), 30000);
    return () => clearInterval(timer);
  }, [code, load]);

  const go = (id) => {
    window.history.replaceState({}, "", id ? `?id=${id}` : window.location.pathname);
    setOpen(id);
    if (!id) load();
  };

  if (!code) return <SignIn problem={problem} onCode={(next) => (keepCode(next), setProblem(""), setCode(next))} />;
  return (
    <div className="st-page">
      <header className="st-top">
        <button type="button" className="st-logo" onClick={() => go("")}>
          Inspectd<i />
        </button>
        <button type="button" className="st-text" onClick={() => signOut()}>
          Sign out
        </button>
      </header>
      {problem ? <p className="st-problem" role="alert">{problem}</p> : null}
      {open ? (
        <Inspection key={open} id={open} ask={ask} onBack={() => go("")} />
      ) : (
        <>
          <div className="st-head">
            <h1>Inspections</h1>
            <button type="button" className="st-btn" onClick={() => setMaking(true)}>
              New inspection
            </button>
          </div>
          {rows ? <List rows={rows} onOpen={go} /> : problem ? null : <p className="st-quiet">Loading</p>}
        </>
      )}
      {making ? (
        <NewInspection
          ask={ask}
          onClose={() => setMaking(false)}
          onMade={() => load()}
        />
      ) : null}
    </div>
  );
}

function SignIn({ problem, onCode }) {
  const [text, setText] = useState("");
  return (
    <form
      className="st-sign"
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim()) onCode(text.trim());
      }}
    >
      <span className="st-logo">
        Inspectd<i />
      </span>
      <label htmlFor="staff-code">Staff code</label>
      <input id="staff-code" type="password" autoComplete="current-password" value={text} onChange={(event) => setText(event.target.value)} autoFocus />
      {problem ? <p className="st-problem" role="alert">{problem}</p> : null}
      <button type="submit" className="st-btn" disabled={!text.trim()}>
        Continue
      </button>
    </form>
  );
}

function statusOf(row) {
  if (row.status === "submitted") return ["Submitted", "done"];
  if (row.status === "closed") return ["Closed", "off"];
  if (row.started) return ["In progress", "on"];
  return [row.opened_at ? "Opened" : "Not opened", "off"];
}

function List({ rows, onOpen }) {
  if (!rows.length) return <p className="st-empty">No inspections yet. Make one to get a link you can text to an inspector.</p>;
  return (
    <div className="st-list">
      {rows.map((row) => {
        const [label, tone] = statusOf(row);
        return (
          <div className="st-row" key={row.id}>
            <button type="button" className="st-row-main" onClick={() => onOpen(row.id)}>
              <b>{row.details.name}</b>
              <small>
                {row.ref}
                {row.is_test ? " · Test" : ""}
                {row.details.client ? ` · ${row.details.client}` : ""}
              </small>
            </button>
            <span className={`st-tag t-${tone}`}>{label}</span>
            <span className="st-num">
              {row.photos} {row.photos === 1 ? "photo" : "photos"}
            </span>
            <span className="st-when">{when(row.submitted_at || row.last_seen_at || row.created_at)}</span>
            <CopyLink row={row} />
          </div>
        );
      })}
    </div>
  );
}

function CopyLink({ row }) {
  const [copied, setCopied] = useState(false);
  if (row.status === "closed") return <span className="st-copy" />;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(linkOf(row));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt("Inspector link", linkOf(row));
    }
  };
  return (
    <button type="button" className="st-text st-copy" onClick={copy}>
      {copied ? "Copied" : "Copy link"}
    </button>
  );
}

const FIELDS = [
  ["name", "Vehicle", "2018 Subaru Crosstrek"],
  ["vin", "VIN", ""],
  ["trim", "Trim and drivetrain", "2.0L · CVT · AWD"],
  ["color", "Color", ""],
  ["miles", "Mileage", "48,113 mi"],
  ["where", "Address", ""],
  ["contact", "On-site contact", ""],
  ["phone", "Contact phone", ""],
  ["client", "Client", ""],
];

function NewInspection({ ask, onClose, onMade }) {
  const [form, setForm] = useState({ body: "suv", ref: "", request: "", watch: "", test: false });
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState(null);
  const set = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.type === "checkbox" ? event.target.checked : event.target.value }));
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setProblem("");
    try {
      const { ref, test, request, watch, ...details } = form;
      const data = await ask("create", { ref: ref.trim(), test, enterprise: !!(details.client || "").trim(), details: { ...details, request: request.split("\n"), watch: watch.split("\n") } });
      setMade(data.inspection);
      onMade();
    } catch (error) {
      setProblem(say(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="st-over" role="dialog" aria-label="New inspection">
      <div className="st-box">
        {made ? (
          <>
            <h2>{made.ref} is ready</h2>
            <p className="st-quiet">Text or email this link to the inspector. Anyone with it can open the inspection.</p>
            <p className="st-link">{linkOf(made)}</p>
            <div className="st-actions">
              <button type="button" className="st-text" onClick={onClose}>
                Done
              </button>
              <CopyLink row={made} />
            </div>
          </>
        ) : (
          <form onSubmit={submit}>
            <h2>New inspection</h2>
            <div className="st-grid">
              {FIELDS.map(([key, label, hint]) => (
                <label key={key} className={key === "name" || key === "where" ? "wide" : ""}>
                  {label}
                  <input value={form[key] || ""} placeholder={hint} maxLength={key === "vin" ? 17 : 300} onChange={set(key)} />
                </label>
              ))}
              <label>
                Body style
                <select value={form.body} onChange={set("body")}>
                  <option value="suv">SUV</option>
                  <option value="sedan">Sedan</option>
                  <option value="truck">Truck</option>
                </select>
              </label>
              <label className="wide">
                From the client, one per line
                <textarea rows={3} value={form.request} onChange={set("request")} />
              </label>
              <label className="wide">
                Watch for on this vehicle, one per line
                <textarea rows={2} value={form.watch} onChange={set("watch")} />
              </label>
              <label className="wide">
                Inspection ID
                <input value={form.ref} placeholder="Leave blank to make a new one" onChange={set("ref")} />
              </label>
              <label className="wide st-check">
                <input type="checkbox" checked={form.test} onChange={set("test")} /> This is a test
              </label>
            </div>
            {problem ? <p className="st-problem" role="alert">{problem}</p> : null}
            <div className="st-actions">
              <button type="button" className="st-text" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="st-btn" disabled={busy || !(form.name || "").trim()}>
                {busy ? "Making the link" : "Make the link"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

/* ---------- one inspection ---------- */

const ANSWER = { ok: "OK", issue: "Issue", couldnt: "Couldn't conduct" };
const severityName = (id) => SEVERITY.find((item) => item[0] === id)?.[1] || "";
const tireName = (key) => TIRES.find((item) => item[0] === key)?.[1] || "";
const STEPS = { cold: "Cold start", obd: "OBD scan", road: "Road test" };

function Inspection({ id, ask, onBack }) {
  const [data, setData] = useState(null);
  const [problem, setProblem] = useState("");
  const [device, setDevice] = useState("");
  const [big, setBig] = useState(null);
  const load = useCallback(async () => {
    try {
      setData(await ask("get", { id }, 40000));
      setProblem("");
    } catch (error) {
      setProblem(say(error));
    }
  }, [ask, id]);
  useEffect(() => void load(), [load]);

  if (!data)
    return (
      <>
        <button type="button" className="st-text st-back" onClick={onBack}>
          All inspections
        </button>
        <p className="st-quiet">{problem || "Loading"}</p>
      </>
    );
  const row = data.inspection;
  const shown = device || row.submitted_device || data.answers[0]?.device_id || "";
  const answers = data.answers.find((item) => item.device_id === shown);
  const files = data.files.filter((item) => item.device_id === shown);
  const [label, tone] = statusOf({ ...row, started: data.answers.length > 0 });
  const change = async (status) => {
    if (status === "closed" && !window.confirm("Close this link? The inspector will not be able to send anything more.")) return;
    try {
      await ask("status", { id, status });
      await load();
    } catch (error) {
      setProblem(say(error));
    }
  };

  return (
    <>
      <button type="button" className="st-text st-back" onClick={onBack}>
        All inspections
      </button>
      <div className="st-head">
        <div>
          <h1>{row.details.name}</h1>
          <p className="st-quiet">
            {row.ref}
            {row.details.vin ? ` · ${row.details.vin}` : ""}
            {row.is_test ? " · Test" : ""}
          </p>
        </div>
        <span className={`st-tag t-${tone}`}>{label}</span>
      </div>
      {problem ? <p className="st-problem" role="alert">{problem}</p> : null}
      <div className="st-tools">
        <button type="button" className="st-text" onClick={load}>
          Refresh
        </button>
        <CopyLink row={row} />
        {row.status === "open" ? null : (
          <button type="button" className="st-text" onClick={() => change("open")}>
            Reopen for the inspector
          </button>
        )}
        {row.status === "closed" ? null : (
          <button type="button" className="st-text" onClick={() => change("closed")}>
            Close link
          </button>
        )}
      </div>
      {data.answers.length > 1 ? (
        <label className="st-phones">
          Started on {data.answers.length} phones
          <select value={shown} onChange={(event) => setDevice(event.target.value)}>
            {data.answers.map((item, index) => (
              <option key={item.device_id} value={item.device_id}>
                {`Phone ${index + 1}, last active ${when(item.saved_at)}${item.device_id === row.submitted_device ? ", submitted" : ""}`}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {answers ? <Answers state={answers.state} files={files} onBig={setBig} /> : <p className="st-empty">Nothing has come in yet.</p>}
      {big ? (
        <button type="button" className="st-big" onClick={() => setBig(null)} aria-label="Close photo">
          <img src={big.url} alt={big.title} />
          <span>{big.title}</span>
        </button>
      ) : null}
    </>
  );
}

function Answers({ state, files, onBig }) {
  const byKey = useMemo(() => Object.fromEntries(files.map((file) => [file.file_key, file])), [files]);
  const photo = (id) => byKey[`photo:${id}`];
  const audio = (target) => files.filter((file) => file.file_key.startsWith("note:") && file.meta?.targetId === target);
  const steps = state.steps || {};
  const loops = (section) => (state.photos || []).filter((item) => item.section === section);
  const photos = files.filter((file) => file.file_key.startsWith("photo:"));
  const issues = [
    ...Object.keys(STEPS).filter((id) => steps[id]?.status === "issue").map((id) => ({ key: id, where: STEPS[id], text: steps[id].note, severity: steps[id].severity })),
    ...(state.functions || []).filter((item) => item.status === "issue").map((item) => ({ key: item.id, where: item.name, text: item.note })),
    ...(state.others || []).filter((item) => item.status === "issue").map((item) => ({ key: item.id, where: item.name, text: item.note, severity: item.severity })),
    ...(state.photos || []).filter((item) => item.status === "issue").map((item) => ({ key: item.id, where: item.tire ? tireName(item.tire) : SECTIONS.find((sec) => sec.id === item.section)?.name, text: item.caption, severity: item.severity })),
  ];
  const known = new Set();
  const tile = (id, title, tag) => {
    known.add(`photo:${id}`);
    const file = photo(id);
    const stamp = state.stamps?.[id];
    return (
      <figure key={id} className="st-shot">
        {file ? (
          <button type="button" onClick={() => onBig({ url: file.url, title })}>
            <img loading="lazy" src={file.url} alt={title} />
          </button>
        ) : (
          <div className="st-gone">On its way</div>
        )}
        <figcaption>
          {tag ? <b className={tag === "No issue" ? "ok" : "bad"}>{tag}</b> : null} {title}
          {stamp?.at ? <small>{when(stamp.at)}</small> : null}
          <Voice files={audio(id)} />
        </figcaption>
      </figure>
    );
  };
  const guided = (shots) =>
    shots.filter((item) => photo(item.id) || state.stamps?.[item.id] || state.skipped?.[item.id]).map((item) =>
      state.skipped?.[item.id] && !photo(item.id) ? (
        <figure key={item.id} className="st-shot">
          <div className="st-gone">Skipped: {state.skipped[item.id]}</div>
          <figcaption>{item.caption}</figcaption>
        </figure>
      ) : (
        tile(item.id, item.caption)
      ),
    );
  const loop = (section) =>
    loops(section).map((item) =>
      tile(item.id, `${item.tire ? `${tireName(item.tire)}: ` : ""}${item.caption || "No caption"}`, item.status === "issue" ? `Issue${item.severity ? `, ${severityName(item.severity).toLowerCase()}` : ""}` : "No issue"),
    );
  const step = (id) => {
    const item = steps[id];
    if (!item?.status) return null;
    return (
      <div className="st-check-row" key={id}>
        <b>{STEPS[id]}</b>
        <span className={item.status === "ok" ? "ok" : "bad"}>
          {ANSWER[item.status]}
          {item.severity ? `, ${severityName(item.severity).toLowerCase()}` : ""}
        </span>
        <p>{item.note}</p>
        <Voice files={audio(id)} />
        {(item.photos || []).length ? <div className="st-shots">{item.photos.map((pid) => tile(pid, STEPS[id]))}</div> : null}
      </div>
    );
  };
  const functions = (state.functions || []).filter((item) => item.status);
  const tread = TREAD_SHOTS.filter((item) => state.tread?.[item.id] || audio(item.id).length);
  const blocks = [
    ["standard", [state.keyCount ? <p key="keys">Keys: {state.keyCount}</p> : null, <div key="shots" className="st-shots">{guided(SECTION1_SHOTS)}</div>], !!state.keyCount || SECTION1_SHOTS.some((item) => photo(item.id) || state.skipped?.[item.id])],
    [
      "systems",
      [
        step("cold"),
        step("obd"),
        ...functions.map((item) => (
          <div className="st-check-row" key={item.id}>
            <b>{item.name}</b>
            <span className={item.status === "ok" ? "ok" : "bad"}>{ANSWER[item.status]}</span>
            <p>{item.note}</p>
            <Voice files={audio(item.id)} />
          </div>
        )),
      ],
      !!(steps.cold?.status || steps.obd?.status || functions.length),
    ],
    [
      "tires",
      [
        ...tread.map((item) => (
          <div className="st-check-row" key={item.id}>
            <b>{item.caption}</b>
            <span>{state.tread?.[item.id]}</span>
            <Voice files={audio(item.id)} />
          </div>
        )),
        state.tireMatch ? <p key="match">{state.tireMatch}</p> : null,
        <div key="shots" className="st-shots">
          {guided([...WHEEL_SHOTS, ...TREAD_SHOTS])}
          {loop("tires")}
        </div>,
      ],
      !!tread.length || !!loops("tires").length || WHEEL_SHOTS.some((item) => photo(item.id) || state.skipped?.[item.id]),
    ],
    ...["exterior", "hood", "interior", "underbody"].map((id) => [id, [<div key="shots" className="st-shots">{loop(id)}</div>], loops(id).length > 0]),
    ["road", [step("road")], !!steps.road?.status],
    [
      "narrative",
      [
        state.narrative ? <p key="text">{state.narrative}</p> : null,
        <Voice key="voice" files={audio("narrative")} />,
        ...(state.others || []).map((item) => (
          <div className="st-check-row" key={item.id}>
            <b>{item.name}</b>
            <span className={item.status === "ok" ? "ok" : "bad"}>{item.status === "ok" ? "No issue" : ANSWER[item.status]}</span>
            <p>{item.note}</p>
            <Voice files={audio(item.id)} />
            {(item.photos || []).length ? <div className="st-shots">{item.photos.map((pid) => tile(pid, item.name))}</div> : null}
          </div>
        )),
        state.conditions?.weather || state.conditions?.lighting ? <p key="cond">{[state.conditions.weather, state.conditions.lighting].filter(Boolean).join(", ")}</p> : null,
      ],
      !!(state.narrative || audio("narrative").length || (state.others || []).length || state.conditions?.weather || state.conditions?.lighting),
    ],
  ];
  const reasons = Object.entries(state.gapReasons || {}).filter(([, text]) => text);
  const rest = photos.filter((file) => !known.has(file.file_key));
  return (
    <>
      <p className="st-sum">
        <b>{photos.length}</b> {photos.length === 1 ? "photo" : "photos"} · <b>{issues.length}</b> {issues.length === 1 ? "issue" : "issues"} · <b>{files.length - photos.length}</b> voice {files.length - photos.length === 1 ? "note" : "notes"}
      </p>
      {issues.length ? (
        <section className="st-sec">
          <h2>Issues</h2>
          {issues.map((item) => (
            <div className="st-check-row" key={item.key}>
              <b>{item.where}</b>
              <span className="bad">{severityName(item.severity)}</span>
              <p>{item.text || (audio(item.key).length ? "Voice note only" : "No note")}</p>
              <Voice files={audio(item.key)} />
            </div>
          ))}
        </section>
      ) : null}
      {blocks
        .filter((block) => block[2])
        .map(([id, body]) => (
          <section className="st-sec" key={id}>
            <h2>{SECTIONS.find((item) => item.id === id)?.name}</h2>
            {body}
          </section>
        ))}
      {reasons.length ? (
        <section className="st-sec">
          <h2>Reasons given at review</h2>
          {reasons.map(([key, text]) => (
            <p key={key}>
              {SECTIONS.find((item) => `sec-${item.id}` === key)?.name}: {text}
            </p>
          ))}
        </section>
      ) : null}
      {rest.length ? (
        <section className="st-sec">
          <h2>Other photos</h2>
          <div className="st-shots">{rest.map((file) => tile(file.file_key.slice(6), "Not placed in a section"))}</div>
        </section>
      ) : null}
    </>
  );
}

function Voice({ files }) {
  if (!files.length) return null;
  return files.map((file) => (
    <span className="st-voice" key={file.file_key}>
      <audio controls preload="none" src={file.url} />
    </span>
  ));
}
