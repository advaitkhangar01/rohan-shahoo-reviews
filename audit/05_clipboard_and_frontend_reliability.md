# Technical Audit Report 05: Clipboard & Frontend Reliability

**Audit Target**: Clipboard API, Fallbacks, State Machine & User Experience  
**Audit Date**: November 30, 2026  
**Auditor**: Antigravity Technical Audit Engine  
**Status**: VERIFIED & AUDITED  

---

## 1. Executive Summary

The Buildnest Review Application utilizes a client-side clipboard copy mechanism that precedes the backend database consumption call. This architecture ensures that a suggestion is only recorded as used if the customer has actually obtained the text on their device.

The complete workflow in `public/js/app.js` was audited against edge cases, failure states, network disconnects, and clipboard permission restrictions.

---

## 2. Clipboard Workflow & State Machine Audit

### 2.1 State Separation Matrix

The audit verified that the frontend enforces four distinct operational states:

| State | Trigger | UI Indication | Backend State |
| :--- | :--- | :--- | :--- |
| **1. Selected** | Customer clicks "Use Suggestion" | Editor opens; text loaded; counts active | Unchanged (`is_used = FALSE`) |
| **2. Edited** | Customer modifies text in `<textarea>` | Word/char counts update dynamically | Unchanged (`is_used = FALSE`) |
| **3. Copied to Clipboard** | Customer clicks "Copy Review" | Browser copies text; button disabled | Unchanged until API confirms |
| **4. Usage Confirmed** | API returns `HTTP 200` | Success banner; Google button appears; card removed | `is_used = TRUE` in PostgreSQL |

**Verification**:
- Selecting a suggestion does **not** call the backend API.
- Closing or canceling the editor does **not** consume the suggestion.
- The backend is invoked **only** if the text was successfully written to the clipboard.

---

## 3. Edge Case Testing

### 3.1 Modern Clipboard API Failure & Fallback
In `public/js/app.js` lines 318–328:
```javascript
let copySuccess = false;
try {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(finalText);
    copySuccess = true;
  } else {
    copySuccess = fallbackClipboardCopy(finalText);
  }
} catch (clipErr) {
  copySuccess = fallbackClipboardCopy(finalText);
}
```
**Fallback Implementation (`fallbackClipboardCopy`)**:
- Focuses the textarea (`reviewEditorInput.focus()`).
- Selects the range (`reviewEditorInput.select()`).
- Executes `document.execCommand('copy')`.
- If both fail, `fallbackCopyCard` is displayed:
  *"Automatic copy was blocked. Please select the text manually."*
- The backend API call is aborted, preventing uncopied suggestions from being consumed.

---

### 3.2 Network Disconnect After Successful Copy
- **Scenario**: Customer copies text successfully, but their mobile connection drops before `POST /api/reviews/:code/use` completes.
- **Handling in `public/js/app.js` (lines 361–366)**:
  ```javascript
  } catch (netErr) {
    console.error('[Buildnest] Error recording usage to server:', netErr);
    onCopyDegraded('Review copied to clipboard. (Usage record could not be synced).');
  }
  ```
- **Observed Behavior**:
  - The customer is notified that the text was copied to their device.
  - The application does **not** falsely claim that the review was recorded in the database.
  - The **Continue to Google Reviews** button is revealed so the customer's momentum is not lost.
  - The suggestion remains unused in the database and will be available for another customer.

---

### 3.3 Fidelity of Final Edited Text
- The copy workflow retrieves text via `reviewEditorInput.value.trim()`.
- Customer additions, deletions, or customizations are guaranteed to be the exact payload copied to the clipboard.
- The "Reset to original wording" button restores `originalReviewText` and updates live word and character counters.

---

## 4. Identified Findings & Defect Classification

### Finding FE-001: Missing Explicit Visual Focus Indicator on Category Filter Pills
- **Severity**: LOW
- **Affected File**: `public/css/style.css` (lines 405–420)
- **Technical Explanation**: While `.category-pill:hover` and `.category-pill.active` are styled with brand colors, there is no distinct `:focus-visible` outline for keyboard-only navigation on desktop. On mobile (touch devices), this has no impact, but on desktop keyboard navigation, focus is slightly subtle.
- **Recommended Correction**: Add an explicit `:focus-visible` rule:
  ```css
  .category-pill:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  ```
