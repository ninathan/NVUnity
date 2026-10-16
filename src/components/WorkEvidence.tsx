import type { StatusUpdate } from '@/lib/employeeStatusUpdates';
export default function WorkEvidence({ update }: { update: StatusUpdate }) {
    return <div className="mt-3 flex flex-wrap gap-2">{update.evidence_urls?.map((url, i) => <a key={i} href={url} target="_blank" rel="noreferrer" className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-teal-700">View photo {i + 1}</a>)}{!!update.evidence_paths?.length && !update.evidence_urls?.length && <span className="text-xs text-slate-500">Photos unavailable. Refresh to retry.</span>}</div>;
}
