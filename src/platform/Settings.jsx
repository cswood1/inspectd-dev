import React, { useEffect, useRef, useState } from "react";
import { ShieldCheck, Sparkles, Award, User, Server, Trash2 } from "lucide-react";
import { usePlatform } from "./PlatformStore.jsx";
import { allProviders, DISPATCH_SCORE_MODEL } from "./derive.js";
import { fmt, Icon, Who, Pill, SkelRows, useToast, useAsk } from "./ui.jsx";

/*
 * Operations Console — Streamlined Settings (V1 Light Mode):
 * Workspaces & client team management now live in Clients.
 * Five focused carded sub-panes:
 *   1. Team access (Inspectd is_super staff management)
 *   2. Report delivery (global Prism QA review gate before client delivery)
 *   3. Inspector rating (strictly view-only Dispatch Score model & guardrails)
 *   4. Your account (display name & sign-in metadata)
 *   5. This deployment (read-only environment & live operational counts)
 */

const SECTIONS = [
  ["access", "Team access", ShieldCheck],
  ["delivery", "Report delivery", Sparkles],
  ["rating", "Inspector rating", Award],
  ["account", "Your account", User],
  ["system", "This deployment", Server],
];

const FETCH_MS = 220;
const onOff = on => <Pill hue={on ? "green" : "gray"}>{on ? "On" : "Off"}</Pill>;
const notSent = entry => !entry || !entry.error ? "" : entry.error.includes("RESEND_API_KEY") ? "Email is off on this server" : "The email could not be sent: " + entry.error.replace(/^HTTP \d+: /, "").slice(0, 160);

function LinkNote({ note, toast }){
  if (!note) return null;
  return (
    <div className="invnote">
      <Icon name="warn" size={14} />
      {` ${notSent(note.entry) || "Not emailed"}, so send this link to `}
      <b>{note.email}</b>
      {" yourself: "}
      <span className="link">{note.link}</span>
      {" "}
      <button type="button" className="btn sm copylink" onClick={() => navigator.clipboard.writeText(note.link).then(() => toast("Invite link copied"))}>
        <Icon name="copy" size={13} /> Copy link
      </button>
    </div>
  );
}

