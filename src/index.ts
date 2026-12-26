import { createElement, type ReactElement } from "react";

declare const RECOVERY_SCRIPT: string;

export interface NextRecoveryProps {
  /** CSP nonce for the inline script. */
  nonce?: string;
  /** Set to false to always ask before reloading. */
  autoReload?: boolean;
  messages?: {
    updated?: string;
    failed?: string;
    reload?: string;
  };
}

/** Render once inside the root layout's head, before the application scripts. */
export function NextRecovery({
  nonce,
  autoReload = true,
  messages,
}: NextRecoveryProps = {}): ReactElement {
  return createElement(
    "script",
    {
      nonce,
      "data-auto": autoReload,
      "data-updated": messages?.updated ?? "A new version is available.",
      "data-failed":
        messages?.failed ??
        "This page couldn't load. Check your connection and try again.",
      "data-reload": messages?.reload ?? "Reload",
    },
    RECOVERY_SCRIPT,
  );
}
