# WorkBuddy runtime notes

- WorkBuddy serves its main renderer from `resources/app.asar/renderer/index.html`; this project observes that URL through CDP but never modifies the archive.
- The app can ignore a caller-supplied `--user-data-dir`; do not depend on `DevToolsActivePort` for discovery.
- `injector.mjs` finds loopback listening ports owned by top-level `WorkBuddy.exe` processes, validates the `WorkBuddy/` user agent, then selects the renderer page URL.
- The stable home selectors are `.main-content--welcome`, `.wb-home-composer`, `.wb-scene-tabs__pill`, `.quick-actions__item`, and `.dropdown-selector__trigger`.
- The task composer is the visible editable textbox inside its nearest `section`; ordinary tasks use `.main-content--chat`.
- The visible task route receives a `.workbuddy-dream-task` class. Its abstract portrait is rendered by a CSS `::before` layer with `pointer-events: none` and a negative local stacking level; native message, code, and composer surfaces remain opaque above it.
- The app stores persistent user data under a WorkBuddy-managed profile. Never modify it; all skin state, logs, and optional executable discovery configuration belong in `%LOCALAPPDATA%\WorkBuddyDreamSkin`.
- Default startup will attach only when an existing instance already exposes CDP. It must not close or restart that instance unless the caller explicitly supplies `-RestartExisting`.
