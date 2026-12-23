const DEFAULT_EVENTS = Object.freeze({
	get: "UCM_GET",
	set: "UCM_SET",
	response: "UCM_RESPONSE"
});

const ALLOWED_ORIGIN = "http://localhost:3000";

function getEvents(value) {
	if (value === undefined) return DEFAULT_EVENTS;

	if (!value || typeof value !== "object" || Array.isArray(value)) {
		return null;
	}

	const events = { ...DEFAULT_EVENTS };

	for (const key of Object.keys(DEFAULT_EVENTS)) {
		if (value[key] === undefined) continue;

		if (typeof value[key] !== "string" || !/^[A-Z][A-Z0-9_]{0,63}$/.test(value[key])) {
			return null;
		}

		events[key] = value[key];
	}

	return events;
}

function createRequestId() {
	return globalThis.crypto?.randomUUID?.() || `ucm-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function postResponse(targetOrigin, events, operation, requestId, result) {
	window.postMessage({
		type: events.response,
		operation,
		requestId,
		...result
	}, targetOrigin);
}

window.addEventListener("message", (event) => {
	if (event.source !== window || event.origin !== ALLOWED_ORIGIN) return;

	const message = event.data;

	if (!message || typeof message !== "object" || Array.isArray(message)) return;

	const events = getEvents(message.events);
	if (!events) return;

	const operation = message.type === events.get
		? "GET"
		: message.type === events.set
			? "SET"
			: null;

	if (!operation) return;

	const requestId = typeof message.requestId === "string" && message.requestId
		? message.requestId
		: createRequestId();

	chrome.runtime.sendMessage({
		type: `UCM_${operation}`,
		url: message.url,
		options: message.options,
		cookie: message.cookie
	}, (response) => {
		const runtimeError = chrome.runtime.lastError?.message;

		if (runtimeError) {
			postResponse(event.origin, events, operation, requestId, {
				success: false,
				error: runtimeError
			});
			return;
		}

		if (!response || typeof response !== "object") {
			postResponse(event.origin, events, operation, requestId, {
				success: false,
				error: "invalid_extension_response"
			});
			return;
		}

		postResponse(event.origin, events, operation, requestId, response);
	});
});
