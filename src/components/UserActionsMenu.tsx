'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Car, ChevronDown, CreditCard, MoreHorizontal, PencilLine, Trash2 } from 'lucide-react';

export default function UserActionsMenu({ name, resident, onViewIds, onVehicles, onEdit, onDelete }: {
    name: string;
    resident: boolean;
    onViewIds: () => void;
    onVehicles: () => void;
    onEdit: () => void;
    onDelete: () => void;
}) {
    const id = useId();
    const button = useRef<HTMLButtonElement>(null);
    const panel = useRef<HTMLDivElement>(null);
    const [open, setOpen] = useState(false);

    function position() {
        const trigger = button.current;
        const menu = panel.current;
        if (!trigger || !menu) return;
        const rect = trigger.getBoundingClientRect();
        const width = Math.min(240, window.innerWidth - 24);
        const height = resident ? 270 : 170;
        const below = window.innerHeight - rect.bottom - 12;
        const above = rect.top - 12;
        const useAbove = below < height && above > below;
        menu.style.width = `${width}px`;
        menu.style.left = `${Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12))}px`;
        menu.style.maxHeight = `${Math.max(80, useAbove ? above - 8 : below - 8)}px`;
        menu.style.top = useAbove ? 'auto' : `${rect.bottom + 8}px`;
        menu.style.bottom = useAbove ? `${window.innerHeight - rect.top + 8}px` : 'auto';
    }

    useEffect(() => {
        if (!open) return;
        const close = (event: Event) => {
            if (event.target instanceof Node && panel.current?.contains(event.target)) return;
            panel.current?.hidePopover();
        };
        window.addEventListener('resize', close);
        window.addEventListener('scroll', close, true);
        return () => { window.removeEventListener('resize', close); window.removeEventListener('scroll', close, true); };
    }, [open]);

    function run(action: () => void) { panel.current?.hidePopover(); action(); }
    const itemClass = 'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:bg-teal-50 focus-visible:outline-2 focus-visible:outline-teal-600';
    return <>
        <button ref={button} type="button" popoverTarget={id} onClick={position}
            aria-label={`Actions for ${name}`} aria-expanded={open} aria-controls={id}
            className={`inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-xl border px-3 py-2 text-sm font-semibold shadow-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 ${open ? 'border-teal-300 bg-teal-50 text-teal-800' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'}`}>
            <MoreHorizontal size={17} aria-hidden="true" />Actions<ChevronDown size={14} aria-hidden="true" className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        <div id={id} ref={panel} popover="auto" aria-label={`Account actions for ${name}`}
            onToggle={event => setOpen(event.newState === 'open')}
            className="fixed m-0 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-slate-900/10">
            <div className="border-b border-slate-100 px-3 py-2.5"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Account actions</p><p className="mt-1 truncate text-sm font-semibold text-slate-900" title={name}>{name}</p></div>
            <div className="py-1">
                {resident && <>
                    <button type="button" onClick={() => run(onViewIds)} className={itemClass}><CreditCard size={17} className="text-teal-600" />View valid IDs</button>
                    <button type="button" onClick={() => run(onVehicles)} className={itemClass}><Car size={17} className="text-teal-600" />Verify vehicles</button>
                </>}
                <button type="button" onClick={() => run(onEdit)} className={itemClass}><PencilLine size={17} className="text-slate-400" />Edit account</button>
            </div>
            <div className="border-t border-slate-100 pt-1"><button type="button" onClick={() => run(onDelete)} className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-red-600 hover:bg-red-50 focus-visible:bg-red-50 focus-visible:outline-2 focus-visible:outline-red-400"><Trash2 size={17} />Delete account</button></div>
        </div>
    </>;
}
