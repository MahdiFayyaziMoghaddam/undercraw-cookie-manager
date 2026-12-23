<p align="center">
  <img src="assets/icon.png" alt="undercraw-cookie-manager icon" width="160" height="160" />
</p>

<h1 align="center">undercraw-cookie-manager</h1>

A lightweight Manifest V3 browser extension for getting and setting cookies for specific URLs through a local `window.postMessage` bridge.

## Installation

1. Open `chrome://extensions` (or `edge://extensions`).
2. Enable **Developer mode**.
3. Select **Load unpacked** and choose this repository directory.
4. Open or refresh your app at `http://localhost:3000`.

No build step or dependencies are required.

## API

The content script listens only to messages from the same window and the configured origin, `http://localhost:3000`.

### Get cookies

Send:

```js
window.postMessage({
  type: "UCM_GET",
  url: "https://example.com/"
}, window.location.origin);
```

Successful response:

```js
{
  type: "UCM_RESPONSE",
  operation: "GET",
  cookies: "session=abc123; theme=dark"
}
```

Failed response:

```js
{
  type: "UCM_RESPONSE",
  operation: "GET",
  error: "invalid_url"
}
```

The `cookies` value is a serialized `name=value; ...` string. It is an empty string when the URL has no matching cookies.

### Set cookies

Send an array of cookie objects. Each object must include `name` and `value`.

```js
window.postMessage({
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
}, window.location.origin);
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

- `name` (required)
- `value` (required)
- `domain`
- `path`
- `secure`
- `httpOnly`
- `sameSite`
- `expirationDate` (Unix timestamp in seconds)
- `storeId`
- `sameParty`
- `partitionKey`

The extension uses Chrome's Cookies API, so browser validation and restrictions still apply. For example, `SameSite=None` generally requires `secure: true`.

## Custom event names

You can override event names by including an `events` object in a request:

```js
window.postMessage({
  type: "MY_COOKIE_GET",
  url: "https://example.com/",
  events: {
    get: "MY_COOKIE_GET",
    set: "MY_COOKIE_SET",
    response: "MY_COOKIE_RESPONSE"
  }
}, window.location.origin);
```

The response uses the configured response event name. Event names must start with an uppercase letter and contain only uppercase letters, numbers, and underscores, up to 64 characters.

## Permissions and security

- `cookies`: read and set browser cookies through the extension API.
- `<all_urls>`: allow cookie operations for arbitrary HTTP and HTTPS URLs.
- `http://localhost:3000/*`: restrict content-script injection to the local app.

Cookie values are authentication credentials. Use this bridge only with a local application you control. Do not expose it to untrusted users, log cookie values, or transmit them to third parties.

The extension does not store cookies or send them to a remote service. Operations are performed locally by the browser.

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

For API details, see the [Chrome Cookies API documentation](https://developer.chrome.com/docs/extensions/reference/api/cookies).
