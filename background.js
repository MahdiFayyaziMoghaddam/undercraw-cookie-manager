// undercraw-cookie-manager background service worker
// Bridges window.postMessage requests (relayed by content.js) to the Chrome Cookies API.
// Handles UCM_GET (read cookies) and UCM_SET (set cookies) operations.

const SET_COOKIE_OPTIONS = new Set([
	"name",
	"value",
	"domain",
	"path",
	"secure",
	"httpOnly",
	"sameSite",
	"expirationDate",
	"storeId",
	"sameParty",
	"partitionKey"
]);

// Returns true when `value` is a non-null, non-array object.
function isPlainObject(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

// Validates and normalizes an http/https URL, returning its absolute href.
// Throws `invalid_url` or `unsupported_url_protocol` on bad input.
function validateUrl(value) {
	if (typeof value !== "string" || !value.trim()) {
		throw new Error("invalid_url");
	}

	let url;

	try {
		url = new URL(value.trim());
	} catch {
		throw new Error("invalid_url");
	}

	if (!["http:", "https:"].includes(url.protocol)) {
		throw new Error("unsupported_url_protocol");
	}

	return url.href;
}

// Validates an array of cookie objects and picks out supported options.
// Throws `invalid_cookies`, `invalid_cookie`, `invalid_cookie_name`,
// `invalid_cookie_value`, or `unsupported_cookie_option:<key>`.
function validateCookies(value) {
	if (!Array.isArray(value)) {
		throw new Error("invalid_cookies");
	}

	return value.map((cookie) => {
		if (!isPlainObject(cookie)) {
			throw new Error("invalid_cookie");
		}

		if (typeof cookie.name !== "string" || !cookie.name) {
			throw new Error("invalid_cookie_name");
		}

		if (typeof cookie.value !== "string") {
			throw new Error("invalid_cookie_value");
		}

		const result = {};

		for (const [key, option] of Object.entries(cookie)) {
			if (!SET_COOKIE_OPTIONS.has(key)) {
				throw new Error(`unsupported_cookie_option:${key}`);
			}

			result[key] = option;
		}

		return result;
	});
}

// Reads all cookies for a URL via chrome.cookies.getAll.
function getCookies(url) {
	return new Promise((resolve, reject) => {
		chrome.cookies.getAll({ url }, (cookies) => {
			const error = chrome.runtime.lastError;

			if (error) {
				reject(new Error(error.message || "cookies_get_failed"));
				return;
			}

			resolve(cookies || []);
		});
	});
}

// Sets a single cookie via chrome.cookies.set.
function setCookie(url, cookie) {
	return new Promise((resolve, reject) => {
		chrome.cookies.set({ ...cookie, url }, (result) => {
			const error = chrome.runtime.lastError;

			if (error) {
				reject(new Error(error.message || "cookies_set_failed"));
				return;
			}

			if (!result) {
				reject(new Error("cookie_not_set"));
				return;
			}

			resolve(result);
		});
	});
}

// Message entry point. Handles UCM_GET and UCM_SET, then sends a UCM_RESPONSE
// back through sendResponse (async, so returns true to keep the channel open).
chrome.runtime.onMessage.addListener((message, _, sendResponse) => {
	if (!isPlainObject(message)) return false;

	const { type, url, cookies } = message;

	if (type !== "UCM_GET" && type !== "UCM_SET") return false;

	(async () => {
		const targetUrl = validateUrl(url);

		if (type === "UCM_GET") {
			const result = await getCookies(targetUrl);
			return {
				type: "UCM_RESPONSE",
				operation: "GET",
				cookies: result
			};
		}

		const cookieList = validateCookies(cookies);
		await Promise.all(cookieList.map((cookie) => setCookie(targetUrl, cookie)));

		return {
			type: "UCM_RESPONSE",
			operation: "SET",
			error: null
		};
	})()
		.then(sendResponse)
		.catch((error) =>
			sendResponse({
				type: "UCM_RESPONSE",
				operation: type === "UCM_GET" ? "GET" : "SET",
				...(type === "UCM_GET"
					? { error: error instanceof Error ? error.message : "cookies_error" }
					: { error: error instanceof Error ? error.message : "cookies_error" })
			})
		);

	return true;
});
