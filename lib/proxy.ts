export const MAX_PROXY_BODY_BYTES = 64 * 1024;

export const PAGE_CSP = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "connect-src 'self' https://cloudflareinsights.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
].join("; ");

export const API_CSP = "default-src 'none'; frame-ancestors 'none'";

const SAFE_RESPONSE_HEADERS = [
    "content-type",
    "content-length",
    "etag",
    "last-modified",
    "retry-after",
    "content-disposition",
    "vary",
];

const ID_SEGMENT_RE = /^[A-Za-z0-9._-]{1,128}$/;

export function withSecurityHeaders(
    headers: Headers = new Headers(),
    options?: { csp?: string }
): Headers {
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("X-Frame-Options", "DENY");
    headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), interest-cohort=()");
    if (options?.csp) {
        headers.set("Content-Security-Policy", options.csp);
    }
    return headers;
}

function hasUnsafePathSequence(pathname: string): boolean {
    if (
        pathname.includes("..") ||
        pathname.includes("//") ||
        pathname.includes("\\") ||
        /%2f|%5c|%00/i.test(pathname)
    ) {
        return true;
    }
    return /[\x00-\x1f\x7f]/.test(pathname);
}

function isSafeGamertagSegment(rawSegment: string): boolean {
    if (!rawSegment || rawSegment.length > 96) return false;
    let decoded: string;
    try {
        decoded = decodeURIComponent(rawSegment);
    } catch {
        return false;
    }
    if (!decoded || decoded.length > 64) return false;
    if (decoded.includes("/") || decoded.includes("\\") || decoded.includes("..")) return false;
    if (/[\x00-\x1f\x7f]/.test(decoded)) return false;
    return true;
}

export function isAllowedProxyRoute(method: string, pathname: string): boolean {
    if (hasUnsafePathSequence(pathname)) return false;

    if (method === "GET" && pathname === "/api/stats/public") return true;
    if (method === "GET" && pathname === "/api/theme/config") return true;
    if (method === "GET" && (pathname === "/api/catalog" || pathname === "/api/catalog/minecoins")) return true;
    if (method === "GET" && pathname === "/api/banners") return true;
    if (
        method === "GET" &&
        (pathname === "/api/pricing/config" ||
            pathname === "/api/pricing/minecoins" ||
            pathname === "/api/pricing/rates")
    ) {
        return true;
    }
    if (method === "GET" && pathname === "/api/vouchers/status") return true;
    if (method === "POST" && pathname === "/api/vouchers/validate") return true;
    if (method === "POST" && pathname === "/api/orders") return true;
    if (method === "POST" && pathname === "/api/presence/ping") return true;

    const bannerImageMatch = /^\/api\/banners\/([^/]+)\/image$/.exec(pathname);
    if (method === "GET" && bannerImageMatch) {
        return ID_SEGMENT_RE.test(bannerImageMatch[1]);
    }

    const catalogItemImageMatch = /^\/api\/catalog\/(items|minecoins)\/([^/]+)\/image$/.exec(pathname);
    if (method === "GET" && catalogItemImageMatch) {
        return ID_SEGMENT_RE.test(catalogItemImageMatch[2]);
    }

    const gamertagMatch = /^\/api\/orders\/public\/gamertag\/([^/]+)$/.exec(pathname);
    if (method === "GET" && gamertagMatch) {
        return isSafeGamertagSegment(gamertagMatch[1]);
    }

    const orderActionMatch =
        /^\/api\/orders\/([^/]+)\/(status|qr\.png|check-payment|cancel|request-refund|retry-gamertag|exchange-options|exchange-item)$/.exec(
            pathname
        );
    if (orderActionMatch) {
        const [, orderId, action] = orderActionMatch;
        if (!ID_SEGMENT_RE.test(orderId)) return false;
        if (method === "GET" && (action === "status" || action === "qr.png" || action === "exchange-options")) {
            return true;
        }
        if (
            method === "POST" &&
            (action === "check-payment" ||
                action === "cancel" ||
                action === "request-refund" ||
                action === "retry-gamertag" ||
                action === "exchange-item")
        ) {
            return true;
        }
    }

    return false;
}

