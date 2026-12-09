# Frontend AGENTS

React 19 single-page app built with Vite 8, MUI 9 and TypeScript 6 (ESM). Root rules apply: [../AGENTS.md](../AGENTS.md).

## Commands

Run inside `frontend/`, or from the root with `--workspace frontend`:

- `npm run dev` starts the Vite dev server on http://localhost:5173, proxying `/api` to the backend.
- `npm run dev:pw` starts the dev server on 127.0.0.1:4173 for the Playwright tests.
- `npm run build` typechecks (`tsc -b`), then builds to `frontend/dist/`.
- `npm run preview` serves the production build.
- `npm run lint` runs ESLint with this package's config (`eslint.config.js`).
- `npm run typecheck` runs `tsc -b`, covering `tsconfig.app.json` (src) and `tsconfig.node.json` (vite config).

There's no `test` script yet: Vitest unit tests come in Layer 4.

## Map

```
index.html            Vite entry HTML
vite.config.ts        React plugin; dev proxy /api -> http://localhost:8080 (prefix stripped)
src/main.tsx          mounts <App /> in StrictMode
src/App.tsx           ThemeProvider + BrowserRouter + Header + routes + Footer
src/AppRoutes.tsx     route table: / /about /work /blog /contact /code-of-conduct
src/theme.ts          MUI theme: use it instead of hard-coded colours
src/components/       one component per page, plus Header and Footer
src/assets/           images imported by components (bundled by Vite)
public/               static files copied as-is (portrait, PDF, manifest, CNAME)
```

## Gotchas

- `Blog.tsx` fetches `import.meta.env.VITE_BLOG_API_ENDPOINT`, defaulting to `/api/blog`. If you change the blog API path, keep that variable working or update both together.
- In development, `/api/*` only works when the backend runs on port 8080 (`node backend/app.js`).
- Blog pagination comes from the `?page=` query parameter, at 6 posts per page.
- `typescript` is an npm alias for TypeScript 6 (`@typescript/typescript6`).
- Production serves this folder through nginx (`Dockerfile.front`), which currently copies source, not `dist/`. That's a known issue.

## Specs

- [fast-feedback](../docs/specs/fast-feedback.md): lint and typecheck scripts in the check.
- [project-memory](../docs/specs/project-memory.md): this file.