export function Settings(){
  const { auth, api, rows, orgs, providerRecords, meta } = usePlatform();
  const toast = useToast(), ask = useAsk();
  const [pane, setPane] = useState("access");
  const [supersReady, setSupersReady] = useState(false);
  const [supEmail, setSupEmail] = useState("");
  const [superr, setSuperr] = useState("");
  const [supBusy, setSupBusy] = useState(false);
  const [supNote, setSupNote] = useState(null);
  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const timers = useRef([]), supInput = useRef(null), nameInput = useRef(null);

  useEffect(() => {
    const t = setTimeout(() => setSupersReady(true), FETCH_MS);
    timers.current.push(t);
    return () => timers.current.forEach(clearTimeout);
  }, []);
  useEffect(() => { if (renaming) nameInput.current?.focus(); }, [renaming]);

  const supers = supersReady ? auth.supers() : null;
  const me = auth.me();
  const fail = e => toast(e.message, { kind: "bad" });

  const requirePrismQa = meta?.require_prism_qa !== false;
  const togglePrismQa = next => {
    api.setMeta({ require_prism_qa: next });
    toast(next ? "Prism QA review gate enabled before client delivery" : "Automatic delivery enabled (Prism QA gate off)");
  };

  /* ---- Team access ---- */
  const grantSuper = e => {
    e.preventDefault();
    const email = supEmail.trim();
    setSuperr("");
    setSupNote(null);
    if (!email.includes("@")) { setSuperr("Enter an email address."); supInput.current?.focus(); return; }
    setSupBusy(true);
    try {
      const r = auth.inviteTeam(email);
      setSupEmail("");
      if (r.granted) toast(`${email} has team access now`, { ms: 3500 });
      else if (r.email?.sent) toast(`Invitation emailed to ${email}`, { ms: 3500 });
      else { setSupNote({ email, entry: r.email, link: r.link }); toast("Invitation created; copy the link below", { kind: "warn", ms: 5000 }); }
    } catch (err) { setSuperr(err.message); }
    finally { setSupBusy(false); }
  };

  const removeSuper = async (uid, name) => {
    if (!await ask({ title: `Take team access away from ${name}?`, text: "They keep their own client workspace if they belong to one.", ok: "Remove access", cancel: "Keep", danger: true })) return;
    try { auth.revokeSuper(uid); toast("Team access removed"); } catch (e) { fail(e); }
  };

  const revoke = (oid, iid) => {
    try { auth.revokeInvitation(oid, iid); toast("Invitation revoked"); } catch (e) { fail(e); }
  };

  /* ---- Your account ---- */
  const saveName = () => {
    const name = nameDraft.trim();
    if (!name) { toast("Enter a name", { kind: "warn" }); return; }
    try { auth.updateMe(name); setRenaming(false); toast("Display name updated"); } catch (e) { fail(e); }
  };

  /* ---- Live counts for deployment card ---- */
  const allProvs = allProviders(rows, providerRecords);
  const pendingProvs = allProvs.filter(p => (p.status || "active") === "pending_approval").length;
  const activeProvs = allProvs.filter(p => (p.status || "active") === "active").length;
  const openOrders = rows.filter(r => r.status !== "complete" && r.status !== "canceled").length;
  const enterpriseOrgs = (orgs || []).filter(o => o.type !== "consumer" && o.slug !== "inspectd-consumers").length;

  const fixed = new Set(supers?.by_address || []);
  const u = me.user;
  const how = [u.has_password ? "Password" : "", u.google_linked ? "Google" : ""].filter(Boolean).join(" & ") || "Not set up yet";

  return (
    <>
      <div className="pad greet ops-head">
        <div className="ops-head-left">
          <h1>Settings</h1>
        </div>
      </div>

      <div className="pad setlayout ops-setlayout">
        <nav className="subnav ops-subnav" id="subnav" aria-label="Settings sections">
          {SECTIONS.map(([k, label, Ic]) => (
            <button
              key={k}
              type="button"
              data-pane={k}
              className={`ops-subnav-item${pane === k ? " on" : ""}`}
              aria-current={pane === k ? "page" : undefined}
              onClick={() => setPane(k)}
            >
              <Ic size={15} strokeWidth={2} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="setmain ops-setmain">
          {/* Pane 1: Team access */}
          {pane === "access" ? (
            <div className="ops-set-stack" id="pane-access">
              <section className="ops-set-card">
                <div className="ops-set-card-head">
                  <span className="od-ico od-ico-cobalt"><ShieldCheck size={16} strokeWidth={2} /></span>
                  <div>
                    <h2>Team access</h2>
                    <p>Inspectd staff accounts reach this Operations Console and every client workspace via God Mode.</p>
                  </div>
                </div>

                <form className="ops-invite-bar" id="superform" noValidate onSubmit={grantSuper}>
                  <input
                    ref={supInput}
                    id="supemail"
                    type="email"
                    placeholder="name@inspectd.com"
                    autoComplete="off"
                    aria-label="Email to invite onto the team"
                    value={supEmail}
                    onChange={e => setSupEmail(e.target.value)}
                  />
                  <button className="btn primary sm" type="submit" id="supbtn" disabled={supBusy}>Invite to team</button>
                  {superr ? <span className="err" id="superr">{superr}</span> : null}
                </form>
                <LinkNote note={supNote} toast={toast} />

                <div className="ops-set-table-wrap" id="supers">
                  {!supers ? <SkelRows n={3} heads={["Person", "Joined", ""]} extraCls="ops-board" /> : (
                    <table className="board ops-board">
                      <thead>
                        <tr><th>Staff Member</th><th>Joined</th><th className="num-r">Actions</th></tr>
                      </thead>
                      <tbody>
                        {supers.supers.map(su => {
                          const byServer = fixed.has((su.email || "").toLowerCase());
                          const you = su.id === supers.me;
                          return (
                            <tr key={su.id}>
                              <td>
                                <Who
                                  name={su.name}
                                  email={[su.email, you ? "you" : "", byServer ? "always on" : ""].filter(Boolean).join(" · ")}
                                />
                              </td>
                              <td className="sub">{fmt(su.created_at)}</td>
                              <td className="num-r">
                                {you || byServer ? (
                                  <span className="rep-dash">—</span>
                                ) : (
                                  <button type="button" className="btn sm danger rmsuper" onClick={() => removeSuper(su.id, su.name || su.email)}>
                                    <Trash2 size={13} /> Remove
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </section>

              <section className="ops-set-card">
                <div className="ops-set-card-head">
                  <div>
                    <h3>Pending team invitations</h3>
                    <p>Pending Inspectd staff invites expire after 7 days.</p>
                  </div>
                </div>
                <div className="ops-set-table-wrap" id="supinvites">
                  {!supers ? null : supers.invitations.length ? (
                    <table className="board ops-board">
                      <thead>
                        <tr><th>Invited</th><th>Sent</th><th>Expires</th><th className="num-r">Actions</th></tr>
                      </thead>
                      <tbody>
                        {supers.invitations.map(i => (
                          <tr key={i.id}>
                            <td><b>{i.email}</b></td>
                            <td className="sub">{fmt(i.created_at)}</td>
                            <td className="sub">{fmt(i.expires_at)}</td>
                            <td className="num-r">
                              <button type="button" className="btn sm rvsup" onClick={() => revoke(i.org_id, i.id)}>Revoke</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <div className="empty"><b>No pending team invitations</b>Invite a teammate above to send them access.</div>
                  )}
                </div>
              </section>
            </div>
          ) : null}

          {/* Pane 2: Report delivery */}
          {pane === "delivery" ? (
            <div className="ops-set-stack" id="pane-delivery">
              <section className="ops-set-card">
                <div className="ops-set-card-head">
                  <span className="od-ico od-ico-indigo"><Sparkles size={16} strokeWidth={2} /></span>
                  <div>
                    <h2>Report delivery &amp; Prism QA gate</h2>
                    <p>Control whether completed inspector PDFs pause in Prism Review for Operations approval before going live to clients.</p>
                  </div>
                </div>

                <div className="ops-qa-box">
                  <label className="ops-toggle-row" htmlFor="qaDeliveryToggle">
                    <span className="ops-toggle-txt">
                      <b>Require manual Prism QA review before client delivery (Global Default)</b>
                      <small>
                        Applies to all consumer orders and enterprise workspaces set to <b>Use global default</b>. Individual enterprise clients can override this policy (Always QA or Straight-through) inside <b>Clients</b>.
                      </small>
                    </span>
                    <span className="ops-switch">
                      <input
                        id="qaDeliveryToggle"
                        type="checkbox"
                        checked={requirePrismQa}
                        onChange={e => togglePrismQa(e.target.checked)}
                      />
                      <span className="ops-switch-track" aria-hidden="true" />
                    </span>
                  </label>
                  <div className={`ops-qa-status${requirePrismQa ? " on" : ""}`} id="qaDeliveryStatus">
                    {requirePrismQa
                      ? "Active: Reports hold in Prism Review until manually approved by Operations."
                      : "Bypassed: Normalized reports publish straight to the client portal without manual review."}
                  </div>
                </div>
              </section>
            </div>
          ) : null}

          {/* Pane 3: Inspector rating (View-Only, synced with derive.js DISPATCH_SCORE_MODEL) */}
          {pane === "rating" ? (
            <div className="ops-set-stack" id="pane-rating">
              <section className="ops-set-card">
                <div className="ops-set-card-head">
                  <span className="od-ico od-ico-cobalt"><Award size={16} strokeWidth={2} /></span>
                  <div>
                    <h2>Inspector Dispatch Score (0–100)</h2>
                    <p>Automated weighted score used to rank Dispatch Matches on active orders. Weights are locked in read-only mode to keep dispatch rankings consistent across Ops.</p>
                  </div>
                  <span className="ops-model-badge" id="ratingModelBadge">{`View only · ${DISPATCH_SCORE_MODEL.version}`}</span>
                </div>
              </section>

              <section className="ops-set-card">
                <div className="ops-set-card-head">
                  <div>
                    <h3>Weighted Scoring Factors</h3>
                    <p>Each active inspector with completed inspections receives a 0–100 score across these five weighted components.</p>
                  </div>
                </div>
                <div className="ops-weight-list" id="ratingWeightsList">
                  {DISPATCH_SCORE_MODEL.factors.map(f => (
                    <div key={f.key} className="ops-weight-item" data-weight-factor={f.key}>
                      <div className="ops-weight-top">
                        <b>{f.label}</b>
                        <span className="ops-weight-pct">{`${f.weight}%`}</span>
                      </div>
                      <div className="ops-weight-track" aria-hidden="true">
                        <div className="ops-weight-fill" style={{ width: `${Math.min(100, f.weight * 2.5)}%` }} />
                      </div>
                      <p className="ops-weight-rule">{f.rule}</p>
                    </div>
                  ))}
                </div>
                <div className="ops-weight-total">
                  <span>Total model weight</span>
                  <b id="ratingWeightTotal">{`${DISPATCH_SCORE_MODEL.factors.reduce((s, f) => s + f.weight, 0)}%`}</b>
                </div>
              </section>

              <section className="ops-set-card">
                <div className="ops-set-card-head">
                  <div>
                    <h3>Score Tiers &amp; Operational Guardrails</h3>
                    <p>Color-coded dispatch pills match these exact score bands across Dispatch Matches and the Inspectors roster.</p>
                  </div>
                </div>
                <div className="ops-bands-grid" id="ratingBandsGrid">
                  {DISPATCH_SCORE_MODEL.bands.map(b => (
                    <div key={b.range} className="ops-band-card">
                      <div className="ops-band-head">
                        <span className={`dscore-pill dscore-${b.tier}`}>{b.range}</span>
                        <b>{b.label}</b>
                      </div>
                      <p>{b.desc}</p>
                    </div>
                  ))}
                </div>
                <div className="ops-guardrails-list">
                  {DISPATCH_SCORE_MODEL.guardrails.map(g => (
                    <div key={g.title} className="ops-guardrail-item">
                      <b>{g.title}</b>
                      <p>{g.detail}</p>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          ) : null}

          {/* Pane 4: Your account */}
          {pane === "account" ? (
            <div className="ops-set-stack" id="pane-account">
              <div className="ops-set-grid-2">
                <section className="ops-set-card">
                  <div className="ops-set-card-head">
                    <span className="od-ico od-ico-cobalt"><User size={16} strokeWidth={2} /></span>
                    <div>
                      <h3>Profile</h3>
                      <p>How your name appears in activity logs and client notifications.</p>
                    </div>
                  </div>
                  <div className="od-grid">
                    <div className="od-kv span2">
                      <small>Display Name</small>
                      <div className="ops-name-row" id="namecell">
                        {renaming ? (
                          <>
                            <input
                              ref={nameInput}
                              id="nameinput"
                              type="text"
                              value={nameDraft}
                              onChange={e => setNameDraft(e.target.value)}
                              aria-label="Your name"
                            />
                            <button type="button" className="btn primary sm" id="namesave" onClick={saveName}>Save</button>
                            <button type="button" className="btn sm" id="namecancel" onClick={() => setRenaming(false)}>Cancel</button>
                          </>
                        ) : (
                          <>
                            <span>{u.name || ""}</span>
                            <button type="button" className="btn sm" id="namebtn" onClick={() => { setNameDraft(u.name || ""); setRenaming(true); }}>Change</button>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="od-kv span2">
                      <small>Email</small>
                      <span>{u.email || ""}</span>
                    </div>
                    <div className="od-kv span2">
                      <small>Role</small>
                      <span>{u.is_super ? "Inspectd Operations Staff (Super)" : "Client"}</span>
                    </div>
                  </div>
                </section>

                <section className="ops-set-card">
                  <div className="ops-set-card-head">
                    <span className="od-ico od-ico-teal"><ShieldCheck size={16} strokeWidth={2} /></span>
                    <div>
                      <h3>Sign-in &amp; Session</h3>
                      <p>Authentication methods linked to your account.</p>
                    </div>
                  </div>
                  <div className="od-grid">
                    <div className="od-kv span2"><small>Sign-in Method</small><span>{how}</span></div>
                    <div className="od-kv"><small>Last Sign-in</small><span>{u.last_login_at ? fmt(u.last_login_at) : "This session"}</span></div>
                    <div className="od-kv"><small>Account Created</small><span>{u.created_at ? fmt(u.created_at) : "—"}</span></div>
                  </div>
                </section>
              </div>
            </div>
          ) : null}

          {/* Pane 4: This deployment */}
          {pane === "system" ? (
            <div className="ops-set-stack" id="pane-system">
              <div className="ops-kpi-row">
                <div className="ops-kpi-card">
                  <small>Open Orders</small>
                  <b>{openOrders}</b>
                  <span>{`${rows.length} total orders`}</span>
                </div>
                <div className="ops-kpi-card">
                  <small>Enterprise Clients</small>
                  <b>{enterpriseOrgs}</b>
                  <span>B2B workspaces active</span>
                </div>
                <div className="ops-kpi-card">
                  <small>Inspector Network</small>
                  <b>{activeProvs}</b>
                  <span>{`${pendingProvs} pending approval`}</span>
                </div>
              </div>

              <div className="ops-set-grid-2">
                <section className="ops-set-card">
                  <div className="ops-set-card-head">
                    <span className="od-ico od-ico-cobalt"><Server size={16} strokeWidth={2} /></span>
                    <div>
                      <h3>Platform Services</h3>
                      <p>Live integrations active in this environment.</p>
                    </div>
                  </div>
                  <div className="od-grid">
                    <div className="od-kv"><small>Provider Search</small><span>{onOff(meta.agent_enabled)}</span></div>
                    <div className="od-kv"><small>Outbound Email</small><span>{onOff(meta.mail_enabled)}</span></div>
                    <div className="od-kv"><small>Stripe Payments</small><span>{onOff(meta.payments_enabled)}</span></div>
                    <div className="od-kv"><small>Prism QA Gate</small><span>{onOff(requirePrismQa)}</span></div>
                  </div>
                </section>

                <section className="ops-set-card">
                  <div className="ops-set-card-head">
                    <span className="od-ico od-ico-slate"><Sparkles size={16} strokeWidth={2} /></span>
                    <div>
                      <h3>Environment Metadata</h3>
                      <p>Configured endpoints and storage driver.</p>
                    </div>
                  </div>
                  <div className="od-grid">
                    <div className="od-kv"><small>Storage</small><span className="mono">{meta.storage || "postgres"}</span></div>
                    <div className="od-kv"><small>Support Email</small><span>{meta.support_email || "support@inspectd.com"}</span></div>
                    <div className="od-kv span2"><small>Portal URL</small><span className="mono">{meta.portal_url || "https://portal.inspectd.com"}</span></div>
                    <div className="od-kv span2"><small>Mail Sender</small><span>{meta.mail_from || "Inspectd <jobs@inspectd.com>"}</span></div>
                  </div>
                </section>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
