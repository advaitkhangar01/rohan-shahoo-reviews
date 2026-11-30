/**
 * Buildnest Nagpur — Review & Connect Frontend Application
 * Lightweight Vanilla JavaScript with direct PostgreSQL API integration.
 * Zero external frontend frameworks or heavy dependencies.
 */

(function () {
  'use strict';

  // Config & Endpoints
  const API_BASE = '/api/reviews';
  const GOOGLE_REVIEW_URL = 'https://g.page/r/CSkRBiOxGWLrEBM/review';

  // State
  let availableReviews = [];
  let categories = [];
  let activeCategory = 'all';
  let activeSelectedReview = null;
  let originalReviewText = '';

  // DOM Elements
  const categoryNav = document.getElementById('categoryNav');
  const allCountBadge = document.getElementById('allCountBadge');
  const availableCountText = document.getElementById('availableCountText');
  const suggestionsGrid = document.getElementById('suggestionsGrid');
  const loadingState = document.getElementById('loadingState');
  const emptyState = document.getElementById('emptyState');

  // Editor Elements
  const editorSection = document.getElementById('editorSection');
  const editorCard = document.getElementById('editorCard');
  const editorCategoryTag = document.getElementById('editorCategoryTag');
  const editorReviewCode = document.getElementById('editorReviewCode');
  const btnCancelEdit = document.getElementById('btnCancelEdit');
  const reviewEditorInput = document.getElementById('reviewEditorInput');
  const wordCountLabel = document.getElementById('wordCountLabel');
  const charCountLabel = document.getElementById('charCountLabel');
  const btnResetEditor = document.getElementById('btnResetEditor');
  const editorStatusBanner = document.getElementById('editorStatusBanner');
  const statusTitle = document.getElementById('statusTitle');
  const statusDesc = document.getElementById('statusDesc');
  const btnCopyReview = document.getElementById('btnCopyReview');
  const copyBtnText = document.getElementById('copyBtnText');
  const btnContinueGoogle = document.getElementById('btnContinueGoogle');
  const fallbackCopyCard = document.getElementById('fallbackCopyCard');
  const toastMount = document.getElementById('toastMount');
  const currentYear = document.getElementById('currentYear');

  if (currentYear) {
    currentYear.textContent = new Date().getFullYear();
  }

  /* --------------------------------------------------------------------------
     1. TOAST NOTIFICATIONS
     -------------------------------------------------------------------------- */
  function showToast(message, type = 'info', duration = 4000) {
    if (!toastMount) return;
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.setAttribute('role', 'alert');
    toast.innerHTML = `
      <span>${escapeHtml(message)}</span>
      <button type="button" aria-label="Dismiss notification" style="color:rgba(255,255,255,0.7);font-size:16px;">&times;</button>
    `;

    toast.querySelector('button').addEventListener('click', () => {
      toast.remove();
    });

    toastMount.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      toast.style.transition = 'all 0.25s ease';
      setTimeout(() => toast.remove(), 250);
    }, duration);
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* --------------------------------------------------------------------------
     2. API FETCHING
     -------------------------------------------------------------------------- */
  async function fetchCategories() {
    try {
      const res = await fetch(`${API_BASE}/categories`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.success && Array.isArray(data.categories)) {
        categories = data.categories;
        renderCategoryPills();
      }
    } catch (err) {
      console.warn('[Buildnest] Could not load categories:', err);
    }
  }

  async function fetchReviews(category = 'all') {
    renderLoading(true);
    try {
      let url = API_BASE;
      if (category && category !== 'all') {
        url += `?category=${encodeURIComponent(category)}`;
      }
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.success && Array.isArray(data.reviews)) {
        availableReviews = data.reviews;
        renderReviewsGrid();
        updateAvailableCountText();
      }
    } catch (err) {
      console.error('[Buildnest] Error fetching reviews:', err);
      suggestionsGrid.innerHTML = `
        <div class="empty-state">
          <h3>Unable to load suggestions</h3>
          <p>Please check your internet connection or reload the page.</p>
          <button type="button" class="btn-select-suggestion" onclick="window.location.reload()">Reload Page</button>
        </div>
      `;
    } finally {
      renderLoading(false);
    }
  }

  /* --------------------------------------------------------------------------
     3. RENDERING UI
     -------------------------------------------------------------------------- */
  function renderCategoryPills() {
    if (!categoryNav) return;

    let totalAvailable = 0;
    categories.forEach(c => totalAvailable += (c.availableCount || 0));

    if (allCountBadge) {
      allCountBadge.textContent = totalAvailable;
    }

    // Keep "All Suggestions" pill, then append category pills
    const allPill = categoryNav.querySelector('[data-category="all"]');
    categoryNav.innerHTML = '';
    if (allPill) {
      categoryNav.appendChild(allPill);
    }

    categories.forEach(cat => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `category-pill ${activeCategory === cat.name ? 'active' : ''}`;
      btn.dataset.category = cat.name;
      btn.innerHTML = `
        <span>${escapeHtml(cat.name)}</span>
        <span class="pill-count">${cat.availableCount}</span>
      `;
      btn.addEventListener('click', () => {
        selectCategory(cat.name);
      });
      categoryNav.appendChild(btn);
    });

    if (allPill) {
      allPill.className = `category-pill ${activeCategory === 'all' ? 'active' : ''}`;
    }
  }

  function selectCategory(catName) {
    activeCategory = catName;

    // Update active pill styling
    const pills = categoryNav.querySelectorAll('.category-pill');
    pills.forEach(pill => {
      pill.classList.toggle('active', pill.dataset.category === catName);
    });

    fetchReviews(catName);
  }

  function renderLoading(isLoading) {
    if (loadingState) {
      loadingState.style.display = isLoading ? 'block' : 'none';
    }
  }

  function updateAvailableCountText() {
    if (!availableCountText) return;
    const count = availableReviews.length;
    if (activeCategory === 'all') {
      availableCountText.textContent = `${count} suggestion${count === 1 ? '' : 's'} available to share`;
    } else {
      availableCountText.textContent = `${count} suggestion${count === 1 ? '' : 's'} in "${activeCategory}"`;
    }
  }

  function renderReviewsGrid() {
    if (!suggestionsGrid) return;
    suggestionsGrid.innerHTML = '';

    if (availableReviews.length === 0) {
      if (emptyState) emptyState.style.display = 'block';
      return;
    }

    if (emptyState) emptyState.style.display = 'none';

    availableReviews.forEach(item => {
      const card = document.createElement('article');
      card.className = `suggestion-card ${activeSelectedReview && activeSelectedReview.reviewCode === item.reviewCode ? 'selected-active' : ''}`;
      card.id = `card-${item.reviewCode}`;

      card.innerHTML = `
        <div class="card-top-row">
          <span class="card-category-badge">${escapeHtml(item.category)}</span>
          <span class="card-code">${escapeHtml(item.reviewCode)}</span>
        </div>
        <p class="card-text">&ldquo;${escapeHtml(item.reviewText)}&rdquo;</p>
        <div class="card-footer">
          <div class="card-meta-info">
            <span>${item.wordCount || item.reviewText.split(/\s+/).length} words</span>
            ${item.writingStyle ? `<span>&bull; ${escapeHtml(item.writingStyle)}</span>` : ''}
          </div>
          <button type="button" class="btn-select-suggestion" data-code="${escapeHtml(item.reviewCode)}" aria-label="Use suggestion ${escapeHtml(item.reviewCode)}">
            <span>Use Suggestion</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="9 18 15 12 9 6"></polyline>
            </svg>
          </button>
        </div>
      `;

      card.querySelector('.btn-select-suggestion').addEventListener('click', () => {
        openEditor(item);
      });

      suggestionsGrid.appendChild(card);
    });
  }

  /* --------------------------------------------------------------------------
     4. EDITOR WORKFLOW
     -------------------------------------------------------------------------- */
  function openEditor(review) {
    activeSelectedReview = review;
    originalReviewText = review.reviewText;

    if (editorCategoryTag) editorCategoryTag.textContent = review.category;
    if (editorReviewCode) editorReviewCode.textContent = review.reviewCode;
    if (reviewEditorInput) {
      reviewEditorInput.value = review.reviewText;
      updateEditorCounts();
    }

    // Reset status UI
    if (editorStatusBanner) editorStatusBanner.style.display = 'none';
    if (btnContinueGoogle) btnContinueGoogle.style.display = 'none';
    if (fallbackCopyCard) fallbackCopyCard.style.display = 'none';
    if (copyBtnText) copyBtnText.textContent = 'Copy Review';
    if (btnCopyReview) {
      btnCopyReview.disabled = false;
      btnCopyReview.style.display = 'inline-flex';
    }

    // Update active highlight on cards
    document.querySelectorAll('.suggestion-card').forEach(c => c.classList.remove('selected-active'));
    const activeCard = document.getElementById(`card-${review.reviewCode}`);
    if (activeCard) activeCard.classList.add('selected-active');

    // Display editor section and scroll smoothly into view
    if (editorSection) {
      editorSection.style.display = 'block';
      editorSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  function closeEditor() {
    activeSelectedReview = null;
    originalReviewText = '';
    if (editorSection) editorSection.style.display = 'none';
    document.querySelectorAll('.suggestion-card').forEach(c => c.classList.remove('selected-active'));
  }

  function updateEditorCounts() {
    if (!reviewEditorInput) return;
    const text = reviewEditorInput.value.trim();
    const words = text ? text.split(/\s+/).length : 0;
    const chars = reviewEditorInput.value.length;

    if (wordCountLabel) wordCountLabel.textContent = `${words} word${words === 1 ? '' : 's'}`;
    if (charCountLabel) charCountLabel.textContent = `${chars} char${chars === 1 ? '' : 's'}`;
  }

  /* --------------------------------------------------------------------------
     5. COPY WORKFLOW & POSTGRESQL ATOMIC CONSUMPTION
     -------------------------------------------------------------------------- */
  async function handleCopyWorkflow() {
    if (!activeSelectedReview || !reviewEditorInput) return;

    const finalText = reviewEditorInput.value.trim();
    if (!finalText) {
      showToast('Please type some review text before copying.', 'warning');
      return;
    }

    const reviewCode = activeSelectedReview.reviewCode;
    btnCopyReview.disabled = true;
    copyBtnText.textContent = 'Copying...';

    // Step 1: Copy to clipboard
    let copySuccess = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(finalText);
        copySuccess = true;
      } else {
        copySuccess = fallbackClipboardCopy(finalText);
      }
    } catch (clipErr) {
      console.warn('[Buildnest] Modern clipboard write failed, trying fallback:', clipErr);
      copySuccess = fallbackClipboardCopy(finalText);
    }

    btnCopyReview.disabled = false;
    if (copyBtnText) copyBtnText.textContent = 'Copy Again';

    // Ensure Continue to Google Reviews button is rendered and visible
    if (btnContinueGoogle) {
      btnContinueGoogle.style.display = 'inline-flex';
    }

    if (!copySuccess) {
      if (fallbackCopyCard) fallbackCopyCard.style.display = 'block';
      showToast('Automatic copy was blocked. Please select the text manually, then click Continue.', 'warning', 5000);
      if (editorStatusBanner) {
        editorStatusBanner.className = 'editor-status-banner';
        editorStatusBanner.style.display = 'flex';
        if (statusTitle) statusTitle.textContent = 'Copy text manually';
        if (statusDesc) statusDesc.textContent = 'Clipboard access was blocked. Please select and copy your text above, then click Continue to Google Reviews.';
      }
      return;
    }

    // Step 2: Show immediate copy success
    onCopySuccess(finalText);

    // Step 3: Record backend usage in PostgreSQL asynchronously (decoupled so DB latency or failure never blocks redirect)
    recordUsageAsync(reviewCode);
  }

  async function recordUsageAsync(reviewCode) {
    try {
      const res = await fetch(`${API_BASE}/${encodeURIComponent(reviewCode)}/use`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ copied: true })
      });

      const data = await res.json();

      if (res.status === 200 && data.success) {
        consumeSuggestionLocally(reviewCode);
      } else if (res.status === 409) {
        // Concurrency conflict: claimed by another visitor
        onCopyConflict(reviewCode);
      } else {
        // Unexpected server response
        onCopyDegraded(data.message || 'Review copied to clipboard.');
      }
    } catch (netErr) {
      console.error('[Buildnest] Error recording usage to server:', netErr);
      onCopyDegraded('Review copied to clipboard. (Usage record could not be synced).');
    }
  }

  function fallbackClipboardCopy(text) {
    try {
      reviewEditorInput.focus();
      reviewEditorInput.select();
      const successful = document.execCommand('copy');
      return successful;
    } catch (err) {
      return false;
    }
  }

  function onCopySuccess(text, message) {
    showToast('Copied to clipboard!', 'success');

    if (editorStatusBanner) {
      editorStatusBanner.className = 'editor-status-banner';
      editorStatusBanner.style.display = 'flex';
      if (statusTitle) statusTitle.textContent = 'Review text copied to clipboard!';
      if (statusDesc) statusDesc.textContent = 'Your review is ready. Click "Continue to Google Reviews" below to paste and submit your feedback.';
    }

    if (btnContinueGoogle) {
      btnContinueGoogle.style.display = 'inline-flex';
    }

    btnCopyReview.disabled = false;
    if (copyBtnText) copyBtnText.textContent = 'Copy Again';
  }

  function onCopyConflict(reviewCode) {
    showToast('Text copied! Note: this suggestion was just claimed by another visitor.', 'warning', 5000);

    if (editorStatusBanner) {
      editorStatusBanner.className = 'editor-status-banner';
      editorStatusBanner.style.display = 'flex';
      if (statusTitle) statusTitle.textContent = 'Copied to clipboard (Suggestion Claimed)';
      if (statusDesc) statusDesc.textContent = 'Your customized text was successfully copied to your clipboard. Since another customer just selected this suggestion, it has been removed from the public list.';
    }

    if (btnContinueGoogle) {
      btnContinueGoogle.style.display = 'inline-flex';
    }

    btnCopyReview.disabled = false;
    if (copyBtnText) copyBtnText.textContent = 'Copy Again';

    consumeSuggestionLocally(reviewCode);
  }

  function onCopyDegraded(message) {
    showToast(message, 'warning');

    if (editorStatusBanner) {
      editorStatusBanner.className = 'editor-status-banner';
      editorStatusBanner.style.display = 'flex';
      if (statusTitle) statusTitle.textContent = 'Review text copied to clipboard';
      if (statusDesc) statusDesc.textContent = 'You can paste your review on Google. Proceed with the button below.';
    }

    if (btnContinueGoogle) {
      btnContinueGoogle.style.display = 'inline-flex';
    }

    btnCopyReview.disabled = false;
    if (copyBtnText) copyBtnText.textContent = 'Copy Again';
  }

  function consumeSuggestionLocally(reviewCode) {
    // Remove from in-memory array
    availableReviews = availableReviews.filter(r => r.reviewCode !== reviewCode);

    // Remove DOM card smoothly
    const card = document.getElementById(`card-${reviewCode}`);
    if (card) {
      card.style.opacity = '0';
      card.style.transform = 'scale(0.96)';
      card.style.transition = 'all 0.25s ease';
      setTimeout(() => card.remove(), 260);
    }

    updateAvailableCountText();
    // Refresh category counters from database
    fetchCategories();
  }

  /* --------------------------------------------------------------------------
     6. EVENT LISTENERS
     -------------------------------------------------------------------------- */
  function setupEventListeners() {
    // Live word and char count
    if (reviewEditorInput) {
      reviewEditorInput.addEventListener('input', updateEditorCounts);
    }

    // Reset editor wording
    if (btnResetEditor) {
      btnResetEditor.addEventListener('click', () => {
        if (reviewEditorInput && originalReviewText) {
          reviewEditorInput.value = originalReviewText;
          updateEditorCounts();
          showToast('Text reset to original suggestion.', 'info', 2000);
        }
      });
    }

    // Close editor
    if (btnCancelEdit) {
      btnCancelEdit.addEventListener('click', closeEditor);
    }

    // Copy Review button
    if (btnCopyReview) {
      btnCopyReview.addEventListener('click', handleCopyWorkflow);
    }

    // Continue to Google Reviews button
    if (btnContinueGoogle) {
      btnContinueGoogle.addEventListener('click', (e) => {
        e.preventDefault();
        window.location.assign(GOOGLE_REVIEW_URL);
      });
    }

    // Category "All Suggestions" pill
    const allPill = categoryNav?.querySelector('[data-category="all"]');
    if (allPill) {
      allPill.addEventListener('click', () => {
        selectCategory('all');
      });
    }
  }

  /* --------------------------------------------------------------------------
     7. INITIALIZATION
     -------------------------------------------------------------------------- */
  function init() {
    setupEventListeners();
    fetchCategories();
    fetchReviews('all');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
