import "server-only";

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { AGENCY_OPTIONS, EVIDENCE_OPTIONS, INCIDENT_TYPE_OPTIONS, RECOMMENDATION_OPTIONS, RELATIONSHIP_OPTIONS, type IncidentResolution, type ReportPerson } from "@/lib/incidentResolution";

type IncidentSnapshot = {
  id: string;
  incident_code: string;
  incident_type: string;
  occurred_at: string;
  location: string;
  created_at: string;
  is_anonymous: boolean;
};

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 44;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

function printable(value: string): string {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7E\n]/g, "?");
}

function dateTime(value: string, options?: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short", ...options }).format(new Date(value));
}

export async function createIncidentResolutionPdf(input: {
  incident: IncidentSnapshot;
  form: IncidentResolution;
  reporterName: string;
  reportControlNumber: string;
  preparedAt: string;
}) {
  const { incident, form, reportControlNumber, preparedAt } = input;
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page: PDFPage = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;

  function newPage() {
    page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = PAGE_HEIGHT - MARGIN;
  }
  function reserve(height: number) {
    if (y - height < MARGIN + 30) newPage();
  }
  function splitLine(value: string, font: PDFFont, size: number): string[] {
    const lines: string[] = [];
    let current = "";
    for (const word of printable(value).split(/\s+/)) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= CONTENT_WIDTH) {
        current = candidate;
      } else if (current) {
        lines.push(current);
        current = "";
        let fragment = "";
        for (const character of word) {
          if (font.widthOfTextAtSize(fragment + character, size) > CONTENT_WIDTH && fragment) {
            lines.push(fragment);
            fragment = character;
          } else fragment += character;
        }
        current = fragment;
      } else {
        let fragment = "";
        for (const character of word) {
          if (font.widthOfTextAtSize(fragment + character, size) > CONTENT_WIDTH && fragment) {
            lines.push(fragment);
            fragment = character;
          } else fragment += character;
        }
        current = fragment;
      }
    }
    if (current) lines.push(current);
    return lines.length ? lines : [""];
  }
  function line(value: string, options: { font?: PDFFont; size?: number; color?: ReturnType<typeof rgb>; gap?: number; align?: "left" | "center" } = {}) {
    const font = options.font ?? regular;
    const size = options.size ?? 10;
    for (const piece of splitLine(value, font, size)) {
      reserve(size + 6);
      const x = options.align === "center" ? (PAGE_WIDTH - font.widthOfTextAtSize(piece, size)) / 2 : MARGIN;
      page.drawText(piece, { x, y, size, font, color: options.color ?? rgb(0.13, 0.19, 0.28) });
      y -= size + 5;
    }
    y -= options.gap ?? 2;
  }
  function section(title: string) {
    reserve(35);
    y -= 10;
    page.drawLine({ start: { x: MARGIN, y: y + 11 }, end: { x: PAGE_WIDTH - MARGIN, y: y + 11 }, thickness: 0.7, color: rgb(0.73, 0.78, 0.83) });
    line(title, { font: bold, size: 11, color: rgb(0.04, 0.12, 0.23), gap: 5, align: "center" });
  }
  function field(label: string, value: string | null | undefined) {
    line(`${label}: ${value?.trim() || "Not provided"}`);
  }
  function checkedOptions(options: readonly string[], selected: string[]) {
    for (const option of options) line(`${selected.includes(option) ? "[X]" : "[ ]"} ${option}`, { gap: 0 });
  }
  function personRows(label: string, people: ReportPerson[]) {
    line(label, { font: bold, gap: 2 });
    people.forEach((person, index) => line(`${index + 1}. Name: ${person.name || "-"}  Contact: ${person.contact || "-"}  Address: ${person.address || "-"}`));
  }

  line("NORTHVIEW 2 HOMEOWNERS ASSOCIATION, INC.", { font: bold, size: 15, color: rgb(0.04, 0.12, 0.23), gap: 1, align: "center" });
  line("Batasan Hills, Quezon City, Metro Manila", { size: 9, gap: 1, align: "center" });
  line(reportControlNumber, { font: bold, size: 10, gap: 9, align: "center" });
  line("INCIDENT REPORT FORM", { font: bold, size: 14, gap: 5, align: "center" });
  line("Instructions: Complete this form within 24 hours of any accident, security breach, property damage, or rules violation within Northview 2 Subdivision. Submit it to the HOA Administration Office or Security Command Center.", { size: 9, gap: 6, align: "center" });

  section("1. GENERAL INFORMATION");
  field("Report Control Number", reportControlNumber);
  field("Date of Report", dateTime(preparedAt));
  field("Name of Reporter", incident.is_anonymous ? "Anonymous resident" : input.reporterName);
  field("Contact Number", incident.is_anonymous ? "Withheld for anonymous report" : form.reporterContact);
  field("Address (Block/Lot/Street)", incident.is_anonymous ? "Withheld for anonymous report" : form.reporterAddress);
  line("Relationship to HOA:");
  checkedOptions(RELATIONSHIP_OPTIONS, incident.is_anonymous ? [] : form.relationship ? [form.relationship] : []);

  section("2. INCIDENT DETAILS");
  field("Incident Reference", incident.incident_code);
  field("Date and Time of Incident", dateTime(incident.occurred_at));
  field("Exact Location / Street within Subdivision", incident.location);
  line("Type of Incident (check all that apply):", { font: bold });
  checkedOptions(INCIDENT_TYPE_OPTIONS, form.incidentTypes);
  if (form.incidentTypes.includes("Other HOA Rules & Regulations Violation")) field("Other type", form.otherIncidentType);

  section("3. DETAILED DESCRIPTION OF INCIDENT");
  for (const paragraph of form.detailedDescription.split(/\r?\n/)) line(paragraph || " ", { gap: 3 });

  section("4. PARTIES INVOLVED & WITNESSES");
  personRows("Person(s) Involved", form.peopleInvolved);
  personRows("Witness(es)", form.witnesses);

  section("5. EMERGENCY / LOCAL AUTHORITIES RESPONSE");
  line(`Were local authorities or emergency responders contacted? ${form.authoritiesContacted ? "[X] Yes  [ ] No" : "[ ] Yes  [X] No"}`);
  line("Agency Contacted:", { font: bold });
  checkedOptions(AGENCY_OPTIONS, form.agencies);
  field("Blotter/Case Reference Number", form.blotterReference);
  field("Responding Officer/Personnel Name", form.respondingOfficer);

  section("6. EVIDENCE ATTACHMENTS");
  checkedOptions(EVIDENCE_OPTIONS, form.evidence);

  section("7. FOR HOA BOARD & SECURITY USE ONLY");
  field("Received By", form.receivedBy);
  field("Date/Time Received", dateTime(incident.created_at));
  field("Position / Role", form.positionRole);
  field("Assigned Investigator", form.assignedInvestigator);
  line("Initial Actions Taken by Security / Admin:", { font: bold });
  for (const paragraph of form.initialActions.split(/\r?\n/)) line(paragraph || " ", { gap: 3 });
  line("Status / Recommendation:", { font: bold });
  checkedOptions(RECOMMENDATION_OPTIONS, form.recommendations);
  field("Reviewed By (HOA Board Officer)", form.reviewedBy);
  field("Review Date", form.reviewedAt);

  section("8. ACKNOWLEDGMENT & SIGNATURE");
  line("I certify that the information recorded in this report is true, accurate, and complete to the best of my knowledge.", { align: "center" });

  // Keep the handwritten signature and date at the bottom of the final page.
  if (y < MARGIN + 140) newPage();
  const signatureY = Math.min(y - 55, 140);
  const signatureStart = MARGIN + 12;
  const signatureEnd = MARGIN + 310;
  const dateStart = MARGIN + 355;
  const dateEnd = PAGE_WIDTH - MARGIN - 12;
  page.drawLine({ start: { x: signatureStart, y: signatureY }, end: { x: signatureEnd, y: signatureY }, thickness: 1, color: rgb(0, 0, 0) });
  page.drawLine({ start: { x: dateStart, y: signatureY }, end: { x: dateEnd, y: signatureY }, thickness: 1, color: rgb(0, 0, 0) });
  const signatureLabel = "Signature over Printed Name of Reporter";
  const dateLabel = "Date Signed";
  page.drawText(signatureLabel, { x: (signatureStart + signatureEnd - regular.widthOfTextAtSize(signatureLabel, 9)) / 2, y: signatureY - 17, size: 9, font: regular });
  page.drawText(dateLabel, { x: (dateStart + dateEnd - regular.widthOfTextAtSize(dateLabel, 9)) / 2, y: signatureY - 17, size: 9, font: regular });

  const pages = pdf.getPages();
  pages.forEach((current, index) => {
    current.drawLine({ start: { x: MARGIN, y: 35 }, end: { x: PAGE_WIDTH - MARGIN, y: 35 }, thickness: 0.6, color: rgb(0.75, 0.79, 0.84) });
    current.drawText(`${printable(reportControlNumber)}  |  Page ${index + 1} of ${pages.length}`, { x: MARGIN, y: 20, size: 8, font: regular, color: rgb(0.4, 0.45, 0.52) });
  });
  return Buffer.from(await pdf.save());
}
