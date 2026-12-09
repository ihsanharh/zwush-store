import { onRequest } from "./functions/api/[[path]]";

interface WorkerEnv {
    CORE_API_URL: string;
    ASSETS: {
        fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
    };
}

export default {
    async fetch(request: Request, env: WorkerEnv): Promise<Response> {
        const url = new URL(request.url);

        if (url.pathname.startsWith("/api/")) {
            return onRequest({ request, env });
        }

        return env.ASSETS.fetch(request);
    },
};
