/**
 * Styles for the admin console, injected into its shadow root.
 *
 * Colours, fonts and radii come from the `--aiw-*` tokens shared with
 * `@stawi/profile` and `@stawi/identity`, so one host token object themes
 * all three. No fonts are fetched: the partition name uses a bookish serif
 * stack the platforms already ship, the rest uses the host's body font.
 *
 * Layout is mobile-first and keyed to the widget's own width (container
 * queries), not the viewport: the console may sit in a drawer on a laptop.
 */

const LIGHT = `
  --aiw-bg: #fbfaf7;
  --aiw-surface: #ffffff;
  --aiw-text: #1d1c1a;
  --aiw-text-secondary: #67635c;
  --aiw-border: #e4e0d8;
  --aiw-primary: #1f5f8b;
  --aiw-primary-hover: #174a6d;
  --aiw-danger: #b3392f;
  --aiw-danger-hover: #932c24;
  --aiw-muted: rgba(40, 32, 20, 0.045);
  --aiw-muted-strong: rgba(40, 32, 20, 0.09);
  --aiw-table-stripe: rgba(40, 32, 20, 0.022);
  --aiw-focus-ring: 2px solid var(--aiw-primary);
  --aiw-shadow: 0 18px 48px rgba(28, 22, 12, 0.16), 0 2px 6px rgba(28, 22, 12, 0.08);
  --adm-role-owner: #a8651a;
  --adm-role-admin: var(--aiw-primary);
  --adm-role-member: #6f7780;
  --adm-role-other: #2e7d6b;
  --adm-ok: #2e7d4f;
  --adm-on-primary: #ffffff;
  --adm-on-danger: #ffffff;
`;

const DARK = `
  --aiw-bg: #191816;
  --aiw-surface: #22211e;
  --aiw-text: #ebe7df;
  --aiw-text-secondary: #a29d93;
  --aiw-border: #37342f;
  --aiw-primary: #7fb3d9;
  --aiw-primary-hover: #a1c8e5;
  --aiw-danger: #e57b71;
  --aiw-danger-hover: #f09a91;
  --aiw-muted: rgba(255, 248, 235, 0.05);
  --aiw-muted-strong: rgba(255, 248, 235, 0.1);
  --aiw-table-stripe: rgba(255, 248, 235, 0.025);
  --aiw-shadow: 0 18px 48px rgba(0, 0, 0, 0.5), 0 2px 8px rgba(0, 0, 0, 0.35);
  --adm-role-owner: #e0a45a;
  --adm-role-member: #9aa3ad;
  --adm-role-other: #6cc3ad;
  --adm-ok: #6cc38f;
  --adm-on-primary: #0f1d28;
  --adm-on-danger: #2a0d0a;
`;

const BASE = `
  --aiw-font-body: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Ubuntu, sans-serif;
  --aiw-font-heading: var(--aiw-font-body);
  --adm-font-display: "Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", "Noto Serif", Georgia, serif;
  --aiw-font-size-base: 15px;
  --aiw-font-weight-heading: 600;
  --aiw-font-weight-body: 400;
  --aiw-radius: 12px;
  --aiw-radius-sm: 8px;
  --aiw-z-dialog: 10001;
  --adm-tap: 44px;
`;

