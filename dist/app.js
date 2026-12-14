const examPicker = document.querySelector('#exam');
const subjectPicker = document.querySelector('#subjects');
const content = document.querySelector('#content');
const title = document.querySelector('#section-title');
const menu = [...document.querySelectorAll('[data-view]')];
const viewLabels = { summary: '시험 범위', notes: '요약정리', practice: '문제 풀기', 'final-check': '시험 직전 최종 점검', 'note-check': '오늘의 5분 점검', review: '오답 노트', textbooks: '교과서 목록', mbest: '엠베스트' };
const storageKey = 'middle-school-study-v1';
const practiceSize = 16;
const practiceOffsets = new Map();
let view = 'summary';
let noteCheckStart;
let exam = exams[0];
let subject = subjectsInExamOrder(exam)[0];
let progress = {};
let unsavedProgress = {};

function element(tag, label, className) {
  const node = document.createElement(tag);
  if (label) node.textContent = label;
  if (className) node.className = className;
  return node;
}

function showStorageWarning() {
  document.querySelector('#storage-status').textContent = '브라우저 저장소를 사용할 수 없어 이 페이지를 닫으면 기록이 사라질 수 있습니다.';
}

function readProgress() {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved === null) return {};
  if (typeof saved !== 'object' || Array.isArray(saved)) throw new Error('Invalid study progress');
  return saved;
}

try {
  progress = readProgress();
} catch {
  showStorageWarning();
}

function saveProgress() {
  if (!Object.keys(unsavedProgress).length) return true;
  try {
    const merged = { ...readProgress(), ...unsavedProgress };
    localStorage.setItem(storageKey, JSON.stringify(merged));
    progress = merged;
    unsavedProgress = {};
    document.querySelector('#storage-status').textContent = '';
    return true;
  } catch {
    showStorageWarning();
    return false;
  }
}

function studyWorkBlockReason(nextAction) {
  if (content.querySelector('form[data-dirty="true"]')) {
    return `아직 채점하지 않은 답이 있어요. 채점한 뒤 ${nextAction}`;
  }
  if (!saveProgress()) {
    return '학습 기록을 저장하지 못했어요. 브라우저 저장 공간을 확인한 뒤 다시 시도해 주세요.';
  }
  return '';
}

window.studyUpdateBlockReason = () => studyWorkBlockReason('다시 새로고침해 주세요.');

function questionKey(subjectName, question) {
  return JSON.stringify([exam.id, subjectName, question.id]);
}

function advancePractice(data, key) {
  let previous = practiceOffsets.get(key);
  if (previous === undefined) {
    try {
      previous = sessionStorage.getItem(key);
    } catch {
      // Some browsers block access to sessionStorage.
    }
    previous ??= history?.state?.[key];
  }
  const bankSize = data.practiceBank.length;
  const offset = Number.parseInt(previous, 10);
  // Each bank has enough questions for consecutive 16-question sets to stay disjoint.
  const next = Number.isInteger(offset) && offset >= 0
    ? (offset + practiceSize + 1) % bankSize
    : Math.floor(Math.random() * bankSize);
  practiceOffsets.set(key, next);
  try {
    sessionStorage.setItem(key, String(next));
  } catch {
    try {
      history.replaceState({ ...history.state, [key]: next }, '');
    } catch {
      // The current screen can still switch sets when neither storage option is available.
    }
  }
  return next;
}

function practiceKey() {
  return `middle-school-study:practice-offset:${exam.id}:${subject}`;
}

function practiceQuestions(data) {
  const bank = data.practiceBank;
  if (!bank) return data.questions;
  const key = practiceKey();
  const offset = practiceOffsets.get(key) ?? advancePractice(data, key);
  return Array.from({ length: practiceSize }, (_, index) => bank[(offset + index) % bank.length]);
}

function wrongQuestions(subjectName) {
  const data = exam.subjects[subjectName];
  const questions = [...(data.practiceBank ?? data.questions), ...(data.finalCheck ?? [])];
  return questions.filter(question => progress[questionKey(subjectName, question)] === 'wrong');
}

function updateReviewCount() {
  const count = Object.keys(exam.subjects).reduce((total, name) => total + wrongQuestions(name).length, 0);
  const badge = document.querySelector('#review-count');
  badge.hidden = count === 0;
  badge.textContent = `(${count})`;
}

function card(heading) {
  const section = element('article', '', 'card');
  section.append(element('h3', heading));
  return section;
}

function showExamSchedule({ dates, periods }) {
  const section = card('시험 시간표');
  section.className = 'card exam-schedule';
  const table = element('table', '', 'exam-schedule-table');
  table.setAttribute('aria-label', '시험 날짜와 교시별 일정');
  const head = element('thead');
  const headings = element('tr');
  for (const label of ['교시', ...dates]) {
    const cell = element('th', label);
    cell.scope = 'col';
    headings.append(cell);
  }
  head.append(headings);
  const body = element('tbody');
  for (const [period, time, ...events] of periods) {
    const row = element('tr');
    const heading = element('th', period);
    heading.scope = 'row';
    if (time) heading.append(element('span', time, 'exam-schedule-time'));
    row.append(heading, ...events.map(event => element('td', event)));
    body.append(row);
  }
  table.append(head, body);
  section.append(table);
  content.append(section);
}

function showScope(data) {
  if (exam.schedule) showExamSchedule(exam.schedule);
  const grid = element('div', '', 'grid');
  for (const [heading, text] of data.summaries) {
    const section = card(heading);
    section.append(element('p', text, 'detail'));
    grid.append(section);
  }
  content.append(grid);
  if (data.notes) addStudyLink(`${subject} 요약정리 보기`, '#notes');
  else if (data.questions.length) addStudyLink(`${subject} 문제 ${data.practiceBank ? practiceSize : data.questions.length}개 풀기`, '#practice');
}

function addStudyLink(label, href) {
  const actions = element('div', '', 'actions');
  const link = element('a', label, 'primary');
  link.href = href;
  actions.append(link);
  content.append(actions);
}

function showNoteReadings(chapter, readings, heading) {
  const section = element('section', '', 'note-readings');
  section.append(element('h4', heading));
  for (const reading of readings) {
    const article = element('article', '', 'note-reading');
    article.append(element('p', reading.source, 'note-reading-source'), element('h5', reading.title));
    for (const [before, evidence, after] of reading.paragraphs) {
      const paragraph = element('p');
      if (reading.lang) paragraph.lang = reading.lang;
      paragraph.append(document.createTextNode(before), element('strong', evidence, 'reading-evidence'), document.createTextNode(after));
      article.append(paragraph);
    }
    if (reading.translation) article.append(element('p', `해석 · ${reading.translation}`, 'reading-translation'));
    article.append(element('p', reading.reason, 'reading-reason'));
    section.append(article);
  }
  chapter.append(section);
}

