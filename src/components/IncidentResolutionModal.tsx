"use client";
import IncidentReportPdfActions from "@/components/IncidentReportPdfActions";

import { useEffect, useState, type FormEvent } from "react";
import { AGENCY_OPTIONS, createEmptyResolution, EVIDENCE_OPTIONS, INCIDENT_TYPE_OPTIONS, RECOMMENDATION_OPTIONS, RELATIONSHIP_OPTIONS, type IncidentResolution, type ReportPerson } from "@/lib/incidentResolution";

type Incident = {
  id: string; incident_code: string; incident_type: string; occurred_at: string;
  location: string; description: string; photos: string[]; status: string;
  is_anonymous?: boolean; reporter_label: string;
};

const inputClass = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900";
const sectionClass = "space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4";

function todayLocal() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function Checkboxes({ label, options, selected, onChange }: {
  label: string; options: readonly string[]; selected: string[]; onChange: (value: string[]) => void;
}) {
  return <fieldset>
    <legend className="mb-2 text-sm font-semibold text-slate-800">{label}</legend>
    <div className="grid gap-2 sm:grid-cols-2">{options.map(option => <label key={option} className="flex items-start gap-2 text-sm text-slate-700">
      <input type="checkbox" checked={selected.includes(option)} onChange={event => onChange(event.target.checked ? [...selected, option] : selected.filter(item => item !== option))} className="mt-0.5" />
      <span>{option}</span>
    </label>)}</div>
  </fieldset>;
}

function PeopleFields({ title, people, onChange }: { title: string; people: ReportPerson[]; onChange: (people: ReportPerson[]) => void }) {
  return <div className="space-y-3">
    <h4 className="text-sm font-semibold text-slate-800">{title}</h4>
    {people.map((person, index) => <div key={index} className="grid gap-2 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-3">
      {(["name", "contact", "address"] as const).map(key => <label key={key} className="text-xs font-medium capitalize text-slate-600">{index + 1}. {key}
        <input value={person[key]} maxLength={key === "address" ? 200 : 120} onChange={event => onChange(people.map((item, itemIndex) => itemIndex === index ? { ...item, [key]: event.target.value } : item))} className={inputClass} />
      </label>)}
    </div>)}
  </div>;
}

