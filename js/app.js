/**
 * BUILDNEST NAGPUR — CUSTOMER REVIEW & CONNECT APPLICATION
 * Lightweight, accessible, responsive client-side application.
 * Source of truth: Buildnest_Genuine_Review_Suggestions_50.xlsx
 */

(function () {
  'use strict';

  // Constants & Config
  const GOOGLE_REVIEW_URL = 'https://g.page/r/CSkRBiOxGWLrEBM/review';
  const STORAGE_KEY_USED_REVIEWS = 'buildnest_used_reviews';

  // State
  let allReviews = [];
  let availableReviews = [];
  let currentCategory = 'all';
  let searchQuery = '';
  let selectedReview = null;
  let originalReviewText = '';

  // DOM Elements
  const suggestionsGrid = document.getElementById('suggestionsGrid');
  const emptySuggestions = document.getElementById('emptySuggestions');
  const searchInput = document.getElementById('searchInput');
  const searchClearBtn = document.getElementById('searchClearBtn');
  const categoryFilters = document.getElementById('categoryFilters');
  const resultsCountText = document.getElementById('resultsCountText');
  const hiddenUsedNotice = document.getElementById('hiddenUsedNotice');
  const hiddenCountBadge = document.getElementById('hiddenCountBadge');
  const restoreUsedBtn = document.getElementById('restoreUsedBtn');

  // Editor Elements
  const reviewEditorSection = document.getElementById('reviewEditorSection');
  const editorCard = document.getElementById('editorCard');
  const editorReviewId = document.getElementById('editorReviewId');
  const editorCategoryTag = document.getElementById('editorCategoryTag');
  const editorStyleTag = document.getElementById('editorStyleTag');
  const reviewTextEditor = document.getElementById('reviewTextEditor');
  const wordCountDisplay = document.getElementById('wordCountDisplay');
  const charCountDisplay = document.getElementById('charCountDisplay');
  const btnResetText = document.getElementById('btnResetText');
  const copyFeedbackBanner = document.getElementById('copyFeedbackBanner');
  const btnCopyReview = document.getElementById('btnCopyReview');
  const btnContinueGoogle = document.getElementById('btnContinueGoogle');
  const fallbackCopyBox = document.getElementById('fallbackCopyBox');

  // Sticky Mobile Bar
  const mobileStickyBar = document.getElementById('mobileStickyBar');
  const stickyBarTitle = document.getElementById('stickyBarTitle');
  const stickyBarBtn = document.getElementById('stickyBarBtn');

  // Toast Container
  const toastContainer = document.getElementById('toastContainer');

  // Copyright Year
  const currentYearElem = document.getElementById('currentYear');
  if (currentYearElem) {
    currentYearElem.textContent = new Date().getFullYear();
  }

  /* --------------------------------------------------------------------------
     1. STORAGE MANAGEMENT (Device-Specific Suggestion Consumption)
     -------------------------------------------------------------------------- */
  function getUsedReviewIds() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_USED_REVIEWS);
      return stored ? JSON.parse(stored) : [];
    } catch (e) {
      console.warn('[Buildnest] localStorage inaccessible:', e);
      return [];
    }
  }

  function markReviewAsUsed(reviewId) {
    if (!reviewId) return;
    try {
      const used = getUsedReviewIds();
      if (!used.includes(reviewId)) {
        used.push(reviewId);
        localStorage.setItem(STORAGE_KEY_USED_REVIEWS, JSON.stringify(used));
      }
    } catch (e) {
      console.warn('[Buildnest] Unable to save to localStorage:', e);
    }
  }

  function restoreAllUsedReviews() {
    try {
      localStorage.removeItem(STORAGE_KEY_USED_REVIEWS);
      showToast('All review suggestions have been restored on this device.', 'info');
      refreshSuggestionPool();
    } catch (e) {
      console.warn('[Buildnest] Error restoring reviews:', e);
    }
  }

  /* --------------------------------------------------------------------------
     2. DATA INITIALIZATION & FILTERING
     -------------------------------------------------------------------------- */
  async function loadReviewData() {
    if (window.BUILDNEST_REVIEWS && Array.isArray(window.BUILDNEST_REVIEWS) && window.BUILDNEST_REVIEWS.length > 0) {
      allReviews = window.BUILDNEST_REVIEWS;
      initApp();
      return;
    }

    try {
      const response = await fetch('review-suggestions.json');
      if (!response.ok) throw new Error(`HTTP error ${response.status}`);
      allReviews = await response.json();
      initApp();
    } catch (err) {
      console.error('[Buildnest] Failed to fetch review suggestions:', err);
      if (window.BUILDNEST_REVIEWS) {
        allReviews = window.BUILDNEST_REVIEWS;
        initApp();
      } else {
        suggestionsGrid.innerHTML = `
          <div style="grid-column: 1 / -1; padding: 40px; text-align: center; background: #fff; border-radius: 12px; border: 1px solid #E8E6E3;">
            <p style="font-weight: 600; color: #0F5C69; margin-bottom: 8px;">Review suggestions could not be loaded.</p>
            <p style="color: #5F666E; margin-bottom: 16px;">You can still proceed directly to write your own review on Google.</p>
            <a href="${GOOGLE_REVIEW_URL}" target="_blank" rel="noopener noreferrer" class="btn-primary-google" style="margin: 0 auto;">Write a Google Review</a>
          </div>
        `;
      }
    }
  }

  function initApp() {
    buildCategoryTabs();
    refreshSuggestionPool();
    setupEventListeners();
  }

  function refreshSuggestionPool() {
    const usedIds = getUsedReviewIds();
    availableReviews = allReviews.filter(item => !usedIds.includes(item.id));

    // Update hidden count notice
    const hiddenCount = allReviews.length - availableReviews.length;
    if (hiddenCount > 0) {
      hiddenUsedNotice.style.display = 'inline-flex';
      hiddenCountBadge.textContent = hiddenCount;
    } else {
      hiddenUsedNotice.style.display = 'none';
    }

    updateCategoryTabCounts();
    renderSuggestions();
  }

  function buildCategoryTabs() {
    // Collect unique categories
    const categories = Array.from(new Set(allReviews.map(r => r.category)));

    let html = `
      <button type="button" class="filter-btn active" data-category="all" aria-pressed="true">
        <span>All Suggestions</span>
        <span class="filter-count" id="count-all">${allReviews.length}</span>
      </button>
    `;

    categories.forEach(cat => {
      const safeId = cat.toLowerCase().replace(/[^a-z0-9]/g, '-');
      html += `
        <button type="button" class="filter-btn" data-category="${escapeHtml(cat)}" aria-pressed="false">
          <span>${escapeHtml(cat)}</span>
          <span class="filter-count" id="count-${safeId}">0</span>
        </button>
      `;
    });

    categoryFilters.innerHTML = html;
  }

  function updateCategoryTabCounts() {
    const totalElem = document.getElementById('count-all');
    if (totalElem) totalElem.textContent = availableReviews.length;

    const categories = Array.from(new Set(allReviews.map(r => r.category)));
    categories.forEach(cat => {
      const safeId = cat.toLowerCase().replace(/[^a-z0-9]/g, '-');
      const elem = document.getElementById(`count-${safeId}`);
      if (elem) {
        const count = availableReviews.filter(r => r.category === cat).length;
        elem.textContent = count;
      }
    });
  }

  /* --------------------------------------------------------------------------
     3. RENDERING CARDS
     -------------------------------------------------------------------------- */
  function renderSuggestions() {
    let filtered = availableReviews;

    // Filter by category
    if (currentCategory !== 'all') {
      filtered = filtered.filter(item => item.category === currentCategory);
    }

    // Filter by search query
    if (searchQuery.trim().length > 0) {
      const q = searchQuery.toLowerCase().trim();
      filtered = filtered.filter(item => 
        item.reviewText.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.writingStyle.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
      );
    }

    // Update Results Bar
    resultsCountText.textContent = `Showing ${filtered.length} of ${availableReviews.length} available suggestions`;

    // Empty State Check
    if (filtered.length === 0) {
      suggestionsGrid.style.display = 'none';
      emptySuggestions.style.display = 'block';
      return;
    }

    suggestionsGrid.style.display = 'grid';
    emptySuggestions.style.display = 'none';

    // Render Cards
    suggestionsGrid.innerHTML = filtered.map(item => {
      const isSelected = selectedReview && selectedReview.id === item.id;
      return `
        <article class="suggestion-card ${isSelected ? 'is-selected' : ''}" id="card-${item.id}" data-id="${item.id}">
          <div class="suggestion-card-header">
            <span class="card-category-badge">${escapeHtml(item.category)}</span>
            <span class="card-style-pill">${escapeHtml(item.writingStyle)}</span>
          </div>
          <div class="suggestion-card-body">
            <p class="suggestion-text">“${escapeHtml(item.reviewText)}”</p>
          </div>
          <div class="suggestion-meta-row">
            <span class="suggestion-id">${item.id}</span>
            <span>${item.wordCount} words</span>
          </div>
          <button type="button" class="btn-use-suggestion" data-action="select" data-id="${item.id}" aria-label="Copy and open Google review">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
            </svg>
            <span>Copy &amp; Open Google Review</span>
          </button>
        </article>
      `;
    }).join('');
  }

  /* --------------------------------------------------------------------------
     4. DIRECT COPY & REDIRECT TO GOOGLE REVIEWS
     -------------------------------------------------------------------------- */
  async function selectAndRedirectToGoogle(id, btnElement) {
    const item = allReviews.find(r => r.id === id);
    if (!item) return;

    selectedReview = item;
    originalReviewText = item.reviewText;

    // Populate editor in background in case user navigates back
    if (editorReviewId) editorReviewId.textContent = item.id;
    if (editorCategoryTag) editorCategoryTag.textContent = item.category;
    if (editorStyleTag) editorStyleTag.textContent = `Style: ${item.writingStyle}`;
    if (reviewTextEditor) {
      reviewTextEditor.value = item.reviewText;
      updateEditorCounts();
    }

    // 1. Copy text to clipboard immediately
    const textToCopy = item.reviewText;
    let copySuccess = false;

    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(textToCopy);
        copySuccess = true;
      } catch (err) {
        console.warn('[Buildnest] navigator.clipboard error:', err);
      }
    }

    if (!copySuccess) {
      try {
        const tempTextarea = document.createElement('textarea');
        tempTextarea.value = textToCopy;
        tempTextarea.style.position = 'fixed';
        tempTextarea.style.opacity = '0';
        tempTextarea.style.left = '-999999px';
        tempTextarea.style.top = '-999999px';
        document.body.appendChild(tempTextarea);
        tempTextarea.focus();
        tempTextarea.select();
        copySuccess = document.execCommand('copy');
        document.body.removeChild(tempTextarea);
      } catch (err) {
        console.warn('[Buildnest] execCommand fallback failed:', err);
      }
    }

    // 2. Mark review as used so it disappears from this device's pool
    markReviewAsUsed(item.id);

    // 3. Visual feedback on the tapped button
    if (btnElement) {
      btnElement.classList.add('copied');
      btnElement.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="20 6 9 17 4 12"></polyline>
        </svg>
        <span>Copied! Opening Google...</span>
      `;
    }

    // 4. Floating Toast Notification
    showToast('Review copied! Opening Google Reviews...', 'success');

    // 5. Open Google Reviews directly without jumping down to editor
    setTimeout(() => {
      const newWin = window.open(GOOGLE_REVIEW_URL, '_blank');
      if (!newWin || newWin.closed || typeof newWin.closed === 'undefined') {
        window.location.href = GOOGLE_REVIEW_URL;
      }
    }, 450);
  }

  /* --------------------------------------------------------------------------
     4B. SUGGESTION SELECTION & LIVE EDITOR (Optional manual editing)
     -------------------------------------------------------------------------- */
  function selectSuggestion(id) {
    const item = allReviews.find(r => r.id === id);
    if (!item) return;

    selectedReview = item;
    originalReviewText = item.reviewText;

    // Update Card UI
    document.querySelectorAll('.suggestion-card').forEach(c => {
      c.classList.remove('is-selected');
      const btn = c.querySelector('.btn-use-suggestion span');
      if (btn) btn.textContent = 'Use This Suggestion';
    });

    const activeCard = document.getElementById(`card-${id}`);
    if (activeCard) {
      activeCard.classList.add('is-selected');
      const btn = activeCard.querySelector('.btn-use-suggestion span');
      if (btn) btn.textContent = 'Selected';
    }

    // Populate Editor
    editorReviewId.textContent = item.id;
    editorCategoryTag.textContent = item.category;
    editorStyleTag.textContent = `Style: ${item.writingStyle}`;
    reviewTextEditor.value = item.reviewText;
    updateEditorCounts();

    // Reset Copy Feedback Banner
    copyFeedbackBanner.classList.remove('show');
    btnCopyReview.classList.remove('copied');
    btnCopyReview.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
      </svg>
      <span>Copy Review Text</span>
    `;

    // Hide fallback box
    fallbackCopyBox.style.display = 'none';

    // Show Mobile Sticky Bar
    stickyBarTitle.textContent = `${item.id}: ${item.category}`;
    mobileStickyBar.classList.add('visible');

    // Smoothly scroll to editor
    reviewEditorSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    reviewTextEditor.focus();
  }

  function updateEditorCounts() {
    const text = reviewTextEditor.value.trim();
    const words = text.length > 0 ? text.split(/\s+/).length : 0;
    const chars = reviewTextEditor.value.length;

    wordCountDisplay.textContent = `${words} words`;
    charCountDisplay.textContent = `${chars} characters`;
  }

  function resetEditorText() {
    if (!selectedReview) return;
    reviewTextEditor.value = originalReviewText;
    updateEditorCounts();
    showToast('Review text reset to original suggestion.', 'info');
  }

  /* --------------------------------------------------------------------------
     5. CLIPBOARD COPY INTERACTION & FALLBACK
     -------------------------------------------------------------------------- */
  async function copyReviewText() {
    const textToCopy = reviewTextEditor.value.trim();

    if (!textToCopy) {
      showToast('Please enter or select a review to copy.', 'info');
      return;
    }

    let copySuccess = false;

    // Modern Clipboard API
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(textToCopy);
        copySuccess = true;
      } catch (err) {
        console.warn('[Buildnest] navigator.clipboard error, falling back:', err);
      }
    }

    // ExecCommand Fallback
    if (!copySuccess) {
      try {
        reviewTextEditor.select();
        reviewTextEditor.setSelectionRange(0, 99999);
        copySuccess = document.execCommand('copy');
      } catch (err) {
        console.warn('[Buildnest] execCommand fallback failed:', err);
      }
    }

    if (copySuccess) {
      // 1. Visual state feedback on Copy Button
      btnCopyReview.classList.add('copied');
      btnCopyReview.innerHTML = `
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="20 6 9 17 4 12"></polyline>
        </svg>
        <span>Review Copied! ✓</span>
      `;

      // 2. Show confirmation banner
      copyFeedbackBanner.classList.add('show');

      // 3. Floating Toast Notification
      showToast('Review text copied to clipboard. You can edit it further on Google before submitting.', 'success');

      // 4. Persist device-specific usage: this suggestion disappears from the current device's pool
      if (selectedReview) {
        markReviewAsUsed(selectedReview.id);
        
        // Refresh available pool after a momentary delay so the user clearly sees their action
        setTimeout(() => {
          refreshSuggestionPool();
        }, 1200);
      }
    } else {
      // Show fallback box with manual instructions
      fallbackCopyBox.style.display = 'block';
      fallbackCopyBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      showToast('Unable to auto-copy. Please manually select and copy the text in the box above.', 'info');
    }
  }

  /* --------------------------------------------------------------------------
     6. TOAST NOTIFICATIONS
     -------------------------------------------------------------------------- */
  function showToast(message, type = 'info') {
    if (!toastContainer) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    let iconSvg = '';
    if (type === 'success') {
      iconSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#10B981" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>`;
    } else {
      iconSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#38BDF8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>`;
    }

    toast.innerHTML = `${iconSvg}<span>${escapeHtml(message)}</span>`;
    toastContainer.appendChild(toast);

    // Trigger animation
    requestAnimationFrame(() => {
      toast.classList.add('show');
    });

    // Remove after 4 seconds
    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 300);
    }, 4000);
  }

  /* --------------------------------------------------------------------------
     7. EVENT LISTENERS
     -------------------------------------------------------------------------- */
  function setupEventListeners() {
    // Category Tabs Click
    categoryFilters.addEventListener('click', (e) => {
      const btn = e.target.closest('.filter-btn');
      if (!btn) return;

      document.querySelectorAll('.filter-btn').forEach(b => {
        b.classList.remove('active');
        b.setAttribute('aria-pressed', 'false');
      });

      btn.classList.add('active');
      btn.setAttribute('aria-pressed', 'true');
      currentCategory = btn.getAttribute('data-category');
      renderSuggestions();
    });

    // Search Input
    searchInput.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      renderSuggestions();
    });

    searchClearBtn.addEventListener('click', () => {
      searchInput.value = '';
      searchQuery = '';
      searchInput.focus();
      renderSuggestions();
    });

    // Suggestion Grid delegation: Tap directly copies & redirects to Google Reviews
    suggestionsGrid.addEventListener('click', (e) => {
      const selectBtn = e.target.closest('[data-action="select"]');
      if (selectBtn) {
        e.preventDefault();
        const id = selectBtn.getAttribute('data-id');
        selectAndRedirectToGoogle(id, selectBtn);
        return;
      }

      const card = e.target.closest('.suggestion-card');
      if (card) {
        const id = card.getAttribute('data-id');
        const btn = card.querySelector('[data-action="select"]');
        selectAndRedirectToGoogle(id, btn);
      }
    });

    // Editor actions
    reviewTextEditor.addEventListener('input', updateEditorCounts);
    btnResetText.addEventListener('click', resetEditorText);
    btnCopyReview.addEventListener('click', copyReviewText);

    // Continue to Google Reviews
    btnContinueGoogle.addEventListener('click', () => {
      window.open(GOOGLE_REVIEW_URL, '_blank', 'noopener,noreferrer');
    });

    // Restore used reviews
    restoreUsedBtn.addEventListener('click', restoreAllUsedReviews);

    // Sticky mobile bar button
    stickyBarBtn.addEventListener('click', () => {
      if (selectedReview) {
        selectAndRedirectToGoogle(selectedReview.id, stickyBarBtn);
      } else {
        window.open(GOOGLE_REVIEW_URL, '_blank', 'noopener,noreferrer');
      }
    });

    // Keyboard navigation: Escape clears search
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.activeElement === searchInput) {
        searchInput.value = '';
        searchQuery = '';
        renderSuggestions();
      }
    });
  }

  /* --------------------------------------------------------------------------
     8. UTILS
     -------------------------------------------------------------------------- */
  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // Start initialization
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', loadReviewData);
  } else {
    loadReviewData();
  }

})();
