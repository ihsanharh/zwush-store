import { API_CSP, proxyApiRequest, withSecurityHeaders } from "../../lib/proxy";

interface Env {
    CORE_API_URL: string;
}

interface RequestContext {
    request: Request;
    env: Env;
    waitUntil?: (promise: Promise<unknown>) => void;
}

export const onRequest = async (context: RequestContext): Promise<Response> => {
    const { request, env, waitUntil } = context;
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/api/geo") {
        const cfCountry = (request as Request & { cf?: { country?: string } }).cf?.country || "ID";
        return new Response(
            JSON.stringify({ success: true, country_code: String(cfCountry).toUpperCase() }),
            {
                status: 200,
                headers: withSecurityHeaders(
                    new Headers({ "Content-Type": "application/json", "Cache-Control": "no-store" }),
                    { csp: API_CSP }
                ),
            }
        );
    }

    const edgeCache =
        typeof caches !== "undefined" && "default" in caches
            ? (caches as unknown as { default: Cache }).default
            : null;

    const cfCountry = (request as Request & { cf?: { country?: string } }).cf?.country || null;

    return proxyApiRequest({
        request,
        baseUrl: env.CORE_API_URL || "",
        clientIp: request.headers.get("CF-Connecting-IP"),
        clientCountry: cfCountry,
        edgeCache,
        waitUntil,
    });
};
