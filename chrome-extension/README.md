# SoundCloud → Volumio (Chrome extension)

Hands your soundcloud.com login over to the [SoundCloud plugin for Volumio](../README.md#signing-in) with one click, so you don't have to copy cookies by hand.

Requires the SoundCloud plugin 2.3.0 or later.

## Install (no Chrome Web Store needed)

1. Download this folder (or the extension zip from a release) and unzip it to a folder you keep.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose this folder.
5. Pin the extension: puzzle piece in the toolbar > pin icon.

Works the same in Edge and Brave. The extension stays installed after restarting the browser but is not updated automatically: replace the folder and click the reload icon on `chrome://extensions`.

## Use

1. Sign in on soundcloud.com.
2. Click the extension's icon.
3. Enter the Volumio address shown in the plugin settings (for example `http://volumio.local` or `http://192.168.1.50`) and click **Save**. Chrome asks once for permission to contact that address.
4. Click **Send login to Volumio**.

With **Hand the login over** checked (default), the extension removes the browser's copy of the tokens it sent and reloads open SoundCloud tabs. SoundCloud's refresh token can only be used once, so the browser and Volumio must not keep the same login. soundcloud.com then signs the browser in again by itself with a new, separate login, so you normally stay signed in.

## Permissions

- `cookies` + `https://*.soundcloud.com/*`: read soundcloud.com cookies (including the HttpOnly `oauth_refresh_token`) and remove the handed-over ones.
- Access to the Volumio address you enter (asked for at runtime).
- `storage`: remembers the Volumio address.

The cookies are sent only to the Volumio address you enter (`POST /api/v1/pluginEndpoint`). Volumio itself has no authentication, so anyone on your network can use that endpoint, just like the rest of Volumio.
