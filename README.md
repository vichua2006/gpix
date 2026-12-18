<img width="1920" height="1280" alt="gpix" src="https://github.com/user-attachments/assets/20c0cd54-c9c1-4993-9741-59b85f9e8428" />

> [!NOTE]
> **Result:**
> 
> $$
\begin{align}
G_t^t &= -\frac{h'}{rh^2} - \frac{1}{r^2}\left(1 - \frac{1}{h}\right), \quad &(49) \notag\\
G_r^r &= \frac{f'}{rfh} - \frac{1}{r^2}\left(1 - \frac{1}{h}\right), \quad &(50) \notag\\
G_\theta^\theta = G_\varphi^\varphi &= \frac{1}{2\sqrt{fh}}\frac{d}{dr}\left(\frac{f'}{\sqrt{fh}}\right) + \frac{f'}{2rfh} - \frac{h'}{2rh^2}, \quad &(51) \notag\\
\end{align}
> $$

# gpix

Convert screenshots of equations to LaTeX with your Gemini or OpenAI API key.

## Features

- **Global Keyboard Shortcut**: `Ctrl+Shift+S` (Windows/Linux) or `Cmd+Shift+S` (macOS)
- **GPU-Accelerated Rendering**: WebGL-based overlay for smooth performance
- **DPI Scaling Support**: Automatic handling of Windows display scaling (100%, 125%, 150%, 200%, etc.)
- **Interactive Selection**: Drag to select region with visual feedback
- **ESC Cancellation**: Press ESC at any time to cancel

## Installation

Download the installer for your platform from [GitHub Releases](https://github.com/vichua2006/gpix/releases):

- **Windows:** run `gpix Setup x.x.x.exe`.
- **macOS:** choose `gpix-x.x.x-arm64.dmg` for Apple Silicon or `gpix-x.x.x-x64.dmg` for Intel. Open the DMG and drag gpix into Applications.

Mac builds use ad-hoc signing until Apple Developer ID signing and notarization are configured. Downloaded builds can trigger Gatekeeper; if you trust the build, follow Apple's [Open Anyway instructions](https://support.apple.com/en-us/102445). Allow gpix in **System Settings → Privacy & Security → Screen Recording** (called **Screen & System Audio Recording** on newer macOS versions), then quit and reopen it if prompted. The Mac capture shortcut is **Command + Shift + S**.

## Builds and releases

CI builds Windows and Mac installers; matching version tags create draft releases. See the [memory bank](memory-bank/build-and-releases.md) for build commands, release steps, and Mac packaging details.

## Usage

### Settings Window
Choose a **Transcription provider** in Settings, enter its API key, and click **Save key**. gpix remembers the selected provider and stores each key separately in the system keychain. **Test key** checks whether the key can access the model. Generating LaTeX also requires available API quota.

| Provider | Model | Development environment variable |
|----------|-------|----------------------------------|
| Gemini (default) | `gemini-2.5-flash-lite` | `GEMINI_API_KEY` |
| OpenAI | `gpt-5.4-mini` | `OPENAI_API_KEY` |

gpix sends the selected image region to the provider chosen in Settings. Development builds can use the corresponding environment variable when the keychain has no key for that provider.

### Capturing Equations

1. Press <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd> (or <kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd> on macOS) anywhere
2. Drag to select the region containing your equation
3. Release to capture — the LaTeX is automatically copied to your clipboard
4. Paste anywhere with <kbd>Ctrl</kbd>+<kbd>V</kbd>

Press <kbd>ESC</kbd> at any time to cancel the selection.

# Liscense
MIT
