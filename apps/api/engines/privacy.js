/** Deterministic, zero-dependency FNV-1a 32-bit hex digest (safe in browser & Node) */
function fnv1aHex(str) {
    let hash = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
        hash ^= str.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(16).padStart(8, "0");
}
export function identifyCardNetwork(digits) {
    if (/^4\d{12}(\d{3})?(\d{3})?$/.test(digits))
        return "visa";
    if (/^(5[1-5]\d{14}|2(2[2-9][1-9]|2[3-9]\d|[3-6]\d{2}|7[01]\d|720)\d{12})$/.test(digits)) {
        return "mastercard";
    }
    if (/^3[47]\d{13}$/.test(digits))
        return "amex";
    if (/^6(?:011|5\d{2}|4[4-9]\d)\d{12,15}$/.test(digits))
        return "discover";
    if (/^3(?:0[0-5]|[68]\d)\d{11}$/.test(digits))
        return "diners";
    if (/^(?:2131|1800|35\d{3})\d{11}$/.test(digits))
        return "jcb";
    return "unknown";
}
export function validateLuhn(input) {
    const digits = (input || "").replace(/[\s\-]/g, "");
    if (!/^\d{12,19}$/.test(digits)) {
        return {
            isValid: false,
            network: "unknown",
            maskedNumber: "****",
            digitCount: digits.length,
        };
    }
    let sum = 0;
    let shouldDouble = false;
    for (let i = digits.length - 1; i >= 0; i--) {
        let digit = parseInt(digits.charAt(i), 10);
        if (shouldDouble) {
            digit *= 2;
            if (digit > 9)
                digit -= 9;
        }
        sum += digit;
        shouldDouble = !shouldDouble;
    }
    const isValid = sum % 10 === 0;
    const last4 = digits.slice(-4);
    const maskedNumber = `${"*".repeat(Math.max(0, digits.length - 4))}${last4}`;
    return {
        isValid,
        network: isValid ? identifyCardNetwork(digits) : "unknown",
        maskedNumber,
        digitCount: digits.length,
    };
}
function formatReplacement(raw, category, mode) {
    if (mode === "placeholder") {
        return `[REDACTED_${category.toUpperCase()}]`;
    }
    if (mode === "hash") {
        return `[${category.toUpperCase()}:${fnv1aHex(raw)}]`;
    }
    // Mask mode: preserve minimal safe context
    switch (category) {
        case "email": {
            const [local, domain] = raw.split("@");
            if (!domain)
                return "***@***";
            const visibleLocal = local.length > 1 ? local[0] : "*";
            return `${visibleLocal}***@${domain}`;
        }
        case "credit_card": {
            const digits = raw.replace(/\D/g, "");
            return `****-****-****-${digits.slice(-4)}`;
        }
        case "ssn":
            return `***-**-${raw.replace(/\D/g, "").slice(-4)}`;
        case "phone": {
            const digits = raw.replace(/\D/g, "");
            return `(***) ***-${digits.slice(-4)}`;
        }
        case "ipv4": {
            const octets = raw.split(".");
            return `${octets[0]}.***.***.***`;
        }
        case "api_key":
            return `${raw.slice(0, 6)}...${raw.slice(-4)}`;
    }
}
export function redactText(params) {
    const mode = params.mode || "placeholder";
    const enabledCategories = new Set(params.categories || ["email", "phone", "ssn", "credit_card", "ipv4", "api_key"]);
    let sanitizedText = params.text ?? "";
    const countsByCategory = {
        email: 0,
        phone: 0,
        ssn: 0,
        credit_card: 0,
        ipv4: 0,
        api_key: 0,
    };
    const matches = [];
    const applyRule = (category, regex, validator) => {
        if (!enabledCategories.has(category))
            return;
        sanitizedText = sanitizedText.replace(regex, (fullMatch) => {
            if (validator && !validator(fullMatch)) {
                return fullMatch;
            }
            const replacement = formatReplacement(fullMatch, category, mode);
            countsByCategory[category]++;
            matches.push({ category, replacement });
            return replacement;
        });
    };
    // 1. API Keys / Bearer Tokens (sk_live_..., ap_live_..., ghp_..., etc.)
    applyRule("api_key", /\b(?:sk_live|sk_test|pk_live|pk_test|ap_live|ap_test|ghp|xoxb|xoxp|AIza)[_\-a-zA-Z0-9]{12,64}\b/g);
    // 2. Credit cards (13-19 digits with optional spaces or dashes, Luhn validated)
    applyRule("credit_card", /\b(?:\d[ -]*?){13,19}\b/g, (candidate) => validateLuhn(candidate).isValid);
    // 3. US SSN (XXX-XX-XXXX)
    applyRule("ssn", /\b(?!000|666|9\d{2})\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g);
    // 4. Email addresses
    applyRule("email", /\b[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}\b/g);
    // 5. Phone numbers (US & international formats)
    applyRule("phone", /(?:\+\d{1,2}\s?)?\(?\d{3}\)?[\s.\-]\d{3}[\s.\-]\d{4}\b/g);
    // 6. IPv4 addresses
    applyRule("ipv4", /\b(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\b/g);
    const redactionCount = matches.length;
    return {
        sanitizedText,
        redactionCount,
        countsByCategory,
        matches,
    };
}
const DEFAULT_SENSITIVE_KEYS = [
    "password",
    "passcode",
    "secret",
    "client_secret",
    "token",
    "access_token",
    "refresh_token",
    "api_key",
    "apikey",
    "authorization",
    "ssn",
    "cvv",
    "cvc",
    "pin",
    "private_key",
];
export function maskJsonPayload(params) {
    const customKeys = (params.sensitiveKeys || DEFAULT_SENSITIVE_KEYS).map((k) => k.toLowerCase());
    const maskedPaths = [];
    function maskPrimitiveValue(val) {
        if (val === null || val === undefined)
            return "***";
        const str = String(val);
        if (str.length <= 4)
            return "****";
        return `${str.slice(0, 2)}${"*".repeat(Math.min(8, str.length - 4))}${str.slice(-2)}`;
    }
    function traverse(node, currentPath) {
        if (node === null || node === undefined)
            return node;
        if (Array.isArray(node)) {
            return node.map((item, idx) => traverse(item, `${currentPath}[${idx}]`));
        }
        if (typeof node === "object") {
            const obj = node;
            const out = {};
            for (const [key, val] of Object.entries(obj)) {
                const nextPath = currentPath ? `${currentPath}.${key}` : key;
                const normalizedKey = key.toLowerCase();
                const isSensitive = customKeys.some((sensitive) => normalizedKey === sensitive || normalizedKey.includes(sensitive));
                if (isSensitive && (typeof val !== "object" || val === null)) {
                    maskedPaths.push(nextPath);
                    out[key] = maskPrimitiveValue(val);
                }
                else {
                    out[key] = traverse(val, nextPath);
                }
            }
            return out;
        }
        return node;
    }
    const maskedPayload = traverse(params.payload, "");
    return {
        maskedPayload,
        maskedFieldCount: maskedPaths.length,
        maskedPaths,
    };
}
// Field names that identify a person or carry health details, based on HIPAA's Safe Harbor list of
// identifiers. Names are split into lowercase words (camelCase, snake_case, kebab-case, spaces).
// A field is PHI if one of its words is in PHI_WORDS, if its joined name contains one of
// PHI_COMPOUNDS, or if its whole name is in PHI_EXACT. Short tokens like "ssn" must be whole words
// so that names such as "className" don't match.
const PHI_WORDS = new Set([
    "ssn", "dob", "mrn", "npi", "zip", "zipcode", "postcode", "postal", "ip", "fax", "email", "phone", "mobile",
    "telephone", "address", "street", "city", "county", "surname", "birthday", "birthdate", "diagnosis",
    "diagnoses", "medication", "medications", "prescription", "prescriptions", "icd10", "allergies", "bmi",
    "latitude", "longitude", "lat", "lng", "lon", "vin", "passport",
]);
const PHI_COMPOUNDS = [
    "firstname", "lastname", "fullname", "middlename", "givenname", "familyname", "patientname", "username",
    "dateofbirth", "socialsecurity", "medicalrecord", "healthplan", "beneficiary", "insuranceid", "memberid",
    "policynumber", "accountnumber", "licensenumber", "licenseplate", "vehicleid", "deviceid", "serialnumber",
    "ipaddress", "macaddress", "emailaddress", "phonenumber", "biometric", "fingerprint", "faceimage", "photo",
    "geolocation", "contraindication", "comorbidit", "weightlb", "heightinch", "patientid",
];
const PHI_EXACT = new Set(["name", "age"]);
function keyWords(key) {
    return String(key)
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter(Boolean);
}
export function isPhiKey(key) {
    const words = keyWords(key);
    const joined = words.join("");
    return PHI_EXACT.has(joined) || words.some((w) => PHI_WORDS.has(w)) || PHI_COMPOUNDS.some((c) => joined.includes(c));
}
const AD_TRACKER_PARAMS = [
    "fbclid",
    "_fbp",
    "_fbc",
    "gclid",
    "gbraid",
    "wbraid",
    "ttclid",
    "ttcsid",
    "rdt_cid",
    "_rdt_uuid",
    "msclkid",
    "sc_at",
    "t_gid",
    "rbuid",
];
/**
 * Removes identifiers and health details from an analytics or telemetry payload before it's sent on:
 * - drops every field whose name is PHI (isPhiKey), at any depth, including inside arrays
 * - redacts emails, phone numbers, SSNs, card numbers, IP addresses and API keys inside the string
 *   values that are kept (redactText)
 * - drops ad-tracking click IDs from the payload and from queryUrl
 * This removes common identifiers. On its own it doesn't make data de-identified or HIPAA-compliant.
 */
export function scrubHipaaTelemetry(params) {
    const strippedPhiFields = [];
    const redactedValueFields = [];
    const strippedAdTrackerParams = [];
    function clean(value, pathKey) {
        if (Array.isArray(value)) {
            return value.map((item, i) => clean(item, `${pathKey}[${i}]`));
        }
        if (value && typeof value === "object") {
            const result = {};
            for (const [key, val] of Object.entries(value)) {
                const childPath = pathKey ? `${pathKey}.${key}` : key;
                if (AD_TRACKER_PARAMS.includes(key.toLowerCase())) {
                    strippedAdTrackerParams.push(childPath);
                    continue;
                }
                if (isPhiKey(key)) {
                    strippedPhiFields.push(childPath);
                    continue;
                }
                result[key] = clean(val, childPath);
            }
            return result;
        }
        if (typeof value === "string") {
            const { sanitizedText, redactionCount } = redactText({ text: value, mode: "placeholder" });
            if (redactionCount > 0) {
                redactedValueFields.push(pathKey);
                return sanitizedText;
            }
        }
        return value;
    }
    const sanitizedPayload = clean(params.payload || {}, "");
    let sanitizedUrl = null;
    if (params.queryUrl) {
        try {
            const urlObj = new URL(params.queryUrl, "https://dangling-dice-studios.com");
            for (const key of [...urlObj.searchParams.keys()]) {
                if (AD_TRACKER_PARAMS.includes(key.toLowerCase())) {
                    urlObj.searchParams.delete(key);
                    strippedAdTrackerParams.push(`url:${key}`);
                }
                else if (isPhiKey(key)) {
                    urlObj.searchParams.delete(key);
                    strippedPhiFields.push(`url:${key}`);
                }
            }
            sanitizedUrl = urlObj.toString();
        }
        catch {
            sanitizedUrl = null;
        }
    }
    return {
        sanitizedPayload,
        sanitizedUrl,
        strippedPhiFields,
        redactedValueFields,
        strippedAdTrackerParams,
    };
}
//# sourceMappingURL=index.js.map