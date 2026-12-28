interface Env {
    CORE_API_URL?: string;
}

interface MiddlewareContext {
    request: Request;
    env: Env;
    next: () => Promise<Response>;
    waitUntil?: (promise: Promise<unknown>) => void;
}

interface ServerThemePayload {
    event: string;
    fxEnabled: boolean;
    symbol?: string;
    particleKind?: string;
    cssVars?: Record<string, string>;
}

const VALID_EVENTS = new Set(["default", "christmas", "summer", "halloween"]);

function normalizeThemePayload(raw: unknown): ServerThemePayload | null {
    if (!raw || typeof raw !== "object") return null;
    const obj = raw as Record<string, unknown>;
    const src = (obj.theme && typeof obj.theme === "object"
        ? obj.theme
        : obj.config && typeof obj.config === "object"
        ? obj.config
        : obj) as Record<string, unknown>;

    let eventKey = String(src.event || "default").trim().toLowerCase();
    if (eventKey === "winter" || eventKey === "natal") eventKey = "christmas";
    if (eventKey === "spooky" || eventKey === "october") eventKey = "halloween";
    if (!VALID_EVENTS.has(eventKey)) eventKey = "default";

    const out: ServerThemePayload = {
        event: eventKey,
        fxEnabled: src.fxEnabled !== false,
    };
    if (typeof src.symbol === "string" && src.symbol.length <= 16) {
        out.symbol = src.symbol;
    }
    if (typeof src.particleKind === "string" && src.particleKind.length <= 24) {
        out.particleKind = src.particleKind;
    }
    if (src.cssVars && typeof src.cssVars === "object") {
        const safeVars: Record<string, string> = {};
        for (const [k, v] of Object.entries(src.cssVars as Record<string, unknown>)) {
            if (/^--ev-[a-z0-9-]+$/i.test(k) && typeof v === "string" && v.length <= 120) {
                safeVars[k] = v;
            }
        }
        if (Object.keys(safeVars).length > 0) {
            out.cssVars = safeVars;
        }
    }
    return out;
}

function serializeInlineJson(value: unknown): string {
    return JSON.stringify(value)
        .replace(/</g, "\\u003c")
        .replace(/>/g, "\\u003e")
        .replace(/&/g, "\\u0026")
        .replace(/\u2028/g, "\\u2028")
        .replace(/\u2029/g, "\\u2029");
}

async function fetchEdgeThemeConfig(
    origin: string,
    coreApiUrl: string,
    waitUntil?: (promise: Promise<unknown>) => void
): Promise<ServerThemePayload | null> {
    const edgeCache =
        typeof caches !== "undefined" && "default" in caches
            ? (caches as unknown as { default: Cache }).default
            : null;
    const cacheKey = new Request(`${origin}/api/theme/config`, { method: "GET" });

    if (edgeCache) {
        try {
            const cached = await edgeCache.match(cacheKey);
            if (cached && cached.ok) {
                const json = await cached.json();
                const parsed = normalizeThemePayload(json);
                if (parsed) return parsed;
            }
        } catch {
            // Fall through to upstream fetch
        }
    }

    const baseUrl = coreApiUrl.replace(/\/$/, "");
    if (!baseUrl) return null;

    try {
        const res = await fetch(`${baseUrl}/api/theme/config`, {
            method: "GET",
            signal: AbortSignal.timeout(800),
        });
        if (!res.ok) return null;

        const text = await res.text();
        const parsed = normalizeThemePayload(JSON.parse(text));
        if (!parsed) return null;

        if (edgeCache) {
            const cacheable = new Response(text, {
                status: 200,
                headers: {
                    "Content-Type": "application/json; charset=utf-8",
                    "Cache-Control": "public, s-maxage=15, stale-while-revalidate=60",
                },
            });
            const putPromise = edgeCache.put(cacheKey, cacheable).catch(() => {});
            if (waitUntil) waitUntil(putPromise);
        }

        return parsed;
    } catch {
        return null;
    }
}

export const onRequest = async (context: MiddlewareContext): Promise<Response> => {
    const { request, env, next, waitUntil } = context;
    const url = new URL(request.url);

    if (request.method !== "GET" || (url.pathname !== "/" && url.pathname !== "/index.html")) {
        return next();
    }

    const [response, theme] = await Promise.all([
        next(),
        fetchEdgeThemeConfig(url.origin, env.CORE_API_URL || "", waitUntil),
    ]);

    const contentType = response.headers.get("Content-Type") || "";
    if (!theme || !contentType.includes("text/html") || typeof HTMLRewriter === "undefined") {
        return response;
    }

    const inlineScript = `<script>window.__ZWUSH_SERVER_THEME__=${serializeInlineJson(theme)};</script>`;

    return new HTMLRewriter()
        .on("html", {
            element(el) {
                el.setAttribute("data-event", theme.event);
            },
        })
        .on("head", {
            element(el) {
                el.prepend(inlineScript, { html: true });
            },
        })
        .transform(response);
};