function showNoteSection(chapter, heading, entries, className = 'note-section') {
  const section = element('section', '', className);
  const list = element('dl', '', 'note-list');
  for (const [term, explanation, reading] of entries) {
    const row = element('div', '', 'note-row');
    const definition = element('dd', explanation);
    if (reading) definition.prepend(element('span', reading, 'hanmun-study-reading'));
    row.append(element('dt', term), definition);
    list.append(row);
  }
  section.append(element('h4', heading), list);
  chapter.append(section);
}

function noteCheckUnits(data) {
  if (exam !== finalExam || !['수학', '한문', '국어', '과학'].includes(subject)) return [];
  return data.notes.units.flatMap(unit => {
    const example = finalNoteCheckExamples[unit.title];
    if (!example) return [];
    const questions = [...unit.recall.slice(0, 2), example].map(([prompt, answer, alternatePrompt, alternateAnswer], index) => ({
      key: questionKey(subject, { id: 'notes:' + unit.title + ':' + index }),
      unit: unit.title, prompt, answer, alternatePrompt, alternateAnswer
    }));
    return [{ title: unit.title, questions }];
  });
}

function noteCheckDay() {
  // A new day starts at midnight in Korea, where the school schedule is based.
  return Math.floor((Date.now() + 9 * 60 * 60 * 1000) / 86400000);
}

function dueNoteChecks(units) {
  const day = noteCheckDay();
  return units.flatMap(unit => unit.questions).filter(question => {
    const record = progress[question.key];
    return record?.needsReview || (record?.dueDay != null && record.dueDay <= day);
  });
}

function showNoteCheck(units) {
  const selected = units.find(unit => unit.title === noteCheckStart);
  noteCheckStart = undefined;
  if (selected) {
    showNoteCheckRound(selected.questions);
    return;
  }
  if (!units.length) {
    content.append(element('p', '이 과목에는 가리고 풀기가 등록돼 있지 않아요.', 'card'));
    addStudyLink('요약정리 보기', '#notes');
    return;
  }
  const due = dueNoteChecks(units);
  const nextUnit = units.find(unit => unit.questions.some(question => !progress[question.key])) ?? units[0];
  const actions = element('div', '', 'practice-controls');
  const start = element('button', due.length ? '다시 볼 문제 ' + due.length + '개 · 최대 3개씩' : '5분 점검 시작', 'primary');
  start.type = 'button';
  start.addEventListener('click', () => showNoteCheckRound(due.length ? due.slice(0, 3) : nextUnit.questions));
  actions.append(start);
  content.append(actions);
  addStudyLink('단원별 요약정리로 가기', '#notes');
}

function showNoteCheckRound(questions) {
  let index = 0;
  const needsReview = [];
  const panel = card();
  const prompt = panel.firstElementChild;
  prompt.tabIndex = -1;
  content.replaceChildren(panel);
  addStudyLink('요약정리로 돌아가기', '#notes');

  function showPrompt() {
    const question = questions[index];
    const record = progress[question.key];
    const alternate = record?.dueDay != null && record.dueDay <= noteCheckDay() && question.alternatePrompt;
    prompt.textContent = alternate ? question.alternatePrompt : question.prompt;
    const cue = element('p', (index + 1) + ' / ' + questions.length + ' · ' + question.unit, 'tag');
    const instruction = element('p', '자료를 가린 채 답과 이유를 한 문장으로 말해 보세요.');
    const actions = element('div', '', 'actions');
    const reveal = element('button', '정답과 근거 보기', 'primary');
    reveal.type = 'button';
    actions.append(reveal);
    panel.replaceChildren(cue, prompt, instruction, actions);
    prompt.focus();

    reveal.addEventListener('click', () => {
      const answer = element('p', alternate ? question.alternateAnswer : question.answer, 'feedback');
      answer.tabIndex = -1;
      actions.replaceChildren();
      for (const [label, understood] of [['이유까지 설명했어요', true], ['다시 볼래요', false]]) {
        const choice = element('button', label, understood ? 'primary' : '');
        choice.type = 'button';
        choice.addEventListener('click', () => {
          const day = noteCheckDay();
          const onReviewDay = record?.dueDay != null && record.dueDay <= day;
          const dueDay = understood && onReviewDay ? null : day + 1;
          const result = { needsReview: !understood, dueDay };
          progress[question.key] = result;
          unsavedProgress[question.key] = result;
          saveProgress();
          if (!understood) needsReview.push(question);
          index += 1;
          if (index < questions.length) showPrompt();
          else showResult();
        });
        actions.append(choice);
      }
      panel.replaceChildren(cue, prompt, answer, actions);
      answer.focus();
    });
  }

  function showResult() {
    prompt.textContent = questions.length + '개 중 ' + (questions.length - needsReview.length) + '개는 이유까지 설명했어요.';
    panel.replaceChildren(prompt);
    if (needsReview.length) {
      const actions = element('div', '', 'actions');
      const retry = element('button', '다시 볼 문제 ' + needsReview.length + '개 풀기', 'primary');
      retry.type = 'button';
      retry.addEventListener('click', () => showNoteCheckRound(needsReview));
      actions.append(retry);
      panel.append(element('p', '헷갈린 문제를 5분 점검에 담았어요.'), actions);
    }
    prompt.focus();
  }
  showPrompt();
}

function appendNoteCheckPrint(copy, paper, units) {
  const key = element('section', '', 'study-notes-content note-check-key');
  key.append(element('h3', '가리고 풀기 · 정답과 근거', 'note-check-key-title'));
  const sections = copy.querySelectorAll('.note-check-unit');
  for (const [index, unit] of units.entries()) {
    const answers = element('section', '', 'recall');
    answers.append(element('h4', unit.title));
    sections[index].replaceChildren(element('h4', '가리고 3문제 풀기'));
    for (const [number, question] of unit.questions.entries()) {
      sections[index].append(element('p', (number + 1) + '. ' + question.prompt));
      answers.append(element('p', (number + 1) + '. ' + question.answer));
    }
    key.append(answers);
  }
  paper.append(key);
}

function showNotesPrintPreview(notes, checkUnits) {
  const paper = element('article', '', 'exam-paper study-paper');
  const heading = element('header', '', 'exam-paper-header');
  heading.append(element('p', exam.title), element('h3', `${subject} 요약정리`));
  const copy = notes.cloneNode(true);
  for (const detail of copy.querySelectorAll('details')) detail.open = true;
  for (const button of copy.querySelectorAll('.mbest-zoom-button')) button.remove();
  paper.append(heading, copy);
  if (checkUnits.length) appendNoteCheckPrint(copy, paper, checkUnits);
  return showPaperPreview(paper, '요약정리 미리보기');
}

