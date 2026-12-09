import path from "node:path";

const PUBLIC_DIR = path.resolve(import.meta.dir, "public");
const PORT = Number(process.env.PORT || 4321);
const CORE_API_URL = (process.env.CORE_API_URL || "https://zwush.ihsanharh.com").replace(/\/$/, "");
const MAX_PROXY_BODY_BYTES = 64 * 1024;
const COMPRESSIBLE_EXTS = new Set([".html", ".css", ".js", ".svg", ".json", ".xml", ".txt", ".webmanifest"]);

async function serveStaticFile(req: Request, filePath: string, cacheControl: string): Promise<Response> {
    const file = Bun.file(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || "application/octet-stream";
    const headers = withSecurityHeaders(
        new Headers({
            "Content-Type": contentType,
            "Cache-Control": cacheControl,
        })
    );

    const acceptEncoding = req.headers.get("Accept-Encoding") || "";
    if (COMPRESSIBLE_EXTS.has(ext) && acceptEncoding.includes("gzip")) {
        const raw = new Uint8Array(await file.arrayBuffer());
        if (raw.byteLength >= 1024) {
            const gz = Bun.gzipSync(raw);
            headers.set("Content-Encoding", "gzip");
            headers.set("Vary", "Accept-Encoding");
            return new Response(gz, { headers });
        }
        return new Response(raw, { headers });
    }

    return new Response(file, { headers });
}

function withSecurityHeaders(headers: Headers = new Headers()): Headers {
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("X-Frame-Options", "DENY");
    headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    return headers;
}

const MIME_TYPES: Record<string, string> = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".json": "application/json; charset=utf-8",
    ".xml": "application/xml; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
    ".webmanifest": "application/manifest+json; charset=utf-8",
    ".ico": "image/x-icon",
};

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

async function proxyToCore(req: Request, url: URL): Promise<Response> {
    if (!isAllowedProxyRoute(req.method, url.pathname)) {
        return Response.json(
            { success: false, code: "FORBIDDEN", message: "Route is not exposed on public storefront" },
            { status: 403, headers: withSecurityHeaders() }
        );
    }

    let requestBody: ArrayBuffer | undefined;
    if (req.method !== "GET" && req.method !== "HEAD") {
        const declaredLen = Number(req.headers.get("Content-Length"));
        if (Number.isFinite(declaredLen) && declaredLen > MAX_PROXY_BODY_BYTES) {
            return Response.json(
                { success: false, code: "PAYLOAD_TOO_LARGE", message: "Request body exceeds allowed size" },
                { status: 413, headers: withSecurityHeaders() }
            );
        }
        requestBody = await req.arrayBuffer();
        if (requestBody.byteLength > MAX_PROXY_BODY_BYTES) {
            return Response.json(
                { success: false, code: "PAYLOAD_TOO_LARGE", message: "Request body exceeds allowed size" },
                { status: 413, headers: withSecurityHeaders() }
            );
        }
    }

    const upstreamUrl = `${CORE_API_URL}${url.pathname}${url.search}`;
    const headers = new Headers();
    const ct = req.headers.get("Content-Type");
    if (ct) headers.set("Content-Type", ct);
    const orderToken = req.headers.get("X-Order-Token");
    if (orderToken) headers.set("X-Order-Token", orderToken);
    const cfIp = req.headers.get("CF-Connecting-IP") || req.headers.get("X-Forwarded-For") || "127.0.0.1";
    headers.set("CF-Connecting-IP", cfIp);

    try {
        const upstreamRes = await fetch(upstreamUrl, {
            method: req.method,
            headers,
            body: requestBody,
            signal: AbortSignal.timeout(15000),
        });

        const resHeaders = withSecurityHeaders(new Headers(upstreamRes.headers));
        const cacheHeader = url.pathname.endsWith("/qr.png")
            ? "private, max-age=900"
            : /^\/api\/banners\/[^/]+\/image$/.test(url.pathname)
            ? "public, max-age=300"
            : "no-store";
        resHeaders.set("Cache-Control", cacheHeader);
        return new Response(upstreamRes.body, {
            status: upstreamRes.status,
            headers: resHeaders,
        });
    } catch {
        return Response.json(
            {
                success: false,
                code: "UPSTREAM_UNAVAILABLE",
                message: "Backend store service is currently unreachable",
            },
            { status: 502, headers: withSecurityHeaders() }
        );
    }
}

const server = Bun.serve({
    port: PORT,
    async fetch(req) {
        const url = new URL(req.url);

        if (url.pathname === "/api/geo" && req.method === "GET") {
            return Response.json(
                { success: true, country_code: "ID" },
                { headers: withSecurityHeaders(new Headers({ "Cache-Control": "no-store" })) }
            );
        }

        if (url.pathname.startsWith("/api/")) {
            return proxyToCore(req, url);
        }

        let relPath: string;
        try {
            relPath = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
        } catch {
            return new Response("Bad Request", { status: 400, headers: withSecurityHeaders() });
        }
        const safePath = path.normalize(path.join(PUBLIC_DIR, relPath));
        if (safePath !== PUBLIC_DIR && !safePath.startsWith(PUBLIC_DIR + path.sep)) {
            return new Response("Forbidden", { status: 403, headers: withSecurityHeaders() });
        }

        const file = Bun.file(safePath);
        if (await file.exists()) {
            const ext = path.extname(safePath).toLowerCase();
            const cacheControl = ext === ".html" || ext === ".css" || ext === ".js" ? "no-cache" : "public, max-age=3600";
            return serveStaticFile(req, safePath, cacheControl);
        }

        // SPA fallback
        return serveStaticFile(req, path.join(PUBLIC_DIR, "index.html"), "no-cache");
    },
});

console.log(`[zwush-web] Listening at http://localhost:${server.port} (upstream: ${CORE_API_URL})`);

