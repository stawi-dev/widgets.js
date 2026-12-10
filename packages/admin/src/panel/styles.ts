/** Floating settings panel. Phone first; a centred dialog above 640px. */
export const panelStyles = `
.adm-wizard-host { display: contents; }
.adm-root--panel { min-height: 0; background: transparent; container-type: normal; }
.adm-backdrop--panel { align-items: stretch; }
.adm-panel {
  display: flex; flex-direction: column; width: 100%; height: 100dvh;
  background: var(--aiw-bg); color: var(--aiw-text); box-shadow: var(--aiw-shadow);
}
.adm-panel__head {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 8px 12px 8px 20px; border-bottom: 1px solid var(--aiw-border);
}
.adm-panel__title:focus { outline: none; }
.adm-panel__title {
  margin: 0; font-family: var(--adm-font-display);
  font-size: 20px; font-weight: 600; letter-spacing: -0.01em;
}
.adm-panel__frame, .adm-panel__body { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.adm-panel__id {
  display: flex; flex-direction: column; gap: 6px;
  padding: 16px 20px 12px;
}
.adm-panel__partition {
  margin: 0; font-family: var(--adm-font-display);
  font-size: 18px; font-weight: 600; line-height: 1.2; overflow-wrap: anywhere;
}
.adm-panel__split { flex: 1; min-height: 0; display: flex; }
.adm-panel__nav { flex: 1; overflow: auto; }
.adm-panel__nav ul {
  list-style: none; margin: 0; padding: 4px 8px 16px;
  display: flex; flex-direction: column; gap: 2px;
}
.adm-panel__link {
  display: flex; align-items: center; gap: 12px; width: 100%;
  min-height: 52px; padding: 0 12px;
  font: inherit; font-weight: 500; text-align: start; color: var(--aiw-text);
  background: none; border: 0; border-radius: var(--aiw-radius-sm); cursor: pointer;
}
.adm-panel__link > span { flex: 1; }
.adm-panel__link svg { color: var(--aiw-text-secondary); flex: none; }
.adm-panel__link:hover { background: var(--aiw-muted); }
.adm-panel__main {
  container: adm / inline-size;
  flex: 1; min-width: 0; overflow: auto;
  display: flex; flex-direction: column; gap: 28px;
  padding: 12px 16px calc(24px + env(safe-area-inset-bottom));
}
.adm-panel__main:focus { outline: none; }
.adm-panel__main > .adm-panel__back { margin-bottom: -16px; }
.adm-panel__split[data-drill="list"] .adm-panel__main,
.adm-panel__split[data-drill="section"] .adm-panel__nav,
.adm-panel__body:has(> [data-drill="section"]) > .adm-panel__id { display: none; }

@media (prefers-reduced-motion: no-preference) {
  .adm-backdrop--panel { animation: adm-fade 160ms ease-out; }
  .adm-panel { animation: adm-rise 200ms cubic-bezier(0.2, 0.8, 0.2, 1); }
}
@keyframes adm-fade { from { opacity: 0; } }
@keyframes adm-rise { from { opacity: 0; transform: translateY(12px) scale(0.985); } }

@media (min-width: 641px) {
  .adm-backdrop--panel { align-items: center; padding: 24px; }
  .adm-panel {
    width: min(980px, 100%); height: min(720px, calc(100dvh - 48px));
    border: 1px solid var(--aiw-border); border-radius: var(--aiw-radius); overflow: hidden;
  }
  .adm-panel__head { padding-inline-start: 24px; }
  .adm-panel__body {
    display: grid; grid-template-columns: 256px minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
  }
  .adm-panel__split { display: contents; }
  .adm-panel__id, .adm-panel__nav {
    grid-column: 1; background: var(--aiw-surface);
    border-inline-end: 1px solid var(--aiw-border);
  }
  .adm-panel__id { padding: 20px 20px 14px; }
  /* Both panes always show; the phone drill-in does not apply. */
  .adm-panel__split[data-drill] .adm-panel__nav { display: block; }
  .adm-panel__split[data-drill] .adm-panel__main { display: flex; }
  .adm-panel__body:has(> [data-drill]) > .adm-panel__id { display: flex; }
  .adm-panel__main { grid-column: 2; grid-row: 1 / span 2; padding: 24px 32px 32px; }
  .adm-panel__link {
    min-height: 40px; gap: 10px; color: var(--aiw-text-secondary);
  }
  .adm-panel__link[aria-current="page"] {
    color: var(--aiw-text); background: var(--aiw-muted-strong);
    box-shadow: inset 3px 0 0 var(--aiw-primary);
  }
  .adm-panel__link[aria-current="page"] svg { color: var(--aiw-primary); }
  .adm-panel__link:hover { color: var(--aiw-text); }
  .adm-panel__chev, .adm-panel__back { display: none; }
}
`;