function showEnglishTextbookPassages(notes) {
  const panel = element('section', '', 'card mbest-summary');
  panel.append(element('h3', '교과서 본문'));
  const lessons = element('div', '', 'recall');
  for (const unit of mbestEnglish) {
    const data = mbestEnglishOriginals[unit.id];
    const sections = data.sections.filter(section => section.heading.includes(' · 본문 PART '));
    if (!sections.length) continue;
    const lesson = element('details', '', 'note-textbook-lesson');
    lesson.append(element('summary', `${unit.title} 본문·해석`));
    appendMbestNoteSections(lesson, unit, data, sections);
    lessons.append(lesson);
  }
  panel.append(lessons);
  notes.append(panel);
}

function showNotes(data, checkUnits) {
  const controls = element('div', '', 'practice-controls');
  const print = element('button', 'A4 요약정리 출력', 'primary');
  const notes = element('div', '', 'study-notes-content');
  print.type = 'button';
  print.addEventListener('click', () => showNotesPrintPreview(notes, checkUnits));
  controls.append(print);
  content.append(controls);
  if (data.memoryDecks) showHanmunMemory(data.memoryDecks);
  const { intro, units, sources } = data.notes;
  const order = units.some(unit => unit.start) ? '쉬운 설명 → 핵심 개념 → 예시 → 스스로 확인'
    : units.some(unit => unit.readings) ? '지문에서 근거 찾기 → 요약정리 → 문제 풀기'
    : '먼저 외우기 → 안 보고 답해 보기 → 문제 풀기';
  notes.append(element('p', order, 'study-order'));
  if (intro) notes.append(element('p', intro, 'study-intro'));
  if (data.notes === finalAdditionalNotes.영어) showEnglishTextbookPassages(notes);
  const stack = element('div', '', 'stack study-notes');
  for (const unit of units) {
    const chapter = card(unit.title);
    chapter.prepend(element('p', unit.pages, 'tag'));
    for (const [heading, entries, compact] of unit.memorization ?? []) {
      showNoteSection(chapter, heading, entries, `note-section hanmun-study${compact ? ' hanmun-study-compact' : ''}`);
    }
    const sections = [...unit.sections];
    if (unit.start) {
      const start = element('div', '', 'note-start');
      start.append(element('h4', '쉽게 이해하기'), element('p', unit.start));
      chapter.append(start);
      showNoteSection(chapter, ...sections.shift());
    }
    if (unit.readings?.length) {
      showNoteReadings(chapter, unit.readings, unit.start ? '예시로 이해하기' : '지문 읽기 · 밑줄에서 근거 찾기');
    }
    for (const [heading, entries] of sections) showNoteSection(chapter, heading, entries);
    const check = checkUnits.find(item => item.title === unit.title);
    if (check) {
      const recall = element('div', '', 'recall note-check-unit');
      const start = element('button', '가리고 3문제 풀기', 'primary');
      start.type = 'button';
      start.addEventListener('click', () => {
        noteCheckStart = unit.title;
        location.hash = '#note-check';
      });
      recall.append(start);
      chapter.append(recall);
      stack.append(chapter);
      continue;
    }
    const recall = element('div', '', 'recall');
    recall.append(element('h4', '안 보고 답해 보기'));
    for (const [prompt, answer] of unit.recall) {
      const detail = element('details');
      detail.append(element('summary', prompt), element('p', answer));
      recall.append(detail);
    }
    chapter.append(recall);
    stack.append(chapter);
  }
  notes.append(stack);
  if (sources?.length) {
    const references = element('p', '참고 자료', 'note-sources');
    for (const [label, href] of sources) {
      const link = element('a', label);
      link.href = href;
      references.append(link);
    }
    notes.append(references);
  }
  content.append(notes);
  if (data.questions.length) addStudyLink(`${subject} 문제 ${data.practiceBank ? practiceSize : data.questions.length}개 풀기`, '#practice');
}

function showHanmunMemory(decks) {
  const panel = element('details', '', 'card hanmun-memory');
  const label = element('label', '암기 범위');
  const picker = element('select');
  decks.forEach((deck, index) => picker.add(new Option(deck.label, index)));
  picker.value = '0';
  label.append(picker);
  const exercise = element('div', '', 'hanmun-memory-exercise');
  panel.append(
    element('summary', '한자 객관식 암기'),
    element('p', '한자를 보고 알맞은 뜻과 음을 고르세요.'),
    label,
    exercise
  );
  content.append(panel);

  let round;
  let missed;
  let index;
  function startRound(questions, focus = false) {
    round = questions;
    missed = [];
    index = 0;
    showPrompt(focus);
  }
  function startDeck() {
    const { groups } = decks[Number(picker.value)];
    startRound(groups.flatMap(({ items }) => {
      const shuffled = [...items];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      if (shuffled.length > 1 && shuffled.every((item, index) => item === items[index])) {
        shuffled.push(shuffled.shift());
      }
      return shuffled.map(answer => ({ answer, items }));
    }));
  }
  function showPrompt(focus) {
    const progressLabel = element('p', `${index + 1} / ${round.length}`, 'tag');
    const { answer, items } = round[index];
    const prompt = element('h4', answer.hanja, 'hanmun-memory-prompt');
    prompt.tabIndex = -1;
    const options = element('div', '', 'hanmun-memory-options');
    const feedback = element('p', '', 'hanmun-memory-feedback');
    feedback.setAttribute('role', 'status');
    const next = element('button', index + 1 === round.length ? '결과 보기' : '다음 문제', 'primary');
    next.type = 'button';
    next.hidden = true;
    next.addEventListener('click', () => {
      index += 1;
      if (index < round.length) showPrompt(true);
      else showResult();
    });

    const candidates = [...new Set(items.map(item => item.choice))].filter(choice => choice !== answer.choice);
    const choices = [];
    while (choices.length < 3 && candidates.length) {
      const candidateIndex = Math.floor(Math.random() * candidates.length);
      const [candidate] = candidates.splice(candidateIndex, 1);
      choices.push(candidate);
    }
    choices.splice(Math.floor(Math.random() * (choices.length + 1)), 0, answer.choice);
    const buttons = choices.map(choice => {
      const button = element('button', choice);
      button.type = 'button';
      button.addEventListener('click', () => {
        if (!next.hidden) return;
        const correct = choice === answer.choice;
        if (!correct) missed.push(round[index]);
        const reveal = answer.note ? `${answer.choice} (${answer.note})` : answer.choice;
        feedback.textContent = correct ? `정답이에요. ${reveal}` : `정답은 ${reveal}이에요.`;
        buttons.forEach(option => option.setAttribute('aria-disabled', 'true'));
        button.setAttribute('data-chosen', correct ? 'correct' : 'wrong');
        next.hidden = false;
      });
      return button;
    });
    options.append(...buttons);
    exercise.replaceChildren(progressLabel, prompt, options, feedback, next);
    if (focus) prompt.focus();
  }
  function showResult() {
    const heading = element('h4', `${round.length}문제 중 ${round.length - missed.length}문제 맞혔어요.`);
    heading.tabIndex = -1;
    const restart = element('button', '처음부터 다시');
    restart.type = 'button';
    restart.addEventListener('click', () => {
      startDeck();
      exercise.children[1].focus();
    });
    exercise.replaceChildren(heading);
    if (missed.length) {
      const retry = element('button', '틀린 문제 다시 풀기', 'primary');
      retry.type = 'button';
      retry.addEventListener('click', () => startRound(missed, true));
      exercise.append(retry);
    }
    exercise.append(restart);
    heading.focus();
  }
  picker.addEventListener('change', startDeck);
  startDeck();
}

