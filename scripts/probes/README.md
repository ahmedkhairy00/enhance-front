# Probes

One-off browser scripts: screenshots, measurements and checks that were written to answer a specific question
during a review. They are kept because the answer they produced is quoted in a decision, not because they are
maintained.

Each one starts its own static server and drives Chrome through `playwright-core`, and most of them expect a build
in `dist/web/browser`. They are not part of `npm run check:*` and no build or check depends on them. Anything here
that turns out to matter for good belongs in `scripts/` beside the checks, or in `e2e/` as a test.
