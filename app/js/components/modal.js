/**
 * MODAL.JS — Modal manager
 */

export function openModal(content, options = {}) {
  const overlay = document.getElementById('modal-overlay');
  const container = document.getElementById('modal-container');
  const modalContent = document.getElementById('modal-content');

  if (options.maxWidth) container.style.maxWidth = options.maxWidth;
  else container.style.maxWidth = '560px';

  modalContent.innerHTML = content;
  overlay.classList.remove('hidden');
  document.body.style.overflow = 'hidden';

  // Close on overlay click
  overlay.onclick = (e) => {
    if (e.target === overlay) closeModal();
  };

  // Close button
  const closeBtn = modalContent.querySelector('.close-btn, [data-close-modal]');
  if (closeBtn) closeBtn.onclick = closeModal;

  // Focus first input
  setTimeout(() => {
    const firstInput = modalContent.querySelector('input');
    if (firstInput) firstInput.focus();
  }, 100);
}

export function closeModal() {
  const overlay = document.getElementById('modal-overlay');
  overlay.classList.add('hidden');
  document.body.style.overflow = '';
}

// Bind ESC key
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModal();
});
