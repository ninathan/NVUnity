"use client";

import React, { useEffect, useState } from "react";
import { Edit, Plus, Trash2, X } from "lucide-react";
import { Sidebar } from "@/components/sideBarAd";

type AnnouncementType = "important" | "maintenance" | "reminder" | "event";
type AnnouncementStatus = "draft" | "published";

interface Announcement {
    id: string;
    title: string;
    content: string;
    type: AnnouncementType;
    status: AnnouncementStatus;
    author_name: string;
    published_at: string | null;
    created_at: string;
}

interface AnnouncementForm {
    title: string;
    content: string;
    type: AnnouncementType;
    status: AnnouncementStatus;
}

const emptyForm: AnnouncementForm = {
    title: "",
    content: "",
    type: "important",
    status: "draft",
};

const typeStyles: Record<AnnouncementType, string> = {
    important: "bg-red-50 text-red-700",
    maintenance: "bg-amber-50 text-amber-700",
    reminder: "bg-slate-100 text-slate-600",
    event: "bg-indigo-50 text-indigo-700",
};

function formatDate(value: string) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Unknown date" : date.toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
    });
}

export default function AnnouncementsView() {
    const [announcements, setAnnouncements] = useState<Announcement[]>([]);
    const [form, setForm] = useState<AnnouncementForm>(emptyForm);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const loadAnnouncements = async () => {
        setLoading(true);
        setError("");

        try {
            const response = await fetch("/api/announcements", { cache: "no-store" });
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.error || "Unable to load announcements.");
            setAnnouncements(Array.isArray(payload.announcements) ? payload.announcements : []);
        } catch (loadError) {
            setError(loadError instanceof Error ? loadError.message : "Unable to load announcements.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        void loadAnnouncements();
    }, []);

    const openCreateForm = () => {
        setEditingId(null);
        setForm(emptyForm);
        setError("");
        setIsFormOpen(true);
    };

    const openEditForm = (announcement: Announcement) => {
        setEditingId(announcement.id);
        setForm({
            title: announcement.title,
            content: announcement.content,
            type: announcement.type,
            status: announcement.status,
        });
        setError("");
        setIsFormOpen(true);
    };

    const saveAnnouncement = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setSaving(true);
        setError("");

        try {
            const response = await fetch("/api/announcements", {
                method: editingId ? "PATCH" : "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(editingId ? { ...form, id: editingId } : form),
            });
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.error || "Unable to save announcement.");

            setIsFormOpen(false);
            await loadAnnouncements();
        } catch (saveError) {
            setError(saveError instanceof Error ? saveError.message : "Unable to save announcement.");
        } finally {
            setSaving(false);
        }
    };

    const deleteAnnouncement = async (id: string) => {
        if (!window.confirm("Delete this announcement?")) return;

        try {
            const response = await fetch(`/api/announcements?id=${encodeURIComponent(id)}`, { method: "DELETE" });
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.error || "Unable to delete announcement.");
            await loadAnnouncements();
        } catch (deleteError) {
            setError(deleteError instanceof Error ? deleteError.message : "Unable to delete announcement.");
        }
    };

    return (
        <div className="flex min-h-screen bg-white">
            {/* Sidebar locked on the left */}
            <Sidebar />

            {/* Main content area wrapped to stack elements vertically */}
            <div className="flex-1 p-8 space-y-6 overflow-y-auto">
                {/* Header */}
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-3xl font-bold font-display tracking-tight text-[#0B1F3A]">
                            Announcements Management
                        </h1>
                        <p className="text-[#64748B] text-xl mt-1">
                            Create, edit, and broadcast notices to residents.
                        </p>
                    </div>
                    <button onClick={openCreateForm} className="flex items-center gap-2 px-4 py-2 bg-[#0B1F3A] text-[#FFFF] hover:opacity-90 transition-opacity rounded-lg text-sm font-medium shadow-sm cursor-pointer">
                        <Plus className="w-4 h-4" />
                        New Announcement
                    </button>
                </div>

                {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

                {loading ? <div className="h-32 animate-pulse rounded-xl bg-slate-50" /> : null}

                {!loading && announcements.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#CBD5E1] p-10 text-center text-sm text-[#64748B]">
                        No announcements yet. Create one to notify residents.
                    </div>
                ) : null}

                <div className="space-y-4">
                    {!loading && announcements.map((announcement) => (
                        <div key={announcement.id} className="bg-card border border-border rounded-xl p-6 shadow-sm">
                            <div className="flex items-start justify-between gap-4">
                                <div className="flex-1">
                                    <div className="flex flex-wrap items-center gap-2 mb-2">
                                        <h3 className="text-xl font-bold font-display text-[#0B1F3A]">
                                            {announcement.title}
                                        </h3>
                                        <span
                                            className={`px-2 py-0.5 rounded text-xs font-semibold uppercase tracking-wider ${
                                                announcement.type === "important"
                                                    ? typeStyles[announcement.type]
                                                    : typeStyles[announcement.type]
                                            }`}
                                        >
                                            {announcement.type}
                                        </span>
                                        <span
                                            className={`px-2 py-0.5 rounded text-xs font-semibold uppercase tracking-wider ${
                                                announcement.status === "published"
                                                    ? "bg-emerald-500/10 text-emerald-600"
                                                    : "bg-[#E2E8F0] text-[#475569]"
                                            }`}
                                        >
                                            {announcement.status}
                                        </span>
                                    </div>
                                    <p className="text-[#64748B] mb-4 text-sm leading-relaxed">
                                        {announcement.content}
                                    </p>
                                    <div className="flex items-center gap-3 text-xs text-[#64748B]">
                                        <span className="font-mono bg-[#E2E8F0] text-[#475569] px-1.5 py-0.5 rounded">
                                            {announcement.id}
                                        </span>
                                        <span>•</span>
                                        <span>By {announcement.author_name}</span>
                                        <span>•</span>
                                        <span>{formatDate(announcement.created_at)}</span>
                                    </div>
                                </div>
                                
                                {/* Action Buttons */}
                                <div className="flex gap-1">
                                    <button onClick={() => openEditForm(announcement)} className="p-2 hover:bg-muted text-[#64748B] hover:text-foreground rounded-lg transition-colors" aria-label="Edit announcement">
                                        <Edit className="w-4 h-4" />
                                    </button>
                                    <button onClick={() => void deleteAnnouncement(announcement.id)} className="p-2 hover:bg-destructive/10 text-[#b71c1c] hover:text-destructive rounded-lg transition-colors" aria-label="Delete announcement">
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {isFormOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/40 p-4">
                    <form onSubmit={saveAnnouncement} className="w-full max-w-xl space-y-5 rounded-2xl bg-white p-6 shadow-xl">
                        <div className="flex items-center justify-between">
                            <h2 className="text-xl font-bold text-[#0B1F3A]">{editingId ? "Edit Announcement" : "New Announcement"}</h2>
                            <button type="button" onClick={() => setIsFormOpen(false)} className="rounded-lg p-2 text-[#64748B] hover:bg-slate-100" aria-label="Close form">
                                <X className="h-5 w-5" />
                            </button>
                        </div>
                        <input required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="Announcement title" className="w-full text-black rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm outline-none focus:border-[#00C4A7]" />
                        <textarea required value={form.content} onChange={(event) => setForm({ ...form, content: event.target.value })} placeholder="Write the announcement residents will see" rows={5} className="w-full text-black resize-none rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm outline-none focus:border-[#00C4A7]" />
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <label className="space-y-1 text-sm font-medium text-[#0B1F3A]">
                                Type
                                <select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value as AnnouncementType })} className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 font-normal outline-none focus:border-[#00C4A7]">
                                    <option value="important">Important</option>
                                    <option value="maintenance">Maintenance</option>
                                    <option value="reminder">Reminder</option>
                                    <option value="event">Event</option>
                                </select>
                            </label>
                            <label className="space-y-1 text-sm font-medium text-[#0B1F3A]">
                                Status
                                <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as AnnouncementStatus })} className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 font-normal outline-none focus:border-[#00C4A7]">
                                    <option value="draft">Save as draft</option>
                                    <option value="published">Publish and notify residents</option>
                                </select>
                            </label>
                        </div>
                        <button disabled={saving} type="submit" className="w-full rounded-lg bg-[#0B1F3A] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">
                            {saving ? "Saving..." : form.status === "published" ? "Publish Announcement" : "Save Draft"}
                        </button>
                    </form>
                </div>
            )}
        </div>
    );
}