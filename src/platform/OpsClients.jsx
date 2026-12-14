import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Building2, User, MapPin, Sliders, Users, Plus, Eye, ExternalLink, X, Check, Trash2, ArrowUpRight,
} from "lucide-react";
import { usePlatform } from "./PlatformStore.jsx";
import { allCustomers } from "./derive.js";
import { dollars } from "./jobModel.js";
import { PRISM_QA_POLICIES, resolvePrismQaPolicy } from "./workspaceConfig.js";
import { fmt, Icon, SkelRows, CSelect, PageDock, paged, ROLE, useToast, useAsk, PaneCtx } from "./ui.jsx";

/*
 * Operations Console — Clients Hub (V1 Light Mode):
 * - Search + segmented filter pills (All | Enterprise / B2B | Consumers)
 * - Framed sortable table card with workspace type badges, Primary Contact (name/email/phone from org.profile),
 *   Orders (total + active), tabular-nums Spend, and one-click "View as Client" God Mode trigger
 * - Client Detail Slide-Over Drawer (Company Profile, Feature Flags & Default Instructions, Team & Invites)
 * - 2-Row Z-Pattern "+ Onboard Client" Modal with 4 colored card eyebrows
 */

const WORKSPACE_TYPES = [
  { value: "business", label: "Enterprise" },
  { value: "dealer", label: "Dealer" },
  { value: "marketplace", label: "Marketplace" },
  { value: "fleet", label: "Fleet" },
];

const TYPE_BADGE = {
  business: { label: "Enterprise", cls: "type-enterprise" },
  fleet: { label: "Fleet", cls: "type-fleet" },
  dealer: { label: "Dealer", cls: "type-dealer" },
  marketplace: { label: "Marketplace", cls: "type-marketplace" },
  consumer: { label: "Consumer", cls: "type-consumer" },
};

const COLS = [
  ["name", "Client"],
  ["contact", "Primary Contact"],
  ["orders", "Orders"],
  ["spend", "Spend"],
];

function formatPhone(raw = ""){
  let d = String(raw || "").replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("1")) d = d.slice(1);
  d = d.slice(0, 10);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

/* ---- Toggle Switch Primitive ---- */

function FlagToggle({ id, checked, onChange, label, sub }){
  return (
    <label className="ops-toggle-row" htmlFor={id}>
      <span className="ops-toggle-txt">
        <b>{label}</b>
        {sub ? <small>{sub}</small> : null}
      </span>
      <span className="ops-switch">
        <input id={id} type="checkbox" checked={!!checked} onChange={e => onChange(e.target.checked)} />
        <span className="ops-switch-track" aria-hidden="true" />
      </span>
    </label>
  );
}

/* ---- 2-Row Z-Pattern "+ Onboard Client" Modal ---- */