export default function IncidentResolutionModal({ incident, onClose, onResolved, responderUpdateId }: {
  incident: Incident; responderUpdateId?: string; onClose: () => void; onResolved: () => void;
}) {
  const [form, setForm] = useState<IncidentResolution>(() => ({
    ...createEmptyResolution(incident.incident_type, incident.description, incident.photos.length > 0),
    reviewedAt: todayLocal(),
  }));
  const [loadingPrevious, setLoadingPrevious] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [delivery, setDelivery] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch(`/api/incident-reports/${incident.id}/resolution`, { cache: "no-store" });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Unable to load prior report.");
        if (!active) return;
        if (payload.report?.form) setForm(payload.report.form as IncidentResolution);
        if (payload.report) {
          setDelivery(payload.report.status === "sent" ? `PDF emailed on ${new Date(payload.report.sentAt || payload.report.createdAt).toLocaleString()}.` : "The last email failed. Review the form and retry.");
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Unable to load prior report.");
      } finally {
        if (active) setLoadingPrevious(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [incident.id]);

  function set<K extends keyof IncidentResolution>(key: K, value: IncidentResolution[K]) {
    setForm(current => ({ ...current, [key]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/incident-reports/${incident.id}/resolution`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ form, responder_update_id: responderUpdateId }),
      });
      const payload = await response.json();
      if (payload.status === "Completed") onResolved();
      if (!response.ok) throw new Error(payload.error || "Unable to send the incident report.");
      setDelivery("PDF emailed to the reporter's account email.");
      setMessage(payload.alreadySent ? "This version of the report was already emailed." : "Incident resolved and PDF emailed to the reporter.");
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unable to send the incident report.");
    } finally {
      setSending(false);
    }
  }

  return <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/70 p-3 sm:p-6" role="presentation">
    <div role="dialog" aria-modal="true" aria-labelledby="incident-resolution-title" className="flex max-h-[95vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
      <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
        <div><h2 id="incident-resolution-title" className="text-xl font-bold text-[#0B1F3A]">Incident Report Form</h2>
          <p className="mt-1 text-sm text-slate-600">{incident.incident_code} · Complete the report before resolving and emailing it.</p></div>
        <button type="button" onClick={onClose} disabled={sending} className="rounded-lg border border-slate-300 px-3 py-1 text-sm text-slate-700 disabled:opacity-50">Close</button>
      </div>
      <form onSubmit={event => void submit(event)} className="overflow-y-auto p-5">
        {responderUpdateId && <p className="mb-4 rounded-lg bg-teal-50 p-3 text-sm text-teal-900">Submitting this report approves the responder's completion update and resolves the incident.</p>}
        <div className="mb-5 rounded-xl border border-slate-200 bg-white p-4 text-center text-sm text-slate-700">
          <p className="font-bold text-[#0B1F3A]">NORTHVIEW 2 HOMEOWNERS ASSOCIATION, INC.</p>
          <p>Batasan Hills, Quezon City, Metro Manila</p>
          <p className="mt-2">The report control number and report date are generated when you submit. A PDF is emailed to the reporter&apos;s account address.</p>
          {incident.is_anonymous && <p className="mt-2 font-semibold text-amber-800">Anonymous report: the reporter&apos;s name and contact details will not appear in the PDF.</p>}
          {delivery && <p className="mt-3 rounded-lg bg-emerald-50 p-2 text-emerald-900">{delivery}</p>}
          {delivery && <IncidentReportPdfActions key={incident.id} incidentId={incident.id} />}
        </div>

        <div className="space-y-5">
          <section className={sectionClass}><h3 className="text-center font-bold text-[#0B1F3A]">1. General Information</h3>
            <p className="text-sm text-slate-700"><strong>Reporter:</strong> {incident.reporter_label}</p>
            {!incident.is_anonymous && <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm text-slate-700">Contact Number<input value={form.reporterContact} maxLength={120} onChange={event => set("reporterContact", event.target.value)} className={inputClass} /></label>
              <label className="text-sm text-slate-700">Address (Block/Lot/Street)<input value={form.reporterAddress} maxLength={300} onChange={event => set("reporterAddress", event.target.value)} className={inputClass} /></label>
              <label className="text-sm text-slate-700">Relationship to HOA<select value={form.relationship} onChange={event => set("relationship", event.target.value)} className={inputClass}><option value="">Select if known</option>{RELATIONSHIP_OPTIONS.map(option => <option key={option}>{option}</option>)}</select></label>
            </div>}
          </section>

          <section className={sectionClass}><h3 className="text-center font-bold text-[#0B1F3A]">2. Incident Details</h3>
            <p className="text-sm text-slate-700"><strong>Incident date/time:</strong> {new Date(incident.occurred_at).toLocaleString()}</p>
            <p className="text-sm text-slate-700"><strong>Exact location:</strong> {incident.location}</p>
            <Checkboxes label="Type of incident (select all that apply)" options={INCIDENT_TYPE_OPTIONS} selected={form.incidentTypes} onChange={value => set("incidentTypes", value)} />
            {form.incidentTypes.includes("Other HOA Rules & Regulations Violation") && <label className="block text-sm text-slate-700">Specify other incident type *<input value={form.otherIncidentType} required maxLength={200} onChange={event => set("otherIncidentType", event.target.value)} className={inputClass} /></label>}
          </section>

          <section className={sectionClass}><h3 className="text-center font-bold text-[#0B1F3A]">3. Detailed Description of Incident</h3>
            <p className="text-xs text-slate-600">Provide a factual, chronological account. The resident&apos;s original description is prefilled.</p>
            <textarea value={form.detailedDescription} required maxLength={5000} rows={6} onChange={event => set("detailedDescription", event.target.value)} className={inputClass} />
          </section>

          <section className={sectionClass}><h3 className="text-center font-bold text-[#0B1F3A]">4. Parties Involved &amp; Witnesses</h3>
            <PeopleFields title="Person(s) Involved" people={form.peopleInvolved} onChange={value => set("peopleInvolved", value)} />
            <PeopleFields title="Witness(es), if any" people={form.witnesses} onChange={value => set("witnesses", value)} />
          </section>

          <section className={sectionClass}><h3 className="text-center font-bold text-[#0B1F3A]">5. Emergency / Local Authorities Response</h3>
            <fieldset><legend className="mb-2 text-sm font-semibold text-slate-800">Were local authorities or emergency responders contacted?</legend>
              <div className="flex gap-5 text-sm text-slate-700"><label><input type="radio" checked={form.authoritiesContacted} onChange={() => set("authoritiesContacted", true)} /> Yes</label><label><input type="radio" checked={!form.authoritiesContacted} onChange={() => { set("authoritiesContacted", false); set("agencies", []); }} /> No</label></div>
            </fieldset>
            {form.authoritiesContacted && <Checkboxes label="Agency Contacted" options={AGENCY_OPTIONS} selected={form.agencies} onChange={value => set("agencies", value)} />}
            <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm text-slate-700">Blotter/Case Reference Number<input value={form.blotterReference} maxLength={120} onChange={event => set("blotterReference", event.target.value)} className={inputClass} /></label>
              <label className="text-sm text-slate-700">Responding Officer/Personnel<input value={form.respondingOfficer} maxLength={120} onChange={event => set("respondingOfficer", event.target.value)} className={inputClass} /></label></div>
          </section>

          <section className={sectionClass}><h3 className="text-center font-bold text-[#0B1F3A]">6. Evidence Attachments</h3>
            <Checkboxes label="Evidence available" options={EVIDENCE_OPTIONS} selected={form.evidence} onChange={value => set("evidence", value)} />
          </section>

          

          <section className={sectionClass}><h3 className="text-center font-bold text-[#0B1F3A]">7  . For HOA Board &amp; Security Use Only</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm text-slate-700">Received By *<input required value={form.receivedBy} maxLength={120} onChange={event => set("receivedBy", event.target.value)} className={inputClass} /></label>
              <label className="text-sm text-slate-700">Position / Role<input value={form.positionRole} maxLength={120} onChange={event => set("positionRole", event.target.value)} className={inputClass} /></label>
              <label className="text-sm text-slate-700">Assigned Investigator<input value={form.assignedInvestigator} maxLength={120} onChange={event => set("assignedInvestigator", event.target.value)} className={inputClass} /></label>
              <label className="text-sm text-slate-700">Reviewed By (HOA Board Officer) *<input required value={form.reviewedBy} maxLength={120} onChange={event => set("reviewedBy", event.target.value)} className={inputClass} /></label>
              <label className="text-sm text-slate-700">Review Date *<input required type="date" value={form.reviewedAt} onChange={event => set("reviewedAt", event.target.value)} className={inputClass} /></label>
            </div>
            <label className="block text-sm text-slate-700">Initial Actions Taken by Security / Admin *<textarea required value={form.initialActions} maxLength={5000} rows={4} onChange={event => set("initialActions", event.target.value)} className={inputClass} /></label>
            <Checkboxes label="Status / Recommendation *" options={RECOMMENDATION_OPTIONS} selected={form.recommendations} onChange={value => set("recommendations", value)} />
          </section>
          <div className="grid gap-6 rounded-xl border border-slate-200 bg-white px-6 pb-6 pt-12 text-center sm:grid-cols-[2fr_1fr]">
            <div><div className="border-b border-black" /><p className="mt-2 text-xs text-slate-700">Signature over Printed Name of Reporter</p></div>
            <div><div className="border-b border-black" /><p className="mt-2 text-xs text-slate-700">Date Signed</p></div>
          </div>
        </div>

        <section className={sectionClass}><h3 className="text-center font-bold text-[#0B1F3A]">8. Acknowledgment &amp; Signature</h3>
            <p className="text-center text-sm text-slate-700">I certify that the information recorded in this report is true, accurate, and complete to the best of my knowledge.</p>
            <p className="text-center text-xs text-slate-600">The PDF leaves the signature and date blank for handwritten completion at the bottom of the report.</p>
          </section>

        {error && <p role="alert" className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {message && <p role="status" className="mt-5 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
        <div className="sticky bottom-0 mt-5 flex justify-end gap-3 border-t border-slate-200 bg-white py-4">
          <button type="button" onClick={onClose} disabled={sending} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">Close</button>
          <button type="submit" disabled={sending || loadingPrevious} className="rounded-lg bg-[#0B1F3A] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{sending ? "Generating and emailing..." : incident.status === "Completed" ? "Email PDF report" : "Resolve and email PDF"}</button>
        </div>
      </form>
    </div>
  </div>;
}
