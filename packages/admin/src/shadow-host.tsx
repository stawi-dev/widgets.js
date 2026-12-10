import { useEffect, useRef, type ReactNode } from "react";
import { adminStyles } from "./styles.js";
import { themedTokenSheet } from "./themes/apply.js";
import type { AdminWidgetThemedTokens } from "./themes/types.js";

interface ShadowStyleProviderProps {
  shadowRoot: ShadowRoot;
  tokens?: AdminWidgetThemedTokens;
  css?: string;
  children: ReactNode;
}

function hostSelector(scope: "base" | "dark" | "light" | "auto"): string {
  return scope === "base" ? ":host" : `:host([data-theme="${scope}"])`;
}

/**
 * Injects the widget stylesheet, the host's validated token overrides and
 * the host's raw css into the shadow root, in that order.
 */
export function ShadowStyleProvider({
  shadowRoot,
  tokens,
  css,
  children,
}: ShadowStyleProviderProps) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const add = (text: string, first = false) => {
      const el = document.createElement("style");
      el.textContent = text;
      if (first) shadowRoot.prepend(el);
      else shadowRoot.appendChild(el);
    };
    add(adminStyles, true);
    if (tokens) {
      // Every value passes `safeTokenValue`, so a token cannot inject rules.
      const sheet = themedTokenSheet(tokens, hostSelector);
      if (sheet) add(sheet);
    }
    if (css) add(css);
  }, [shadowRoot, tokens, css]);
  return <>{children}</>;
}
