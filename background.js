const GET_COOKIE_OPTIONS = new Set([
	"name",
	"domain",
	"path",
	"secure",
	"session",
	"storeId",
	"partitionKey"
]);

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

function isPlainObject(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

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

function pickOptions(source, allowed) {
	if (source === undefined) return {};

	if (!isPlainObject(source)) {
		throw new Error("invalid_options");
	}

	const result = {};

	for (const [key, value] of Object.entries(source)) {
		if (!allowed.has(key)) {
			throw new Error(`unsupported_cookie_option:${key}`);
		}

		result[key] = value;
	}

	return result;
}

function getCookies(url, options) {
	return new Promise((resolve, reject) => {
		chrome.cookies.getAll({ ...options, url }, (cookies) => {
			const error = chrome.runtime.lastError;

			if (error) {
				reject(new Error(error.message || "cookies_get_failed"));
				return;
			}

			resolve(cookies || []);
		});
	});
}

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

chrome.runtime.onMessage.addListener((message, _, sendResponse) => {
	if (!isPlainObject(message)) return false;

	const { type, url, options, cookie } = message;

	if (type !== "UCM_GET" && type !== "UCM_SET") return false;

	(async () => {
		const targetUrl = validateUrl(url);

		if (type === "UCM_GET") {
			const filters = pickOptions(options, GET_COOKIE_OPTIONS);
			const cookies = await getCookies(targetUrl, filters);

			return {
				cookies,
				cookieString: cookies.map(({ name, value }) => `${name}=${value}`).join("; ")
			};
		}

		if (!isPlainObject(cookie)) {
			throw new Error("invalid_cookie");
		}

		if (typeof cookie.name !== "string" || !cookie.name) {
			throw new Error("invalid_cookie_name");
		}

		if (typeof cookie.value !== "string") {
			throw new Error("invalid_cookie_value");
		}

		const cookieOptions = pickOptions(cookie, SET_COOKIE_OPTIONS);
		const result = await setCookie(targetUrl, cookieOptions);

		return { cookie: result };
	})()
		.then((data) => sendResponse({ success: true, ...data, error: null }))
		.catch((error) => sendResponse({
			success: false,
			error: error instanceof Error ? error.message : "cookies_error"
		}));

	return true;
});