export interface ApiCachePolicy {
    clientHeader: string;
    edgeHeader?: string;
    edgeCacheable: boolean;
}

export function getApiCachePolicy(
    method: string,
    pathname: string,
    searchParams?: URLSearchParams
): ApiCachePolicy {
    if (method !== "GET") {
        return { clientHeader: "no-store", edgeCacheable: false };
    }
    if (pathname.endsWith("/qr.png")) {
        return { clientHeader: "private, max-age=900", edgeCacheable: false };
    }
    if (pathname === "/api/catalog" && (searchParams?.get("voucher") || "").trim().length > 0) {
        return { clientHeader: "no-store", edgeCacheable: false };
    }
    if (
        /^\/api\/banners\/[^/]+\/image$/.test(pathname) ||
        /^\/api\/catalog\/(items|minecoins)\/[^/]+\/image$/.test(pathname)
    ) {
        const hasVersion = (searchParams?.get("v") || "").trim().length > 0;
        return {
            clientHeader: hasVersion
                ? "public, max-age=2592000, immutable"
                : "public, max-age=300, stale-while-revalidate=600",
            edgeHeader: hasVersion
                ? "public, s-maxage=2592000, stale-while-revalidate=86400"
                : "public, s-maxage=600, stale-while-revalidate=600",
            edgeCacheable: true,
        };
    }
    if (pathname === "/api/theme/config") {
        return {
            clientHeader: "no-cache",
            edgeHeader: "public, s-maxage=10, stale-while-revalidate=30",
            edgeCacheable: true,
        };
    }
    if (pathname === "/api/catalog/minecoins") {
        return {
            clientHeader: "no-cache",
            edgeHeader: "public, s-maxage=15, stale-while-revalidate=60",
            edgeCacheable: true,
        };
    }
    if (
        pathname === "/api/catalog" ||
        pathname === "/api/banners" ||
        pathname === "/api/pricing/config" ||
        pathname === "/api/pricing/minecoins" ||
        pathname === "/api/pricing/rates"
    ) {
        return {
            clientHeader: "no-cache",
            edgeHeader: "public, s-maxage=60, stale-while-revalidate=300",
            edgeCacheable: true,
        };
    }
    if (pathname === "/api/stats/public") {
        return {
            clientHeader: "no-cache",
            edgeHeader: "public, s-maxage=15, stale-while-revalidate=60",
            edgeCacheable: true,
        };
    }
    return { clientHeader: "no-store", edgeCacheable: false };
}

export function buildUpstreamResponseHeaders(
    upstreamHeaders: Headers,
    cacheHeader: string
): Headers {
    const outHeaders = new Headers();
    for (const name of SAFE_RESPONSE_HEADERS) {
        const val = upstreamHeaders.get(name);
        if (val !== null) {
            outHeaders.set(name, val);
        }
    }
    withSecurityHeaders(outHeaders, { csp: API_CSP });
    outHeaders.set("Cache-Control", cacheHeader);
    return outHeaders;
}

interface EdgeCacheLike {
    match(request: Request): Promise<Response | undefined>;
    put(request: Request, response: Response): Promise<void>;
}

export interface ProxyRequestOptions {
    request: Request;
    baseUrl: string;
    clientIp?: string | null;
    clientCountry?: string | null;
    edgeCache?: EdgeCacheLike | null;
    waitUntil?: (promise: Promise<unknown>) => void;
}

function jsonError(status: number, code: string, message: string): Response {
    return new Response(JSON.stringify({ success: false, code, message }), {
        status,
        headers: withSecurityHeaders(
            new Headers({ "Content-Type": "application/json", "Cache-Control": "no-store" }),
            { csp: API_CSP }
        ),
    });
}

