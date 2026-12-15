const form = document.getElementById("sj-form");
const address = document.getElementById("sj-address");
const searchEngine = document.getElementById("sj-search-engine");
const frameWrapper = document.getElementById("sj-frame-wrapper");
const frameElement = document.getElementById("sj-frame");
const frameUrl = document.getElementById("sj-frame-url");
const backButton = document.getElementById("sj-back");
const forwardButton = document.getElementById("sj-forward");
const resetButton = document.getElementById("sj-reset");
const error = document.getElementById("sj-error");
const errorCode = document.getElementById("sj-error-code");

const SEARCH_ENGINES = new Set([
	"https://www.google.com/search?q=%s",
	"https://www.bing.com/search?q=%s",
	"https://duckduckgo.com/?q=%s",
]);

// Keep target="_blank" links inside the proxy frame. A new tab starts without
// the proxy service worker, so it cannot render the proxied URL.
frameElement.addEventListener("load", () => {
	const frameDocument = frameElement.contentDocument;
	if (!frameDocument) return;
	frameDocument.addEventListener(
		"click",
		(event) => {
			const anchor = event.target?.closest?.("a[target]");
			if (anchor?.target === "_blank") anchor.target = "_self";
		},
		true
	);
});

try {
	const savedSearchEngine = localStorage.getItem("sj-search-engine");
	if (SEARCH_ENGINES.has(savedSearchEngine)) {
		searchEngine.value = savedSearchEngine;
	}
} catch {
	// Browsing still works when storage is unavailable or disabled.
}

const enginePicker = document.getElementById("sj-engine-picker");
const engineTrigger = document.getElementById("sj-engine-trigger");
const engineMenu = document.getElementById("sj-engine-menu");
const engineGlyph = document.getElementById("sj-engine-glyph");
const engineName = document.getElementById("sj-engine-name");

const SVG_NS = "http://www.w3.org/2000/svg";
const ENGINE_LOGOS = {
	"https://www.google.com/search?q=%s": "engine-logo-google",
	"https://www.bing.com/search?q=%s": "engine-logo-bing",
	"https://duckduckgo.com/?q=%s": "engine-logo-duckduckgo",
};

const engineButtons = [];

function engineOption(value) {
	return [...searchEngine.options].find((option) => option.value === value);
}

function engineLogo(value) {
	const logo = document.createElementNS(SVG_NS, "svg");
	logo.setAttribute("class", "engine-logo");
	logo.setAttribute("aria-hidden", "true");
	const use = document.createElementNS(SVG_NS, "use");
	use.setAttribute("href", `#${ENGINE_LOGOS[value] ?? ""}`);
	logo.append(use);
	return logo;
}

function saveEngine() {
	try {
		localStorage.setItem("sj-search-engine", searchEngine.value);
	} catch {
		// Browsing still works when storage is unavailable or disabled.
	}
}

function syncEnginePicker() {
	const name = engineOption(searchEngine.value)?.textContent.trim() ?? "";
	engineName.textContent = name;
	engineGlyph.replaceChildren(engineLogo(searchEngine.value));
	for (const button of engineButtons) {
		button.setAttribute(
			"aria-selected",
			String(button.dataset.value === searchEngine.value)
		);
	}
}

function setEnginePickerOpen(open) {
	enginePicker.classList.toggle("open", open);
	engineTrigger.setAttribute("aria-expanded", String(open));
}

for (const option of searchEngine.options) {
	const button = document.createElement("button");
	button.type = "button";
	button.className = "engine-option";
	button.dataset.value = option.value;
	button.setAttribute("role", "option");

	const label = document.createElement("span");
	label.textContent = option.textContent.trim();

	button.append(engineLogo(option.value), label);
	button.addEventListener("click", () => {
		searchEngine.value = option.value;
		saveEngine();
		syncEnginePicker();
		setEnginePickerOpen(false);
		engineTrigger.focus();
	});

	engineButtons.push(button);
	engineMenu.append(button);
}

engineTrigger.addEventListener("click", () => {
	setEnginePickerOpen(!enginePicker.classList.contains("open"));
});

enginePicker.addEventListener("keydown", (event) => {
	if (event.key === "Escape") setEnginePickerOpen(false);
});

document.addEventListener("click", (event) => {
	if (!enginePicker.contains(event.target)) setEnginePickerOpen(false);
});

searchEngine.addEventListener("change", () => {
	saveEngine();
	syncEnginePicker();
});

syncEnginePicker();

let controller;
let frame;
let initPromise;

backButton.addEventListener("click", () => frame?.back());
forwardButton.addEventListener("click", () => frame?.forward());
resetButton.addEventListener("click", () => {
	frameElement.src = "about:blank";
	frameWrapper.style.display = "none";
	frameUrl.textContent = "";
	address.value = "";
	error.textContent = "";
	errorCode.textContent = "";
	address.focus();
});

function init() {
	// Warm up while the user is still on the home page: this downloads ~2.5 MB
	// (scramjet, controller, utils, epoxy) and registers the service worker.
	return (initPromise ??= (async () => {
		controller = await initBootstrap();

		const urlWatcher = new $scramjetUtils.UrlWatcherPlugin((url) => {
			frameUrl.textContent = url;
		});
		const catchEscapedLinks = new $scramjetUtils.CatchEscapedLinksPlugin(
			(url) => new URL(`/?goto=${encodeURIComponent(url.href)}`, location.origin)
		);

		frame = controller.createFrame(frameElement, {
			// shortcut: HttpCachePlugin throws on scramjet 2.1.0 (it no longer exports BareResponse), add it back once scramjet-utils is republished against it
			plugins: [urlWatcher, catchEscapedLinks],
		});
	})());
}

function showErrorScreen(message, details) {
	frameWrapper.style.display = "none";
	error.textContent = message;
	errorCode.textContent = details;
}

function isWebUrl(value) {
	try {
		const url = new URL(
			value.includes("://") ? value : `https://${value}`,
		);
		return (
			["http:", "https:"].includes(url.protocol) &&
			(/^https?:\/\//i.test(value) ||
				url.hostname === "localhost" ||
				url.hostname.includes(".") ||
				url.hostname.includes(":"))
		);
	} catch {
		return false;
	}
}

function formatSearchUrl(query) {
	const template =
		searchEngine.value || "https://www.bing.com/search?q=%s";
	return template.replace("%s", encodeURIComponent(query));
}

async function navigate(input) {
	if (!frame || !controller) {
		await init();
	}

	const value = input.trim();
	if (!value) {
		return;
	}

	const url = isWebUrl(value)
		? /^https?:\/\//i.test(value)
			? value
			: `https://${value}`
		: formatSearchUrl(value);
	await frame.go(url);
	frameWrapper.style.display = "flex";
}

form.addEventListener("submit", async (e) => {
	e.preventDefault();
	try {
		await navigate(address.value);
	} catch (error) {
		showErrorScreen(error.message, error.stack);
	}
});

const goto = new URL(location.href).searchParams.get("goto");
if (goto) {
	history.replaceState(null, "", location.pathname);
	address.value = goto;
	navigate(goto).catch((error) => showErrorScreen(error.message, error.stack));
}

// Warm up in the background so the first search does not wait for the bootstrap.
init().catch(() => {});
