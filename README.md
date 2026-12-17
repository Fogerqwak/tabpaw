<p align="center"><img src="assets/paw.svg" width="96" alt="tabpaw"></p>

# tabpaw

![demo](assets/demo.gif)

<sub>Illustrative demo with sample data.</sub>

Let an AI agent work in your own Firefox: read pages, find buttons, click, type, scroll, take screenshots. You see what it does, and you can take a tab back at any moment.

Think of the browser extension Claude has for Chrome, but for Firefox. I could not find a good one for Firefox, so I built this. It is a small WebExtension plus a local service and an MCP server, so it works with Claude Code, Claude Desktop or any other MCP client.

Unofficial. Claude is a trademark of Anthropic, PBC. This project is not made by, affiliated with or endorsed by Anthropic or Mozilla.

## What it looks like

When the agent works in a tab, the tab gets an orange frame and a banner at the top: "Agent is working in this tab" with a **Take back** button. An orange paw glides to each element, presses it and leaves a fading paw print, and text appears as if typed. In a background tab nobody is watching, so it skips the animation and works at full speed.

Your other tabs stay yours. The agent opens its own tabs in the background, and it works in one of your tabs only after you hand it over ("take this tab").

## How it works

```
MCP client (Claude Code, Claude Desktop...)
   │  stdio
tabpaw mcp
   │  HTTP, 127.0.0.1 only, shared token
tabpaw serve
   │  long-poll
Tabpaw extension in your Firefox ──► your tabs
```

The extension asks the local service for the next command, runs it in the tab and posts the result back. Every command has a 25 second limit, so one slow page never freezes the bridge.

## Install

Requirements: Firefox 115 or newer, Python 3.8+. No other dependencies.

1. **Get the code**

   ```bash
   git clone https://github.com/Fogerqwak/tabpaw.git
   cd tabpaw
   ```

2. **Run the service** (keep it running; a systemd unit is below)

   ```bash
   ./tabpaw serve
   ```

   On first run it creates a random token in `~/.config/tabpaw/token`.

3. **Build the extension** with your token baked in

   ```bash
   ./tabpaw build    # writes dist/tabpaw.xpi
   ```

4. **Load it into Firefox.** Release Firefox only installs extensions signed by Mozilla, so pick one:
   - **Quick try:** open `about:debugging`, then This Firefox, then Load Temporary Add-on, and choose `dist/tabpaw.xpi`. It stays until Firefox restarts.
   - **Developer Edition, Nightly or ESR:** set `xpinstall.signatures.required` to `false` in `about:config`, then in `about:addons` use Install Add-on From File.
   - **Release Firefox, permanently:** sign your own copy for free as an unlisted add-on with [web-ext](https://extensionworkshop.com/documentation/develop/web-ext-command-reference/#web-ext-sign) (`web-ext sign --channel=unlisted`, needs AMO API keys). Each copy holds its own token, so everyone signs their own build.
   - **Linux distro builds:** some distributions ship Firefox without the signing requirement. There you can copy the file into Firefox's own extensions folder as `tabpaw@tabpaw.local.xpi` (for example `/usr/lib64/firefox/browser/extensions/`) and restart Firefox.

5. **Check the connection**

   ```bash
   ./tabpaw call tabs
   ```

   You should see a list of your tabs.

6. **Add it to your MCP client**

   Claude Code:

   ```bash
   claude mcp add firefox -- /full/path/to/tabpaw/tabpaw mcp
   ```

   Claude Desktop (`claude_desktop_config.json`) or any other client:

   ```json
   {
     "mcpServers": {
       "firefox": { "command": "/full/path/to/tabpaw/tabpaw", "args": ["mcp"] }
     }
   }
   ```

### Keep the service running (systemd, user)

```ini
# ~/.config/systemd/user/tabpaw.service
[Unit]
Description=tabpaw: bridge between an AI agent and Firefox

[Service]
ExecStart=/full/path/to/tabpaw/tabpaw serve
Restart=on-failure

[Install]
WantedBy=default.target
```

```bash
systemctl --user enable --now tabpaw
```

## Tools

| Tool | What it does |
| --- | --- |
| `tabs` | lists tabs; `focused` is the one in front of you, `agent` means the agent may act in it |
| `take` | hands one of your tabs to the agent; `release: true` gives it back |
| `open` | opens a URL in a new background tab (or in an agent tab) and waits for it to load |
| `text` | title, URL and visible text of the page |
| `find` | buttons, links and fields, each with a short ref like `e12` |
| `click` | clicks by ref, CSS selector or coordinates |
| `type` | fills a field; `submit: true` sends the form |
| `key` | presses a key such as Enter or Escape |
| `scroll` | scrolls to an element or by a number of pixels |
| `screenshot` | JPEG of the visible tab (brings the tab to the front) |
| `js` | runs JavaScript in the page and returns the result |
| `back` | goes back in the tab's history |
| `close` | closes an agent tab |

The MCP server also tells the agent the house rules: act only in agent tabs, only read the rest, hand a tab back when done.

## Security

This gives an AI agent your real browser with your logins. Read the code before you use it; it is about 400 lines.

- The service listens on `127.0.0.1` only, and every request needs the token from `~/.config/tabpaw/token`.
- The built `.xpi` contains that token. Keep it to yourself and do not commit `dist/`.
- `js` and `click` can do anything you can do in a page. The take and release model keeps the agent out of your tabs by default, but it is a convention the agent follows, not a sandbox.
- Pages the agent reads may contain text written to trick it. Use an agent and client that treat page content as data, and keep an eye on the orange frame.

## Configuration

| Variable | Default | |
| --- | --- | --- |
| `TABPAW_PORT` | `8768` | port of the local service (rebuild the extension after changing it) |
| `TABPAW_HOME` | `~/.config/tabpaw` | where the token lives |

## License

MIT, see [LICENSE](LICENSE).
