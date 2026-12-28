
const TTMS_ADMIN_AUTH_URL =
    "http://web.fc.utm.my/ttms/auth-admin.php";

export default {
    async fetch(request) {
        // Only allow GET requests.
        if (request.method !== "GET") {
            return Response.json(
                { error: "Method not allowed." },
                { status: 405 }
            );
        }

        try {
            const incomingUrl = new URL(request.url);
            const sessionId =
                incomingUrl.searchParams.get("session_id");

            // Validate the required session ID.
            if (!sessionId || !sessionId.trim()) {
                return Response.json(
                    { error: "Missing TTMS session ID." },
                    { status: 400 }
                );
            }

            // Forward the session ID to the fixed TTMS endpoint.
            const targetUrl = new URL(TTMS_ADMIN_AUTH_URL);
            targetUrl.searchParams.set("session_id", sessionId);

            const ttmsResponse = await fetch(targetUrl.toString());
            const responseText = await ttmsResponse.text();

            if (!ttmsResponse.ok) {
                return new Response(responseText, {
                    status: ttmsResponse.status,
                    headers: {
                        "Content-Type":
                            ttmsResponse.headers.get("content-type") ||
                            "text/plain; charset=utf-8",
                        "Cache-Control": "no-store"
                    }
                });
            }

            if (!responseText.trim()) {
                return Response.json(
                    { error: "TTMS admin authentication returned an empty response." },
                    { status: 502 }
                );
            }

            return new Response(responseText, {
                status: ttmsResponse.status,
                headers: {
                    "Content-Type":
                        ttmsResponse.headers.get("content-type") ||
                        "text/plain; charset=utf-8",
                    "Cache-Control": "no-store"
                }
            });

        } catch (error) {
            console.error("TTMS admin authentication proxy error:", error);

            return Response.json(
                { error: "Unable to connect to TTMS admin authentication service." },
                { status: 502 }
            );
        }
    }
};
