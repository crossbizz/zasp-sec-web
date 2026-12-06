import { captureEarlyAccessSubmission, captureExposureReviewSubmission } from './analytics';

const planField = document.querySelector<HTMLSelectElement>('[data-plan]');
if (planField) {
  const plan = new URLSearchParams(location.search).get('plan');
  if (plan && Array.from(planField.options).some(option => option.value === plan)) {
    planField.value = plan;
  }
}

for (const form of document.querySelectorAll<HTMLFormElement>('form[data-site-form]')) {
  const status = form.querySelector<HTMLElement>('[data-form-status]');
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (!status || !submit) continue;

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled || !form.reportValidity()) return;

    const body = new URLSearchParams();
    for (const [key, value] of new FormData(form)) {
      if (typeof value === 'string') body.append(key, value);
    }

    submit.disabled = true;
    status.textContent = 'Sending…';
    status.dataset.state = 'pending';
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        body,
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(15_000),
      });
      const result: unknown = await response.json();
      if (typeof result !== 'object' || result === null || !('message' in result) || typeof result.message !== 'string') {
        throw new Error('Unexpected form response');
      }
      status.textContent = result.message;
      status.dataset.state = response.ok ? 'success' : 'error';
      if (response.ok) {
        form.reset();
        if (form.hasAttribute('data-exposure-review-form')) {
          captureExposureReviewSubmission(body.get('source'), body.get('useCase'));
        } else if (body.get('source') === 'early-access' && planField?.form === form) {
          captureEarlyAccessSubmission(body.get('interest'));
        }
      }
    } catch {
      status.textContent = 'We couldn\'t send the form. Please try again.';
      status.dataset.state = 'error';
    } finally {
      submit.disabled = false;
    }
  });
}