function showQuestions(questions) {
  const stack = element('div', '', 'stack');
  for (const [number, question] of questions.entries()) {
    const section = card(`${number + 1}. ${question.prompt}`);
    const sourceLabel = question.source ?? exam.questionLabel ?? '연습문제';
    section.prepend(element('p', sourceLabel, 'tag'));
    if (question.passage) {
      const passage = element('p', question.passage, 'passage');
      if (subject === '영어') passage.lang = 'en';
      section.append(passage);
    }
    const form = element('form');
    const options = element('fieldset');
    options.append(element('legend', question.prompt));
    question.choices.forEach((choice, index) => {
      const label = element('label');
      const input = element('input');
      input.type = 'radio';
      input.name = 'answer';
      input.value = index;
      input.required = true;
      label.append(input, document.createTextNode(choice));
      options.append(label);
    });
    const submit = element('button', '채점하기', 'primary');
    submit.type = 'submit';
    const feedback = element('p', '', 'feedback');
    feedback.setAttribute('role', 'status');
    feedback.hidden = true;
    form.append(options, submit, feedback);
    let gradedAnswer = null;
    form.addEventListener('change', () => {
      const selected = new FormData(form).get('answer');
      form.dataset.dirty = String(selected !== null && selected !== gradedAnswer);
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      const selected = new FormData(form).get('answer');
      if (selected === null) return;
      const correct = Number(selected) === question.answer;
      const key = questionKey(subject, question);
      unsavedProgress[key] = correct ? 'correct' : 'wrong';
      progress[key] = unsavedProgress[key];
      gradedAnswer = selected;
      form.dataset.dirty = 'false';
      saveProgress();
      feedback.hidden = false;
      const result = correct ? '정답이에요!' : `정답은 ‘${question.choices[question.answer]}’입니다.`;
      feedback.textContent = `${result} ${question.explanation}`;
      if (question.readings?.length) {
        feedback.append(element('span', `한자 읽기 · ${question.readings.join(' · ')}`, 'hanmun-readings'));
      }
      updateReviewCount();
    });
    section.append(form);
    stack.append(section);
  }
  content.append(stack);
}

function showPrintPreview(questions) {
  const paper = element('article', '', 'exam-paper');
  const heading = element('header', '', 'exam-paper-header');
  heading.append(
    element('p', `${exam.title} · 연습용`),
    element('h3', `${subject} 시험지`),
    element('p', '반 ______　번호 ______　이름 ______________', 'exam-student')
  );
  const items = element('ol', '', 'exam-paper-items');
  for (const question of questions) {
    const item = element('li', '', 'exam-paper-question');
    item.append(element('p', question.prompt, 'exam-paper-prompt'));
    if (question.passage) {
      const passage = element('p', question.passage, 'exam-paper-passage');
      if (subject === '영어') passage.lang = 'en';
      item.append(passage);
    }
    const choices = element('ol', '', 'exam-paper-choices');
    for (const choice of question.choices) choices.append(element('li', choice));
    item.append(choices);
    items.append(item);
  }
  paper.append(heading, element('p', `총 ${questions.length}문항 · 알맞은 답을 하나씩 고르세요.`, 'exam-instructions'), items);
  return showPaperPreview(paper, '시험지 미리보기');
}

async function showPaperPreview(paper, title) {
  const preview = document.querySelector('#exam-preview-paper');
  const output = document.querySelector('#exam-print-output');
  const status = document.querySelector('#exam-print-status');
  const confirm = document.querySelector('#exam-print-confirm');
  document.querySelector('#exam-print-title').textContent = title;
  status.textContent = 'A4 크기에 맞춰 페이지를 나누고 있어요.';
  confirm.disabled = true;
  const view = element('div', '', 'a4-print-preview');
  preview.replaceChildren(view);
  output.replaceChildren();
  if (!printDialog.open) printDialog.showModal();

  const stage = element('div', '', 'a4-print-stage');
  stage.setAttribute('aria-hidden', 'true');
  stage.append(paper);
  document.body.append(stage);
  const current = () => printDialog.open && preview.firstElementChild === view;
  try {
    // Lay out the source before waiting so its reading font is requested.
    paper.getBoundingClientRect();
    await document.fonts?.ready;
    if (!current()) return;
    const pages = paginateA4Paper(paper, stage);
    const stack = element('div', '', 'a4-print-pages');
    output.replaceChildren(...pages.map(page => page.cloneNode(true)));
    stack.append(...pages);
    view.append(stack);
    fitA4PrintPreview();
    status.textContent = `총 ${pages.length}쪽`;
    confirm.disabled = false;
  } catch {
    if (current()) status.textContent = '페이지를 나누지 못했어요. 미리보기를 다시 열어 주세요.';
  } finally {
    stage.remove();
  }
}

function fitA4PrintPreview() {
  const view = document.querySelector('.a4-print-preview');
  const stack = view?.firstElementChild;
  const sheet = stack?.firstElementChild;
  if (sheet?.offsetWidth) stack.style.zoom = String(Math.min(1, view.clientWidth / sheet.offsetWidth));
}

function showPracticeControls(data, questions) {
  const controls = element('div', '', 'practice-controls');
  const print = element('button', '시험지 출력', 'primary');
  print.type = 'button';
  print.addEventListener('click', () => showPrintPreview(questions));
  content.append(controls);

  if (!data.practiceBank) {
    controls.append(print);
    return;
  }
  const next = element('button', '다른 문제 풀기');
  next.type = 'button';
  const message = element('p', '', 'study-intro');
  message.setAttribute('role', 'status');
  controls.append(next, print, message);
  next.addEventListener('click', () => {
    const blocker = studyWorkBlockReason('다른 문제를 열어 주세요.');
    if (blocker) {
      message.textContent = blocker;
      return;
    }
    advancePractice(data, practiceKey());
    renderContent();
    content.querySelector('.practice-controls button').focus();
  });
}

let mbestSubject = 'korean';
let mbestMode = 'notes';
const mbestUnitIndices = { korean: 0, social: 0, english: 0, science: 0 };
const mbestResponses = new Map();
const mbestPositions = new Map();

