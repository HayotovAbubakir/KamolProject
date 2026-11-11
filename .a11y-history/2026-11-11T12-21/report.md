# Web Accessibility Audit

An audit of web content, run on 2026-11-11. Read the executive summary for the verdict, the priorities section for what to do first, and the findings tables for detail.

## Metadata

What was audited, with what, and under which settings.

| Field | Value |
|---|---|
| Date | 2026-11-11 |
| Scope | 2 items |
| Skills run | keyboard-navigator |
| Tooling | node v24.16.0, a11y-mcp-server 7.1.0 |
| Scan configuration | defaults, no config file found |
| Checks counted | 10 |

Audited:

- `src\pages\Notifications.jsx`
- `src\pages\Owner.jsx`

## Executive summary

Pass. No critical or serious findings.

The headline numbers for this run.

| Measure | Value |
|---|---|
| Score | 96 out of 100 |
| Grade | A |
| Findings | 1 |
| Blocking (critical plus serious) | 0 |
| Verdict | Pass |

## Severity breakdown

Counts by severity, highest impact first.

| Severity | Count | What it means |
|---|---:|---|
| critical | 0 | Blocks a person from completing the task |
| serious | 0 | Major barrier with a difficult workaround |
| moderate | 1 | Real friction, workaround exists |
| minor | 0 | Noticeable but rarely blocking |

## Findings

1 findings, ordered by severity then by rule.

### Moderate (1)

Each row names the rule, the criterion it fails, where it is, and what to change.

| Rule | WCAG | Location | Problem | Fix |
|---|---|---|---|---|
| `KB-TAB-001` | 2.1.1 A | src/pages/Owner.jsx:366-378 | The owner controls expose tablist/tab semantics but do not implement arrow-key navigation or tab-to-panel relationships. | Implement the tab keyboard pattern with arrow-key navigation, roving tabindex, and associated tabpanel semantics; alternatively, use navigation links if these controls are route navigation. |

## Remediation priorities

The remaining 1 moderate and minor findings can follow in normal work.

## Delta tracking

Movement since the previous report.

| Change | Count |
|---|---:|
| Fixed | 1 |
| New | 0 |
| Persistent | 1 |
| Regressed | 0 |

Score moved from 92 to 96.

## What passed

4 checks ran and found nothing.

- Chat notifications now use a semantic React Router link to the owner chat tab with the conversation user ID.
- Existing purchase notification links are semantic React Router links with a large, padded activation area.
- No CSS rule suppressing the notification link's native keyboard focus indicator was found.
- Owner reads both tab and user query parameters, enabling a direct link to a selected chat thread.

## Needs a human

Items a skill could not decide, or could not check automatically.

- **keyboard-navigator**: The owner tab keyboard pattern finding predates this change and is outside its scope.
- **keyboard-navigator**: Static source review only; keyboard behavior and focus visibility were not runtime-tested.

## Next steps

1. Keep the current checks in continuous integration so this does not regress.
2. Re-audit when the interface changes materially, or quarterly.
3. Confirm the automated result with a manual screen reader and keyboard pass.

Automated checks find a minority of accessibility barriers. A passing score is a floor, not a guarantee.

## Findings data

The merged findings, embedded so the next run can compute a delta without parsing this document.

```json a11y-findings
{
  "skills": [
    "keyboard-navigator"
  ],
  "scope": [
    "src\\pages\\Notifications.jsx",
    "src\\pages\\Owner.jsx"
  ],
  "findings": [
    {
      "rule": "KB-TAB-001",
      "wcag": "2.1.1 A",
      "severity": "moderate",
      "location": "src/pages/Owner.jsx:366-378",
      "summary": "The owner controls expose tablist/tab semantics but do not implement arrow-key navigation or tab-to-panel relationships.",
      "fix": "Implement the tab keyboard pattern with arrow-key navigation, roving tabindex, and associated tabpanel semantics; alternatively, use navigation links if these controls are route navigation.",
      "evidence": "Tab buttons have role=\"tab\" and aria-selected, but no arrow-key handling or aria-controls.",
      "component": "Owner",
      "foundBy": [
        "keyboard-navigator"
      ]
    }
  ],
  "passed": [
    "Chat notifications now use a semantic React Router link to the owner chat tab with the conversation user ID.",
    "Existing purchase notification links are semantic React Router links with a large, padded activation area.",
    "No CSS rule suppressing the notification link's native keyboard focus indicator was found.",
    "Owner reads both tab and user query parameters, enabling a direct link to a selected chat thread."
  ],
  "notes": [
    {
      "skill": "keyboard-navigator",
      "note": "The owner tab keyboard pattern finding predates this change and is outside its scope."
    },
    {
      "skill": "keyboard-navigator",
      "note": "Static source review only; keyboard behavior and focus visibility were not runtime-tested."
    }
  ],
  "counts": {
    "critical": 0,
    "serious": 0,
    "moderate": 1,
    "minor": 0
  },
  "components": [],
  "score": 96,
  "grade": "A",
  "penalty": 2,
  "checks": 10,
  "generated": "2026-11-11",
  "template": "web"
}
```
