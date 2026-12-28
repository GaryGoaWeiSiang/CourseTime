
const TTMS_API =
    "http://web.fc.utm.my/ttms/web_man_webservice_json.cgi";

const ALLOWED_ENTITIES = [
    "authentication",
    "sesisemester",
    "pelajar_subjek",
    "pensyarah_subjek",
    "jadual_subjek",
    "ruang",
    "jadual_ruang",
    "subjek",
    "pelajar",
    "pensyarah",
    "subjek_pelajar"
];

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
            const entity = incomingUrl.searchParams.get("entity");

            // Only allow known TTMS entities.
            if (!entity || !ALLOWED_ENTITIES.includes(entity)) {
                return Response.json(
                    { error: "Invalid or unsupported TTMS entity." },
                    { status: 400 }
                );
            }

            // Always use the official TTMS endpoint.
            const targetUrl = new URL(TTMS_API);

            incomingUrl.searchParams.forEach((value, key) => {
                targetUrl.searchParams.append(key, value);
            });

            const ttmsResponse = await fetch(targetUrl.toString());

            const responseText = await ttmsResponse.text();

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
            console.error("TTMS proxy error:", error);

            return Response.json(
                { error: "Unable to connect to TTMS service." },
                { status: 502 }
            );
        }
    }
};
