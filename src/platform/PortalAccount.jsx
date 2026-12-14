import React, { useEffect, useRef, useState } from "react";
import { usePlatform } from "./PlatformStore.jsx";
import { CSelect, paged, Pager } from "./ui.jsx";
import { SkelRows, Svg, I, useNotices, useLoaded } from "./portalUi.jsx";
import { canViewPricing } from "./workspaceConfig.js";
import { dollars } from "./jobModel.js";

/*
 * Unified Account Hub (Owner / Admin Only) — three clean tabs on the #EEF2F6 light canvas:
 *   1. Company Profile (pre-populated from internal client onboarding data, editable)
 *   2. Team (add/invite members by email with User or Admin role, active member list with Remove)
 *   3. Billing & Spend (3 KPI cards, monthly statement table, Export CSV)
 */

const TABS = [
  ["profile", "Company Profile"],
  ["team", "Team"],
  ["billing", "Billing & Spend"],
];

const ROLE_LABEL = { OWNER: "Owner", ADMIN: "Admin", USER: "User" };
const fmtDate = iso => {
  const d = new Date(iso);
  return isNaN(d) ? "" : d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
};

const csvCell = v => {
  const s = String(v ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

function exportSpendCsv(orgName, billing){
  const header = ["Statement ID", "Period", "Inspection Ref", "Customer Ref", "Completed Date", "Vehicle", "VIN", "Location", "Vehicle Class", "Pass-Through Cost (USD)"];
  const rows = [];
  for (const st of billing.statements || []) {
    for (const item of st.items || []) {
      rows.push([
        st.statementId,
        st.label,
        item.ref,
        item.customer_ref || "",
        item.completed_at ? item.completed_at.slice(0, 10) : "",
        item.vehicle,
        item.vin,
        item.location,
        item.vehicle_class,
        (item.cost_cents / 100).toFixed(2),
      ]);
    }
  }
  const csv = [header, ...rows].map(r => r.map(csvCell).join(",")).join("\n") + "\n";
  const slug = String(orgName || "workspace").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "workspace";
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = `${slug}-inspectd-spend.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function formatPhone(raw){
  let d = String(raw || "").replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("1")) d = d.slice(1);
  d = d.slice(0, 10);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

/* ---- Tab 1: Company Profile ---- */

function CompanyProfileTab({ org, portal }){
  const { notify } = useNotices();
  const prof = org?.profile || {};
  const [companyName, setCompanyName] = useState(org?.name || "");
  const [companyPhone, setCompanyPhone] = useState(prof.companyPhone || "");
  const [primaryContactName, setPrimaryContactName] = useState(prof.primaryContactName || "");
  const [primaryContactPhone, setPrimaryContactPhone] = useState(prof.primaryContactPhone || "");
  const [contactEmail, setContactEmail] = useState(prof.contactEmail || "");
  const [companyAddress, setCompanyAddress] = useState(prof.companyAddress || "");
  const [billingSameAsCompany, setBillingSameAsCompany] = useState(prof.billingSameAsCompany !== false);
  const [billingAddress, setBillingAddress] = useState(prof.billingAddress || prof.companyAddress || "");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    const p = org?.profile || {};
    setCompanyName(org?.name || "");
    setCompanyPhone(p.companyPhone || "");
    setPrimaryContactName(p.primaryContactName || "");
    setPrimaryContactPhone(p.primaryContactPhone || "");
    setContactEmail(p.contactEmail || "");
    setCompanyAddress(p.companyAddress || "");
    setBillingSameAsCompany(p.billingSameAsCompany !== false);
    setBillingAddress(p.billingAddress || p.companyAddress || "");
  }, [org?.id]);

  const onSave = e => {
    e.preventDefault();
    setErr("");
    if (!companyName.trim()) {
      setErr("Company name is required.");
      return;
    }
    if (contactEmail.trim() && !contactEmail.includes("@")) {
      setErr("Enter a valid contact email address.");
      return;
    }
    setSaving(true);
    try {
      portal.teamWrite("updateProfile", {
        companyName: companyName.trim(),
        companyPhone: companyPhone.trim(),
        primaryContactName: primaryContactName.trim(),
        primaryContactPhone: primaryContactPhone.trim(),
        contactEmail: contactEmail.trim(),
        companyAddress: companyAddress.trim(),
        billingSameAsCompany,
        billingAddress: billingSameAsCompany ? companyAddress.trim() : billingAddress.trim(),
      });
      notify("Company profile saved", `${companyName.trim()} onboarding details updated.`, "teal", 3500);
    } catch (x) {
      setErr(x.message);
      notify("Could not save profile", x.message, "red", 5000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="acct-card accent-cobalt" id="companyProfileCard">
      <div className="acct-card-head">
        <div>
          <h2>Company Profile</h2>
          <p>Pre-populated from your Inspectd onboarding record. Updates apply to workspace billing and order metadata.</p>
        </div>
      </div>
      <form className="acct-card-body acct-form" id="companyProfileForm" noValidate onSubmit={onSave}>
        <div className="grid6">
          <div className="f c3">
            <label htmlFor="profCompanyName">Company Name</label>
            <input id="profCompanyName" value={companyName} onChange={e => setCompanyName(e.target.value)} placeholder="e.g., Clairvo" maxLength={80} required />
          </div>
          <div className="f c3">
            <label htmlFor="profCompanyPhone">Company Phone</label>
            <input
              id="profCompanyPhone"
              type="tel"
              autoComplete="tel"
              value={companyPhone}
              onChange={e => setCompanyPhone(formatPhone(e.target.value))}
              placeholder="(555) 200-4100"
              maxLength={24}
            />
          </div>
          <div className="f c2">
            <label htmlFor="profContactName">Primary Contact Name</label>
            <input id="profContactName" value={primaryContactName} onChange={e => setPrimaryContactName(e.target.value)} placeholder="e.g., Alex Rivera" maxLength={120} />
          </div>
          <div className="f c2">
            <label htmlFor="profContactPhone">Primary Contact Phone</label>
            <input
              id="profContactPhone"
              type="tel"
              autoComplete="tel"
              value={primaryContactPhone}
              onChange={e => setPrimaryContactPhone(formatPhone(e.target.value))}
              placeholder="(555) 310-8842"
              maxLength={24}
            />
          </div>
          <div className="f c2">
            <label htmlFor="profContactEmail">Contact Email</label>
            <input id="profContactEmail" type="email" value={contactEmail} onChange={e => setContactEmail(e.target.value)} placeholder="name@company.com" maxLength={120} />
          </div>
          <div className="f c6">
            <label htmlFor="profCompanyAddress">Company Address</label>
            <input id="profCompanyAddress" value={companyAddress} onChange={e => {
              const v = e.target.value;
              setCompanyAddress(v);
              if (billingSameAsCompany) setBillingAddress(v);
            }} placeholder="123 Main St, Suite 400, Austin, TX 78701" maxLength={240} />
          </div>
          <div className="f c6">
            <div className="acct-addr-row">
              <label htmlFor="profBillingAddress">Billing Address</label>
              <label className="acct-same-toggle" htmlFor="profSameAddr">
                <input
                  id="profSameAddr"
                  type="checkbox"
                  checked={billingSameAsCompany}
                  onChange={e => {
                    const checked = e.target.checked;
                    setBillingSameAsCompany(checked);
                    if (checked) setBillingAddress(companyAddress);
                  }}
                />
                <span>Same as company address</span>
              </label>
            </div>
            <input
              id="profBillingAddress"
              value={billingSameAsCompany ? companyAddress : billingAddress}
              onChange={e => setBillingAddress(e.target.value)}
              disabled={billingSameAsCompany}
              placeholder="Billing street, city, state, ZIP"
              maxLength={240}
            />
          </div>
        </div>
        <div className="acct-form-foot">
          <button type="submit" className="btn primary" id="saveProfileBtn" disabled={saving}>
            {saving ? "Saving…" : "Save changes"}
          </button>
          {err ? <span className="err" id="profileErr">{err}</span> : null}
        </div>
      </form>
    </div>
  );
}

/* ---- Tab 2: Team ---- */

function TeamTab({ team, portal }){
  const { notify, ask } = useNotices();
  const [mpage, setMpage] = useState(0);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("USER");
  const [err, setErr] = useState("");
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);
  const emailEl = useRef(null);

  if (!team) {
    return <div className="acct-card"><div className="acct-card-body"><p className="none">No workspace team found.</p></div></div>;
  }

  const mp = paged(team.members || [], mpage);

  const handleAdd = e => {
    e.preventDefault();
    const addr = email.trim();
    setErr("");
    setBad(false);
    if (!addr || !addr.includes("@")) {
      setErr("Enter a valid email address.");
      setBad(true);
      emailEl.current?.focus();
      return;
    }
    setBusy(true);
    try {
      const r = portal.teamWrite("addMember", addr, role);
      setEmail("");
      setRole("USER");
      notify("Team member added", `${r.member.user.email} added as ${ROLE_LABEL[r.member.role]}.`, "teal", 4000);
    } catch (x) {
      setErr(x.message);
      setBad(true);
    } finally {
      setBusy(false);
    }
  };

  const handleRoleChange = (m, nextRole) => {
    try {
      portal.teamWrite("setRole", m.user.id, nextRole);
      notify("Role updated", `${m.user.name || m.user.email} is now ${ROLE_LABEL[nextRole]}.`, "teal", 3000);
    } catch (x) {
      notify("Could not update role", x.message, "red", 5000);
    }
  };

  const handleRemove = async (m) => {
    if (m.role === "OWNER") return;
    const label = m.user.name || m.user.email;
    if (!await ask({
      title: `Remove ${label}?`,
      text: `They will lose access to ${team.org.name} and its inspections immediately.`,
      ok: "Remove",
      cancel: "Cancel",
      danger: true,
    })) return;
    try {
      portal.teamWrite("removeMember", m.user.id);
      notify("Member removed", `${label} no longer has access.`, "teal", 3500);
    } catch (x) {
      notify("Could not remove member", x.message, "red", 5000);
    }
  };

  return (
    <div className="acct-stack">
      <div className="acct-card accent-indigo" id="teamAddCard">
        <div className="acct-card-head">
          <div>
            <h2>Add Team Member</h2>
            <p>Invite teammates by email and assign User (request &amp; track inspections) or Admin (includes Billing &amp; Account access) permissions.</p>
          </div>
        </div>
        <div className="acct-card-body">
          <form className="acct-invite-row" id="acctInviteForm" noValidate onSubmit={handleAdd}>
            <div className="acct-invite-email">
              <label htmlFor="acctInvEmail" className="sr-only">Email address</label>
              <input
                id="acctInvEmail"
                ref={emailEl}
                type="email"
                value={email}
                onChange={e => { setEmail(e.target.value); if (bad) { setBad(false); setErr(""); } }}
                placeholder="teammate@company.com"
                autoComplete="off"
                className={bad ? "bad" : undefined}
              />
            </div>
            <div className="acct-invite-role">
              <CSelect
                label="Role"
                value={role}
                onChange={setRole}
                options={[{ value: "USER", label: "User" }, { value: "ADMIN", label: "Admin" }]}
              />
            </div>
            <button type="submit" className="btn primary" id="acctAddMemberBtn" disabled={busy}>
              <Svg src={I.plus} />Add member
            </button>
          </form>
          {err ? <div className="acct-inline-err" id="acctInvErr">{err}</div> : null}
        </div>
      </div>

      <div className="acct-card" id="teamMembersCard">
        <div className="acct-card-head">
          <div>
            <h2>Active Members ({(team.members || []).length})</h2>
          </div>
        </div>
        <div className="insp-table-scroll">
          <table className="rtable insp-table acct-team-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Role</th>
                <th>Joined</th>
                <th className="r">Actions</th>
              </tr>
            </thead>
            <tbody>
              {mp.slice.map(m => {
                const isOwner = m.role === "OWNER";
                const isYou = m.user.id === team.me;
                return (
                  <tr key={m.user.id}>
                    <td>
                      <div className="who">
                        <span className="tx">
                          <b>
                            {m.user.name || m.user.email}
                            {isYou ? <span className="acct-you-tag">You</span> : null}
                          </b>
                          <span style={{ color: "#64748B", fontSize: 12.5 }}>{m.user.email}</span>
                        </span>
                      </div>
                    </td>
                    <td>
                      {isOwner || isYou ? (
                        <span className={`pill st-pill ${isOwner ? "st-dispatching" : "st-canceled"}`}>
                          {ROLE_LABEL[m.role] || m.role}
                        </span>
                      ) : (
                        <CSelect
                          className="rolesel"
                          label={`Role for ${m.user.name || m.user.email}`}
                          value={m.role}
                          onChange={v => { if (v !== m.role) handleRoleChange(m, v); }}
                          options={[{ value: "ADMIN", label: "Admin" }, { value: "USER", label: "User" }]}
                        />
                      )}
                    </td>
                    <td className="sub">{fmtDate(m.joined_at)}</td>
                    <td className="r">
                      {!isOwner ? (
                        <button type="button" className="btn sm danger acct-rm-btn" onClick={() => handleRemove(m)}>
                          Remove
                        </button>
                      ) : (
                        <span style={{ fontSize: 12, color: "#94A3B8" }}>Workspace Owner</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pager p={mp} onChange={d => setMpage(mp.page + d)} />
      </div>
    </div>
  );
}

/* ---- Tab 3: Billing & Spend ---- */

function BillingTab({ org, billing }){
  const { notify } = useNotices();

  if (!billing) {
    return <div className="acct-card"><div className="acct-card-body"><p className="none">Billing data unavailable.</p></div></div>;
  }

  const handleExportCsv = () => {
    exportSpendCsv(org?.name, billing);
    notify("CSV statement exported", `${billing.completedCount} completed inspection${billing.completedCount === 1 ? "" : "s"} exported.`, "teal", 3500);
  };

  return (
    <div className="acct-card accent-teal" id="billing">
      <div className="acct-card-head acct-billing-head">
        <div>
          <h2>Billing &amp; Spend</h2>
          <p>Pass-through inspection spend and monthly statements for {org?.name || "this workspace"}.</p>
        </div>
        <button type="button" className="btn sm" id="exportSpendCsv" disabled={!billing.completedCount} onClick={handleExportCsv}>
          <Svg src={I.download} />Export CSV
        </button>
      </div>
      <div className="acct-card-body">
        <div className="kpi-grid">
          <div className="kpi-card">
            <span className="kpi-lbl">Completed Inspections</span>
            <span className="kpi-val">{billing.completedCount.toLocaleString("en-US")}</span>
            <span className="kpi-sub">Normalized Inspectd Condition Reports</span>
          </div>
          <div className="kpi-card">
            <span className="kpi-lbl">Total Pass-Through Spend</span>
            <span className="kpi-val">{dollars(billing.totalSpendCents)}</span>
            <span className="kpi-sub">All completed units to date</span>
          </div>
          <div className="kpi-card">
            <span className="kpi-lbl">Average Cost per Inspection</span>
            <span className="kpi-val">{billing.completedCount ? dollars(billing.avgCostCents) : "$0"}</span>
            <span className="kpi-sub">Across all vehicle classes &amp; metros</span>
          </div>
        </div>

        {billing.statements.length ? (
          <div className="billing-tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Statement</th>
                  <th>Period</th>
                  <th className="num-r">Completed Inspections</th>
                  <th className="num-r">Pass-Through Spend</th>
                  <th className="r">Status</th>
                </tr>
              </thead>
              <tbody>
                {billing.statements.map(st => (
                  <tr key={st.periodKey}>
                    <td className="mono" style={{ fontWeight: 600 }}>{st.statementId}</td>
                    <td style={{ fontWeight: 600 }}>{st.label}</td>
                    <td className="num-r">{st.count}</td>
                    <td className="num-r" style={{ fontWeight: 600 }}>{dollars(st.totalCents)}</td>
                    <td className="r">
                      <span className={`pill st-pill ${st.status === "Paid" ? "st-complete" : "st-dispatching"}`}>
                        {st.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="none" style={{ paddingTop: 4 }}>No completed inspections yet. Monthly statements will appear once your first inspection completes.</p>
        )}
      </div>
    </div>
  );
}

/* ---- Unified Account Hub Page ---- */

export function Account({ ctx, tab = "" }){
  const { portal, rows: _ } = usePlatform();
  const loaded = useLoaded();
  const me = portal.me();
  const isManager = canViewPricing(me?.role);
  const initialTab = TABS.some(([k]) => k === tab) ? tab : "profile";
  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    if (TABS.some(([k]) => k === tab)) setActiveTab(tab);
  }, [tab]);

  // Safety redirect if role drops to User while on Account
  useEffect(() => {
    if (!isManager) ctx.navigate("/jobs");
  }, [isManager, ctx]);

  if (!isManager) return null;

  let team = null, billing = null;
  if (loaded) {
    try { team = portal.team(); } catch { team = null; }
    try { billing = portal.billing(); } catch { billing = null; }
  }
  const org = team?.org || me?.account;

  const pickTab = k => {
    setActiveTab(k);
    ctx.navigate(`/account#${k}`);
  };

  return (
    <section className="pad">
      <div className="acct-page">
        <div className="greet">
          <div className="gt"><h1>Account</h1></div>
        </div>

        <div className="acct-tabs" role="tablist" aria-label="Account sections">
          {TABS.map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              id={`tab-${k}`}
              aria-selected={activeTab === k}
              className={`acct-tab${activeTab === k ? " on" : ""}`}
              onClick={() => pickTab(k)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="acct-panel" role="tabpanel" aria-labelledby={`tab-${activeTab}`}>
          {!loaded ? (
            <div className="acct-card"><SkelRows n={4} cols={4} /></div>
          ) : activeTab === "profile" ? (
            <CompanyProfileTab org={org} portal={portal} />
          ) : activeTab === "team" ? (
            <TeamTab team={team} portal={portal} />
          ) : (
            <BillingTab org={org} billing={billing} />
          )}
        </div>
      </div>
    </section>
  );
}
