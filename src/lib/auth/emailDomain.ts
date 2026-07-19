const NVUNITY_EMAIL_PATTERN = /^[^@\s]+@nvunity\.[^@\s]+$/i;

export function isNvunityEmail(email: string) {
    return NVUNITY_EMAIL_PATTERN.test(email.trim());
}