function mbestPageUrl(unit, page) {
  return `${content.dataset.assetPath ?? ''}mbest/${unit.id}-${page}.webp`;
}

function mbestExcerpt(unit, { page, rect, text, fills }, allowZoom = true) {
  const [left, top, right, bottom] = rect;
  const [pageWidth, pageHeight] = unit.pageSize ?? [1365, 1930];
  const width = right - left;
  const aspect = pageWidth * width / (pageHeight * (bottom - top));
  const frame = element('div', '', 'mbest-excerpt');
  frame.setAttribute('style', `aspect-ratio: ${aspect}; --mbest-excerpt-aspect: ${aspect}`);
  const image = element('img');
  image.alt = text;
  image.src = mbestPageUrl(unit, page);
  image.width = pageWidth;
  image.height = pageHeight;
  image.setAttribute('style', `width: ${10000 / width}%; transform: translate(-${left}%, -${top}%)`);
  frame.append(image);
  for (const fill of fills ?? []) {
    const answer = element('u', fill.text, 'mbest-excerpt-answer');
    answer.setAttribute('style', `left:${fill.x}%; top:${fill.y}%; width:${fill.width}%; height:${fill.height}%; font-size:${fill.size}cqw; background:${fill.background}`);
    frame.append(answer);
  }
  if (!allowZoom) return frame;

  const figure = element('div', '', 'mbest-figure');
  const zoom = element('button', '크게 보기', 'mbest-zoom-button');
  zoom.type = 'button';
  zoom.setAttribute('aria-haspopup', 'dialog');
  zoom.addEventListener('click', () => {
    const dialog = element('dialog', '', 'mbest-zoom');
    dialog.setAttribute('aria-label', '학습 자료 크게 보기');
    const toolbar = element('div', '', 'mbest-zoom-toolbar');
    const close = element('button', '닫기');
    close.type = 'button';
    close.setAttribute('autofocus', '');
    close.addEventListener('click', () => dialog.close());
    toolbar.append(element('span', '좌우로 밀어서 읽으세요.'), close);
    const scroll = element('div', '', 'mbest-zoom-scroll');
    scroll.tabIndex = 0;
    scroll.append(frame.cloneNode(true));
    dialog.append(toolbar, scroll);
    dialog.addEventListener('close', () => {
      dialog.remove();
      zoom.focus({ preventScroll: true });
    });
    document.body.append(dialog);
    dialog.showModal();
  });
  figure.append(frame, zoom);
  return figure;
}

function mbestAnswerText(tag, text, data, className) {
  const node = element(tag, '', className);
  if (data.markedAnswers) {
    node.append(...text.split('*').map((part, index) =>
      index % 2 ? element('u', part) : document.createTextNode(part)));
    return node;
  }
  if (data.parentheticalAnswers) {
    let cursor = 0;
    for (const match of text.matchAll(/\([ \t]+([^()\n]+?)[ \t]+\)/g)) {
      const start = match.index + match[0].indexOf(match[1]);
      node.append(document.createTextNode(text.slice(cursor, start)), element('u', match[1]));
      cursor = start + match[1].length;
    }
    node.append(document.createTextNode(text.slice(cursor)));
    return node;
  }
  let cursor = 0;
  for (const match of text.matchAll(/(\d+)\)/g)) {
    const answer = data.filledAnswers[Number(match[1]) - 1];
    const start = match.index + match[0].length;
    if (!answer || !text.startsWith(answer, start)) continue;
    node.append(document.createTextNode(text.slice(cursor, start)), element('u', answer));
    cursor = start + answer.length;
  }
  if (cursor) node.append(document.createTextNode(text.slice(cursor)));
  else node.textContent = text;
  return node;
}

function mbestTable(rows, data) {
  const container = element('div', '', 'mbest-table');
  const table = element('table');
  const body = element('tbody');
  const hasSpans = rows.some(row => row.some(cell => typeof cell === 'object'));
  for (const row of rows) {
    const tr = element('tr');
    if (!hasSpans && row.length > 1 && row[0] && row.slice(1).every(cell => !cell)) {
      const header = mbestAnswerText('th', row[0], data);
      header.colSpan = row.length;
      tr.append(header);
    } else {
      for (const [index, value] of row.entries()) {
        const entry = typeof value === 'string' ? { text: value } : value;
        const rowHeader = entry.rowHeader || entry.rowSpan || (!hasSpans && index === 0);
        const cell = mbestAnswerText(entry.header || rowHeader ? 'th' : 'td', entry.text, data,
          data.parentheticalAnswers || data.markedAnswers ? 'mbest-verbatim' : undefined);
        if (entry.header || rowHeader) cell.scope = entry.header ? 'col' : 'row';
        if (entry.rowSpan) cell.rowSpan = entry.rowSpan;
        if (entry.colSpan) cell.colSpan = entry.colSpan;
        tr.append(cell);
      }
    }
    body.append(tr);
  }
  table.append(body);
  container.append(table);
  return container;
}

function appendMbestNoteSections(container, unit, data, sections = data.sections, allowZoom = true) {
  for (const { heading, blocks } of sections) {
    const section = element('section', '', 'mbest-note');
    section.append(mbestAnswerText('h4', heading, data));
    for (const block of blocks) {
      if (block.rows) section.append(mbestTable(block.rows, data));
      else if (block.heading) section.append(mbestAnswerText('h5', block.heading, data));
      else if (block.original) section.append(mbestExcerpt(unit, block.original, allowZoom));
      else section.append(mbestAnswerText('p', block.text, data, 'mbest-verbatim'));
    }
    container.append(section);
  }
}

function showMbestNotes(unit, data, panel) {
  const article = card(unit.title);
  article.className = 'card mbest-summary';
  appendMbestNoteSections(article, unit, data);
  panel.append(article);
}

function mbestTextNodes(text, underlines = []) {
  const nodes = [];
  let cursor = 0;
  for (const word of underlines) {
    const start = text.indexOf(word, cursor);
    if (start < 0) continue;
    nodes.push(document.createTextNode(text.slice(cursor, start)), element('u', word));
    cursor = start + word.length;
  }
  nodes.push(document.createTextNode(text.slice(cursor)));
  return nodes;
}

function appendMbestChoice(container, unit, option) {
  container.append(...mbestTextNodes(option.text, option.underlines));
  if (option.original) container.append(mbestExcerpt(unit, option.original, false));
}

function appendMbestQuestionMaterial(container, unit, question, allowZoom = true) {
  if (question.passage) {
    const passage = element('section', '', 'mbest-passage');
    passage.append(element('h4', '지문'), element('p', question.passage, 'mbest-verbatim'));
    container.append(passage);
  }
  if (question.stem) container.append(mbestExcerpt(unit, question.stem, allowZoom));
  if (question.context) {
    const excerpts = Array.isArray(question.context) ? question.context : [question.context];
    container.append(...excerpts.map(part => mbestExcerpt(unit, part, allowZoom)));
  }
}

