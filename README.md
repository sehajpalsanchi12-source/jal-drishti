# JAL-DRISHTI — VS Code edition

A local, browser-first React application. The visual layout follows the JAL-DRISHTI preview: dark teal sidebar, light research workspace, animated water orb, metric cards, navigation and responsive mobile layout.

## Requirements
- macOS
- Node.js 20.19+ or 22.12+
- VS Code

## Run
1. Extract this ZIP.
2. Open the extracted `JAL-DRISHTI-VSCode` folder in VS Code.
3. Open Terminal → New Terminal.
4. Run:

```bash
npm install
npm run dev
```

5. Open the local URL printed in Terminal (normally http://127.0.0.1:5173).

## Current working features
- CSV import (up to 15 MB, processed locally in browser)
- CSV row/column validation warnings
- Sample register with search
- Missing-value and completeness summaries
- Basic parameter screening with SAFE-like pass / UNSAFE / INDETERMINATE wording (a screening pass is not potability certification)
- Logistic regression baseline with seeded 80/20 holdout
- Median imputation vs complete-case comparison
- Recall under simulated feature masking
- Coverage-based next-test ranking
- CSV export

## Important scientific limitations
- This is a local browser build; data is kept in the current browser session and is not persisted to a database.
- No live CGWB data connection is included. Download source-attributed CSV data from the National Water Data Portal and import it.
- The ML benchmark requires a binary label column. If that label was created from the same chemistry thresholds used as model inputs, the score is circular and must not be reported as independent validation.
- The screening limits are a basic illustrative subset. Verify the applicable BIS/WHO/Indian standard, units and reporting basis before using the output for any real safety decision.
- KNN/iterative imputation, PR-AUC, calibration, MCAR/MAR/MNAR simulation and expected entropy-reduction test selection are not implemented in this local edition yet.
