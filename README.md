<div align="center">

# Steins;Gate Theme

Color themes, a Divergence Meter, and a SERN terminal for Visual Studio Code, inspired by *Steins;Gate*.

![Product icons](https://img.shields.io/badge/product%20icons-included-9333EA?style=flat-square)
![License](https://img.shields.io/badge/license-MPL--2.0-2F8B50?style=flat-square)

</div>

---

## Choose your lab member

| Theme | Look | Palette |
| --- | --- | --- |
| **Kurisu** | Signal red over near-black | ![](https://img.shields.io/badge/-%23151116-151116) ![](https://img.shields.io/badge/-%23C33B4B-C33B4B) ![](https://img.shields.io/badge/-%23E5DDE0-E5DDE0) |
| **Kyouma** | Near-black with vivid red and violet accents | ![](https://img.shields.io/badge/-%23100B0F-100B0F) ![](https://img.shields.io/badge/-%23FF4265-FF4265) ![](https://img.shields.io/badge/-%23C66BFF-C66BFF) |
| **Mayushii** | Midnight blue, sky blue, and soft lilac | ![](https://img.shields.io/badge/-%23192438-192438) ![](https://img.shields.io/badge/-%2383CBE6-83CBE6) ![](https://img.shields.io/badge/-%23C3A9D5-C3A9D5) |
| **Suzuha** | Graphite with strong orange accents | ![](https://img.shields.io/badge/-%23191C1D-191C1D) ![](https://img.shields.io/badge/-%23C9561C-C9561C) ![](https://img.shields.io/badge/-%23F18432-F18432) |

All four themes use dark editor surfaces and carry their palette through the main VS Code interface.

Choose a theme from **Preferences: Color Theme**.

### Theme screenshots (exemple typescript)

**Kurisu**
![Kurisu theme](./Assets/screens/screenshot1.png)

**Okabe**
![Kyouma theme](./Assets/screens/screenshot2.png)

**Mayuri**
![Mayushii theme](./Assets/screens/screenshot3.png)

**Suzuha**
![Suzuha theme](./Assets/screens/screenshot4.png)

---

## World Line Observer

The current World Line and Divergence reading appear in the Status Bar and the **Divergence** view. Select the Status Bar item to see details, browse the other lines, or change the current one.

At startup, the selection uses these probabilities:

| World Line | Chance | Default Divergence |
| --- | ---: | ---: |
| Alpha | 47.5% | 1.130205% |
| Beta | 47.5% | 2.615074% |
| Steins Gate | 5% | 1.048596% |

The selected line stays active for the session. You can also choose a line manually or run another roll from the Command Palette. A fixed World Line can be selected in Settings and takes priority over startup randomization. Alpha and Beta readings can be customized; Steins Gate stays fixed at **1.048596%**.

Find the related controls by searching Settings for `steinsGate` or use the **Steins;Gate: Change World Line** and **Steins;Gate: Randomize World Line** commands.

![Divergence Meter](./Assets/screens/screenshot5.png)

---

## SERN Terminal

Open the Command Palette with `Ctrl+Shift+P` and choose **SERN: Open Terminal**. Start with `help` for a short command guide, then discover the rest as you go.

| Command | What it does |
| --- | --- |
| `new file <path...>` / `nf <path...>` | Creates one or more files, makes missing parent folders, and opens the last file. |
| `new folder <path...>` / `nd <path...>` | Creates one or more folders, including nested folders. |
| `open <path>` / `find` | Opens a workspace file by path or with a file picker. |
| `tree` | Shows a short, readable workspace tree. |
| `gs` | Shows the current Git branch and change counts. |
| `commit "message"` | Creates a commit; if nothing is staged, asks before staging current changes. |
| `push` / `pull` | Sends commits to or receives changes from the configured remote. |
| `sync ["message"]` | Saves open files, stages workspace changes, commits, and pushes. |
| `log` | Shows recent commits. |
| `save` / `save all` | Saves the active file or all open files. |
| `status` / `scan` | Summarizes the session, diagnostics, and unsaved files. |
| `errors` / `warnings` / `unsaved` | Shows diagnostics reported by VS Code and unsaved editor files. |
| `worldline` / `timeline` / `divergence` | Shows the current line, recent line changes, or the Divergence reading. |
| `time` / `info` | Shows this terminal's session time or workspace details. |
| `messages` / `archive` / `protocols` | Opens themed transmissions, classified records, and lab notes. |
| `dmail` | Rolls for a World Line. |
| `clear` / `exit` | Clears the terminal or closes it. |

Use `/` for nested folders, spaces for multiple paths, quotes for names with spaces, and `&&` to run the next command only when the previous one succeeds.

```text
new folder src/components/ui
new folder src/components src/pages src/utils
new file src/pages/Home.tsx src/pages/About.tsx
nf "src/pages/Home page.tsx" && open "src/pages/Home page.tsx"
nd src/components/ui && nf src/components/ui/Button.tsx
sync "feat: add home page"
```

Commands are entered in English. Terminal responses and the extension interface are available in English, Brazilian Portuguese, and Spanish. Use `Tab` for command completion, the arrow keys for command history, and `Ctrl+C` to skip an animation.

![SERN Terminal](./Assets/screens/screenshot6.png)

SERN Terminal uses VS Code's virtual terminal API; it does not run system shell commands. Git actions use VS Code's built-in Git extension. Its diagnostics come from the Problems reported by language extensions. It does not analyze code quality or run builds and tests.

---

## Credits

Created by ViselBrx. This project is a fan-made extension.

---

<div align="center">

### Thank you for using the extension, Psy Kongroo❤️.

<img src="./Assets/kurisu.jpg" width="210" alt="Kurisu Makise" />

</div>
