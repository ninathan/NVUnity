export function validateReservationName(value: unknown): string {
    if (typeof value !== "string" || !value.trim()) return "Please enter your full name.";
    const name = value.trim();
    if (!/\p{L}/u.test(name) || !/^[\p{L}\p{M} .’'\-]+$/u.test(name)) {
        return "Use letters, spaces, apostrophes, hyphens, or periods for your name. Numbers and symbols such as @ are not allowed.";
    }
    return "";
}

export function validateReservationPhone(value: unknown): string {
    if (value == null || value === "") return "";
    if (typeof value !== "string") return "Please enter a valid phone number.";
    const phone = value.trim();
    if (!phone) return "";
    if (!/^\+?[0-9 ()-]+$/.test(phone)) {
        return "Use digits for your phone number, with an optional leading +, spaces, hyphens, or parentheses. Letters and @ are not allowed.";
    }
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 11 || digits.length > 11) return "Phone number must contain 11 digits.";
    return "";
}
