export const VISITOR_ID_BUCKET = 'visitor-booking-ids';
export const MAX_VISITOR_ID_BYTES = 5 * 1024 * 1024;
export const visitorIdTypes = {
    'national-id': 'National ID',
    passport: 'Passport',
    'drivers-license': "Driver's license",
    umid: 'UMID',
    'postal-id': 'Postal ID',
    other: 'Other valid ID',
} as const;
export type VisitorIdType = keyof typeof visitorIdTypes;
export type VisitorIdDocument = { id: string; type: VisitorIdType; side: 'front' | 'back'; batch: string; uploaded_at: string | null; url: string | null };
export function visitorIdExtension(bytes: Uint8Array, mime: string): string {
    if (!bytes.length || bytes.length > MAX_VISITOR_ID_BYTES) throw new Error('Each ID photo must be between 1 byte and 5 MB.');
    if (mime === 'image/jpeg' && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'jpg';
    if (mime === 'image/png' && [137,80,78,71,13,10,26,10].every((value,index) => bytes[index] === value)) return 'png';
    throw new Error('Choose a valid JPG or PNG photo of the ID.');
}
