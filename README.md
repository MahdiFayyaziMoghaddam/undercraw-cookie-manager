<p align="center">
  <img src="assets/icon.png" alt="undercraw-cookie-manager icon" width="160" height="160" />
</p>

<h1 align="center">undercraw-cookie-manager</h1>

A lightweight Manifest V3 browser extension for getting and setting cookies for specific URLs through a local `window.postMessage` bridge.

It lets a local web application (served at `http://localhost:3000`) read and set browser cookies for any URL by sending `window.postMessage` messages to an extension content script, which forwards them to a background service worker that uses the Chrome Cookies API.

No build step or dependencies are required.

## Table of contents

- [Installation](#installation)
- [How it works](#how-it-works)
- [API](#api)
  - [Get cookies](#get-cookies)
  - [Set cookies](#set-cookies)
  - [Supported cookie attributes](#supported-cookie-attributes)
  - [Custom event names](#custom-event-names)
- [Permissions and security](#permissions-and-security)
- [Project structure](#project-structure)
- [Local testing and troubleshooting](#local-testing-and-troubleshooting)
- [License](#license)

## Installation

1. Open `chrome://extensions` (or `edge://extensions`).
2. Enable **Developer mode**.
3. Select **Load unpacked** and choose this repository directory.
4. Open or refresh your app at `http://localhost:3000`.

No build step or dependencies are required.

## How it works

1. Your local app at `http://localhost:3000` sends a `window.postMessage` request (e.g. `{ type: "UCM_GET", url: "https://example.com/" }`) to its own window.
2. The extension's content script (`content.js`) listens for messages originating from `http://localhost:3000` and forwards them to the background service worker via `chrome.runtime.sendMessage`.
3. The background service worker (`background.js`) validates the request and calls the Chrome Cookies API (`chrome.cookies.getAll` / `chrome.cookies.set`).
4. The result is sent back through the same chain and delivered to your app as a `window.postMessage` response on the configured response event name (`UCM_RESPONSE` by default).

All cookie operations are local to the browser. The extension never stores or transmits cookies.

## API

The content script only accepts messages from the same window and from the origin `http://localhost:3000`.

### Get cookies

Send:

```js
window.postMessage(
  {
    type: "UCM_GET",
    url: "https://example.com/"
  },
  window.location.origin
);
```

Successful response:

```js
{
  type: "UCM_RESPONSE",
  operation: "GET",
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
  ]
}
```

`cookies` is an **array of cookie objects** returned by `chrome.cookies.getAll`. It is an empty array (`[]`) when the URL has no matching cookies.

Failed response:

```js
{
  type: "UCM_RESPONSE",
  operation: "GET",
  error: "invalid_url"
}
```

### Set cookies

Send an array of cookie objects. Each object must include `name` and `value`.

```js
window.postMessage(
  {
    type: "UCM_SET",
    url: "https://example.com/",
    cookies: [
      {
        name: "session",
        value: "abc123",
        path: "/",
        secure: true,
        httpOnly: true,
        sameSite: "lax"
      },
      {
        name: "theme",
        value: "dark",
        path: "/"
      }
    ]
  },
  window.location.origin
);
```

Successful response:

```js
{
  type: "UCM_RESPONSE",
  operation: "SET",
  error: null
}
```

Failed response:

```js
{
  type: "UCM_RESPONSE",
  operation: "SET",
  error: "invalid_cookie"
}
```

The SET response is sent after all requested cookie operations complete. If any operation fails, the response contains the error string.

### Supported cookie attributes

| Attribute | Required | Description |
|-----------|----------|-------------|
| `name` | Yes | Cookie name. |
| `value` | Yes | Cookie value. |
| `domain` | No | Cookie domain. |
| `path` | No | Cookie path (defaults to `/`). |
| `secure` | No | Send only over HTTPS. |
| `httpOnly` | No | Inaccessible to JavaScript. |
| `sameSite` | No | `lax`, `strict`, or `none`. |
| `expirationDate` | No | Expiry as a Unix timestamp in seconds. |
| `storeId` | No | Cookie store ID. |
| `sameParty` | No | SameParty attribute. |
| `partitionKey` | No | Partition key for partitioned cookies. |

The extension uses Chrome's Cookies API, so browser validation and restrictions still apply. For example, `SameSite=None` generally requires `secure: true`.

### Custom event names

You can override event names by including an `events` object in a request:

```js
window.postMessage(
  {
    type: "MY_COOKIE_GET",
    url: "https://example.com/",
    events: {
      get: "MY_COOKIE_GET",
      set: "MY_COOKIE_SET",
      response: "MY_COOKIE_RESPONSE"
    }
  },
  window.location.origin
);
```

The response uses the configured response event name. Event names must start with an uppercase letter and contain only uppercase letters, numbers, and underscores, up to 64 characters.

The content script matches the request `type` against `events.get` / `events.set` and translates it internally to `UCM_GET` / `UCM_SET` for the background service worker. From the page's perspective, the request type and the response type are both customizable.

## Permissions and security

- `cookies`: read and set browser cookies through the extension API.
- `<all_urls>`: allow cookie operations for arbitrary HTTP and HTTPS URLs.
- `http://localhost:3000/*`: restrict content-script injection to the local app.

Cookie values are authentication credentials. Use this bridge only with a local application you control. Do not expose it to untrusted users, log cookie values, or transmit them to third parties.

The extension does not store cookies or send them to a remote service. Operations are performed locally by the browser.

## Project structure

```text
.
├── .gitignore
├── LICENSE
├── README.md
├── assets/
│   └── logo.png
├── background.js
├── content.js
└── manifest.json
```

- `manifest.json` — Extension manifest (Manifest V3).
- `background.js` — Service worker that talks to the Chrome Cookies API.
- `content.js` — Content script bridging `window.postMessage` and `chrome.runtime.sendMessage`.
- `assets/logo.png` — Extension icon (used by `manifest.json`).
- `LICENSE` — MIT license.
- `.gitignore` — Ignored OS/editor/build artifacts.

## Local testing and troubleshooting

**Load the extension**
- Open `chrome://extensions`, enable Developer mode, click "Load unpacked", and select this repository folder.

**Send a test request from your app**
- Serve a page at `http://localhost:3000` and run the GET example in the browser console. You should see a `UCM_RESPONSE` message posted back to the window.

**Common issues**
- No response: confirm your page is served from exactly `http://localhost:3000` and the extension is loaded and enabled.
- `invalid_url`: the `url` must be a valid `http:` or `https:` URL.
- `invalid_cookie`: the `cookies` array entries must be objects with `name` and `value`.
- Extension icons missing: confirm `assets/logo.png` is present.

For API details, see the [Chrome Cookies API documentation](https://developer.chrome.com/docs/extensions/reference/api/cookies).

## License

[MIT](LICENSE)

