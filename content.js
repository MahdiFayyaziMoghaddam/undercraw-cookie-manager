const EVENTS = Object.freeze({
	get: "UCM_GET",
	set: "UCM_SET",
	response: "UCM_RESPONSE"
});

const ALLOWED_ORIGIN = "http://localhost:3000";

function getEvents(value) {
	if (value === undefined) return EVENTS;

	if (!value || typeof value !== "object" || Array.isArray(value)) {
		return null;
	}

	const events = { ...EVENTS };

	for (const key of Object.keys(EVENTS)) {
		if (value[key] === undefined) continue;

		if (typeof value[key] !== "string" || !/^[A-Z][A-Z0-9_]{0,63}$/.test(value[key])) {
			return null;
		}

		events[key] = value[key];
	}

	return events;
}

window.addEventListener("message", (event) => {
	if (event.source !== window || event.origin !== ALLOWED_ORIGIN) return;

	const message = event.data;

	if (!message || typeof message !== "object" || Array.isArray(message)) return;

	const events = getEvents(message.events);
	if (!events) return;

	const operation = message.type === events.get ? "GET" : message.type === events.set ? "SET" : null;

	if (!operation) return;

	chrome.runtime.sendMessage(
		{
			type: `UCM_${operation}`,
			url: message.url,
			...(operation === "SET" ? { cookies: message.cookies } : {})
		},
		(response) => {
			const runtimeError = chrome.runtime.lastError?.message;

			const result = runtimeError
				? {
						type: "UCM_RESPONSE",
						operation,
						error: runtimeError
					}
				: response && typeof response === "object"
					? response
					: {
							type: "UCM_RESPONSE",
							operation,
							error: "invalid_extension_response"
						};

			window.postMessage(
				{
					...result,
					type: events.response
				},
				event.origin
			);
		}
	);
});