function makeMbestPaper(subjectName, units, label, className) {
  const paper = element('article', '', `exam-paper mbest-print-paper ${className}`);
  const heading = element('header', '', 'exam-paper-header');
  const scope = units.length > 1 ? `전체 ${units.length}단원` : units[0].title;
  heading.append(element('p', `엠베스트 · ${scope}`), element('h3', `${subjectName} ${label}`));
  paper.append(heading);
  return paper;
}

function appendMbestPrintUnit(paper, unit, showTitle) {
  const chapter = element('section', '', 'mbest-print-unit');
  if (showTitle) chapter.append(element('h4', unit.title, 'mbest-print-unit-title'));
  paper.append(chapter);
  return chapter;
}

function showMbestNotesPrintPreview(subjectName, units, originals) {
  const paper = makeMbestPaper(subjectName, units, '요약정리', 'study-paper');
  for (const unit of units) {
    const chapter = appendMbestPrintUnit(paper, unit, units.length > 1);
    const data = originals[unit.id];
    appendMbestNoteSections(chapter, unit, data, data.sections, false);
  }
  return showPaperPreview(paper, '요약정리 미리보기');
}

function showMbestMaterialPrintPreview(subjectName, units, originals, answerKey = false) {
  const title = answerKey ? '학습지 정답·해설' : '학습지 시험지';
  const paper = makeMbestPaper(subjectName, units, title, answerKey ? 'mbest-print-key' : 'mbest-worksheet');
  if (!answerKey) {
    paper.firstElementChild.append(element('p', '반 ______　번호 ______　이름 ______________', 'exam-student'));
    const count = units.reduce((total, unit) => total + unit.answers.length, 0);
    paper.append(element('p', `총 ${count}문항 · 객관식은 표시하고 서술형은 답을 쓰세요.`, 'exam-instructions'));
  }
  const appendUnit = answerKey ? appendMbestPrintKey : appendMbestPrintWorksheet;
  for (const unit of units) {
    const chapter = appendMbestPrintUnit(paper, unit, units.length > 1);
    appendUnit(chapter, unit, originals[unit.id]);
  }
  return showPaperPreview(paper, `${title} 미리보기`);
}

function appendMbestPrintWorksheet(chapter, unit, data) {
  const questions = unit.answers.map((_, index) => data.questions[index + 1]);

  let items;
  for (const [index, question] of questions.entries()) {
    const previous = questions[index - 1];
    const newSection = question.section !== previous?.section;
    if (newSection) chapter.append(element('h5', question.section, 'mbest-print-section'));
    const newPassage = question.shared && (newSection || question.shared !== previous?.shared);
    if (newPassage) {
      let end = index + 1;
      while (questions[end]?.shared === question.shared && questions[end].section === question.section) end++;
      const range = end === index + 1 ? `${end}번` : `${index + 1}~${end}번`;
      const passage = element('section', '', 'mbest-print-shared');
      passage.append(element('h5', `공통 지문 · ${range}`),
        ...data.questions[`shared-${question.shared}`].map(part => mbestExcerpt(unit, part, false)));
      chapter.append(passage);
    }
    if (!items || newSection || newPassage) {
      items = element('ol', '', 'exam-paper-items');
      items.start = index + 1;
      items.setAttribute('style', `counter-reset: exam-question ${index}`);
      chapter.append(items);
    }

    const item = element('li', '', 'exam-paper-question');
    if (question.stem) {
      item.append(element('p', `문항 ${index + 1}`, 'mbest-print-image-number'));
    } else {
      const prompt = element('p', '', 'exam-paper-prompt');
      prompt.append(...mbestTextNodes(question.prompt, question.underlines));
      item.append(prompt);
    }
    if (question.notice) item.append(element('p', question.notice, 'mbest-print-guidance'));
    appendMbestQuestionMaterial(item, unit, question, false);
    if (question.choices?.length) {
      if (Array.isArray(unit.answers[index])) item.append(element('p', '해당하는 보기를 모두 고르세요.', 'mbest-print-guidance'));
      const choices = element('ol', '', 'exam-paper-choices');
      for (const option of question.choices) {
        const choice = element('li');
        appendMbestChoice(choice, unit, option);
        choices.append(choice);
      }
      item.append(choices);
    } else {
      const space = element('p', '', 'mbest-print-writing');
      space.setAttribute('aria-label', '서술형 답안 작성란');
      space.append(element('span'), element('span'));
      item.append(space);
    }
    items.append(item);
  }
}

function appendMbestPrintKey(chapter, unit, data) {
  const items = element('ol', '', 'exam-paper-items mbest-key-items');
  for (const [index, answer] of unit.answers.entries()) {
    const question = data.questions[index + 1];
    const item = element('li', '', 'exam-paper-question');
    if (answer) {
      for (const number of Array.isArray(answer) ? answer : [answer]) {
        const line = element('div', '', 'mbest-key-choice');
        line.append(element('strong', `정답 ${number}번 `));
        appendMbestChoice(line, unit, question.choices[number - 1]);
        item.append(line);
      }
    } else {
      item.append(element('strong', '서술형 답안'));
      if (question.modelOriginal) item.append(mbestExcerpt(unit, question.modelOriginal, false));
      else item.append(element('p', question.model, 'mbest-verbatim'));
    }
    if (question.explanation) item.append(element('p', `해설 · ${question.explanation}`, 'mbest-key-explanation'));
    items.append(item);
  }
  chapter.append(items);
}