const RULES = `
*, *::before, *::after { box-sizing: border-box; }

.adm-root {
  container: adm / inline-size;
  font-family: var(--aiw-font-body);
  font-size: var(--aiw-font-size-base);
  font-weight: var(--aiw-font-weight-body);
  line-height: 1.5;
  color: var(--aiw-text);
  background: var(--aiw-bg);
  font-variant-numeric: tabular-nums;
  -webkit-text-size-adjust: 100%;
  min-height: 100%;
}

.adm-sr {
  position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
  overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0;
}

:where(.adm-root) :focus-visible { outline: var(--aiw-focus-ring); outline-offset: 2px; }
.adm-pad { padding: 16px; }

/* ---------- Header ---------- */

.adm-top {
  display: flex; flex-direction: column; gap: 12px;
  padding: 18px 16px 14px;
  border-bottom: 1px solid var(--aiw-border);
  box-shadow: 0 3px 0 -2px var(--aiw-border);
  background: var(--aiw-surface);
}
.adm-top__id {
  position: relative; padding-inline-start: 14px; min-width: 0;
}
.adm-top__id::before {
  content: ""; position: absolute; inset-block: 3px; inset-inline-start: 0;
  width: 3px; border-radius: 2px; background: var(--aiw-primary);
}
.adm-eyebrow, .adm-nav__label {
  display: block;
  font-size: 11px; font-weight: 600; letter-spacing: 0.12em; text-transform: uppercase;
  color: var(--aiw-text-secondary);
}
.adm-partition {
  margin: 2px 0 0;
  font-family: var(--adm-font-display);
  font-size: 24px; line-height: 1.15; font-weight: 600;
  letter-spacing: -0.01em;
  overflow-wrap: anywhere;
}
.adm-partition__id {
  display: inline-block; margin-top: 4px;
  font: 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  color: var(--aiw-text-secondary);
}
.adm-top__picker { display: flex; flex-direction: column; gap: 6px; min-width: 0; }

/* ---------- Navigation ---------- */

.adm-nav {
  display: flex; gap: 4px; overflow-x: auto; scrollbar-width: none;
  padding: 6px 12px; border-bottom: 1px solid var(--aiw-border);
  background: var(--aiw-surface);
}
.adm-nav::-webkit-scrollbar { display: none; }
.adm-nav__group { display: contents; }
.adm-nav__group .adm-nav__label { display: none; }
.adm-nav ul { display: contents; list-style: none; margin: 0; padding: 0; }
.adm-nav li { display: contents; }
.adm-nav__link {
  display: inline-flex; align-items: center; gap: 8px; flex: none;
  min-height: var(--adm-tap); padding: 0 14px;
  border-radius: 999px;
  color: var(--aiw-text-secondary); text-decoration: none; font-weight: 500;
  white-space: nowrap;
}
.adm-nav__link:hover { color: var(--aiw-text); background: var(--aiw-muted); }
.adm-nav__link[aria-current="page"] {
  color: var(--aiw-text); background: var(--aiw-muted-strong);
}
.adm-nav__link[aria-current="page"] svg { color: var(--aiw-primary); }

.adm-main { padding: 16px; min-width: 0; }

/* ---------- Views ---------- */

.adm-view { display: flex; flex-direction: column; gap: 16px; }
.adm-view__head {
  display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 12px;
}
.adm-view__title {
  margin: 0; display: flex; align-items: baseline; flex-wrap: wrap; gap: 10px;
  font-family: var(--aiw-font-heading);
  font-size: 18px; font-weight: var(--aiw-font-weight-heading);
}
.adm-view__lead { margin: 2px 0 0; color: var(--aiw-text-secondary); max-width: 52ch; }
.adm-count {
  font-size: 12px; font-weight: 500; color: var(--aiw-text-secondary);
  padding: 1px 8px; border: 1px solid var(--aiw-border); border-radius: 999px;
}

.adm-empty {
  margin: 0; padding: 28px 20px; text-align: center;
  color: var(--aiw-text-secondary);
  border: 1px dashed var(--aiw-border); border-radius: var(--aiw-radius);
}
.adm-plain-list { margin: 0; padding-inline-start: 20px; }

.adm-banner {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px;
  padding: 12px 14px; border-radius: var(--aiw-radius-sm);
  border: 1px solid var(--aiw-border); background: var(--aiw-surface);
}
.adm-banner--error { border-color: color-mix(in srgb, var(--aiw-danger) 45%, var(--aiw-border)); }
.adm-banner--error > span { color: var(--aiw-danger); font-weight: 500; }

.adm-loading { padding: 24px 16px; color: var(--aiw-text-secondary); }
.adm-skeleton { display: flex; flex-direction: column; gap: 10px; }
.adm-skeleton__row {
  display: block; height: 58px; border-radius: var(--aiw-radius-sm);
  background: linear-gradient(90deg, var(--aiw-muted) 0%, var(--aiw-muted-strong) 50%, var(--aiw-muted) 100%);
  background-size: 200% 100%;
}

.adm-signin {
  display: flex; flex-direction: column; align-items: flex-start; gap: 12px;
  padding: 24px 16px;
}
.adm-signin p { margin: 0; }

/* ---------- Buttons and fields ---------- */

.adm-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  min-height: var(--adm-tap); padding: 0 16px;
  font: inherit; font-weight: 600; line-height: 1.2;
  color: var(--aiw-text); background: var(--aiw-surface);
  border: 1px solid var(--aiw-border); border-radius: var(--aiw-radius-sm);
  cursor: pointer;
}
.adm-btn:hover { background: var(--aiw-muted); }
.adm-btn:disabled { opacity: 0.55; cursor: default; }
.adm-btn--primary {
  color: var(--adm-on-primary); background: var(--aiw-primary); border-color: var(--aiw-primary);
}
.adm-btn--primary:hover { background: var(--aiw-primary-hover); border-color: var(--aiw-primary-hover); }
.adm-btn--danger { color: var(--adm-on-danger); background: var(--aiw-danger); border-color: var(--aiw-danger); }
.adm-btn--danger:hover { background: var(--aiw-danger-hover); border-color: var(--aiw-danger-hover); }
.adm-btn--ghost { background: transparent; border-color: transparent; }
.adm-btn--ghost:hover { background: var(--aiw-muted); }
.adm-btn--danger-text { color: var(--aiw-danger); }
.adm-btn--sm { padding: 0 12px; font-weight: 500; }
.adm-more { align-self: center; }

.adm-icon-btn {
  display: inline-grid; place-items: center; flex: none;
  width: var(--adm-tap); height: var(--adm-tap);
  margin: -8px -10px -8px 0;
  color: var(--aiw-text-secondary); background: transparent;
  border: 0; border-radius: 999px; cursor: pointer;
}
.adm-icon-btn:hover { color: var(--aiw-text); background: var(--aiw-muted); }

.adm-form { display: flex; flex-direction: column; gap: 18px; }
.adm-field { display: flex; flex-direction: column; gap: 6px; }
.adm-label { font-size: 13px; font-weight: 600; }
.adm-input, .adm-select {
  width: 100%; min-height: var(--adm-tap); padding: 0 12px;
  font: inherit; font-size: 16px; /* 16px stops iOS zooming on focus */
  color: var(--aiw-text); background: var(--aiw-surface);
  border: 1px solid var(--aiw-border); border-radius: var(--aiw-radius-sm);
}
.adm-input:focus-visible, .adm-select:focus-visible {
  outline: var(--aiw-focus-ring); outline-offset: 0; border-color: var(--aiw-primary);
}
.adm-input[aria-invalid="true"] { border-color: var(--aiw-danger); }
.adm-hint { margin: 0; font-size: 13px; color: var(--aiw-text-secondary); }
.adm-hint--warn { color: var(--aiw-danger); }
.adm-field-error { margin: 0; font-size: 13px; font-weight: 500; color: var(--aiw-danger); }
.adm-error {
  margin: 0; padding: 10px 12px; border-radius: var(--aiw-radius-sm);
  color: var(--aiw-danger);
  background: color-mix(in srgb, var(--aiw-danger) 9%, transparent);
  font-weight: 500;
}

.adm-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.adm-actions__spacer { flex: 1 1 auto; }
.adm-copied { font-size: 13px; color: var(--adm-ok); font-weight: 600; }

/* ---------- Roles ---------- */

[data-role] { --adm-role: var(--adm-role-other); }
[data-role="owner"] { --adm-role: var(--adm-role-owner); }
[data-role="admin"] { --adm-role: var(--adm-role-admin); }
[data-role="member"] { --adm-role: var(--adm-role-member); }
.adm-dot {
  display: inline-block; width: 7px; height: 7px; flex: none;
  border-radius: 50%; background: var(--adm-role);
}

.adm-chips { display: flex; flex-wrap: wrap; gap: 6px; list-style: none; margin: 0; padding: 0; }
.adm-chip {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 2px 10px 2px 8px; border-radius: 999px;
  font-size: 13px; font-weight: 500;
  border: 1px solid color-mix(in srgb, var(--adm-role) 35%, var(--aiw-border));
  background: color-mix(in srgb, var(--adm-role) 8%, transparent);
}

.adm-roles { margin: 0; padding: 0; border: 0; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
.adm-roles legend { padding: 0; margin-bottom: 6px; }
.adm-roles__list {
  list-style: none; margin: 0; padding: 0;
  border: 1px solid var(--aiw-border); border-radius: var(--aiw-radius-sm);
  background: var(--aiw-surface);
}
.adm-roles[aria-invalid="true"] .adm-roles__list { border-color: var(--aiw-danger); }
.adm-role-option {
  display: grid; grid-template-columns: auto 1fr auto; align-items: center; column-gap: 12px;
  padding: 0 12px; min-height: var(--adm-tap);
  border-left: 3px solid var(--adm-role);
}
.adm-role-option + .adm-role-option { border-top: 1px solid var(--aiw-border); }
.adm-role-option input { width: 20px; height: 20px; margin: 0; accent-color: var(--aiw-primary); }
.adm-role-option label { padding: 12px 0; font-weight: 500; cursor: pointer; }
.adm-role-option input:disabled + label { color: var(--aiw-text-secondary); cursor: not-allowed; }
.adm-role-option__note { font-size: 12px; color: var(--aiw-text-secondary); text-align: end; }

.adm-guide {
  border-top: 1px solid var(--aiw-border); padding-top: 8px;
}
.adm-guide__summary {
  display: flex; align-items: center; min-height: var(--adm-tap);
  font-weight: 600; color: var(--aiw-primary); cursor: pointer;
}
.adm-guide__grid {
  display: grid; gap: 12px; margin-top: 12px;
  grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr));
}
.adm-guide__role {
  padding: 12px 14px; border-radius: var(--aiw-radius-sm);
  border: 1px solid var(--aiw-border); border-top: 3px solid var(--adm-role);
  background: var(--aiw-surface);
}
.adm-guide__name {
  margin: 0 0 8px; display: flex; align-items: center; gap: 8px;
  font-size: 15px; font-weight: 600;
}
.adm-guide__grants { margin: 0; display: flex; flex-direction: column; gap: 8px; }
.adm-guide__service dt {
  font-size: 11px; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase;
  color: var(--aiw-text-secondary);
}
.adm-guide__service dd { margin: 2px 0 0; }
.adm-guide__service ul { margin: 0; padding-inline-start: 18px; font-size: 14px; }

/* ---------- Members: cards first ---------- */

.adm-table { width: 100%; border-collapse: separate; border-spacing: 0; }
.adm-table thead {
  position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0);
}
.adm-table tbody { display: flex; flex-direction: column; gap: 10px; }
.adm-table tr {
  display: grid; grid-template-columns: 1fr; gap: 10px;
  padding: 14px; border: 1px solid var(--aiw-border); border-radius: var(--aiw-radius);
  background: var(--aiw-surface);
}
.adm-table td { display: block; padding: 0; min-width: 0; }

.adm-person { display: flex; align-items: center; gap: 12px; }
.adm-avatar {
  display: inline-grid; place-items: center; flex: none;
  width: 40px; height: 40px; border-radius: 10px;
  font-size: 14px; font-weight: 700; letter-spacing: 0.02em;
  color: var(--aiw-text-secondary); background: var(--aiw-muted-strong);
}
.adm-person__text { display: flex; flex-direction: column; min-width: 0; }
.adm-person__name {
  display: flex; flex-wrap: wrap; align-items: center; gap: 6px;
  font-weight: 600; overflow-wrap: anywhere;
}
.adm-person__contact {
  font-size: 13px; color: var(--aiw-text-secondary); overflow-wrap: anywhere;
}
.adm-tag {
  font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase;
  padding: 0 6px; border-radius: 4px;
  color: var(--aiw-primary); background: color-mix(in srgb, var(--aiw-primary) 12%, transparent);
}
.adm-tag--muted { color: var(--aiw-text-secondary); background: var(--aiw-muted-strong); }
.adm-row-actions {
  display: flex; justify-content: flex-end; gap: 4px;
  margin: 0 -6px -6px; padding-top: 8px;
  border-top: 1px solid var(--aiw-border);
}

/* ---------- Dialogs: bottom sheet first ---------- */

.adm-backdrop {
  position: fixed; inset: 0; z-index: var(--aiw-z-dialog);
  display: flex; align-items: flex-end; justify-content: center;
  background: rgba(20, 16, 10, 0.42);
}
.adm-dialog {
  width: 100%; max-height: 92dvh; overflow: auto;
  background: var(--aiw-bg); color: var(--aiw-text);
  border-radius: 18px 18px 0 0; box-shadow: var(--aiw-shadow);
  padding: 8px 18px calc(18px + env(safe-area-inset-bottom));
}
.adm-dialog__head {
  position: sticky; top: -8px; z-index: 1;
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 12px 0; margin-bottom: 4px; background: var(--aiw-bg);
}
.adm-dialog__title {
  margin: 0; font-family: var(--adm-font-display); font-size: 20px; font-weight: 600;
  overflow-wrap: anywhere;
}
.adm-dialog__body p { margin-top: 0; }
.adm-success { display: flex; flex-direction: column; gap: 16px; }
.adm-success__msg {
  padding: 14px 16px; border-radius: var(--aiw-radius-sm);
  border-left: 3px solid var(--adm-ok);
  background: color-mix(in srgb, var(--adm-ok) 9%, transparent);
}
.adm-success__msg p { margin: 0; overflow-wrap: anywhere; }
.adm-success__msg p + p { margin-top: 6px; }

@media (prefers-reduced-motion: no-preference) {
  .adm-dialog { animation: adm-sheet 220ms cubic-bezier(0.2, 0.8, 0.2, 1); }
  .adm-skeleton__row { animation: adm-shimmer 1.4s linear infinite; }
  .adm-btn, .adm-nav__link { transition: background-color 120ms, color 120ms; }
}
@keyframes adm-sheet { from { transform: translateY(24px); opacity: 0; } }
@keyframes adm-shimmer { to { background-position: -200% 0; } }

@media (min-width: 640px) {
  .adm-backdrop { align-items: center; padding: 24px; }
  .adm-dialog {
    width: min(560px, 100%); border-radius: var(--aiw-radius);
    padding: 8px 24px 24px;
  }
  .adm-dialog--compact { width: min(440px, 100%); }
}

@media (pointer: fine) {
  .adm-btn--sm { min-height: 36px; }
}

/* ---------- Wide: sidebar and table ---------- */

@container adm (min-width: 760px) {
  .adm-top {
    flex-direction: row; align-items: flex-end; justify-content: space-between;
    padding: 22px 28px 18px;
  }
  .adm-top__picker { width: min(320px, 40%); }
  .adm-partition { font-size: 28px; }

  .adm-body { display: grid; grid-template-columns: 220px minmax(0, 1fr); min-height: 420px; }
  .adm-nav {
    flex-direction: column; gap: 18px; overflow: visible;
    padding: 20px 12px; border-bottom: 0; border-inline-end: 1px solid var(--aiw-border);
    background: transparent;
  }
  .adm-nav__group { display: flex; flex-direction: column; gap: 4px; }
  .adm-nav__group .adm-nav__label { display: block; padding: 0 12px 4px; }
  .adm-nav ul { display: flex; flex-direction: column; gap: 2px; }
  .adm-nav li { display: block; }
  .adm-nav__link { display: flex; border-radius: var(--aiw-radius-sm); min-height: 40px; }
  .adm-nav__link[aria-current="page"] { box-shadow: inset 3px 0 0 var(--aiw-primary); }
  .adm-main { padding: 24px 28px 32px; }

  .adm-table {
    border: 1px solid var(--aiw-border); border-radius: var(--aiw-radius);
    background: var(--aiw-surface); overflow: hidden;
  }
  .adm-table thead { position: static; width: auto; height: auto; overflow: visible; clip: auto; display: table-header-group; }
  .adm-table tbody { display: table-row-group; }
  .adm-table tr { display: table-row; padding: 0; border: 0; border-radius: 0; background: none; }
  .adm-table th {
    text-align: start; padding: 10px 16px;
    font-size: 11px; font-weight: 600; letter-spacing: 0.12em; text-transform: uppercase;
    color: var(--aiw-text-secondary); background: var(--aiw-muted);
    border-bottom: 1px solid var(--aiw-border);
  }
  .adm-table td { display: table-cell; padding: 12px 16px; vertical-align: middle; border-bottom: 1px solid var(--aiw-border); }
  .adm-table tbody tr:last-child td { border-bottom: 0; }
  .adm-table tbody tr:hover td { background: var(--aiw-table-stripe); }
  .adm-row-actions { margin: 0; padding: 0; border-top: 0; flex-wrap: nowrap; }
  .adm-table td:last-child { width: 1%; white-space: nowrap; padding: 8px 10px; }
  .adm-avatar { width: 34px; height: 34px; border-radius: 9px; font-size: 13px; }
}
`;

/** Token blocks for the shadow host: light default, dark by attribute or OS. */
export const adminStyles = `
:host { all: initial; display: block; ${BASE} ${LIGHT} }
:host([data-theme="dark"]) { ${DARK} }
@media (prefers-color-scheme: dark) { :host([data-theme="auto"]) { ${DARK} } }
:host([hidden]) { display: none; }
${RULES}
`;
