function toPascalCase(input) {
    const cleaned = String(input || "")
        .replace(/[^a-zA-Z0-9_]+/g, " ")
        .trim()
        .split(/[\s_]+/)
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join("");
    if (!cleaned)
        return "RootRecord";
    return /^[0-9]/.test(cleaned) ? `N${cleaned}` : cleaned;
}
function toSnakeCase(input) {
    return String(input || "")
        .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
        .replace(/[^a-zA-Z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .toLowerCase();
}
function isValidCalendarDate(y, m, d) {
    if (m < 1 || m > 12 || d < 1 || d > 31)
        return false;
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
function isIsoDateOnlyString(val) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(val);
    if (!m)
        return false;
    return isValidCalendarDate(Number(m[1]), Number(m[2]), Number(m[3]));
}
function isIsoDateTimeString(val) {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|[+-]\d{2}:\d{2})$/.exec(val);
    if (!m)
        return false;
    if (!isValidCalendarDate(Number(m[1]), Number(m[2]), Number(m[3])))
        return false;
    const hh = Number(m[4]), mm = Number(m[5]), ss = Number(m[6]);
    if (hh > 23 || mm > 59 || ss > 59)
        return false;
    if (m[8] !== "Z") {
        const oh = Number(m[8].slice(1, 3)), om = Number(m[8].slice(4, 6));
        if (oh > 23 || om > 59)
            return false;
    }
    return true;
}
function isIsoDateString(val) {
    return isIsoDateTimeString(val) || isIsoDateOnlyString(val);
}
function isEmailString(val) {
    return /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/.test(val);
}
function isUuidString(val) {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(val);
}
function isUrlString(val) {
    if (!/^https?:\/\/[^\s"'<>\\^`{}|]+$/i.test(val))
        return false;
    try {
        const u = new URL(val);
        return (u.protocol === "http:" || u.protocol === "https:") && u.hostname.includes(".");
    }
    catch {
        return false;
    }
}
function formatPropertyKey(key) {
    return /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(key) ? key : JSON.stringify(key);
}
function quoteSqlIdent(raw) {
    const clean = String(raw || "col").replace(/\0/g, "").slice(0, 60) || "col";
    return `"${clean.replace(/"/g, '""')}"`;
}
const DICT_COLLAPSE_THRESHOLD = 100;

function detectStringFormat(val) {
    if (isUuidString(val))
        return "uuid";
    if (isEmailString(val))
        return "email";
    if (isUrlString(val))
        return "url";
    if (isIsoDateTimeString(val))
        return "datetime";
    if (isIsoDateOnlyString(val))
        return "date";
    return null;
}

function inferIR(value) {
    if (value === null)
        return { kind: "null" };
    if (typeof value === "boolean")
        return { kind: "boolean" };
    if (typeof value === "number")
        return { kind: Number.isSafeInteger(value) ? "integer" : "number" };
    if (typeof value === "string")
        return { kind: "string", format: detectStringFormat(value) };
    if (Array.isArray(value)) {
        if (value.length === 0)
            return { kind: "array", item: null };
        let acc = inferIR(value[0]);
        for (let i = 1; i < value.length; i++) {
            acc = mergeIR(acc, inferIR(value[i]));
        }
        return { kind: "array", item: acc };
    }
    if (typeof value === "object") {
        const entries = Object.entries(value);
        if (entries.length > DICT_COLLAPSE_THRESHOLD) {
            let valAcc = inferIR(entries[0][1]);
            for (let i = 1; i < entries.length; i++) {
                valAcc = mergeIR(valAcc, inferIR(entries[i][1]));
            }
            return { kind: "record", value: valAcc };
        }
        const props = new Map();
        for (const [k, v] of entries) {
            props.set(k, { type: inferIR(v), optional: false });
        }
        return { kind: "object", props };
    }
    return { kind: "unknown" };
}

function flattenUnion(node) {
    return node.kind === "union" ? node.members : [node];
}

function mergeTwoObjects(a, b) {
    const props = new Map();
    const allKeys = new Set([...a.props.keys(), ...b.props.keys()]);
    if (allKeys.size > DICT_COLLAPSE_THRESHOLD) {
        let valAcc = null;
        for (const k of allKeys) {
            const pa = a.props.get(k);
            const pb = b.props.get(k);
            const t = pa && pb ? mergeIR(pa.type, pb.type) : (pa ? pa.type : pb.type);
            valAcc = valAcc ? mergeIR(valAcc, t) : t;
        }
        return { kind: "record", value: valAcc || { kind: "unknown" } };
    }
    for (const k of allKeys) {
        const pa = a.props.get(k);
        const pb = b.props.get(k);
        if (pa && pb) {
            props.set(k, { type: mergeIR(pa.type, pb.type), optional: pa.optional || pb.optional });
        }
        else if (pa) {
            props.set(k, { type: pa.type, optional: true });
        }
        else {
            props.set(k, { type: pb.type, optional: true });
        }
    }
    return { kind: "object", props };
}

function objectToRecordValue(obj) {
    let valAcc = null;
    for (const { type } of obj.props.values()) {
        valAcc = valAcc ? mergeIR(valAcc, type) : type;
    }
    return valAcc || { kind: "unknown" };
}

function mergeIR(a, b) {
    if (!a)
        return b;
    if (!b)
        return a;
    if (a.kind === "unknown" || b.kind === "unknown")
        return { kind: "unknown" };
    if (a.kind === "object" && b.kind === "object")
        return mergeTwoObjects(a, b);
    if (a.kind === "record" && b.kind === "record")
        return { kind: "record", value: mergeIR(a.value, b.value) };
    if (a.kind === "record" && b.kind === "object")
        return { kind: "record", value: mergeIR(a.value, objectToRecordValue(b)) };
    if (a.kind === "object" && b.kind === "record")
        return { kind: "record", value: mergeIR(objectToRecordValue(a), b.value) };
    if (a.kind === "array" && b.kind === "array") {
        if (!a.item)
            return b;
        if (!b.item)
            return a;
        return { kind: "array", item: mergeIR(a.item, b.item) };
    }
    if (a.kind === "string" && b.kind === "string") {
        return { kind: "string", format: a.format === b.format ? a.format : null };
    }
    if ((a.kind === "integer" || a.kind === "number") && (b.kind === "integer" || b.kind === "number")) {
        return { kind: a.kind === "integer" && b.kind === "integer" ? "integer" : "number" };
    }
    if (a.kind === b.kind && (a.kind === "null" || a.kind === "boolean")) {
        return a;
    }

    // Union normalization: at most one member per structural category
    const raw = [...flattenUnion(a), ...flattenUnion(b)];
    const byCategory = new Map();
    for (const m of raw) {
        if (m.kind === "unknown")
            return { kind: "unknown" };
        const cat =
            m.kind === "integer" || m.kind === "number"
                ? "num"
                : m.kind === "object" || m.kind === "record"
                    ? "obj"
                    : m.kind;
        const prev = byCategory.get(cat);
        byCategory.set(cat, prev ? mergeIR(prev, m) : m);
    }
    const members = [...byCategory.values()];
    return members.length === 1 ? members[0] : { kind: "union", members };
}

export function inferFromJson(params) {
    const rootName = toPascalCase(params.rootName || "RootRecord");
    let parsed;
    if (typeof params.jsonInput === "string") {
        const trimmed = params.jsonInput.trim();
        if (!trimmed) {
            throw new Error("JSON input cannot be empty.");
        }
        try {
            parsed = JSON.parse(trimmed);
        }
        catch (err) {
            throw new Error(`Invalid JSON input: ${err instanceof Error ? err.message : String(err)}`);
        }
    }
    else {
        parsed = params.jsonInput;
    }
    if (parsed === undefined) {
        throw new Error("JSON input is required.");
    }

    const rootIR = inferIR(parsed);

    // 1. TypeScript Emitter (deduplicated interface names, optional `?` properties, clean unions)
    const interfaces = [];
    const usedNames = new Set();
    function allocTypeName(preferred) {
        const base = toPascalCase(preferred);
        if (!usedNames.has(base)) {
            usedNames.add(base);
            return base;
        }
        let n = 2;
        while (usedNames.has(`${base}${n}`))
            n++;
        const unique = `${base}${n}`;
        usedNames.add(unique);
        return unique;
    }

    function emitTsType(node, hintName, isRoot = false) {
        switch (node.kind) {
            case "null":
                return "null";
            case "boolean":
                return "boolean";
            case "integer":
            case "number":
                return "number";
            case "string":
                return "string";
            case "unknown":
                return "unknown";
            case "record":
                return `Record<string, ${emitTsType(node.value, `${hintName}Value`)}>`;
            case "array": {
                if (!node.item)
                    return "unknown[]";
                const itemTs = emitTsType(node.item, `${hintName}Item`);
                return node.item.kind === "union" ? `(${itemTs})[]` : `${itemTs}[]`;
            }
            case "union":
                return node.members.map((m) => emitTsType(m, hintName)).join(" | ");
            case "object": {
                if (node.props.size === 0)
                    return "Record<string, unknown>";
                const name = isRoot ? allocTypeName(rootName) : allocTypeName(hintName);
                const lines = [];
                for (const [key, { type, optional }] of node.props.entries()) {
                    const childTs = emitTsType(type, `${name}${toPascalCase(key)}`);
                    lines.push(`  ${formatPropertyKey(key)}${optional ? "?" : ""}: ${childTs};`);
                }
                interfaces.push(`export interface ${name} {\n${lines.join("\n")}\n}`);
                return name;
            }
        }
    }

    if (rootIR.kind === "object" && rootIR.props.size > 0) {
        emitTsType(rootIR, rootName, true);
    }
    else {
        usedNames.add(rootName);
        const rootTsRef = emitTsType(rootIR, rootName, false);
        interfaces.push(`export type ${rootName} = ${rootTsRef};`);
    }
    const typescript = interfaces.join("\n\n");

    // 2. Zod Emitter
    function emitZod(node, indent = 0) {
        const pad = "  ".repeat(indent);
        const innerPad = "  ".repeat(indent + 1);
        switch (node.kind) {
            case "null":
                return "z.null()";
            case "boolean":
                return "z.boolean()";
            case "integer":
                return "z.number().int()";
            case "number":
                return "z.number()";
            case "string":
                if (node.format === "uuid")
                    return "z.string().uuid()";
                if (node.format === "email")
                    return "z.string().email()";
                if (node.format === "url")
                    return "z.string().url()";
                if (node.format === "datetime")
                    return "z.string().datetime({ offset: true })";
                if (node.format === "date")
                    return "z.string().date()";
                return "z.string()";
            case "unknown":
                return "z.unknown()";
            case "record":
                return `z.record(z.string(), ${emitZod(node.value, indent)})`;
            case "array":
                return `z.array(${node.item ? emitZod(node.item, indent) : "z.unknown()"})`;
            case "union": {
                const nonNull = node.members.filter((m) => m.kind !== "null");
                const hasNull = nonNull.length < node.members.length;
                if (hasNull && nonNull.length === 1) {
                    return `${emitZod(nonNull[0], indent)}.nullable()`;
                }
                const parts = node.members.map((m) => emitZod(m, indent));
                return `z.union([${parts.join(", ")}])`;
            }
            case "object": {
                if (node.props.size === 0)
                    return "z.record(z.string(), z.unknown())";
                const props = [];
                for (const [key, { type, optional }] of node.props.entries()) {
                    const expr = emitZod(type, indent + 1);
                    props.push(`${innerPad}${formatPropertyKey(key)}: ${optional ? `${expr}.optional()` : expr},`);
                }
                return `z.object({\n${props.join("\n")}\n${pad}})`;
            }
        }
    }

    const zodExpr = emitZod(rootIR);
    const zod = `import { z } from "zod";\n\nexport const ${rootName}Schema = ${zodExpr};\n\nexport type ${rootName} = z.infer<typeof ${rootName}Schema>;`;

    // 3. JSON Schema (Draft 2020-12) Emitter
    function emitJsonSchema(node) {
        switch (node.kind) {
            case "null":
                return { type: "null" };
            case "boolean":
                return { type: "boolean" };
            case "integer":
                return { type: "integer" };
            case "number":
                return { type: "number" };
            case "string":
                if (node.format === "uuid")
                    return { type: "string", format: "uuid" };
                if (node.format === "email")
                    return { type: "string", format: "email" };
                if (node.format === "url")
                    return { type: "string", format: "uri" };
                if (node.format === "datetime")
                    return { type: "string", format: "date-time" };
                if (node.format === "date")
                    return { type: "string", format: "date" };
                return { type: "string" };
            case "unknown":
                return {};
            case "record":
                return { type: "object", additionalProperties: emitJsonSchema(node.value) };
            case "array":
                return { type: "array", items: node.item ? emitJsonSchema(node.item) : {} };
            case "union":
                return { anyOf: node.members.map((m) => emitJsonSchema(m)) };
            case "object": {
                const properties = {};
                const required = [];
                for (const [key, { type, optional }] of node.props.entries()) {
                    properties[key] = emitJsonSchema(type);
                    if (!optional) {
                        required.push(key);
                    }
                }
                return {
                    type: "object",
                    properties,
                    required,
                    additionalProperties: false,
                };
            }
        }
    }

    const jsonSchema = {
        $schema: "https://json-schema.org/draft/2020-12/schema",
        title: rootName,
        ...emitJsonSchema(rootIR),
    };

    // 4. PostgreSQL DDL Emitter (quoted identifiers, deduplicated columns, merged array-of-objects)
    function inferSqlDdl(ir, tableName) {
        const tbl = quoteSqlIdent(toSnakeCase(tableName) || "root_record");
        let targetObj = null;
        if (ir.kind === "object" && ir.props.size > 0) {
            targetObj = ir;
        }
        else if (ir.kind === "array" && ir.item) {
            if (ir.item.kind === "object" && ir.item.props.size > 0) {
                targetObj = ir.item;
            }
            else if (ir.item.kind === "union") {
                const objMember = ir.item.members.find((m) => m.kind === "object" && m.props.size > 0);
                if (objMember)
                    targetObj = objMember;
            }
        }
        if (!targetObj || targetObj.props.size > DICT_COLLAPSE_THRESHOLD) {
            return `-- Primitive, map, or non-tabular JSON input; wrapped in single-column table\nCREATE TABLE ${tbl} (\n  "id" SERIAL PRIMARY KEY,\n  "payload" JSONB NOT NULL\n);`;
        }
        const columns = [];
        const usedCols = new Set();
        const allocCol = (rawKey) => {
            const base = (toSnakeCase(rawKey) || "column_value").slice(0, 56);
            if (!usedCols.has(base)) {
                usedCols.add(base);
                return base;
            }
            let n = 2;
            while (usedCols.has(`${base}_${n}`))
                n++;
            const unique = `${base}_${n}`;
            usedCols.add(unique);
            return unique;
        };

        const hasId = [...targetObj.props.keys()].some((k) => k.toLowerCase() === "id");
        if (!hasId) {
            usedCols.add("id");
            columns.push('  "id" SERIAL PRIMARY KEY');
        }
        let pkAssigned = !hasId;
        for (const [key, { type, optional }] of targetObj.props.entries()) {
            const colName = allocCol(key);
            const nullable = optional || type.kind === "null" || (type.kind === "union" && type.members.some((m) => m.kind === "null"));
            const nonNullType = type.kind === "union"
                ? (() => {
                    const rest = type.members.filter((m) => m.kind !== "null");
                    return rest.length === 1 ? rest[0] : type;
                })()
                : type;

            let sqlBase = "TEXT";
            if (nonNullType.kind === "boolean")
                sqlBase = "BOOLEAN";
            else if (nonNullType.kind === "integer")
                sqlBase = "BIGINT";
            else if (nonNullType.kind === "number")
                sqlBase = "NUMERIC(18, 6)";
            else if (nonNullType.kind === "string") {
                if (nonNullType.format === "uuid")
                    sqlBase = "UUID";
                else if (nonNullType.format === "datetime")
                    sqlBase = "TIMESTAMPTZ";
                else if (nonNullType.format === "date")
                    sqlBase = "DATE";
                else
                    sqlBase = "TEXT";
            }
            else if (nonNullType.kind === "array" || nonNullType.kind === "object" || nonNullType.kind === "record") {
                sqlBase = "JSONB";
            }
            else if (nonNullType.kind === "union") {
                sqlBase = "JSONB";
            }

            const isPrimaryKey = !pkAssigned && key.toLowerCase() === "id" && !nullable && sqlBase !== "JSONB";
            if (isPrimaryKey) {
                pkAssigned = true;
                columns.push(`  ${quoteSqlIdent(colName)} ${sqlBase} PRIMARY KEY`);
            }
            else {
                columns.push(`  ${quoteSqlIdent(colName)} ${sqlBase}${nullable ? "" : " NOT NULL"}`);
            }
        }
        return `CREATE TABLE ${tbl} (\n${columns.join(",\n")}\n);`;
    }

    const sqlDdl = inferSqlDdl(rootIR, rootName);
    return {
        rootName,
        typescript,
        zod,
        jsonSchema,
        sqlDdl,
    };
}
export function sqlToTypeScript(params) {
    const rawSql = params.sqlDdl?.trim();
    if (!rawSql) {
        throw new Error("SQL DDL input cannot be empty.");
    }
    const tableMatch = rawSql.match(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?["`]?([a-zA-Z0-9_.\-]+)["`]?\s*\(([\s\S]+)\)/i);
    if (!tableMatch) {
        throw new Error("Could not parse a valid CREATE TABLE statement from SQL input.");
    }
    const rawTableName = tableMatch[1].split(".").pop() || "record";
    const body = tableMatch[2];
    const interfaceName = toPascalCase(rawTableName);
    const lines = body
        .split(/\r?\n|,/)
        .map((l) => l.trim())
        .filter(Boolean);
    const columns = [];
    for (const line of lines) {
        if (/^(PRIMARY|FOREIGN|UNIQUE|CONSTRAINT|CHECK|INDEX|KEY)\b/i.test(line)) {
            continue;
        }
        const colMatch = line.match(/^["`]?([a-zA-Z0-9_]+)["`]?\s+([a-zA-Z0-9_()]+)/);
        if (!colMatch)
            continue;
        const colName = colMatch[1];
        const sqlTypeRaw = colMatch[2].toUpperCase();
        const isNotNull = /\bNOT\s+NULL\b/i.test(line) || /\bPRIMARY\s+KEY\b/i.test(line);
        const nullable = !isNotNull;
        let tsType = "string";
        let zodType = "z.string()";
        if (/^(INT|INTEGER|SMALLINT|BIGINT|SERIAL|BIGSERIAL|DECIMAL|NUMERIC|REAL|FLOAT|DOUBLE)/.test(sqlTypeRaw)) {
            tsType = "number";
            zodType = /^(INT|INTEGER|SMALLINT|SERIAL)/.test(sqlTypeRaw)
                ? "z.number().int()"
                : "z.number()";
        }
        else if (/^(BOOL|BOOLEAN)/.test(sqlTypeRaw)) {
            tsType = "boolean";
            zodType = "z.boolean()";
        }
        else if (/^(JSON|JSONB)/.test(sqlTypeRaw)) {
            tsType = "Record<string, unknown>";
            zodType = "z.record(z.string(), z.unknown())";
        }
        else if (/^(UUID)/.test(sqlTypeRaw)) {
            tsType = "string";
            zodType = "z.string().uuid()";
        }
        else if (/^(TIMESTAMP|TIMESTAMPTZ|DATE|DATETIME)/.test(sqlTypeRaw)) {
            tsType = "string";
            zodType = "z.string().datetime()";
        }
        columns.push({
            name: colName,
            sqlType: sqlTypeRaw,
            tsType: nullable ? `${tsType} | null` : tsType,
            zodType: nullable ? `${zodType}.nullable()` : zodType,
            nullable,
        });
    }
    if (columns.length === 0) {
        throw new Error("No valid column definitions found in CREATE TABLE statement.");
    }
    const tsLines = columns.map((c) => `  ${formatPropertyKey(c.name)}: ${c.tsType};`);
    const typescript = `export interface ${interfaceName} {\n${tsLines.join("\n")}\n}`;
    const zodLines = columns.map((c) => `  ${formatPropertyKey(c.name)}: ${c.zodType},`);
    const zod = `import { z } from "zod";\n\nexport const ${interfaceName}Schema = z.object({\n${zodLines.join("\n")}\n});`;
    return {
        tableName: rawTableName,
        interfaceName,
        columns,
        typescript,
        zod,
    };
}
export function inspectDatabaseUri(params) {
    const raw = (params.uri || "").trim();
    if (!raw) {
        throw new Error("Database connection URI is required.");
    }
    const protoIdx = raw.indexOf("://");
    if (protoIdx <= 0) {
        throw new Error("Invalid database URI format. Expected protocol://user:password@host:port/database");
    }
    const protocol = raw.slice(0, protoIdx).toLowerCase();
    const remainder = raw.slice(protoIdx + 3);
    // Split query string first so '?' or '#' inside raw passwords before the LAST '@' don't break host parsing
    const lastAtIdx = remainder.lastIndexOf("@");
    const authPart = lastAtIdx !== -1 ? remainder.slice(0, lastAtIdx) : null;
    const hostAndPath = lastAtIdx !== -1 ? remainder.slice(lastAtIdx + 1) : remainder;
    let rawUser;
    let rawPass;
    if (authPart !== null) {
        const firstColon = authPart.indexOf(":");
        if (firstColon !== -1) {
            rawUser = authPart.slice(0, firstColon);
            rawPass = authPart.slice(firstColon + 1);
        }
        else {
            rawUser = authPart;
        }
    }
    const hostMatch = hostAndPath.match(/^([^:\/?#]+)(?::(\d+))?(?:\/([^?#]*))?(?:\?(.*))?$/);
    if (!hostMatch) {
        throw new Error("Invalid database URI format. Expected protocol://user:password@host:port/database");
    }
    const [, host, portStr, dbPath, queryStr] = hostMatch;
    const warnings = [];
    let engine = "unknown";
    if (protocol.startsWith("mongodb"))
        engine = "mongodb";
    else if (protocol.startsWith("postgres"))
        engine = "postgresql";
    else if (protocol.startsWith("mysql"))
        engine = "mysql";
    else if (protocol.startsWith("redis"))
        engine = "redis";
    const encodedUser = rawUser ? encodeURIComponent(decodeURIComponent(rawUser)) : null;
    let encodedPass = null;
    if (rawPass !== undefined) {
        try {
            encodedPass = encodeURIComponent(decodeURIComponent(rawPass));
        }
        catch {
            encodedPass = encodeURIComponent(rawPass);
        }
        if (encodedPass !== rawPass) {
            warnings.push("Password contained special characters (@, :, /, #, ?) and was RFC-3986 percent-encoded.");
        }
    }
    else {
        warnings.push("No password detected in connection string.");
    }
    const port = portStr ? parseInt(portStr, 10) : null;
    if (protocol === "mongodb+srv" && port !== null) {
        warnings.push("mongodb+srv:// URIs cannot specify a port number.");
    }
    const authSegment = encodedUser
        ? `${encodedUser}${encodedPass !== null ? `:${encodedPass}` : ""}@`
        : "";
    const portSegment = port !== null && protocol !== "mongodb+srv" ? `:${port}` : "";
    const dbSegment = dbPath !== undefined ? `/${dbPath}` : "";
    const querySegment = queryStr ? `?${queryStr}` : "";
    const encodedSafeUri = `${protocol}://${authSegment}${host}${portSegment}${dbSegment}${querySegment}`;
    const envVarName = engine === "mongodb"
        ? "MONGODB_URI"
        : engine === "redis"
            ? "REDIS_URL"
            : "DATABASE_URL";
    return {
        isValid: true,
        protocol,
        engine,
        host,
        port,
        databaseName: dbPath || null,
        username: rawUser || null,
        hasPassword: Boolean(rawPass),
        encodedSafeUri,
        envSnippet: `${envVarName}="${encodedSafeUri}"`,
        warnings,
    };
}
//# sourceMappingURL=index.js.map