function OnboardClientModal({ open, onClose, onCreated }){
  const { auth } = usePlatform();
  const { pane } = useContext(PaneCtx);
  const toast = useToast();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const empty = {
    name: "",
    type: "business",
    companyPhone: "",
    primaryContactName: "",
    primaryContactPhone: "",
    ownerEmail: "",
    companyAddress: "",
    billingSameAsCompany: true,
    billingAddress: "",
    defaultInspectorInstructions: "Do not discuss offer price, valuation, or buyer identity with the seller.",
    showPassThroughCost: true,
    enableBulkUpload: true,
    vinscanPreview: true,
    prismQaPolicy: "inherit",
  };
  const [form, setForm] = useState(empty);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(empty);
    setErr("");
    setBusy(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = e => {
      if (e.key === "Escape" && !e.closedASelect) {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open]);

  if (!open) return null;

  const set = (k, v) => setForm(f => ({...f, [k]: v}));

  const submit = e => {
    e.preventDefault();
    setErr("");
    if (!form.name.trim()) return setErr("Enter a company name.");
    if (!form.ownerEmail.trim() || !form.ownerEmail.includes("@")) return setErr("Enter a valid owner email address.");
    setBusy(true);
    try {
      const out = auth.createOrg({
        name: form.name.trim(),
        type: form.type,
        ownerEmail: form.ownerEmail.trim(),
        ownerName: form.primaryContactName.trim(),
        profile: {
          companyPhone: form.companyPhone.trim(),
          primaryContactName: form.primaryContactName.trim(),
          primaryContactPhone: form.primaryContactPhone.trim(),
          contactEmail: form.ownerEmail.trim(),
          companyAddress: form.companyAddress.trim(),
          billingSameAsCompany: form.billingSameAsCompany,
          billingAddress: form.billingSameAsCompany ? form.companyAddress.trim() : form.billingAddress.trim(),
        },
        config: {
          defaultInspectorInstructions: form.defaultInspectorInstructions,
          featureFlags: {
            showListingUrl: true,
            allowScopeDeselect: true,
            showPassThroughCost: form.showPassThroughCost,
            enableBulkUpload: form.enableBulkUpload,
            vinscanPreview: form.vinscanPreview,
            prismQaPolicy: form.prismQaPolicy,
          },
        },
      });
      toast(`${out.org.name} onboarded and ready for portal access`);
      onCreated(out.org);
    } catch (er) {
      setErr(er.message || "Could not create client workspace");
      setBusy(false);
    }
  };

  const modal = (
    <div className="veil ops-modal-veil" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dlg ops-onboard-dlg" role="dialog" aria-modal="true" aria-labelledby="onboardModalTitle">
        <div className="om-head">
          <div>
            <h3 id="onboardModalTitle">Onboard Enterprise Client</h3>
            <p>Provision a B2B workspace, owner login, billing metadata, and default inspector guardrails.</p>
          </div>
          <button type="button" className="btn icon" id="onboardModalClose" aria-label="Close modal" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <form className="ob-form" noValidate onSubmit={submit}>
          {/* Row 1: Step 1 (Cobalt) & Step 2 (Teal) */}
          <div className="ob-row ob-row-stretch">
            <section className="ob-card ob-cobalt">
              <div className="ob-card-head">
                <span className="ob-ico ob-ico-cobalt"><Building2 size={16} strokeWidth={2} /></span>
                <h4>Company &amp; Type</h4>
                <span className="ob-step ob-step-cobalt">Step 1</span>
              </div>
              <div className="ob-card-body">
                <label>
                  <span>Company name *</span>
                  <input id="ocName" type="text" placeholder="e.g., Horizon Auto Buyers" value={form.name} onChange={e => set("name", e.target.value)} required />
                </label>
                <div className="ob-grid-2">
                  <div className="om-field">
                    <span>Workspace type</span>
                    <CSelect id="ocType" label="Workspace type" value={form.type} options={WORKSPACE_TYPES} onChange={v => set("type", v)} />
                  </div>
                  <label>
                    <span>Company phone</span>
                    <input id="ocCompanyPhone" type="tel" placeholder="(555) 200-4100" value={form.companyPhone} onChange={e => set("companyPhone", formatPhone(e.target.value))} />
                  </label>
                </div>
              </div>
            </section>

            <section className="ob-card ob-teal">
              <div className="ob-card-head">
                <span className="ob-ico ob-ico-teal"><User size={16} strokeWidth={2} /></span>
                <h4>Primary Contact &amp; Owner Login</h4>
                <span className="ob-step ob-step-teal">Step 2</span>
              </div>
              <div className="ob-card-body">
                <label>
                  <span>Primary contact name</span>
                  <input id="ocContactName" type="text" placeholder="e.g., Jordan Patel" value={form.primaryContactName} onChange={e => set("primaryContactName", e.target.value)} />
                </label>
                <div className="ob-grid-2">
                  <label>
                    <span>Contact phone</span>
                    <input id="ocContactPhone" type="tel" placeholder="(555) 310-8842" value={form.primaryContactPhone} onChange={e => set("primaryContactPhone", formatPhone(e.target.value))} />
                  </label>
                  <label>
                    <span>Owner login email *</span>
                    <input id="ocOwnerEmail" type="email" placeholder="owner@company.com" value={form.ownerEmail} onChange={e => set("ownerEmail", e.target.value)} required />
                  </label>
                </div>
              </div>
            </section>
          </div>

          {/* Row 2: Step 3 (Purple) & Step 4 (Amber) + Submit */}
          <div className="ob-row ob-row-start">
            <section className="ob-card ob-purple">
              <div className="ob-card-head">
                <span className="ob-ico ob-ico-purple"><MapPin size={16} strokeWidth={2} /></span>
                <h4>Addresses &amp; Billing</h4>
                <span className="ob-step ob-step-purple">Step 3</span>
              </div>
              <div className="ob-card-body">
                <label>
                  <span>Company address</span>
                  <input id="ocCompanyAddress" type="text" placeholder="e.g., 400 Congress Ave, Suite 900, Austin, TX 78701" value={form.companyAddress} onChange={e => set("companyAddress", e.target.value)} />
                </label>
                <label className="ob-check-row">
                  <input id="ocBillingSame" type="checkbox" checked={form.billingSameAsCompany} onChange={e => set("billingSameAsCompany", e.target.checked)} />
                  <span>Billing address is the same as company address</span>
                </label>
                {!form.billingSameAsCompany ? (
                  <label>
                    <span>Billing address</span>
                    <input id="ocBillingAddress" type="text" placeholder="e.g., PO Box 1200, Austin, TX 78767" value={form.billingAddress} onChange={e => set("billingAddress", e.target.value)} />
                  </label>
                ) : null}
              </div>
            </section>

            <div className="ob-right-stack">
              <section className="ob-card ob-amber">
                <div className="ob-card-head">
                  <span className="ob-ico ob-ico-amber"><Sliders size={16} strokeWidth={2} /></span>
                  <h4>Operational Defaults</h4>
                  <span className="ob-step ob-step-amber">Step 4</span>
                </div>
                <div className="ob-card-body">
                  <label>
                    <span>Default inspector instructions (auto-attached to orders)</span>
                    <textarea id="ocInstructions" rows={2} value={form.defaultInspectorInstructions} onChange={e => set("defaultInspectorInstructions", e.target.value)} />
                  </label>
                  <div className="ops-toggle-list">
                    <FlagToggle id="ocFlagCost" checked={form.showPassThroughCost} onChange={v => set("showPassThroughCost", v)} label="Show pass-through cost to Owner/Admin" />
                    <FlagToggle id="ocFlagBulk" checked={form.enableBulkUpload} onChange={v => set("enableBulkUpload", v)} label="Bulk upload enabled" />
                    <FlagToggle id="ocFlagVinscan" checked={form.vinscanPreview} onChange={v => set("vinscanPreview", v)} label="VINscan™ preview" />
                  </div>
                  <div className="om-field">
                    <span>Prism QA delivery policy</span>
                    <CSelect
                      id="ocPrismPolicy"
                      label="Prism QA delivery policy"
                      value={form.prismQaPolicy}
                      options={PRISM_QA_POLICIES}
                      onChange={v => set("prismQaPolicy", v)}
                    />
                  </div>
                </div>
              </section>

              {err ? <div className="om-err" role="alert">{err}</div> : null}

              <div className="ob-submit-bar">
                <button type="submit" className="btn primary ob-submit-btn" id="ocSubmitBtn" disabled={busy}>
                  <Check size={15} strokeWidth={2.3} />
                  <span>{busy ? "Creating workspace…" : "Create Client Workspace"}</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );

  return pane?.current ? createPortal(modal, pane.current) : modal;
}

/* ---- Client Detail Slide-Over Drawer ---- */

function ClientDrawer({ customer, onClose, onViewOrders, onViewAsClient }){
  const { auth, orgs, meta } = usePlatform();
  const { pane } = useContext(PaneCtx);
  const toast = useToast(), ask = useAsk();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const org = customer?.business ? (orgs.find(o => o.id === customer.orgId) || customer.org) : null;
  const team = org ? auth.members(org.id) : null;

  const [typeDraft, setTypeDraft] = useState("business");
  const [profile, setProfile] = useState({
    companyName: "",
    companyPhone: "",
    primaryContactName: "",
    primaryContactPhone: "",
    contactEmail: "",
    companyAddress: "",
    billingSameAsCompany: true,
    billingAddress: "",
  });
  const [instrDraft, setInstrDraft] = useState("");
  const [flags, setFlags] = useState({
    showPassThroughCost: true,
    enableBulkUpload: true,
    vinscanPreview: true,
    prismQaPolicy: "inherit",
  });
  const [memEmail, setMemEmail] = useState("");
  const [memRole, setMemRole] = useState("USER");
  const [memErr, setMemErr] = useState("");

  useEffect(() => {
    if (!org) return;
    const p = org.profile || {};
    const c = org.config || {};
    const f = c.featureFlags || {};
    setTypeDraft(org.type || "business");
    setProfile({
      companyName: org.name || "",
      companyPhone: p.companyPhone || "",
      primaryContactName: p.primaryContactName || "",
      primaryContactPhone: p.primaryContactPhone || "",
      contactEmail: p.contactEmail || "",
      companyAddress: p.companyAddress || org.location || "",
      billingSameAsCompany: p.billingSameAsCompany !== false,
      billingAddress: p.billingAddress || p.companyAddress || "",
    });
    setInstrDraft((c.defaultInspectorInstructions || []).join("\n"));
    setFlags({
      showPassThroughCost: f.showPassThroughCost !== false,
      enableBulkUpload: f.enableBulkUpload !== false,
      vinscanPreview: f.vinscanPreview !== false,
      prismQaPolicy: ["inherit", "always", "bypass"].includes(f.prismQaPolicy)
        ? f.prismQaPolicy
        : (f.requirePrismQa === false ? "bypass" : "inherit"),
    });
    setMemEmail("");
    setMemRole("USER");
    setMemErr("");
  }, [org?.id]);

  useEffect(() => {
    if (!customer) return;
    const onKey = e => {
      if (e.key === "Escape" && !e.closedASelect) {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [customer?.key]);

  if (!customer) return null;

  const setP = (k, v) => setProfile(prev => ({...prev, [k]: v}));

  const handleTypeChange = nextType => {
    setTypeDraft(nextType);
    if (!org) return;
    try {
      auth.updateOrg(org.id, { type: nextType });
      toast(`Workspace type updated to ${TYPE_BADGE[nextType]?.label || nextType}`);
    } catch (er) { toast(er.message, { kind: "bad" }); }
  };

  const handleSaveProfile = e => {
    e.preventDefault();
    if (!org) return;
    try {
      auth.updateOrg(org.id, {
        name: profile.companyName,
        type: typeDraft,
        profile: {
          companyPhone: profile.companyPhone,
          primaryContactName: profile.primaryContactName,
          primaryContactPhone: profile.primaryContactPhone,
          contactEmail: profile.contactEmail,
          companyAddress: profile.companyAddress,
          billingSameAsCompany: profile.billingSameAsCompany,
          billingAddress: profile.billingSameAsCompany ? profile.companyAddress : profile.billingAddress,
        },
      });
      toast("Company profile saved — synced with Client Portal");
    } catch (er) {
      toast(er.message, { kind: "bad" });
    }
  };

  const handleSaveConfig = e => {
    e?.preventDefault();
    if (!org) return;
    try {
      auth.updateOrg(org.id, {
        config: {
          defaultInspectorInstructions: instrDraft,
          featureFlags: flags,
        },
      });
      toast("Workspace settings & feature flags saved");
    } catch (er) {
      toast(er.message, { kind: "bad" });
    }
  };

  const handleToggleFlag = (k, v) => {
    const next = { ...flags, [k]: v };
    setFlags(next);
    if (!org) return;
    try {
      auth.updateOrg(org.id, {
        config: {
          defaultInspectorInstructions: instrDraft,
          featureFlags: next,
        },
      });
      toast("Feature flag updated");
    } catch (er) { toast(er.message, { kind: "bad" }); }
  };

  const handleAddMember = e => {
    e.preventDefault();
    setMemErr("");
    if (!org) return;
    const addr = memEmail.trim();
    if (!addr || !addr.includes("@")) return setMemErr("Enter a valid email address.");
    try {
      auth.addMember(org.id, addr, memRole);
      setMemEmail("");
      toast(`Added ${addr} as ${ROLE[memRole]?.[1] || memRole}`);
    } catch (er) { setMemErr(er.message); }
  };

  const handleRoleChange = (uid, nextRole) => {
    if (!org) return;
    try { auth.setRole(org.id, uid, nextRole); toast("Member role updated"); }
    catch (er) { toast(er.message, { kind: "bad" }); }
  };

  const handleRemoveMember = async (uid, displayName) => {
    if (!org) return;
    const ok = await ask({ title: `Remove ${displayName} from ${org.name}?`, ok: "Remove", cancel: "Keep", danger: true });
    if (!ok) return;
    try { auth.removeMember(org.id, uid); toast(`Removed ${displayName}`); }
    catch (er) { toast(er.message, { kind: "bad" }); }
  };

  const badge = TYPE_BADGE[customer.business ? typeDraft : "consumer"] || TYPE_BADGE.business;

  const node = (
    <div className="od-veil ops-dveil" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <aside className="ops-drawer ops-client-drawer" role="dialog" aria-modal="true" aria-label={`Client ${customer.name}`} style={{ borderTop: "4px solid #0B63F6" }}>
        <header className="ohead ops-dhead">
          <div className="ht">
            <div className="ops-dhead-top">
              <span className={`ws-type-pill ${badge.cls}`}>{badge.label}</span>
              {org ? <span className="mono ops-dref">{org.slug}</span> : null}
            </div>
            <h2>{org?.name || customer.name}</h2>
            <div className="ops-dhead-meta">
              <span>{`${customer.jobs.length} order${customer.jobs.length === 1 ? "" : "s"}`}</span>
              <span className="ops-dot-sep" aria-hidden="true">·</span>
              <span>{`${dollars(customer.totalSpend)} total spend`}</span>
            </div>
            <div className="cd-head-actions">
              {org ? (
                <div className="cd-type-pick">
                  <CSelect id="cdTypeSelect" label="Workspace type" value={typeDraft} options={WORKSPACE_TYPES} onChange={handleTypeChange} />
                </div>
              ) : null}
              <button type="button" className="btn sm" id="cdViewOrdersBtn" onClick={() => onViewOrders(customer)}>
                {`View orders (${customer.jobs.length})`}
                <ArrowUpRight size={13} />
              </button>
              {org ? (
                <button type="button" className="btn sm primary cd-god-btn" id="cdViewAsClientBtn" onClick={() => onViewAsClient(org.id)}>
                  <Eye size={13} strokeWidth={2} />
                  <span>View as Client</span>
                </button>
              ) : null}
            </div>
          </div>
          <button type="button" className="btn icon" id="clientDrawerClose" aria-label="Close drawer" onClick={onClose}>
            <Icon name="x" />
          </button>
        </header>

        <div className="obody ops-dbody">
          {org ? (
            <>
              {/* Card 1: Company Profile */}
              <section className="od-card">
                <div className="od-card-head">
                  <span className="od-ico od-ico-cobalt"><Building2 size={15} strokeWidth={2} /></span>
                  <h3>Company Profile</h3>
                </div>
                <form className="cd-form" noValidate onSubmit={handleSaveProfile}>
                  <div className="cd-grid-2">
                    <label>
                      <span>Company name</span>
                      <input id="cdCompanyName" type="text" value={profile.companyName} onChange={e => setP("companyName", e.target.value)} />
                    </label>
                    <label>
                      <span>Company phone</span>
                      <input id="cdCompanyPhone" type="tel" placeholder="(555) 200-4100" value={profile.companyPhone} onChange={e => setP("companyPhone", formatPhone(e.target.value))} />
                    </label>
                    <label>
                      <span>Primary contact name</span>
                      <input id="cdContactName" type="text" placeholder="e.g., Nia Okonkwo" value={profile.primaryContactName} onChange={e => setP("primaryContactName", e.target.value)} />
                    </label>
                    <label>
                      <span>Primary contact phone</span>
                      <input id="cdContactPhone" type="tel" placeholder="(555) 310-8842" value={profile.primaryContactPhone} onChange={e => setP("primaryContactPhone", formatPhone(e.target.value))} />
                    </label>
                    <label className="span2">
                      <span>Contact email</span>
                      <input id="cdContactEmail" type="email" placeholder="contact@company.com" value={profile.contactEmail} onChange={e => setP("contactEmail", e.target.value)} />
                    </label>
                    <label className="span2">
                      <span>Company address</span>
                      <input id="cdCompanyAddress" type="text" placeholder="Street, suite, city, state, ZIP" value={profile.companyAddress} onChange={e => setP("companyAddress", e.target.value)} />
                    </label>
                  </div>
                  <label className="ob-check-row">
                    <input id="cdBillingSame" type="checkbox" checked={profile.billingSameAsCompany} onChange={e => setP("billingSameAsCompany", e.target.checked)} />
                    <span>Same as company address</span>
                  </label>
                  {!profile.billingSameAsCompany ? (
                    <label className="cd-single-field">
                      <span>Billing address</span>
                      <input id="cdBillingAddress" type="text" placeholder="Billing street or PO Box" value={profile.billingAddress} onChange={e => setP("billingAddress", e.target.value)} />
                    </label>
                  ) : null}
                  <div className="cd-form-foot">
                    <button type="submit" className="btn sm primary" id="cdSaveProfileBtn">Save changes</button>
                  </div>
                </form>
              </section>

              {/* Card 2: Workspace Settings & Feature Flags */}
              <section className="od-card">
                <div className="od-card-head">
                  <span className="od-ico od-ico-indigo"><Sliders size={15} strokeWidth={2} /></span>
                  <h3>Workspace Settings &amp; Feature Flags</h3>
                </div>
                <form className="cd-form" onSubmit={handleSaveConfig}>
                  <label className="cd-single-field">
                    <span>Default inspector instructions</span>
                    <textarea
                      id="cdDefaultInstructions"
                      rows={3}
                      placeholder="One instruction per line — attached automatically to every order"
                      value={instrDraft}
                      onChange={e => setInstrDraft(e.target.value)}
                    />
                  </label>
                  <div className="ops-toggle-list">
                    <FlagToggle
                      id="cdFlagCost"
                      checked={flags.showPassThroughCost}
                      onChange={v => handleToggleFlag("showPassThroughCost", v)}
                      label="Show pass-through cost to Owner/Admin"
                      sub="Controls Cost column & Billing & Spend visibility for workspace managers"
                    />
                    <FlagToggle
                      id="cdFlagBulk"
                      checked={flags.enableBulkUpload}
                      onChange={v => handleToggleFlag("enableBulkUpload", v)}
                      label="Bulk upload enabled"
                      sub="Allows CSV / Excel batch uploads on New inspection request"
                    />
                    <FlagToggle
                      id="cdFlagVinscan"
                      checked={flags.vinscanPreview}
                      onChange={v => handleToggleFlag("vinscanPreview", v)}
                      label="VINscan™ preview"
                      sub="Shows Coming Soon VINscan™ self-capture option in service selector"
                    />
                  </div>
                  <div className="cd-policy-block">
                    <div className="om-field">
                      <span>Prism QA delivery policy</span>
                      <CSelect
                        id="cdPrismPolicy"
                        label="Prism QA delivery policy"
                        value={flags.prismQaPolicy}
                        options={PRISM_QA_POLICIES}
                        onChange={v => handleToggleFlag("prismQaPolicy", v)}
                      />
                    </div>
                    {(() => {
                      const eff = resolvePrismQaPolicy({ featureFlags: flags }, meta?.require_prism_qa !== false);
                      return (
                        <span className={`ops-qa-policy-row${eff.isOverride ? " is-override" : ""}`} id="cdEffectivePolicy">
                          {eff.badgeText}
                        </span>
                      );
                    })()}
                  </div>
                  <div className="cd-form-foot">
                    <button type="submit" className="btn sm primary" id="cdSaveConfigBtn">Save instructions</button>
                  </div>
                </form>
              </section>

              {/* Card 3: Team & Invites */}
              <section className="od-card">
                <div className="od-card-head">
                  <span className="od-ico od-ico-teal"><Users size={15} strokeWidth={2} /></span>
                  <h3>{`Team & Invites (${team?.members?.length || 0})`}</h3>
                </div>
                <div className="cd-team-list">
                  {(team?.members || []).map(m => (
                    <div key={m.user.id} className="cd-member-row">
                      <div className="cd-member-info">
                        <b>{m.user.name || m.user.email}</b>
                        <span>{m.user.email}</span>
                      </div>
                      <div className="cd-member-acts">
                        <CSelect
                          label={`Role for ${m.user.name || m.user.email}`}
                          value={m.role}
                          options={Object.entries(ROLE).map(([k, [, lbl]]) => ({ value: k, label: lbl }))}
                          onChange={v => handleRoleChange(m.user.id, v)}
                        />
                        <button
                          type="button"
                          className="btn sm danger"
                          aria-label={`Remove ${m.user.name || m.user.email}`}
                          onClick={() => handleRemoveMember(m.user.id, m.user.name || m.user.email)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <form className="cd-add-member" noValidate onSubmit={handleAddMember}>
                  <input
                    id="cdMemberEmail"
                    type="email"
                    placeholder="Add or invite member by email…"
                    value={memEmail}
                    onChange={e => setMemEmail(e.target.value)}
                  />
                  <div className="cd-add-role">
                    <CSelect
                      id="cdMemberRole"
                      label="New member role"
                      value={memRole}
                      options={[{ value: "USER", label: "User" }, { value: "ADMIN", label: "Admin" }, { value: "OWNER", label: "Owner" }]}
                      onChange={setMemRole}
                    />
                  </div>
                  <button type="submit" className="btn sm primary" id="cdAddMemberBtn">Add member</button>
                </form>
                {memErr ? <div className="om-err">{memErr}</div> : null}
              </section>
            </>
          ) : (
            /* Consumer summary card */
            <section className="od-card">
              <div className="od-card-head">
                <span className="od-ico od-ico-amber"><User size={15} strokeWidth={2} /></span>
                <h3>Consumer Details</h3>
              </div>
              <div className="od-grid">
                <div className="od-kv"><small>Name</small><span>{customer.name}</span></div>
                <div className="od-kv"><small>Phone</small><span>{customer.phone || "—"}</span></div>
                <div className="od-kv span2"><small>Email</small><span>{customer.email || "—"}</span></div>
                <div className="od-kv"><small>Location</small><span>{customer.location || "—"}</span></div>
                <div className="od-kv"><small>Last order</small><span>{fmt(customer.last)}</span></div>
              </div>
            </section>
          )}
        </div>
      </aside>
    </div>
  );

  return pane?.current ? createPortal(node, pane.current) : node;
}

/* ---- Main Clients Hub ---- */

export function OpsClients({ loaded, onNavigate, onViewAsClient }){
  const { rows, orgs, users, memberships } = usePlatform();
  const [q, setQ] = useState("");
  const [segment, setSegment] = useState("all"); // "all" | "business" | "consumer"
  const [sortKey, setSortKey] = useState("orders");
  const [sortDir, setSortDir] = useState(-1);
  const [page, setPage] = useState(0);
  const [openKey, setOpenKey] = useState(null);
  const [onboardOpen, setOnboardOpen] = useState(false);

  const owners = useMemo(() => {
    const out = {};
    for (const m of [...(memberships || [])].filter(m => m.role === "OWNER").sort((a, b) => a.joined_at.localeCompare(b.joined_at))) {
      if (out[m.org_id]) continue;
      const u = users.find(x => x.id === m.user_id);
      if (u) out[m.org_id] = { name: u.name, email: u.email };
    }
    return out;
  }, [memberships, users]);

  const all = useMemo(() => (loaded ? allCustomers(rows, orgs, owners) : []), [loaded, rows, orgs, owners]);
  const counts = useMemo(() => ({
    all: all.length,
    business: all.filter(c => c.business).length,
    consumer: all.filter(c => !c.business).length,
  }), [all]);

  const ql = q.trim().toLowerCase();
  const list = useMemo(() => {
    return all
      .filter(c => {
        if (segment === "business" && !c.business) return false;
        if (segment === "consumer" && c.business) return false;
        if (!ql) return true;
        const hay = [c.name, c.contact, c.email, c.phone, c.companyPhone, c.location, TYPE_BADGE[c.type]?.label || c.type].join(" ").toLowerCase();
        return hay.includes(ql);
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortKey === "name") cmp = (a.name || "").localeCompare(b.name || "");
        else if (sortKey === "contact") cmp = (a.contact || a.email || "").localeCompare(b.contact || b.email || "");
        else if (sortKey === "orders") cmp = a.jobs.length - b.jobs.length || (a.business ? 1 : 0) - (b.business ? 1 : 0);
        else if (sortKey === "spend") cmp = a.totalSpend - b.totalSpend;
        return cmp * sortDir;
      });
  }, [all, segment, ql, sortKey, sortDir]);

  const pg = list.length ? paged(list, page) : null;
  const anyFilter = !!(ql || segment !== "all");
  const openCustomer = openKey ? all.find(c => c.key === openKey) || null : null;

  const sortBy = k => {
    if (sortKey === k) setSortDir(d => -d);
    else { setSortKey(k); setSortDir(k === "orders" || k === "spend" ? -1 : 1); }
    setPage(0);
  };

  return (
    <>
      <div className="pad greet ops-head">
        <div className="ops-head-left">
          <h1>Clients</h1>
        </div>
        <div className="ops-head-right">
          <button type="button" className="btn primary ops-add-btn" id="onboardClientBtn" onClick={() => setOnboardOpen(true)}>
            <Plus size={15} strokeWidth={2.2} />
            <span>Onboard Client</span>
          </button>
        </div>
      </div>

      <div className="pad">
        <div className="ops-toolbar">
          <div className="ops-toolbar-top">
            <div className="search ops-search">
              <Icon name="search" size={14} />
              <input
                id="clientsSearch"
                type="search"
                placeholder="Search company, contact, email, phone, or city"
                autoComplete="off"
                value={q}
                onChange={e => { setQ(e.target.value); setPage(0); }}
              />
            </div>
            {loaded && anyFilter ? (
              <div className="active-filter-meta" role="status">
                <span className="af-count">{`Showing ${list.length} of ${all.length}`}</span>
                <button type="button" className="af-clear-btn" onClick={() => { setQ(""); setSegment("all"); setPage(0); }}>Clear filters</button>
              </div>
            ) : null}
          </div>

          <div className="filters ops-toolbar-filters" id="clientSegments" role="group" aria-label="Filter clients">
            {[
              ["all", "All", counts.all],
              ["business", "Enterprise / B2B", counts.business],
              ["consumer", "Consumers", counts.consumer],
            ].map(([k, lbl, n]) => (
              <button
                key={k}
                type="button"
                data-segment={k}
                className={`fbtn fbtn-all${segment === k ? " on" : ""}`}
                aria-pressed={segment === k}
                disabled={!loaded}
                onClick={() => { setSegment(k); setPage(0); }}
              >
                <span>{lbl}</span>
                <span className="n">{loaded ? n : ""}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="pad ops-table-outer">
        <div className="ops-card">
          <div className="ops-table-scroll">
            {!loaded ? (
              <SkelRows n={6} heads={["Client", "Primary Contact", "Orders", "Spend", "Actions"]} />
            ) : !list.length ? (
              <div className="empty">
                <b>{all.length ? "Nothing matches" : "No clients yet"}</b>
                {all.length ? "Try adjusting your search or filter." : "Click + Onboard Client to provision your first B2B workspace."}
              </div>
            ) : (
              <table className="board ops-board ops-clients-table" id="clientsTable">
                <thead>
                  <tr>
                    {COLS.map(([k, lbl]) => (
                      <th
                        key={k}
                        className={`sortable${sortKey === k ? " on" : ""}${k === "spend" ? " num-r" : ""}`}
                        aria-sort={sortKey === k ? (sortDir > 0 ? "ascending" : "descending") : "none"}
                        onClick={() => sortBy(k)}
                      >
                        <button type="button" className={`th-sort${k === "spend" ? " num-r" : ""}`}>
                          <span>{lbl}</span>
                          <span className={`sort-ico${sortKey === k ? " active" : ""}`} aria-hidden="true">
                            {sortKey === k ? (sortDir > 0 ? "▲" : "▼") : "⇅"}
                          </span>
                        </button>
                      </th>
                    ))}
                    <th className="num-r">Actions</th>
                    <th className="chev-th" aria-hidden="true" />
                  </tr>
                </thead>
                <tbody>
                  {pg.slice.map(c => {
                    const badge = TYPE_BADGE[c.business ? c.type : "consumer"] || TYPE_BADGE.business;
                    return (
                      <tr
                        key={c.key}
                        className={`row${openKey === c.key ? " on" : ""}`}
                        data-client={c.name}
                        data-org-id={c.orgId || ""}
                        onClick={() => setOpenKey(c.key)}
                      >
                        <td>
                          <div className="client-name-cell">
                            <span className="client-name-line">
                              <b className="veh-title">{c.name}</b>
                              <span className={`ws-type-pill ${badge.cls}`}>{badge.label}</span>
                            </span>
                            {c.location ? <span className="client-loc">{c.location}</span> : null}
                          </div>
                        </td>
                        <td>
                          <div className="contact-stack">
                            <b>{c.contact || c.name}</b>
                            <span className="contact-meta">
                              {[c.email, c.phone].filter(Boolean).join(" · ") || "—"}
                            </span>
                          </div>
                        </td>
                        <td>
                          <div className="orders-stack">
                            <b>{c.jobs.length}</b>
                            {c.activeCount > 0 ? <span className="orders-active-pill">{`${c.activeCount} active`}</span> : <span className="orders-sub">total</span>}
                          </div>
                        </td>
                        <td className="cost-cell">
                          <span className="cost-client">{c.totalSpend > 0 ? dollars(c.totalSpend) : "—"}</span>
                        </td>
                        <td className="num-r actions-cell">
                          {c.business && c.orgId ? (
                            <button
                              type="button"
                              className="btn sm view-client-btn"
                              data-view-client={c.slug || c.orgId}
                              onClick={e => { e.stopPropagation(); onViewAsClient?.(c.orgId); }}
                            >
                              <Eye size={13} strokeWidth={2} />
                              <span>View as Client</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn sm"
                              onClick={e => { e.stopPropagation(); onNavigate("jobs", { q: c.query, scope: "all" }); }}
                            >
                              <span>Orders</span>
                              <ExternalLink size={12} />
                            </button>
                          )}
                        </td>
                        <td className="chev-cell" aria-hidden="true">
                          <span className="row-chev">›</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      <PageDock pg={pg} rowSelector="#clientsTable tbody tr.row" onChange={d => setPage(p => p + d)} />

      <ClientDrawer
        customer={openCustomer}
        onClose={() => setOpenKey(null)}
        onViewOrders={c => { setOpenKey(null); onNavigate("jobs", { q: c.query, scope: "all" }); }}
        onViewAsClient={orgId => { setOpenKey(null); onViewAsClient?.(orgId); }}
      />

      <OnboardClientModal
        open={onboardOpen}
        onClose={() => setOnboardOpen(false)}
        onCreated={org => {
          setOnboardOpen(false);
          setSegment("all");
          setQ("");
          setOpenKey("b:" + org.id);
        }}
      />
    </>
  );
}
