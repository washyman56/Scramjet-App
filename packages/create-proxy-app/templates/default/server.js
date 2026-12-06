import http from "node:http";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bootstrap } from "@mercuryworkshop/proxy-bootstrap";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const dirOf = (specifier) => path.dirname(require.resolve(specifier));
const epoxyDir = dirOf("@mercuryworkshop/epoxy-transport");
const { routeRequest, routeUpgrade } = await bootstrap({
    transport: "epoxy",
    epoxyClientPath: "/epoxy/index.js",
});

const app = express();

// Serve our own /sw.js before the bootstrap does. A stopped service worker
// loses its in-memory tab registry, so the request that wakes it would fall
// through to the network and the proxied URL would hit this server as a 404.
// Ask the open pages to re-register, wait for the registry to refill, and only
// then give up.
app.get("/sw.js", (_req, res) => {
    res.type("application/javascript").send(`importScripts("/controller/controller.sw.js");

async function waitForController(event) {
	if ($scramjetController.shouldRoute(event)) return true;
	for (const client of await self.clients.matchAll({ includeUncontrolled: true })) {
		client.postMessage({ $controller$swrevive: {} });
	}
	// shortcut: fixed 2s budget, raise it if slow browsers still miss it
	for (let i = 0; i < 40; i++) {
		await new Promise((resolve) => setTimeout(resolve, 50));
		if ($scramjetController.shouldRoute(event)) return true;
	}
	return false;
}

addEventListener("fetch", (event) => {
	const path = new URL(event.request.url).pathname;
	if (!path.startsWith("/~/sj/")) {
		if ($scramjetController.shouldRoute(event)) {
			event.respondWith($scramjetController.route(event));
		}
		return;
	}
	event.respondWith(
		(async () => {
			if (!(await waitForController(event))) {
				return new Response(
					"Proxy controller for this page is gone; reload the proxy page.",
					{
						status: 503,
						headers: { "content-type": "text/plain; charset=utf-8" },
					}
				);
			}
			return $scramjetController.route(event);
		})()
	);
});
`);
});

app.use((req, res, next) => {
    if (routeRequest(req, res)) return;
    next();
});

// A proxied URL reaching the server means the service worker missed it. Send
// document navigations back through the home page instead of "Cannot GET".
app.use((req, res, next) => {
    if (!req.path.startsWith("/~/sj/")) return next();
    if (req.method !== "GET" || !req.accepts("html")) return next();
    const match = req.path.match(/^\/~\/sj\/[^/]+\/[^/]+\/(.+)$/);
    let target = "";
    try {
        target = decodeURIComponent(match?.[1] ?? "");
    } catch {
        target = "";
    }
    res.redirect(
        302,
        /^https?:\/\//i.test(target)
            ? `/?goto=${encodeURIComponent(target)}`
            : "/"
    );
});

// Serve your public folder using absolute path resolution
app.get("/epoxy/index.js", async (_req, res, next) => {
    try {
        const client = await fs.readFile(path.join(epoxyDir, "index.js"), "utf8");
        res.type("application/javascript").send(`${client}
window.EpoxyTransport.EpoxyClient ??= window.EpoxyTransport.default;`);
    } catch (error) {
        next(error);
    }
});
app.use("/epoxy/", express.static(epoxyDir));
app.use(express.static(path.join(__dirname, "public")));

const server = http.createServer(app);

server.on("upgrade", routeUpgrade);

// Dynamically use Render's PORT environment variable
const PORT = process.env.PORT || 3030;
server.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});
