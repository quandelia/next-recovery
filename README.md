# @quandelia/next-recovery

[npm](https://www.npmjs.com/package/@quandelia/next-recovery) · [GitHub](https://github.com/quandelia/next-recovery) · [Issues](https://github.com/quandelia/next-recovery/issues)

Recover when a browser requests a Next.js script that disappeared during a deployment. The component renders a small inline script in the HTML, so it can show a reload button even when React cannot start. It makes no requests during a healthy page load.

## Install

```sh
npm install @quandelia/next-recovery
```

Add the component once to the root layout in `app/layout.tsx`. Keep it server-rendered.

```tsx
import { NextRecovery } from "@quandelia/next-recovery";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <NextRecovery />
      </head>
      <body>{children}</body>
    </html>
  );
}
```

For a localized prompt with manual reloads only, use the following props.

```tsx
<NextRecovery
  autoReload={false}
  messages={{
    updated: "Une nouvelle version est disponible.",
    failed: "Impossible de charger cette page.",
    reload: "Actualiser la page",
  }}
/>
```

Each message is optional and defaults to English. For a Content Security Policy that requires a nonce, pass the nonce for this response as `nonce`.

## Behavior

- Only same-origin scripts under `/_next/static/` are eligible, including paths with a base prefix. Browsers exposing HTTP status in Resource Timing can also detect earlier 404 and 410 responses.
- During the initial load, a failed script triggers a HEAD request. A confirmed 404 or 410 allows one automatic reload per origin and tab within 60 seconds. If session storage is blocked, the visitor gets a manual prompt.
- After page load, user interaction or a retry, the visitor chooses whether to reload. The component never reads or saves form values. Reloading can discard unsaved work. Use `autoReload={false}` on pages that must never reload automatically.
- If the page has a Next.js deployment ID, the prompt checks the current page with an uncached GET and shows the update message only when a different ID is found. Otherwise the generic failure message remains. Set [deploymentId](https://nextjs.org/docs/app/api-reference/config/next-config-js/deploymentId) at build time to enable this check.

This is a browser fallback. It does not retain previous assets, change server routing, or handle application exceptions. It requires a browser that supports native dialogs and permits the inline script to run.

## Development

Use Node.js 24 and npm.

```sh
npm ci
npx playwright install chromium --only-shell
npm run check
npm pack
```

The check runs formatting, lint, type checking, the build and Chromium tests. Test the packed archive in a production build of a Next.js app before publishing that same archive.

## Release

Update the version and [changelog](https://github.com/quandelia/next-recovery/blob/production/CHANGELOG.md) on `development`. After the checks pass, merge into `production` and tag that commit with the matching version, for example `v0.1.1`.

Download the tested archive from [GitHub Actions](https://github.com/quandelia/next-recovery/actions/workflows/release.yml). Stage that archive with `npm stage publish ./quandelia-next-recovery-X.Y.Z.tgz --access public --ignore-scripts`. After npm finishes validation, approve the release with 2FA and compare the published archive with the tested one.

[Report a security issue privately](https://github.com/quandelia/next-recovery/blob/production/SECURITY.md)

## License

[MIT](LICENSE) © Quandelia
