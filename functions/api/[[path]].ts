interface Env {
    CORE_API_URL: string;
}

const MAX_PROXY_BODY_BYTES = 64 * 1024;

function withSecurityHeaders(headers: Headers = new Headers()): Headers {
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("X-Frame-Options", "DENY");
    headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    return headers;
}

function isAllowedProxyRoute(method: string, pathname: string): boolean {
    if (method === "GET" && pathname === "/api/stats/public") return true;
    if (method === "GET" && pathname === "/api/catalog") return true;
    if (method === "GET" && (pathname === "/api/banners" || /^\/api\/banners\/[^/]+\/image$/.test(pathname))) return true;
    if (method === "GET" && (pathname === "/api/pricing/config" || pathname === "/api/pricing/minecoins" || pathname === "/api/pricing/rates")) return true;
    if (method === "GET" && pathname === "/api/vouchers/status") return true;
    if (method === "POST" && pathname === "/api/vouchers/validate") return true;
    if (method === "POST" && pathname === "/api/orders") return true;
    if (method === "GET" && /^\/api\/orders\/public\/gamertag\/[^/]+$/.test(pathname)) return true;
    if (method === "GET" && /^\/api\/orders\/[^/]+\/status$/.test(pathname)) return true;
    if (method === "GET" && /^\/api\/orders\/[^/]+\/qr\.png$/.test(pathname)) return true;
    if (method === "POST" && /^\/api\/orders\/[^/]+\/check-payment$/.test(pathname)) return true;
    if (method === "POST" && /^\/api\/orders\/[^/]+\/cancel$/.test(pathname)) return true;
    if (method === "POST" && /^\/api\/orders\/[^/]+\/request-refund$/.test(pathname)) return true;
    if (method === "POST" && /^\/api\/orders\/[^/]+\/retry-gamertag$/.test(pathname)) return true;
    if (method === "GET" && /^\/api\/orders\/[^/]+\/exchange-options$/.test(pathname)) return true;
    if (method === "POST" && /^\/api\/orders\/[^/]+\/exchange-item$/.test(pathname)) return true;
    return false;
}

export const onRequest = async (context: { request: Request; env: Env }): Promise<Response> => {
    const { request, env } = context;
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/api/geo") {
        const cfCountry = (request as Request & { cf?: { country?: string } }).cf?.country || "ID";
        return new Response(
            JSON.stringify({ success: true, country_code: String(cfCountry).toUpperCase() }),
            {
                status: 200,
                headers: withSecurityHeaders(
                    new Headers({ "Content-Type": "application/json", "Cache-Control": "no-store" })
                ),
            }
        );
    }

    if (!isAllowedProxyRoute(request.method, url.pathname)) {
        return new Response(
            JSON.stringify({
                success: false,
                code: "FORBIDDEN",
                message: "Route is not exposed on public storefront",
            }),
            {
                status: 403,
                headers: withSecurityHeaders(new Headers({ "Content-Type": "application/json" })),
            }
        );
    }

    const baseUrl = (env.CORE_API_URL || "").replace(/\/$/, "");
    if (!baseUrl) {
        return new Response(
            JSON.stringify({
                success: false,
                code: "CONFIG_ERROR",
                message: "CORE_API_URL environment variable is not configured",
            }),
            {
                status: 500,
                headers: withSecurityHeaders(new Headers({ "Content-Type": "application/json" })),
            }
        );
    }

    let requestBody: ArrayBuffer | undefined;
    if (request.method !== "GET" && request.method !== "HEAD") {
        const declaredLen = Number(request.headers.get("Content-Length"));
        if (Number.isFinite(declaredLen) && declaredLen > MAX_PROXY_BODY_BYTES) {
            return new Response(
                JSON.stringify({
                    success: false,
                    code: "PAYLOAD_TOO_LARGE",
                    message: "Request body exceeds allowed size",
                }),
                {
                    status: 413,
                    headers: withSecurityHeaders(new Headers({ "Content-Type": "application/json" })),
                }
            );
        }
        requestBody = await request.arrayBuffer();
        if (requestBody.byteLength > MAX_PROXY_BODY_BYTES) {
            return new Response(
                JSON.stringify({
                    success: false,
                    code: "PAYLOAD_TOO_LARGE",
                    message: "Request body exceeds allowed size",
                }),
                {
                    status: 413,
                    headers: withSecurityHeaders(new Headers({ "Content-Type": "application/json" })),
                }
            );
        }
    }

    const headers = new Headers();
    const contentType = request.headers.get("Content-Type");
    if (contentType) headers.set("Content-Type", contentType);
    const orderToken = request.headers.get("X-Order-Token");
    if (orderToken) headers.set("X-Order-Token", orderToken);
    const cfIp = request.headers.get("CF-Connecting-IP");
    if (cfIp) headers.set("CF-Connecting-IP", cfIp);

    try {
        const upstreamRes = await fetch(`${baseUrl}${url.pathname}${url.search}`, {
            method: request.method,
            headers,
            body: requestBody,
            signal: AbortSignal.timeout(15000),
        });

        const outHeaders = withSecurityHeaders(new Headers(upstreamRes.headers));
        const cacheHeader = url.pathname.endsWith("/qr.png")
            ? "private, max-age=900"
            : /^\/api\/banners\/[^/]+\/image$/.test(url.pathname)
            ? "public, max-age=300"
            : "no-store";
        outHeaders.set("Cache-Control", cacheHeader);

        return new Response(upstreamRes.body, {
            status: upstreamRes.status,
            headers: outHeaders,
        });
    } catch {
        return new Response(
            JSON.stringify({
                success: false,
                code: "UPSTREAM_UNAVAILABLE",
                message: "Backend store service is currently unreachable",
            }),
            {
                status: 502,
                headers: withSecurityHeaders(new Headers({ "Content-Type": "application/json" })),
            }
        );
    }
};

