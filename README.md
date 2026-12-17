<div align="center">

# Handnote Sheet (필기결)

**A local-first PWA that turns rough handwritten notes, PDFs, and quick text memos into clean visual summary sheets**

**English** · [한국어](README.ko.md)

[![macOS](https://img.shields.io/badge/macOS-Homebrew%20Ready-16263E?style=flat-square)](https://github.com/KimseungMoo/homebrew-tap)
[![PWA](https://img.shields.io/badge/iPadOS-Add%20to%20Home%20Screen-C83E2B?style=flat-square)](#add-to-ipad-home-screen)
[![Local First](https://img.shields.io/badge/Network-Loopback%20%2B%20Tailscale%20Only-2E6B52?style=flat-square)](#security-and-privacy)

<br />

![Handnote Sheet input workspace and live 5-theme preview](docs/images/en/01-input-workspace.png)

</div>

---

## Why Handnote Sheet?

Quick notes written on an iPad or paper are fast to capture, but hard to review later. **Handnote Sheet** runs locally on your Mac and turns multiple handwritten photos, multi-page PDFs, and plain text memos into structured visual summary sheets with auto-generated vector diagrams.

- **No accounts, no cloud backend**: Runs directly on your Mac and stays reachable from your iPad over Tailscale.
- **Live preview of 5 sheet layouts before generating**: Compare Fountain Pen Research Notes, Blueprint Architecture, Editorial Book Spread, Highlighter Sketchnote, and iPad Dark Slate right on the input screen.
- **Subscription AI CLIs and direct API keys**: Connect locally logged-in subscription CLIs (Antigravity, Claude Code, Codex) without API keys, or call Gemini, Anthropic Claude, and OpenAI-compatible endpoints directly from the browser.
- **Per-sheet review, page exclusion, and export**: Switch themes per sheet, toggle diagrams on or off, regenerate with revision notes, exclude unwanted pages right from the tab bar or download checklist, and export to **merged PDF (default), separate PDFs, or PNG**.

---

## Screenshots

<table>
  <tr>
    <td width="50%">
      <strong>Review Workspace (v1 Fountain Pen Notes)</strong><br />
      <sub>Cornell cue margin, auto-generated SVG diagram, one-click tab exclude, and export page checklist</sub>
      <br /><br />
      <img src="docs/images/en/03-review-v1.png" alt="Review workspace in v1 Fountain Pen theme" />
    </td>
    <td width="50%">
      <strong>Review Workspace (v5 iPad Dark Slate)</strong><br />
      <sub>Dark slate theme tuned for evening review on iPad, showing an excluded page state</sub>
      <br /><br />
      <img src="docs/images/en/04-review-v5.png" alt="Review workspace in v5 Dark Slate theme" />
    </td>
  </tr>
  <tr>
    <td colspan="2">
      <strong>Flexible Model Connection (Subscription CLIs + API Keys)</strong><br />
      <sub>Switch freely between local subscription CLIs (Antigravity, Claude, Codex) and browser API keys (Gemini, Claude, OpenAI-compatible)</sub>
      <br /><br />
      <img src="docs/images/en/02-model-settings.png" alt="AI model connection settings modal" />
    </td>
  </tr>
</table>

### 5 Summary Sheet Layouts

| ID | Layout Name | Style |
| :---: | --- | --- |
| **v1** | Fountain Pen Research Notes *(default)* | Warm paper stock, left cue column, calm study-note hierarchy |
| **v2** | Blueprint Architecture Sheet | Drafting grid with numbered pins for technical comparisons and flows |
| **v3** | Editorial Book Spread | Magazine-style columns and crisp reading typography |
| **v4** | Highlighter Study Sketchnote | Highlighted key terms paired with hand-drawn diagram accents |
| **v5** | iPad Dark Slate | Low-glare dark slate surface with high-contrast accents |

---

## Quick Install (macOS)

### Option 1: Install via Homebrew in 30 seconds *(recommended)*

No Node.js or build toolchain required. Includes background auto-start on login via `brew services`.

```bash
brew install KimseungMoo/tap/handnote-sheet
brew services start handnote-sheet
handnote-sheet open
```

- Default URL: `http://127.0.0.1:18765/`
- Update: `brew upgrade handnote-sheet && brew services restart handnote-sheet`
- Stop and uninstall:
  ```bash
  brew services stop handnote-sheet
  brew uninstall handnote-sheet
  ```

### Option 2: One-line script install *(no Git required, includes Spotlight launcher)*

If you have Node.js installed and want to build from source plus install `~/Applications/필기결.app`:

```bash
curl -fL https://github.com/KimseungMoo/handnote-sheet/archive/refs/heads/main.tar.gz | tar -xz \
  && cd handnote-sheet-main \
  && bash install.sh
```

- Deploys static assets to `~/Library/Application Support/handnote-sheet/site` and registers a `LaunchAgent` that auto-starts at login. You can delete the downloaded folder afterward.
- Optional flags: `bash install.sh --port 19000` (custom port), `bash install.sh --no-open` (skip auto-opening browser)
- Uninstall: `bash uninstall.sh`

### Option 3: Git clone

```bash
git clone https://github.com/KimseungMoo/handnote-sheet.git
cd handnote-sheet
bash install.sh
```

To update later, run `git pull && bash install.sh`.

---

## Add to iPad Home Screen

Run Handnote Sheet on your Mac and open it from your iPad on the same [Tailscale](https://tailscale.com/) account. Adding it to your Home Screen launches it full-screen like a native iPad app.

![3-step guide to add Handnote Sheet to iPad Home Screen via Safari](docs/images/en/05-ipad-home-guide.svg)

1. **Find your Mac's Tailscale IP**: Run `tailscale ip -4` on your Mac (e.g. `100.x.x.x`). MagicDNS (`http://<hostname>.ts.net:18765/`) also works.
2. **Open in iPad Safari**: Visit `http://<Mac-Tailscale-IP>:18765/`.
3. **Tap the Share button**: Tap the Share icon (square with upward arrow) in Safari's top toolbar.
4. **Add to Home Screen**: Scroll down, tap **Add to Home Screen**, confirm the name, and tap **Add**.
5. **Use alongside your note app**: Open the icon from your Home Screen and pair it in Split View with GoodNotes, Notes+, or Apple Notes to drag images or PDFs straight in.

> [!TIP]
> If you want iPadOS Safari's native Share Sheet (to send exported PDFs directly to another app over HTTPS), expose the local port with Tailscale Serve on your Mac:
> ```bash
> tailscale serve --bg --https=8443 http://127.0.0.1:18765
> ```
> Then open `https://<your-magicdns-domain>:8443/` on your iPad and add that URL to your Home Screen.

---

## Connecting AI Models

Open **Model Settings** in the top-right corner to switch between two connection modes at any time.

### 1. Subscription AI (Local CLI Bridge)

Calls subscription CLIs already logged in on your Mac without needing API keys.

| Provider | Local CLI | Notes |
| --- | :---: | --- |
| **Antigravity** | `agy` | Auto-detects available models (Gemini and Claude pools) |
| **Claude** | `claude` | Claude Code CLI (`sonnet`, `opus`, `haiku`) |
| **Codex** | `codex` | ChatGPT Codex CLI (`gpt-5.4`, `gpt-5.4-mini`, `o3`, native image input) |

### 2. Direct API Keys

Calls model APIs directly from the browser. Keys stay only in your browser (`localStorage` or `sessionStorage` cleared when closing the tab).

- **Google Gemini** (`gemini-2.5-flash`, `gemini-2.5-pro`, etc.)
- **Anthropic Claude** (`claude-sonnet-4-20250514`, `claude-opus-4-20250514`, etc.)
- **OpenAI-compatible** (`gpt-4.1-mini`, `gpt-4.1`, `gpt-4o`, or OpenRouter HTTPS endpoints)

---

## Security and Privacy

- **Trusted interfaces only**: `scripts/local_server.py` allows connections only from loopback (`127.0.0.1`, `::1`) and verified Tailscale interfaces (`100.64.0.0/10`, `fd7a:115c:a1e0::/48`). Regular Wi-Fi/LAN traffic is blocked.
- **CSRF and DNS rebinding protection**: `/api/subscription/*` enforces allowed `Host` headers, Same-Origin `Origin` checks, `application/json` Content-Type, and concurrency limits (max 2 active calls).
- **Ephemeral image handling**: Uploaded handwriting images used by local CLI bridges are written to an isolated temporary directory and deleted immediately after each response.

---

## Development and Testing

```bash
npm install
npm run dev
```

Run unit tests and production build:

```bash
npm test
npm run build
python3 -m unittest discover -s scripts -p 'test_*.py' -v
```
