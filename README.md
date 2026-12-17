<a href='https://ko-fi.com/C0C5RGOOP' target='_blank'><img height='36' style='border:0px;height:36px;' src='https://storage.ko-fi.com/cdn/kofi2.png?v=3' border='0' alt='Buy Me a Coffee at ko-fi.com' /></a>

# SoundCloud plugin for Volumio

Volumio plugin for browsing and playing SoundCloud content.

### Playback

The plugin uses `vlc` and `mpv` for playback. This functionality is provided by the [volumio-ext-players](https://github.com/patrickkfkan/volumio-ext-players) module.

Support for different stream formats

| Codec     | Protocol  | Bitrate   | Supported     | Remarks       |
|-----------|-----------|-----------|---------------|---------------|
| AAC       | HLS       | 160 kbps  | Yes           |               |
| Opus      | HLS       | 64 kbps   | Yes           |               |
| MP3       | HTTP      | 128 kbps  | Yes           |               |
| MP3       | HLS       | 128 kbp   | Partial       | Plays, but seeking will terminate playback.   |

High-quality streams (AAC 256kbps) available with Go+ accounts are not supported, but you can enable "Log Transcodings" in plugin settings and send me Volumio logs so I could see if they can be supported.

DRM-ed streams are not supported at all.

### Installing or updating

From 2.3.2 on, Volumio does not need to be restarted after installing or updating the plugin. Volumio keeps loaded plugin code in Node's module cache and never clears it, so earlier versions kept running the old code until a restart (with an empty settings page as a symptom). The plugin's entry point (`dist/loader.js`) now clears the plugin's own modules from that cache each time Volumio loads it.

Installing from a zip file without the web interface (for example `curl -F "file=@volumio-soundcloud-x.y.z.zip" http://volumio.local/plugin-upload`) registers the plugin as **disabled**: Volumio shows its "Enable plugin" question only in the web interface. Turn SoundCloud on under Plugins > Installed plugins afterwards.

Note that uninstalling a plugin in Volumio also removes its settings, so you need to sign in again after uninstall + install.

### Signing in

Without signing in you can browse, search and play public content. Signing in gives access to your library, likes, feed and play history.

The plugin's settings page shows the current status (who is signed in, when the login is renewed next) and has step-by-step help behind the ⓘ icons.

SoundCloud's website keeps the login in two cookies: `oauth_token` (a JWT that expires within a day) and `oauth_refresh_token` (HttpOnly; used once to get a new `oauth_token` together with a new refresh token). The plugin needs both, and then renews the login by itself shortly before it expires.

#### With the Chrome extension (recommended)

The [`chrome-extension`](chrome-extension) folder contains a small extension that hands the login over with one click. Only an extension can read `oauth_refresh_token`, since it is HttpOnly.

1. Install it (no Chrome Web Store needed): download the `chrome-extension` folder, open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose the folder. Works the same in Edge and Brave.
2. Sign in on soundcloud.com as usual.
3. Click the extension's icon, enter the Volumio address shown in the plugin settings and click **Save** (Chrome asks once for permission to contact that address).
4. Click **Send login to Volumio**.

By default the extension then removes the browser's copy of the two tokens and reloads open SoundCloud tabs. Reason: the refresh token can only be used once, so the browser and Volumio must not share the same login. soundcloud.com then creates a new, separate login for the browser from its own session (`connect_session`), so you normally stay signed in, and Volumio and the browser each renew their own login (verified Dec 2026).

The extension sends only the login cookies and the few cookies play history needs to the plugin (`POST /api/v1/pluginEndpoint`, endpoint `soundcloud`) and nowhere else. It asks for an extra confirmation before using an address outside your local network, remembers which Volumio device it was first used with, and refuses to send if the address later answers as a different device until you confirm. The plugin recognizes the access token by name (`oauth_token`) or by its content (a SoundCloud JWT) and the refresh token by name, falling back to SoundCloud-looking HttpOnly cookies, so a renamed cookie does not break it.

#### Manually

1. Open a **private/incognito window**, go to soundcloud.com and sign in.
2. Open DevTools (F12) > **Application** (Firefox: **Storage**) > **Cookies** > `https://soundcloud.com`.
3. Copy the values of `oauth_token` and `oauth_refresh_token` into the fields with the same names under **Sign in manually** in the plugin settings, and click **Save login**.
4. **Close the private window without logging out.**

Why a private window: the refresh token can only be used once. If your normal browser session keeps running, it renews with the same refresh token sooner or later, and one of the two (browser or Volumio) loses the login. Logging out ends the session, so Volumio loses it too.

Optional, for "Add to play history": in DevTools > **Network**, reload the page, click the first request (`soundcloud.com`), and copy the whole value of the **Cookie** request header into the **Cookie** field. The Chrome extension fills this in automatically.

If SoundCloud rejects the refresh token (for example after logging out on all devices or changing your password), Volumio shows a notice; sign in again.

### Forks and links

The settings page links ("Source code and documentation", "Get the extension", "Step-by-step guide") are built from `repository` in `package.json`, using the repository's default branch (`HEAD`). Whoever builds a package sets it: a fork's own releases point to the fork, the official package to the official repository. For a fork, make sure its default branch contains this README and the `chrome-extension` folder (or change the default branch on GitHub); set `repository` back to the upstream repository in a pull request.

The settings page also shows the version, the repository and whether the plugin was installed from a zip file (Volumio marks those as manually installed) or from the plugin store.

### Security notes

These measures remove the easy, passive ways to get at your SoundCloud login. They cannot make Volumio itself secure: anyone on your network can control Volumio, and even install a plugin of their own through the unauthenticated plugin upload, which runs its install script as root. **Your network is the real boundary** - keep Volumio away from guest and IoT networks (for example in its own VLAN that only your own devices can reach).

- **Saved tokens are never sent to the browser.** Volumio's API has no authentication and allows requests from any origin, so anything on the settings page can be read by any device on your network (and possibly by web pages you visit). The sign-in fields therefore stay empty and only show the last characters of what is saved; leaving a field empty keeps the saved value. Entering a new `oauth_token` replaces the saved token pair.
- **Only what is needed is stored:** `oauth_token`, `oauth_refresh_token`, and for "Add to play history" `sc_anonymous_id`, `sc_session`, `sc_tracking_user_id` and `datadome`. Other cookies - including `connect_session`, which can create new logins - are dropped, also from configs saved by earlier versions.
- **Renewal** only talks to `https://secure.soundcloud.com/oauth/token`. Token values are never logged.
- **The REST endpoint** (`/api/v1/pluginEndpoint`, endpoint `soundcloud`) accepts a login but never returns one. Like the rest of Volumio's API it is unauthenticated: devices on your network can replace or remove the login, but not read it.
- **Traffic between browser and Volumio is plain HTTP**, as for all of Volumio. Use a network you trust; using Volumio's IP address (with a DHCP reservation) instead of `volumio.local` avoids name spoofing.
- **Tokens are stored in plain text** in `/data/configuration/music_service/soundcloud/config.json`. Keep SSH off or change Volumio's default SSH password.
- **If you suspect the login was copied:** on SoundCloud, log out on all devices (or change the password), then sign in again. Because refresh tokens are single-use, someone using a copied refresh token makes Volumio's next renewal fail, which shows up as "rejected" in the status.

### Changelog

2.3.6
- Settings: "Source code and documentation" with version, repository and install channel (zip file or plugin store). Links follow `repository` in `package.json` and the repository's default branch, so forks and the official package link to their own repository.
- README: security notes say that the network is the real boundary; how forks set their links.

2.3.5
- Security: saved tokens are no longer included in the settings page data (readable by anyone on the network); fields stay empty with a "saved (ends with …)" hint, empty fields keep the saved values, a new oauth_token replaces the pair.
- Security: only the login and the four cookies play history needs are stored; other cookies (e.g. `connect_session`) are dropped, also from existing configs. Refresh token fallback candidates are limited to SoundCloud-looking cookie names.
- Chrome extension 1.1.0: sends only the relevant cookies; extra confirmation for addresses outside the local network; remembers the Volumio device id and refuses to send to a different device until confirmed.
- README: security notes.

2.3.4
- Settings help: describe the hand-over correctly – the browser normally stays signed in with a new, separate login (verified: Volumio's refresh still works after the browser re-signs in). Chrome extension 1.0.3 uses the same wording.

2.3.3
- Renew logins whose `oauth_token` is not a JWT (SoundCloud still issues the older `2-…` tokens to some accounts; they expire too, but carry no expiry). The expiry is taken from the cookie (sent by the Chrome extension 1.0.2) or from the token endpoint's `expires_in`; if unknown, the plugin refreshes after a minute to learn it, and assumes 6 hours if the endpoint does not say.
- Only one plugin instance is active at a time: Volumio keeps uninstalled plugin instances in memory, so a new instance stops a previous one that is still active, and two refreshers never race for the same single-use refresh token.
- README: a plugin installed with curl is registered as disabled; turn it on in the plugin list.

2.3.2
- No Volumio restart needed after installing or updating the plugin: new entry point `dist/loader.js` clears the plugin's modules from Node's module cache before loading them.

2.3.1
- Recognize the SoundCloud access token also when the JWT has no `client_id` claim (the web player treats it as optional): `oauth_token` by name first, else a JWT with `exp` and `client_id` or a soundcloud issuer/subject/audience. Chrome extension 1.0.1 does the same, so it no longer reports "not signed in" for such logins.
- Chrome extension: tells you when it has no site access to soundcloud.com, and when the browser's login has expired; mentions restarting Volumio when the plugin does not answer.
- README: restart Volumio after installing or updating the plugin.

2.3.0
- Chrome extension (`chrome-extension` folder) that hands the soundcloud.com login over to Volumio with one click, including the HttpOnly refresh token.
- REST endpoint `soundcloud` for the extension (`ping`, `setCredentials`).
- Cookie names are no longer relied on for logins received from the extension: the access token is recognized as a SoundCloud JWT, refresh token candidates are tried in turn if the first is rejected.
- Settings page: account status (who is signed in, next renewal, errors), "Renew login now" and "Sign out" buttons, sign-in sections for the extension and for manual sign-in with step-by-step help, the Volumio address to enter in the extension. Swedish translation of the new texts.

2.2.0
- Sign-in adapted to SoundCloud's current login: `oauth_token` is now a JWT that expires within a day, renewed with the single-use `oauth_refresh_token`. The plugin now renews the token by itself shortly before it expires and stores the rotated refresh token.
- Settings: the Access Token / Cookie choice is replaced by two fields named after the cookies (`oauth_token`, `oauth_refresh_token`) and an optional Cookie field, only needed for "Add to play history". A whole Cookie header can be pasted instead; the tokens are taken from it.
- Existing 2.1.0 configs are converted automatically.

2.1.0
- Use `vlc` and `mpv` for playback + remove `longStreamFormat` config option. Primary streams are now HLS+AAC which play fine (with seeking) even for lengthy ones.
- Add `cookie` config option, now required for "Add to play history" functionality.
- Add charts and feed to browseable content.

2.0.0
- Release for Bookworm-based Volumio

1.0.3
- Fix longer tracks cutting off early at 30-40 minutes into playback

1.0.2
- Fix plugin crash due to error in obtaining SoundCloud client ID

1.0.1
- Add library item filter
- Minor UI changes and bug fixes

1.0.0
- Migrate to TypeScript
- Add support for access to private resources through access token

0.1.5
- [Fixed] Manifest UI detection broken by Volumio commit [db5d61a](https://github.com/volumio/volumio3-backend/commit/db5d61a50dacb60d5132238c7f506f0000f07e07)

0.1.4
- [Fixed] Adding current song to playlist / favorites in Playback view
- [Changed] Because of fix above, track info now shows bitrate instead of bit depth and sample rate
- [Added] Go To Album / Artist*
- [Changed] Use plain text titles if Manifest UI is enabled

*&nbsp;Go To Album has the following behavior:
- Shows the album or playlist (non-system type) from which current track was originally selected; or
- Shows the track's artist, if the track was not selected from an album or playlist

0.1.3
- [Fixed] Translations

0.1.2
- [Changed] Minor change to loading of translations

0.1.1
- [Changed] Update plugin for Volumio 3

0.1.0a-20210103
- [Change] Update soundcloud-fetch module (fixes track ordering)
- [Fix] Strip newline characters from MPD tags that could cause error

0.1.0a
- Initial release
