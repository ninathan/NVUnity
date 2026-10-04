"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FileText } from "lucide-react";

export default function IncidentReportPdfActions({ incidentId }: { incidentId: string }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [preview, setPreview] = useState<string | null>(null);
    const objectUrl = useRef<string | null>(null);
    const request = useRef<AbortController | null>(null);

    useEffect(() => () => {
        request.current?.abort();
        if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    }, []);

    async function openPdf(download: boolean) {
        if (request.current) return;
        const controller = new AbortController();
        request.current = controller;
        setBusy(true);
        setError("");
        try {
            const response = await fetch(`/api/incident-reports/${incidentId}/resolution/pdf${download ? "?download=1" : ""}`, { cache: "no-store", signal: controller.signal });
            if (!response.ok) {
                const payload = await response.json();
                throw new Error(payload.error || "Unable to load report PDF.");
            }
            const blob = await response.blob();
            if (controller.signal.aborted) return;
            const url = URL.createObjectURL(blob);
            if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
            objectUrl.current = url;
            setPreview(download ? null : url);
            if (download) {
                const link = document.createElement("a");
                link.href = url;
                link.download = response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] || `incident-${incidentId}.pdf`;
                document.body.appendChild(link);
                link.click();
                link.remove();
            }
        } catch (reason) {
            if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Unable to load report PDF.");
        } finally {
            request.current = null;
            if (!controller.signal.aborted) setBusy(false);
        }
    }

    return <div className="mt-4 space-y-3">
        <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void openPdf(false)} disabled={busy} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-[#0B1F3A] disabled:opacity-50"><FileText aria-hidden="true" className="h-4 w-4" />View report PDF</button>
            <button type="button" onClick={() => void openPdf(true)} disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-[#0B1F3A] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"><Download aria-hidden="true" className="h-4 w-4" />Download PDF</button>
        </div>
        {busy && <p role="status" className="text-sm text-slate-500">Loading report…</p>}
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {preview && <div className="space-y-2"><button type="button" onClick={() => setPreview(null)} className="text-sm font-semibold text-slate-600 underline">Hide preview</button><iframe src={preview} title="Saved incident report PDF" className="h-[65vh] w-full rounded-lg border border-slate-200" /><p className="text-xs text-slate-500">If your browser cannot display the PDF, use Download PDF.</p></div>}
    </div>;
}
