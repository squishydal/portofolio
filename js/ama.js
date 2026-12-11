const BACKEND_URL = 'https://ama-backend-ak1l.onrender.com';
const API_TIMEOUT_MS = 80000; // Allow for a Render Free cold start.

const modal = document.getElementById('amaModal');
const nameInput = document.getElementById('amaName');
const questionInput = document.getElementById('amaText');
const questionCount = document.getElementById('charCount');
const sendButton = document.getElementById('sendBtn');
const formError = document.getElementById('amaError');
const formSuccess = document.getElementById('amaSuccess');
const qaGrid = document.getElementById('qaGrid');
const honeypotInput = document.getElementById('amaWebsite');

let sending = false;

function showFormError(message) {
  formError.textContent = message;
  formError.style.display = 'block';
}

function clearDraft() {
  nameInput.value = '';
  questionInput.value = '';
  questionCount.textContent = '0';
}

function openAMA() {
  modal.classList.add('active');
  nameInput.focus();
}

function closeAMA() {
  modal.classList.remove('active');
  if (sending) return;
  clearDraft();
  formError.style.display = 'none';
  formSuccess.style.display = 'none';
}

async function apiRequest(options, readResponse) {
  if (!BACKEND_URL) throw new Error('The AMA API is not configured.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
  try {
    const response = await fetch(`${BACKEND_URL.replace(/\/+$/, '')}/api/questions`, {
      ...options,
      signal: controller.signal,
      credentials: 'omit',
      redirect: 'error',
    });
    return await readResponse(response);
  } finally {
    clearTimeout(timer);
  }
}

function submitResponse(response) {
  if (response.status === 201) return;
  if (response.status === 429) throw new Error('Too many questions. Please try again in a few minutes.');
  if (response.status === 400 || response.status === 413 || response.status === 415) {
    throw new Error('Could not accept this question. Check the form and try again.');
  }
  throw new Error('Could not confirm delivery. Please wait before resending.');
}

async function sendAMA() {
  if (sending || !modal.classList.contains('active')) return;
  const question = questionInput.value.trim();
  const askedBy = nameInput.value.trim();
  formError.style.display = 'none';
  formSuccess.style.display = 'none';

  if (Array.from(question).length < 3 || Array.from(question).length > 500 ||
      Array.from(askedBy).length > 50) {
    showFormError('Enter a question of 3 to 500 characters and a name of up to 50 characters.');
    return;
  }
  if (!BACKEND_URL) {
    showFormError('The AMA API is not configured.');
    return;
  }

  sending = true;
  sendButton.disabled = true;
  sendButton.textContent = 'Sending...';
  nameInput.readOnly = true;
  questionInput.readOnly = true;
  try {
    await apiRequest({
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, askedBy, website: honeypotInput.value }),
    }, submitResponse);
    clearDraft();
    formSuccess.style.display = 'block';
  } catch (error) {
    showFormError(error.name === 'AbortError' || error.name === 'TypeError'
      ? 'Could not confirm delivery. Please wait before resending.'
      : error.message);
  } finally {
    sending = false;
    sendButton.disabled = false;
    sendButton.textContent = 'Send question →';
    nameInput.readOnly = false;
    questionInput.readOnly = false;
  }
}

questionInput.addEventListener('input', () => {
  questionCount.textContent = questionInput.value.length;
});
questionInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) sendAMA();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && modal.classList.contains('active')) closeAMA();
});
modal.addEventListener('click', (event) => {
  if (event.target === modal) closeAMA();
});

function textElement(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function formatDate(value) {
  if (typeof value !== 'string') return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.getUTCFullYear() < 1900) return '';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function renderQA(questions) {
  if (!Array.isArray(questions)) throw new Error('Invalid AMA feed.');
  const cards = questions.slice(0, 100).flatMap((q) => {
    if (!q || typeof q.question !== 'string' || typeof q.answer !== 'string' ||
        !q.question.trim() || !q.answer.trim()) return [];

    const card = textElement('div', 'qa-card');
    const asker = textElement('div', 'qa-asker', 'Asked by ');
    const name = typeof q.askedBy === 'string' && q.askedBy.trim() ? q.askedBy : 'Anonymous';
    asker.append(textElement('strong', '', name));
    const answer = document.createElement('div');
    answer.append(
      textElement('div', 'qa-answer-label', "Tora's answer"),
      textElement('div', 'qa-answer', q.answer),
    );
    card.append(asker, textElement('div', 'qa-question', q.question),
      textElement('div', 'qa-divider'), answer);
    const date = formatDate(q.answeredAt);
    if (date) card.append(textElement('div', 'qa-date', date));
    return [card];
  });

  qaGrid.replaceChildren(...(cards.length
    ? cards
    : [textElement('div', 'qa-empty', 'No questions answered yet — be the first to ask!')]));
}

async function loadQA() {
  qaGrid.setAttribute('aria-busy', 'true');
  try {
    const data = await apiRequest({}, (response) => {
      if (!response.ok) throw new Error('AMA feed unavailable.');
      return response.json();
    });
    renderQA(data);
  } catch {
    const message = textElement('div', 'qa-empty', 'Could not load the AMA feed. ');
    if (BACKEND_URL) {
      const retry = textElement('button', 'btn-cancel', 'Retry');
      retry.type = 'button';
      retry.addEventListener('click', () => {
        retry.disabled = true;
        loadQA();
      });
      message.append(retry);
    }
    qaGrid.replaceChildren(message);
  } finally {
    qaGrid.setAttribute('aria-busy', 'false');
  }
}

loadQA();
