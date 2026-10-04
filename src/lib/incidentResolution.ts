export const INCIDENT_TYPE_OPTIONS = [
  "Security Breach / Trespassing", "Theft / Robbery",
  "Property Damage (HOA Common Area)", "Property Damage (Private Lot)",
  "Vehicular Accident / Traffic Issue", "Noise Complaint / Disturbance",
  "Pet-Related Incident / Stray Animals", "Fire / Utility Emergency",
  "Physical Injury / Medical Emergency", "Waste Disposal Violation",
  "Other HOA Rules & Regulations Violation",
] as const;

export const RELATIONSHIP_OPTIONS = ["Homeowner", "Tenant", "Guest", "Security/Staff"] as const;
export const AGENCY_OPTIONS = [
  "Barangay Batasan Hills Blotter / BPSO", "QCPD Police Station 6",
  "Bureau of Fire Protection (BFP) / QC DRRMO", "Medical / Ambulance Response",
] as const;
export const EVIDENCE_OPTIONS = [
  "CCTV Footage / Video Recording", "Photographs of Damage/Scene",
  "Written Witness Statements", "Barangay Blotter Certification",
] as const;
export const RECOMMENDATION_OPTIONS = [
  "Resolved Internally", "Referred to Barangay Mediation", "Legal Action",
  "Filed for Insurance Claim", "Fines/Penalties Issued",
] as const;

export type ReportPerson = { name: string; contact: string; address: string };
export type IncidentResolution = {
  reporterContact: string;
  reporterAddress: string;
  relationship: string;
  incidentTypes: string[];
  otherIncidentType: string;
  detailedDescription: string;
  peopleInvolved: ReportPerson[];
  witnesses: ReportPerson[];
  authoritiesContacted: boolean;
  agencies: string[];
  blotterReference: string;
  respondingOfficer: string;
  evidence: string[];
  receivedBy: string;
  positionRole: string;
  assignedInvestigator: string;
  initialActions: string;
  recommendations: string[];
  reviewedBy: string;
  reviewedAt: string;
};

export function createEmptyResolution(incidentType = "", description = "", hasPhotos = false): IncidentResolution {
  const knownType = INCIDENT_TYPE_OPTIONS.find(option => option.toLowerCase() === incidentType.toLowerCase());
  return {
    reporterContact: "", reporterAddress: "", relationship: "",
    incidentTypes: [knownType || "Other HOA Rules & Regulations Violation"],
    otherIncidentType: knownType ? "" : incidentType,
    detailedDescription: description,
    peopleInvolved: Array.from({ length: 2 }, () => ({ name: "", contact: "", address: "" })),
    witnesses: Array.from({ length: 2 }, () => ({ name: "", contact: "", address: "" })),
    authoritiesContacted: false, agencies: [], blotterReference: "", respondingOfficer: "",
    evidence: hasPhotos ? ["Photographs of Damage/Scene"] : [],
    receivedBy: "", positionRole: "",
    assignedInvestigator: "", initialActions: "", recommendations: [], reviewedBy: "", reviewedAt: "",
  };
}

function text(value: unknown, label: string, max = 500, required = false): string {
  if (typeof value !== "string") throw new Error(`${label} must be text.`);
  const clean = value.trim();
  if (required && !clean) throw new Error(`${label} is required.`);
  if (clean.length > max) throw new Error(`${label} must be ${max} characters or fewer.`);
  return clean;
}

function choices(value: unknown, allowed: readonly string[], label: string): string[] {
  if (!Array.isArray(value) || value.some(item => typeof item !== "string" || !allowed.includes(item))) {
    throw new Error(`Invalid ${label}.`);
  }
  return [...new Set(value)];
}

function people(value: unknown, label: string): ReportPerson[] {
  if (!Array.isArray(value) || value.length !== 2) throw new Error(`Provide two ${label} entries, leaving unknown details blank.`);
  return value.map((entry, index) => {
    if (!entry || typeof entry !== "object") throw new Error(`Invalid ${label} entry ${index + 1}.`);
    const person = entry as Record<string, unknown>;
    return {
      name: text(person.name, `${label} name`, 120),
      contact: text(person.contact, `${label} contact`, 120),
      address: text(person.address, `${label} address`, 200),
    };
  });
}

export function parseIncidentResolution(value: unknown): IncidentResolution {
  if (!value || typeof value !== "object") throw new Error("Invalid incident report form.");
  const raw = value as Record<string, unknown>;
  const incidentTypes = choices(raw.incidentTypes, INCIDENT_TYPE_OPTIONS, "incident types");
  const recommendations = choices(raw.recommendations, RECOMMENDATION_OPTIONS, "recommendations");
  if (!incidentTypes.length) throw new Error("Select at least one incident type.");
  if (!recommendations.length) throw new Error("Select at least one status or recommendation.");
  const otherIncidentType = text(raw.otherIncidentType, "Other incident type", 200);
  if (incidentTypes.includes("Other HOA Rules & Regulations Violation") && !otherIncidentType) {
    throw new Error("Specify the other incident type.");
  }
  const relationship = text(raw.relationship, "Relationship to HOA", 30);
  if (relationship && !(RELATIONSHIP_OPTIONS as readonly string[]).includes(relationship)) throw new Error("Invalid relationship to HOA.");
  if (typeof raw.authoritiesContacted !== "boolean") throw new Error("Choose whether authorities were contacted.");
  const reviewedAt = text(raw.reviewedAt, "Review date", 10, true);
  const validDate = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(`${date}T00:00:00Z`)) && new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;
  if (!validDate(reviewedAt)) throw new Error("Enter a valid date.");
  return {
    reporterContact: text(raw.reporterContact, "Reporter contact", 120),
    reporterAddress: text(raw.reporterAddress, "Reporter address", 300),
    relationship, incidentTypes, otherIncidentType,
    detailedDescription: text(raw.detailedDescription, "Detailed description", 5000, true),
    peopleInvolved: people(raw.peopleInvolved, "person involved"),
    witnesses: people(raw.witnesses, "witness"),
    authoritiesContacted: raw.authoritiesContacted,
    agencies: choices(raw.agencies, AGENCY_OPTIONS, "agencies"),
    blotterReference: text(raw.blotterReference, "Blotter reference", 120),
    respondingOfficer: text(raw.respondingOfficer, "Responding officer", 120),
    evidence: choices(raw.evidence, EVIDENCE_OPTIONS, "evidence"),
    receivedBy: text(raw.receivedBy, "Received by", 120, true),
    positionRole: text(raw.positionRole, "Position or role", 120),
    assignedInvestigator: text(raw.assignedInvestigator, "Assigned investigator", 120),
    initialActions: text(raw.initialActions, "Initial actions taken", 5000, true),
    recommendations,
    reviewedBy: text(raw.reviewedBy, "Reviewed by", 120, true),
    reviewedAt,
  };
}
