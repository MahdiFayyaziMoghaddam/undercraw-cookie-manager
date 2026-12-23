<p align="center">
  <img src="assets/icon.png" alt="undercraw-cookie-manager icon" width="160" height="160" />
</p>

<h1 align="center">undercraw-cookie-manager</h1>

<p align="center">
  A lightweight Manifest V3 browser extension for getting and setting cookies for specific URLs through a configurable local message bridge.
</p>

<p align="center">
  <sub>Built for trusted local development tools. Cookie values are credentials: keep the bridge private.</sub>
</p>

---

## Features

- Get cookies that apply to a specific URL.
- Set cookies with Chrome's supported cookie attributes.
- Receive complete cookie objects, including metadata.
- Keep a convenient serialized `name=value; ...` cookie string when needed.
- Customize GET, SET, and shared response event names per message.
- Correlate concurrent requests with `requestId`.
- Structured success and error responses.
- No dependencies, build step, or external server required.

## How it works

The extension injects a content script only into `http://localhost:3000/*`.

1. Your local app sends a `UCM_GET` or `UCM_SET` message with `window.postMessage`.
2. The content script validates the message origin and forwards it to the extension service worker.
3. The service worker calls `chrome.cookies.getAll()` or `chrome.cookies.set()`.
4. The content script posts a correlated response back to the local page.

```text
Local app (localhost:3000)
       │
       │ UCM_GET / UCM_SET
       ▼
   content.js
       │ chrome.runtime.sendMessage
       ▼
  background.js
       │
       ├── chrome.cookies.getAll()
       └── chrome.cookies.set()
       │
       ▼
   content.js
       │ UCM_RESPONSE
       ▼
Local app (localhost:3000)
```

## Installation

1. Open `chrome://extensions` (or `edge://extensions`).
2. Enable **Developer mode**.
3. Select **Load unpacked**.
4. Choose this repository directory.
5. Open or refresh your app at `http://localhost:3000`.

No build step is required. Reload the extension and refresh the local app after changing its files.

## Quick start

### Get cookies for a URL

```js
const requestId = crypto.randomUUID();

function onMessage(event) {
  if (event.source !== window) return;
  if (event.data?.type !== "UCM_RESPONSE" || event.data.operation !== "GET") return;
  if (event.data.requestId !== requestId) return;

  window.removeEventListener("message", onMessage);

  const { success, cookies, cookieString, error } = event.data;

  if (!success) {
    console.error("Cookie manager:", error);
    return;
  }

  console.log("Cookie objects:", cookies);
  console.log("Cookie header value:", cookieString);
}

window.addEventListener("message", onMessage);

window.postMessage({
  type: "UCM_GET",
  requestId,
  url: "https://example.com/",
  options: {
    name: "session"
  }
}, window.location.origin);
```

A successful GET response contains both the full cookie objects and a serialized cookie string:

```js
{
  type: "UCM_RESPONSE",
  operation: "GET",
  requestId: "your-request-id",
  success: true,
  cookies: [
    {
      name: "session",
      value: "abc123",
      domain: "example.com",
      path: "/",
      secure: true,
      httpOnly: true,
      sameSite: "lax"
    }
  ],
  cookieString: "session=abc123",
  error: null
}
```

### Set a cookie for a URL

```js
const requestId = crypto.randomUUID();

function onMessage(event) {
  if (event.source !== window) return;
  if (event.data?.type !== "UCM_RESPONSE" || event.data.operation !== "GET") return;
  if (event.data.requestId !== requestId) return;

  window.removeEventListener("message", onMessage);

  if (!event.data.success) {
    console.error("Cookie manager:", event.data.error);
    return;
  }

  console.log("Cookie created or updated:", event.data.cookie);
}

window.addEventListener("message", onMessage);

window.postMessage({
  type: "UCM_SET",
  requestId,
  url: "https://example.com/",
  cookie: {
    name: "session",
    value: "abc123",
    path: "/",
    secure: true,
    httpOnly: true,
    sameSite: "lax",
    expirationDate: Math.floor(Date.now() / 1000) + 3600
  }
}, window.location.origin);
```

The response is sent only after Chrome finishes the cookie operation. It includes the resulting cookie object.

## Promise helper

This helper supports both operations, custom event names, and concurrent calls:

```js
const DEFAULT_EVENTS = {
  get: "UCM_GET",
  set: "UCM_SET",
  response: "UCM_RESPONSE"
};

function cookieManagerRequest(operation, payload, events = {}) {
  const names = { ...DEFAULT_EVENTS, ...events };
  const requestId = crypto.randomUUID();
  const requestType = operation === "get" ? names.get : names.set;
  const responseType = names.response;

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      window.removeEventListener("message", onMessage);
      reject(new Error("Cookie manager request timed out"));
    }, 10000);

    function onMessage(event) {
      if (event.source !== window) return;
      if (event.data?.type !== responseType) return;
      if (event.data.operation !== operation.toUpperCase()) return;
      if (event.data.requestId !== requestId) return;

      clearTimeout(timeout);
      window.removeEventListener("message", onMessage);

      if (!event.data.success) {
        reject(new Error(event.data.error || "Cookie manager request failed"));
        return;
      }

      resolve(event.data);
    }

    window.addEventListener("message", onMessage);

    window.postMessage({
      ...payload,
      type: requestType,
      requestId,
      events
    }, window.location.origin);
  });
}

// Get
const result = await cookieManagerRequest("get", {
  url: "https://example.com/",
  options: { name: "session" }
});

// Set
const updated = await cookieManagerRequest("set", {
  url: "https://example.com/",
  cookie: {
    name: "theme",
    value: "dark",
    path: "/",
    secure: true,
    sameSite: "lax"
  }
});
```