function showMbestAnswer(page, unit, question, number) {
  const answer = unit.answers[number - 1];
  const key = `${unit.id}:${number}`;
  const form = element('form', '', 'mbest-response');
  const saved = mbestResponses.get(key);
  const grade = element('button', '채점하기', 'primary');
  grade.type = 'submit';
  if (answer) {
    const multiple = Array.isArray(answer);
    const correct = (multiple ? answer : [answer]).map(String);
    const selectedValues = formData => multiple ? formData.getAll('answer') : [formData.get('answer')].filter(Boolean);
    const fieldset = element('fieldset');
    fieldset.append(element('legend', question.prompt));
    if (multiple) fieldset.append(element('p', '해당하는 보기를 모두 선택하세요.'));
    for (const [index, option] of question.choices.entries()) {
      const label = element('label');
      const input = element('input');
      input.type = multiple ? 'checkbox' : 'radio';
      input.name = 'answer';
      input.value = String(index + 1);
      input.required = !multiple;
      input.checked = saved?.selected.includes(input.value) ?? false;
      const optionText = element('span', '', 'mbest-option-text');
      appendMbestChoice(optionText, unit, option);
      label.append(input, optionText);
      fieldset.append(label);
    }
    const feedback = element('p', '', 'feedback');
    feedback.setAttribute('role', 'status');
    const correctChoice = correct.map(value => question.choices[Number(value) - 1].text.replaceAll('\n', ' ')).join(' / ');
    function showGrade(selected, graded) {
      feedback.hidden = !graded;
      feedback.textContent = !graded ? '' : selected.length === correct.length && correct.every(value => selected.includes(value))
        ? '정답이에요!' : `정답은 ‘${correctChoice}’입니다.`;
      if (graded && question.explanation) feedback.textContent += ` ${question.explanation}`;
    }
    showGrade(saved?.selected, saved?.graded);
    form.addEventListener('change', () => {
      mbestResponses.set(key, { selected: selectedValues(new FormData(form)) });
      showGrade(null, false);
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      const selected = selectedValues(new FormData(form));
      if (!selected.length) return;
      mbestResponses.set(key, { selected, graded: true });
      showGrade(selected, true);
    });
    form.append(fieldset, grade, feedback);
  } else {
    const label = element('label', '서술형 답안');
    const field = element('textarea');
    field.rows = 3;
    field.value = saved?.text ?? '';
    field.required = true;
    label.append(field);
    const model = element('section', '', 'feedback');
    model.hidden = !saved?.graded;
    model.setAttribute('role', 'status');
    model.append(element('h4', unit.modelTitle ?? '학습지 서술형 정답'));
    if (question.modelOriginal) model.append(mbestExcerpt(unit, question.modelOriginal));
    else model.append(element('p', question.model, 'mbest-verbatim'));
    field.addEventListener('input', () => {
      mbestResponses.set(key, { text: field.value });
      model.hidden = true;
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!field.value.trim()) return;
      mbestResponses.set(key, { text: field.value, graded: true });
      model.hidden = false;
    });
    form.append(label, grade, model);
  }
  page.append(form);
}

function showMbestQuestion(unit, data, panel, number, selectQuestion, focus) {
  const question = data.questions[number];
  const page = card();
  page.className = 'card mbest-question';
  const heading = page.firstElementChild;
  if (question.stem) heading.className = 'mbest-image-prompt';
  else if (question.section) heading.className = 'mbest-source-prompt';
  heading.append(...mbestTextNodes(`${question.sourceNumber ?? number}. ${question.prompt}`, question.underlines));
  heading.tabIndex = -1;
  page.prepend(element('p', question.section ?? '엠베스트 학습지', 'tag'));
  const controls = element('div', '', 'mbest-question-controls');
  const label = element('label', '문제 번호');
  const picker = element('select');
  unit.answers.forEach((_, index) => {
    const item = data.questions[index + 1];
    const name = item.pickerLabel ?? (item.part ? `${item.part}부 ${item.sourceNumber}번` : `${index + 1}번`);
    picker.add(new Option(name, index + 1));
  });
  picker.value = String(number);
  picker.addEventListener('change', () => selectQuestion(Number(picker.value)));
  label.append(picker);
  controls.append(label, element('span', `/ ${unit.answers.length}문제`, 'detail'));
  panel.append(controls);

  if (question.notice) page.append(element('p', question.notice, 'feedback'));
  if (question.shared) {
    const passage = element('section', '', 'mbest-passage');
    passage.append(element('h4', '지문'), ...data.questions[`shared-${question.shared}`].map(part => mbestExcerpt(unit, part)));
    page.append(passage);
  }
  appendMbestQuestionMaterial(page, unit, question);
  showMbestAnswer(page, unit, question, number);

  const navigation = element('div', '', 'mbest-question-nav');
  for (const [delta, text] of [[-1, '이전 문제'], [1, '다음 문제']]) {
    const button = element('button', text, delta === 1 ? 'primary' : '');
    const target = number + delta;
    button.type = 'button';
    button.disabled = target < 1 || target > unit.answers.length;
    button.addEventListener('click', () => selectQuestion(target));
    navigation.append(button);
  }
  page.append(navigation);
  panel.append(page);
  if (focus) heading.focus();
}

function showMbest() {
  const controls = element('div', '', 'mbest-controls');
  const subjects = {
    social: { name: '사회', units: mbestSocial, originals: mbestSocialOriginals },
    english: { name: '영어', units: mbestEnglish, originals: mbestEnglishOriginals },
    korean: { name: '국어', units: mbestKorean, originals: mbestOriginals },
    science: { name: '과학', units: mbestScience, originals: mbestScienceOriginals }
  };
  const subjectPicker = element('div', '', 'subjects mbest-subjects');
  subjectPicker.setAttribute('role', 'group');
  subjectPicker.setAttribute('aria-label', '엠베스트 과목');
  const subjectButtons = Object.entries(subjects).map(([key, { name }]) => {
    const button = element('button', name);
    button.type = 'button';
    button.setAttribute('aria-pressed', key === mbestSubject);
    button.addEventListener('click', () => {
      if (key === mbestSubject) return;
      mbestSubject = key;
      for (const option of subjectButtons) option.setAttribute('aria-pressed', option === button);
      renderPicker();
      renderUnit();
    });
    return button;
  });
  subjectPicker.append(...subjectButtons);
  const label = element('label', '단원');
  const picker = element('select', '', 'mbest-unit-picker');
  function renderPicker() {
    const { units } = subjects[mbestSubject];
    picker.replaceChildren();
    units.forEach((unit, index) => picker.add(new Option(unit.title, index)));
    const index = mbestUnitIndices[mbestSubject];
    picker.value = String(index);
    controls.replaceChildren(label, ...(units[index].answers?.length ? [modes] : []));
  }
  label.append(picker);
  const modes = element('div', '', 'subjects');
  const panel = element('div', '', 'stack');
  const buttons = [['notes', '요약정리'], ['practice', '학습지 문제']].map(([mode, text]) => {
    const button = element('button', text);
    button.type = 'button';
    button.addEventListener('click', () => {
      mbestMode = mode;
      renderUnit();
    });
    return button;
  });
  modes.append(...buttons);
  content.append(subjectPicker, controls, panel);

  function renderUnit(focus = false) {
    const { name, units, originals } = subjects[mbestSubject];
    const unit = units[mbestUnitIndices[mbestSubject]];
    buttons[0].setAttribute('aria-pressed', mbestMode === 'notes');
    buttons[1].setAttribute('aria-pressed', mbestMode === 'practice');
    panel.replaceChildren();
    const data = originals[unit.id];
    const notes = !unit.answers?.length || mbestMode === 'notes';
    const worksheetUnits = units.filter(entry => entry.answers?.length);
    const printOptions = notes
      ? [
        ['A4 전체 단원 출력', () => showMbestNotesPrintPreview(name, units, originals)],
        ['A4 선택 단원 출력', () => showMbestNotesPrintPreview(name, [unit], originals)]
      ]
      : [
        ['A4 전체 문제지 출력', () => showMbestMaterialPrintPreview(name, worksheetUnits, originals)],
        ['A4 전체 정답·해설 출력', () => showMbestMaterialPrintPreview(name, worksheetUnits, originals, true)],
        ['A4 선택 단원 문제지 출력', () => showMbestMaterialPrintPreview(name, [unit], originals)],
        ['A4 선택 단원 정답·해설 출력', () => showMbestMaterialPrintPreview(name, [unit], originals, true)]
      ];
    const actions = element('div', '', 'mbest-print-actions');
    for (const [label, preview] of printOptions) {
      const print = element('button', label);
      print.type = 'button';
      print.setAttribute('aria-haspopup', 'dialog');
      print.addEventListener('click', preview);
      actions.append(print);
    }
    panel.append(actions);
    if (notes) {
      showMbestNotes(unit, data, panel);
      return;
    }
    showMbestQuestion(unit, data, panel, mbestPositions.get(unit.id) ?? 1, number => {
      mbestPositions.set(unit.id, number);
      renderUnit(true);
    }, focus);
  }

  picker.addEventListener('change', () => {
    mbestUnitIndices[mbestSubject] = Number(picker.value);
    renderUnit();
  });
  renderPicker();
  renderUnit();
}

