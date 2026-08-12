# CLAT Preparation Docket

A single-page React app for tracking CLAT prep: section/topic progress, mock test scores, study hours, spaced-repetition revision, and an exam countdown. Data is stored in the browser's `localStorage`, so it's private to whatever browser/device you use it on (no backend, no accounts).

## Run locally

```bash
npm install
npm run dev
```

Then open the local URL it prints (usually `http://localhost:5173`).

## Deploy on Render

1. Push this folder to a GitHub (or GitLab) repository.
2. In the Render dashboard, click **New +** → **Static Site**.
3. Connect the repository.
4. Set:
   - **Build Command:** `npm install && npm run build`
   - **Publish Directory:** `dist`
5. Click **Create Static Site**. Render will build and give you a live URL.

No environment variables or backend service are needed — this is a static site once built.

## Notes

- Since there's no backend, "profiles" are just a way to keep separate data sets in the same browser (e.g. for you and a study partner using the same laptop) — they are **not** secure accounts and don't sync across devices.
- If you later want real accounts and cross-device sync, you'd need to add a backend (e.g. a small API + database) and swap out the `localStorage` calls in `src/App.jsx` for API calls — happy to help with that when you're ready.