## Custom event names

Event names can be overridden on each request. The defaults remain available for requests that do not provide custom names.

```js
const events = {
  get: "MY_COOKIE_GET",
  set: "MY_COOKIE_SET",
  response: "MY_COOKIE_RESULT"
};

const result = await cookieManagerRequest("get", {
  url: "https://example.com/"
}, events);
```

All three event names must be strings containing uppercase letters, numbers, and underscores, and must start with a letter. Names are limited to 64 characters.

## API reference

### GET request

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `type` | `string` | Yes | `UCM_GET` by default, or the configured `events.get`. |
| `requestId` | `string` | No | Correlation ID returned unchanged. An ID is generated when omitted. |
| `url` | `string` | Yes | Absolute HTTP or HTTPS URL used to select matching cookies. |
| `options` | `object` | No | Optional filters supported by `chrome.cookies.getAll`. |
| `events` | `object` | No | Optional custom event names. |

Supported GET options:

- `name`
- `domain`
- `path`
- `secure`
- `session`
- `storeId`
- `partitionKey`

### SET request

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `type` | `string` | Yes | `UCM_SET` by default, or the configured `events.set`. |
| `requestId` | `string` | No | Correlation ID returned unchanged. An ID is generated when omitted. |
| `url` | `string` | Yes | Absolute HTTP or HTTPS URL that determines the cookie's default host and security context. |
| `cookie` | `object` | Yes | Cookie name, value, and optional attributes. |
| `events` | `object` | No | Optional custom event names. |

Supported SET cookie attributes:

| Attribute | Type | Description |
| --- | --- | --- |
| `name` | `string` | Cookie name. Required. |
| `value` | `string` | Cookie value. Required. |
| `domain` | `string` | Cookie domain. Defaults to the URL host. |
| `path` | `string` | Cookie path. |
| `secure` | `boolean` | Restrict the cookie to secure schemes. |
| `httpOnly` | `boolean` | Prevent access from page JavaScript. |
| `sameSite` | `string` | `no_restriction`, `lax`, `strict`, or `unspecified`. |
| `expirationDate` | `number` | Expiration time in seconds since the Unix epoch. |
| `storeId` | `string` | Cookie store identifier. |
| `sameParty` | `boolean` | SameParty cookie attribute where supported. |
| `partitionKey` | `object` | Cookie partition key where supported. |

The extension passes supported attributes to Chrome's Cookies API. Browser validation still applies. For example, `SameSite=None` generally requires `secure: true`.

### Responses

GET success:

```js
{
  type: "UCM_RESPONSE",
  operation: "GET",
  requestId: "get-1",
  success: true,
  cookies: [],
  cookieString: "",
  error: null
}
```

SET success:

```js
{
  type: "UCM_RESPONSE",
  operation: "SET",
  requestId: "set-1",
  success: true,
  cookie: {},
  error: null
}
```

Error:

```js
{
  type: "UCM_RESPONSE",
  operation: "SET",
  requestId: "set-1",
  success: false,
  error: "invalid_url"
}
```

Possible errors include `invalid_url`, `unsupported_url_protocol`, `invalid_options`, `invalid_cookie`, `invalid_cookie_name`, `invalid_cookie_value`, `cookie_not_set`, and Chrome runtime/API error messages.

## Permissions and security

| Manifest permission | Purpose |
| --- | --- |
| `cookies` | Read and set browser cookies through the extension API. |
| `<all_urls>` | Allow cookie operations for URLs beyond the local app's origin. |
| `http://localhost:3000/*` | Restrict content-script injection to the configured local app. |

**Treat cookie data as authentication credentials.** This extension can access HttpOnly cookies and other sensitive cookie metadata through the privileged extension API.

- Only use the bridge with a local application you control.
- Do not expose the local app or its bridge to untrusted users or network interfaces.
- Do not log, publish, or send cookie values to third parties.
- The content script accepts messages only from the configured localhost origin and the same window.
- Change the content-script match and `ALLOWED_ORIGIN` together if you use another local origin.

The extension does not store or transmit cookies to a remote service. Cookie operations are performed locally by the browser.

## Project structure

```text
.
├── assets/
│   ├── icon.png
│   └── logo.png
├── background.js
├── content.js
├── manifest.json
└── README.md
```

## Development

- **Platform:** Chrome Extension Manifest V3.
- **Language:** Vanilla JavaScript.
- **Dependencies:** None.
- **Build:** Not required.

After editing the extension, reload it from `chrome://extensions` and refresh the local app tab.

For API details, see the [Chrome Cookies API documentation](https://developer.chrome.com/docs/extensions/reference/api/cookies).
