import test from "ava";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SCRIPT_PATH = "packages/create-proxy-app/templates/default/public/index.js";
const HTML_PATH = "packages/create-proxy-app/templates/default/public/index.html";
const CSS_PATH = "packages/create-proxy-app/templates/default/public/index.css";

function loadTemplate({ navigationError, storage = new Map() } = {}) {
	const listeners = new Map();
	const created = [];
	const html = readFileSync(HTML_PATH, "utf8");
	const engineOptions = [
		...html.matchAll(/<option value="([^"]+)">([^<]+)<\/option>/g),
	].map(([, value, name]) => ({ value, textContent: name }));

	function makeElement(id) {
		return {
			style: {},
			dataset: {},
			handlers: {},
			textContent: "",
			value: "",
			options: [],
			classList: {
				classes: new Set(),
				toggle(name, on) {
					if (on) this.classes.add(name);
					else this.classes.delete(name);
				},
				contains(name) {
					return this.classes.has(name);
				},
			},
			addEventListener(type, handler) {
				this.handlers[type] = handler;
				listeners.set(`${id}:${type}`, handler);
			},
			setAttribute(name, value) {
				this[name] = value;
			},
			append(...children) {
				this.children = [...(this.children ?? []), ...children];
			},
			replaceChildren(...children) {
				this.children = children;
			},
			contains() {
				return true;
			},
			focus() {},
		};
	}

	const elements = new Map(
		["sj-form", "sj-address", "sj-search-engine", "sj-engine-picker", "sj-engine-trigger", "sj-engine-menu", "sj-engine-glyph", "sj-engine-name", "sj-frame-wrapper", "sj-frame", "sj-frame-url", "sj-back", "sj-forward", "sj-reset", "sj-error", "sj-error-code"].map(
			(id) => [id, makeElement(id)]
		)
	);
	elements.get("sj-search-engine").value = "https://www.google.com/search?q=%s";
	elements.get("sj-search-engine").options = engineOptions;
	const destinations = [];
	const navigationActions = [];
	const frame = {
		go: async (url) => {
			destinations.push(url);
			if (navigationError) throw navigationError;
		},
		back: () => navigationActions.push("back"),
		forward: () => navigationActions.push("forward"),
	};
	const context = {
		URL,
		encodeURIComponent,
		location: { href: "https://proxy.example/" },
		history: { replaceState() {} },
		localStorage: {
			getItem: (key) => storage.get(key) ?? null,
			setItem: (key, value) => storage.set(key, value),
		},
		document: {
			getElementById: (id) => elements.get(id),
			createElement: () => {
				const element = makeElement(`created-${created.length}`);
				created.push(element);
				return element;
			},
			createElementNS: () => makeElement(`created-${created.length}`),
			addEventListener() {},
		},
		initBootstrap: async () => ({ createFrame: () => frame }),
		$scramjetUtils: {
			HttpCachePlugin: class {},
			UrlWatcherPlugin: class {},
			CatchEscapedLinksPlugin: class {},
		},
	};

	vm.runInNewContext(readFileSync(SCRIPT_PATH, "utf8"), context);
	return { elements, listeners, created, destinations, navigationActions, storage };
}

async function submit(template, value) {
	template.elements.get("sj-address").value = value;
	const event = { preventDefault() {} };
	await template.listeners.get("sj-form:submit")(event);
}

test("proxy template searches plain text with an encoded Google URL", async (t) => {
	const template = loadTemplate();
	template.elements.get("sj-search-engine").value =
		"https://www.google.com/search?q=%s";

	await submit(template, "cats & dogs");

	t.deepEqual(template.destinations, [
		"https://www.google.com/search?q=cats%20%26%20dogs",
	]);
});

test("proxy template navigates a domain directly", async (t) => {
	const template = loadTemplate();

	await submit(template, "example.com/path");

	t.deepEqual(template.destinations, ["https://example.com/path"]);
});

test("proxy template routes toolbar buttons to the frame history", async (t) => {
	const template = loadTemplate();
	await submit(template, "example.com");

	template.listeners.get("sj-back:click")();
	template.listeners.get("sj-forward:click")();

	t.deepEqual(template.navigationActions, ["back", "forward"]);
});

test("proxy template reset button restores the home page", async (t) => {
	const template = loadTemplate();
	await submit(template, "example.com");
	template.elements.get("sj-address").value = "example.com";
	template.elements.get("sj-error").textContent = "connection failed";

	template.listeners.get("sj-reset:click")();

	t.is(template.elements.get("sj-frame").src, "about:blank");
	t.is(template.elements.get("sj-frame-wrapper").style.display, "none");
	t.is(template.elements.get("sj-address").value, "");
	t.is(template.elements.get("sj-error").textContent, "");
});

test("proxy template supports and saves Bing as a search engine", async (t) => {
	const template = loadTemplate();
	template.elements.get("sj-search-engine").value =
		"https://www.bing.com/search?q=%s";
	template.listeners.get("sj-search-engine:change")();

	await submit(template, "cats & dogs");

	t.deepEqual(template.destinations, [
		"https://www.bing.com/search?q=cats%20%26%20dogs",
	]);
	t.is(
		template.storage.get("sj-search-engine"),
		"https://www.bing.com/search?q=%s"
	);
});

test("proxy template displays a navigation error instead of hiding it", async (t) => {
	const template = loadTemplate({ navigationError: new Error("connection failed") });

	await submit(template, "example.com");

	t.is(template.elements.get("sj-error").textContent, "connection failed");
	t.is(template.elements.get("sj-frame-wrapper").style.display, "none");
});

test("proxy template offers Google, Bing, and DuckDuckGo search endpoints", (t) => {
	const html = readFileSync(HTML_PATH, "utf8");

	t.regex(html, /value="https:\/\/www\.google\.com\/search\?q=%s"/);
	t.regex(html, /value="https:\/\/www\.bing\.com\/search\?q=%s"/);
	t.regex(html, /value="https:\/\/duckduckgo\.com\/\?q=%s"/);
});

test("proxy template switches search engines from the picker menu", async (t) => {
	const template = loadTemplate();
	const duckDuckGo = template.created.find(
		(element) => element.dataset.value === "https://duckduckgo.com/?q=%s"
	);

	template.listeners.get("sj-engine-trigger:click")();
	duckDuckGo.handlers.click();

	await submit(template, "cats & dogs");

	t.deepEqual(template.destinations, [
		"https://duckduckgo.com/?q=cats%20%26%20dogs",
	]);
	t.is(
		template.storage.get("sj-search-engine"),
		"https://duckduckgo.com/?q=%s"
	);
	t.is(template.elements.get("sj-engine-name").textContent, "DuckDuckGo");
});

test("proxy template keeps its browser frame above the home page", (t) => {
	const html = readFileSync(HTML_PATH, "utf8");
	const css = readFileSync(CSS_PATH, "utf8");

	t.regex(html, /id="sj-back"/);
	t.regex(html, /id="sj-forward"/);
	t.regex(html, /id="sj-reset"/);
	t.regex(
		css,
		/#sj-frame-wrapper\s*\{[^}]*position:\s*fixed;[^}]*z-index:\s*1000;/s
	);
});
