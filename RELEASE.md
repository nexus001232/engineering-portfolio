# Static portfolio release

The starting revision is `94c2f1cdbfe8b2ae02cedd1b048deffdbffd0bfa`. Both existing release directories stay intact. The simulations derive from the reviewed PE-1 portfolio demo (commit `82d8c7c6d2da6ba9e235a190a41dd37c1b193108` in the portfolio-demo bundle). The Helpdesk screenshots are exact copies of `docs/ticket-queue.png` and `docs/mobile.png` from Helpdesk release candidate `3775fa99d035e8208ef75e1abab59fde63fd98bf`, respectively. The Community test results refer to `66b3f5c6f59c16ae047726cf80e88dcbaad35440`. The other images and recordings come from the existing releases. The browser uses in-memory examples. No server, accounts, credentials or third-party scripts are required at runtime.

## Verify a candidate

Use a fresh local clone at the full approved commit. Run from its root on Ubuntu 24.04 with Bash, GNU coreutils and Node 26.13.1. Dependency installation requires the npm registry and Playwright browser downloads or populated caches.

```sh
test "$(git rev-parse HEAD)" = "$APPROVED_SHA"
test -z "$(git status --porcelain)"
npm ci --prefix tests --ignore-scripts --no-audit --no-fund
tests/node_modules/.bin/playwright install --with-deps chromium
bash tests/stage.sh
node tests/verify.cjs
git status --porcelain
```

Staging requires an absent dist directory. It copies exactly the eleven paths in the script and compares the complete list and SHA-256 digests against public.sha256. After intentional site changes, review the files and run `bash tests/stage.sh --manifest` before committing. Never regenerate the manifest to pass a release check.

The test serves only staged files on loopback under /engineering-portfolio/. It checks fragments, expected GitHub destinations, media, browser errors and layout at five widths. At 390 and 1440 pixels it also exercises each simulation, starts both videos and runs axe. Inspect evidence/ locally. External availability, real backend behavior and manual accessibility testing remain separate checks.

## Publish only with owner approval

CI only verifies. Record the previous Pages source, URL and last working revision before changing anything. Confirm all three GitHub destinations are public and review the exact manifest and screenshots. Require green CI on the approved commit.

For GitHub Pages, select GitHub Actions as the Pages source. In a separately approved deployment workflow use a manual trigger on the protected release ref, run the verification job above at the approved SHA and append actions/upload-pages-artifact with path `dist` after tests. Pin actions to reviewed full SHAs. Add a dependent job using the protected github-pages environment and actions/deploy-pages with pages write and id-token write permissions restricted to that job. Require owner review. Never publish the checkout, tests or evidence.

Check the returned project URL, compare downloaded files to public.sha256, follow the navigation and test media playback and all three examples on mobile and desktop. Record the deployed SHA and URL.

## Roll back

If checks fail, redeploy the previous successful Pages artifact or rebuild and verify its exact revision with its own manifest, then repeat the smoke checks. Restore the previous Pages source if it changed. If this was the first deployment with no previous site, unpublish Pages. The starting revision contains project releases only and has no static homepage. Leave both release directories and Git history intact.
