'use client';

import { Car, CreditCard, PencilLine, Trash2 } from 'lucide-react';
import AccountActionsMenu from './AccountActionsMenu';

export default function UserActionsMenu({ name, resident, onViewIds, onVehicles, onEdit, onDelete }: {
    name: string;
    resident: boolean;
    onViewIds: () => void;
    onVehicles: () => void;
    onEdit: () => void;
    onDelete: () => void;
}) {
    return <AccountActionsMenu name={name} actions={[
        ...(resident ? [
            { label: 'View valid IDs', icon: CreditCard, onClick: onViewIds },
            { label: 'Verify vehicles', icon: Car, onClick: onVehicles },
        ] : []),
        { label: 'Edit account', icon: PencilLine, onClick: onEdit },
        { label: 'Delete account', icon: Trash2, onClick: onDelete, separate: true, destructive: true },
    ]} />;
}