function renderContent() {
  content.replaceChildren();
  if (view === 'mbest') {
    showMbest();
    return;
  }
  if (view === 'textbooks') {
    content.append(document.querySelector('#textbook-list').content.cloneNode(true));
    return;
  }
  const data = exam.subjects[subject];
  const checkUnits = noteCheckUnits(data);
  if (view === 'note-check') {
    showNoteCheck(checkUnits);
    return;
  }
  if (checkUnits.length && ['summary', 'notes'].includes(view)) {
    addStudyLink('오늘의 5분 점검', '#note-check');
  }
  const dueChecks = view === 'review' ? dueNoteChecks(checkUnits) : [];
  if (dueChecks.length) addStudyLink('5분 점검에서 다시 볼 문제 ' + dueChecks.length + '개', '#note-check');
  if (view === 'final-check') {
    if (data.finalCheck?.length) {
      content.append(element('p', `${subject} ${data.finalCheck.length}문항. 답을 고르고 채점하면 해설을 볼 수 있어요.`, 'study-intro'));
      showQuestions(data.finalCheck);
    } else {
      content.append(element('p', '이 과목에 등록된 최종 점검 문제가 없어요.', 'card'));
      addStudyLink('일반 연습문제 풀기', '#practice');
    }
    return;
  }
  if (data.finalCheck?.length && ['summary', 'notes', 'practice'].includes(view)) {
    addStudyLink('시험 직전 최종 점검', '#final-check');
  }
  if (view === 'summary' && data.summaries.length) {
    showScope(data);
    return;
  }
  if (view === 'notes') {
    if (data.notes) showNotes(data, checkUnits);
    else content.append(element('p', '이 시험에 등록된 요약정리가 없어요.', 'card'));
    return;
  }
  const questions = view === 'review' ? wrongQuestions(subject)
    : view === 'practice' ? practiceQuestions(data) : [];
  if ((view === 'practice' || view === 'review') && questions.length) {
    if (view === 'practice' && data.memoryDecks) showHanmunMemory(data.memoryDecks);
    if (view === 'practice' && data.practiceIntro) {
      content.append(element('p', data.practiceIntro, 'study-intro'));
    }
    if (view === 'practice') showPracticeControls(data, questions);
    showQuestions(questions);
    return;
  }
  if (dueChecks.length) return;
  const messages = { summary: '등록된 시험 범위가 없어요.', practice: '등록된 연습문제가 없어요.', review: '이 과목에서 다시 풀 문제가 없어요.' };
  const empty = element('p', messages[view], 'card');
  content.append(empty);
}

function subjectsInExamOrder({ subjects, schedule }) {
  const days = schedule?.dates ?? [];
  const scheduled = days.flatMap((_, day) => schedule.periods.map(row => row[day + 2]));
  return [...new Set([...scheduled.filter(name => Object.hasOwn(subjects, name)), ...Object.keys(subjects)])];
}

function renderSubjects() {
  const buttons = subjectsInExamOrder(exam).map(name => {
    const button = element('button', name);
    button.type = 'button';
    button.setAttribute('aria-pressed', name === subject);
    button.addEventListener('click', () => {
      subject = name;
      for (const option of buttons) option.setAttribute('aria-pressed', option === button);
      renderContent();
    });
    return button;
  });
  subjectPicker.replaceChildren(...buttons);
}

function renderView(moveFocus = false) {
  const hash = location.hash.slice(1);
  view = Object.hasOwn(viewLabels, hash) ? hash : 'summary';
  title.textContent = viewLabels[view];
  const usesExam = view !== 'textbooks' && view !== 'mbest';
  examPicker.closest('.controls').hidden = !usesExam;
  subjectPicker.hidden = !usesExam;
  for (const link of menu) {
    if (link.dataset.view === view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  renderContent();
  if (moveFocus) title.focus();
}

for (const entry of exams) examPicker.add(new Option(entry.title, entry.id));
examPicker.addEventListener('change', () => {
  exam = exams.find(entry => entry.id === examPicker.value);
  if (!Object.hasOwn(exam.subjects, subject)) subject = subjectsInExamOrder(exam)[0];
  document.querySelector('#exam-note').textContent = exam.note;
  renderSubjects();
  renderView();
  updateReviewCount();
});
window.addEventListener('hashchange', () => {
  if (Object.hasOwn(viewLabels, location.hash.slice(1)) || !location.hash) renderView(true);
});
window.addEventListener('storage', (event) => {
  if (event.key !== storageKey) return;
  try {
    progress = { ...readProgress(), ...unsavedProgress };
    updateReviewCount();
  } catch {
    showStorageWarning();
  }
});
const printDialog = document.querySelector('#exam-print-preview');
window.addEventListener('resize', fitA4PrintPreview);
document.querySelector('#exam-print-confirm').addEventListener('click', async () => {
  const paper = document.querySelector('#exam-preview-paper').firstElementChild;
  const current = () => printDialog.open && paper === document.querySelector('#exam-preview-paper').firstElementChild;
  const status = document.querySelector('#exam-print-status');
  status.textContent = '';
  const images = document.querySelector('#exam-print-output').querySelectorAll('img');
  try {
    await Promise.all([document.fonts?.ready, ...Array.from(images, image => image.decode?.())]);
  } catch {
    if (current()) status.textContent = '이미지를 불러오지 못했어요. 미리보기를 다시 열고 인쇄해 주세요.';
    return;
  }
  if (current()) window.print();
});
printDialog.addEventListener('close', () => {
  if (printDialog.open) return;
  document.querySelector('#exam-preview-paper').replaceChildren();
  document.querySelector('#exam-print-output').replaceChildren();
});
document.querySelector('#exam-note').textContent = exam.note;
renderSubjects();
renderView();
updateReviewCount();