export async function proxyApiRequest(options: ProxyRequestOptions): Promise<Response> {
    const { request, edgeCache, waitUntil } = options;
    const url = new URL(request.url);

    if (!isAllowedProxyRoute(request.method, url.pathname)) {
        return jsonError(403, "FORBIDDEN", "Route is not exposed on public storefront");
    }

    const baseUrl = (options.baseUrl || "").replace(/\/$/, "");
    if (!baseUrl) {
        return jsonError(500, "CONFIG_ERROR", "CORE_API_URL environment variable is not configured");
    }

    const cachePolicy = getApiCachePolicy(request.method, url.pathname, url.searchParams);
    const cacheKey =
        cachePolicy.edgeCacheable && edgeCache && url.searchParams.get("fresh") !== "1"
            ? new Request(url.toString(), { method: "GET" })
            : null;

    if (cacheKey && edgeCache) {
        try {
            const cached = await edgeCache.match(cacheKey);
            if (cached) {
                const hitHeaders = new Headers(cached.headers);
                hitHeaders.set("Cache-Control", cachePolicy.clientHeader);
                hitHeaders.set("X-Edge-Cache", "HIT");
                return new Response(cached.body, {
                    status: cached.status,
                    headers: hitHeaders,
                });
            }
        } catch {
            // Fall through to origin on cache lookup error
        }
    }

    let requestBody: ArrayBuffer | undefined;
    if (request.method !== "GET" && request.method !== "HEAD") {
        const declaredLen = Number(request.headers.get("Content-Length"));
        if (Number.isFinite(declaredLen) && declaredLen > MAX_PROXY_BODY_BYTES) {
            return jsonError(413, "PAYLOAD_TOO_LARGE", "Request body exceeds allowed size");
        }
        requestBody = await request.arrayBuffer();
        if (requestBody.byteLength > MAX_PROXY_BODY_BYTES) {
            return jsonError(413, "PAYLOAD_TOO_LARGE", "Request body exceeds allowed size");
        }
    }

    const forwardHeaders = new Headers();
    const contentType = request.headers.get("Content-Type");
    if (contentType) forwardHeaders.set("Content-Type", contentType);
    const orderToken = request.headers.get("X-Order-Token");
    if (orderToken) forwardHeaders.set("X-Order-Token", orderToken);
    if (options.clientIp) forwardHeaders.set("CF-Connecting-IP", options.clientIp);
    if (options.clientCountry) forwardHeaders.set("CF-IPCountry", options.clientCountry);

    try {
        const upstreamRes = await fetch(`${baseUrl}${url.pathname}${url.search}`, {
            method: request.method,
            headers: forwardHeaders,
            body: requestBody,
            signal: AbortSignal.timeout(15000),
        });

        const outHeaders = buildUpstreamResponseHeaders(upstreamRes.headers, cachePolicy.clientHeader);
        if (cacheKey) {
            outHeaders.set("X-Edge-Cache", "MISS");
        }

        const response = new Response(upstreamRes.body, {
            status: upstreamRes.status,
            headers: outHeaders,
        });

        if (cacheKey && edgeCache && upstreamRes.status === 200) {
            const cacheHeaders = new Headers(outHeaders);
            cacheHeaders.delete("X-Edge-Cache");
            if (cachePolicy.edgeHeader) {
                cacheHeaders.set("Cache-Control", cachePolicy.edgeHeader);
            }
            const cacheableResponse = new Response(response.clone().body, {
                status: response.status,
                headers: cacheHeaders,
            });
            const putPromise = edgeCache.put(cacheKey, cacheableResponse).catch(() => {});
            if (waitUntil) {
                waitUntil(putPromise);
            }
        }

        return response;
    } catch {
        return jsonError(502, "UPSTREAM_UNAVAILABLE", "Backend store service is currently unreachable");
    }
}
