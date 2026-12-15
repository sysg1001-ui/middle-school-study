import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, runInContext } from 'node:vm';
import test from 'node:test';

const scripts = await Promise.all(
  ['midterm', 'study-notes', 'practice-sets', 'final-study', 'hanmun-memory', 'finals', 'materials', 'mbest-korean', 'mbest-originals', 'mbest-social', 'mbest-english', 'mbest-science', 'a4-print', 'app'].map((name) =>
    readFile(new URL(`../dist/${name}.js`, import.meta.url), 'utf8')
  )
);

class Element {
  constructor(tag, printPageHeight = 100000) {
    this.tag = tag;
    this.printPageHeight = printPageHeight;
    this.children = [];
    this.dataset = {};
    this.events = {};
    this.attributes = new Map();
    this.style = {};
    this.start = 1;
    this.classList = { add: name => { this.className = `${this.className ?? ''} ${name}`.trim(); } };
  }
  append(...nodes) {
    for (const node of nodes) {
      if (node instanceof Element) {
        node.remove();
        node.parentElement = this;
      }
      this.children.push(node);
    }
  }
  remove() {
    if (!this.parentElement) return;
    this.parentElement.children.splice(this.parentElement.children.indexOf(this), 1);
    this.parentElement = undefined;
  }
  replaceWith(node) {
    const parent = this.parentElement;
    parent.children[parent.children.indexOf(this)] = node;
    node.parentElement = parent;
    this.parentElement = undefined;
  }
  prepend(...nodes) { this.children.unshift(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  add(node) { this.append(node); }
  get firstElementChild() { return this.children[0] ?? null; }
  get lastElementChild() { return this.children.at(-1) ?? null; }
  get clientHeight() { return this.printPageHeight; }
  get offsetHeight() {
    if (this.matches('.a4-print-page')) {
      return [...this.walk()].reduce((total, child) => total + Number(child.dataset.testHeight ?? 0), 0);
    }
    return 0;
  }
  getBoundingClientRect() { return { height: this.offsetHeight, left: 0 }; }
  matches(selectors) {
    return selectors.split(',').map(selector => selector.trim()).some(selector => selector.startsWith('.')
      ? this.className?.split(' ').includes(selector.slice(1)) : this.tag === selector);
  }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  removeAttribute(name) { this.attributes.delete(name); }
  addEventListener(name, listener) { this.events[name] = listener; }
  showModal() { this.open = true; }
  querySelectorAll(selector) { return [...this.walk()].filter(node => node.matches(selector)); }
  cloneNode(deep) {
    const copy = new Element(this.tag, this.printPageHeight);
    copy.className = this.className;
    copy.textContent = this.textContent;
    copy.open = this.open;
    copy.start = this.start;
    copy.style = { ...this.style };
    copy.dataset = { ...this.dataset };
    if (deep) copy.append(...this.children.map(child => child instanceof Element ? child.cloneNode(true) : child));
    return copy;
  }
  closest() { return this; }
  focus() {}
  querySelector(selector) {
    return [...this.walk()].find((node) => selector === '.practice-controls button'
      ? node.tag === 'button' && node.textContent === '다른 문제 풀기'
      : node.tag === 'form' && node.dataset.dirty === 'true');
  }
  *walk() {
    for (const child of this.children) {
      if (!(child instanceof Element)) continue;
      yield child;
      yield* child.walk();
    }
  }
}

function openPage(session, local, options = {}) {
  const elements = new Map();
  const document = {
    querySelector(selector) {
      if (!elements.has(selector)) elements.set(selector, new Element(selector));
      return elements.get(selector);
    },
    querySelectorAll: () => [],
    body: new Element('body'),
    createElement: (tag) => new Element(tag, options.printPageHeight),
    createTextNode: (value) => value
  };
  const storage = (records) => ({
    getItem: (key) => records.get(key) ?? null,
    setItem: (key, value) => records.set(key, value)
  });
  const location = { hash: '#practice' };
  const window = new Element('window');
  const context = createContext({
    document, location, window, sessionStorage: options.sessionStorage ?? storage(session), localStorage: storage(local),
    history: options.history,
    Option: class {},
    FormData: class {
      constructor(form) { this.form = form; }
      get() { return this.form.selection ?? null; }
      getAll() { return this.form.selections ?? []; }
    }
  });
  for (const script of scripts) runInContext(script, context);
  const content = document.querySelector('#content');
  const questions = () => [...content.walk()].filter((node) => node.tag === 'h3').map((node) => node.textContent);
  return {
    context, questions, window,
    hanmunReadings() {
      return [...content.walk()].filter(node => node.className === 'hanmun-readings').map(node => node.textContent);
    },
    chooseExam(id) {
      const picker = document.querySelector('#exam');
      picker.value = id;
      picker.events.change();
    },
    signatures() {
      return [...content.walk()].filter(node => node.tag === 'article').map(card => {
        const prompt = card.children.find(node => node.tag === 'h3').textContent.replace(/^\d+\. /, '');
        const passage = card.children.find(node => node.className === 'passage')?.textContent;
        return JSON.stringify([prompt, passage]);
      }).sort();
    },
    chooseSubject(subject) {
      const option = [...document.querySelector('#subjects').walk()].find(node => node.textContent === subject);
      option.events.click();
    },
    selectAnswer(index) {
      const form = [...content.walk()].find((node) => node.tag === 'form');
      form.selection = String(index);
      form.events.change();
    },
    grade() {
      const form = [...content.walk()].find((node) => node.tag === 'form');
      form.events.submit({ preventDefault() {} });
    },
    next() { content.querySelector('.practice-controls button').events.click(); },
    async print() {
      const button = [...content.walk()].find(node => node.textContent === '시험지 출력');
      await button.events.click();
      return document.querySelector('#exam-print-output');
    },
    notes(subject) {
      const option = [...document.querySelector('#subjects').walk()].find(node => node.textContent === subject);
      option.events.click();
      location.hash = '#notes';
      window.events.hashchange();
      return content;
    },
    scope(subject) {
      this.chooseSubject(subject);
      location.hash = '#summary';
      window.events.hashchange();
      return [...content.walk()];
    },
    review() {
      location.hash = '#review';
      window.events.hashchange();
    }
  };
}

test('final checks show separate questions, feedback, and review for all four supported subjects', () => {
  const page = openPage(new Map(), new Map());
  const { document, location, window } = page.context;
  const content = document.querySelector('#content');
  const openView = name => { location.hash = `#${name}`; window.events.hashchange(); };
  const findLink = () => [...content.walk()].find(node => node.tag === 'a' && node.href === '#final-check');

  for (const [subject, expectedCount] of [['사회', 8], ['영어', 8], ['국어', 12], ['과학', 12]]) {
    page.chooseSubject(subject);
    for (const view of ['summary', 'notes', 'practice']) {
      openView(view);
      assert(findLink());
    }
    openView('final-check');
    assert.equal(page.questions().length, expectedCount);
    const data = runInContext('exam.subjects[subject]', page.context);
    const bankIds = new Set(data.practiceBank.map(question => question.id));
    assert.equal(new Set(data.finalCheck.map(question => question.id)).size, expectedCount);
    for (const question of data.finalCheck) {
      assert(!bankIds.has(question.id));
      assert.equal(new Set(question.choices).size, 4);
      assert(question.choices[question.answer] && question.explanation);
    }
    const first = data.finalCheck[0];
    page.selectAnswer((first.answer + 1) % 4);
    page.grade();
    const feedback = [...content.walk()].find(node => node.className === 'feedback');
    assert.equal(feedback.hidden, false);
    assert(feedback.textContent.includes(first.explanation));
    page.review();
    assert.deepEqual(page.questions(), [`1. ${first.prompt}`]);
    page.selectAnswer(first.answer);
    page.grade();
    page.review();
    assert.equal(page.questions().length, 0);
  }

  page.chooseSubject('수학');
  openView('practice');
  assert.equal(findLink(), undefined);
  openView('final-check');
  assert.equal(page.questions().length, 0);
  page.chooseExam('grade1-semester2-midterm');
  page.chooseSubject('영어');
  openView('practice');
  assert.equal(findLink(), undefined);
});

test('remaining exam subjects can retrieve three items per unit and review again the next day', () => {
  const records = new Map();
  const page = openPage(new Map(), records);
  const { document, location, window } = page.context;
  const content = document.querySelector('#content');
  const button = text => [...content.walk()].find(node => node.tag === 'button' && node.textContent.startsWith(text));
  const openView = hash => { location.hash = hash; window.events.hashchange(); };

  for (const [subject, count] of [['사회', 0], ['영어', 0], ['수학', 5], ['한문', 6], ['국어', 3], ['과학', 5]]) {
    page.notes(subject);
    assert.equal([...content.walk()].filter(node => node.textContent === '가리고 3문제 풀기').length, count);
    const units = runInContext('noteCheckUnits(exam.subjects[subject])', page.context);
    assert.equal(units.length, count);
    assert(units.every(unit => unit.questions.length === 3 && unit.questions[2].alternateAnswer));
  }

  page.notes('수학');
  button('가리고 3문제 풀기').events.click();
  assert.equal(location.hash, '#note-check');
  window.events.hashchange();
  const items = runInContext('noteCheckUnits(exam.subjects[subject])[0].questions', page.context);
  for (const [index, item] of items.entries()) {
    assert(page.questions().includes(item.prompt));
    assert.equal(button('이유까지 설명했어요'), undefined);
    button('정답과 근거 보기').events.click();
    assert([...content.walk()].some(node => node.className === 'feedback' && node.textContent === item.answer));
    button(index === 1 ? '다시 볼래요' : '이유까지 설명했어요').events.click();
  }
  assert(page.questions().some(text => text.includes('3개 중 2개')));
  assert(button('다시 볼 문제 1개 풀기'));
  openView('#review');
  assert([...content.walk()].some(node => node.href === '#note-check' && node.textContent.includes('1개')));
  const tomorrow = runInContext('Date.now() + 86400000', page.context);
  runInContext('Date.now = () => ' + tomorrow, page.context);
  openView('#note-check');
  button('다시 볼 문제 3개').events.click();
  for (let index = 0; index < 2; index++) {
    button('정답과 근거 보기').events.click();
    button('이유까지 설명했어요').events.click();
  }
  assert(page.questions().includes(items[2].alternatePrompt));
  button('정답과 근거 보기').events.click();
  button('이유까지 설명했어요').events.click();
  openView('#note-check');
  assert(button('5분 점검 시작'));
});

function membership(questions) {
  return questions.map(prompt => prompt.replace(/^\d+\. /, '')).sort();
}

test('Mbest fills the worksheet notes and grades one original question on submit', async () => {
  const { context, window } = openPage(new Map(), new Map());
  const units = runInContext('mbestKorean', context);
  const originals = runInContext('mbestOriginals', context);
  assert.equal(units.length, 4);
  for (const unit of units) {
    assert.equal(unit.answers.length, 15);
    const data = originals[unit.id];
    assert.doesNotMatch(JSON.stringify(data.sections), /\d+\) *_/);
    const pages = new Set([...unit.summaryPages, unit.answerPage]);
    for (const [index, answer] of unit.answers.entries()) {
      const question = data.questions[index + 1];
      assert.ok(question.prompt);
      assert.equal(question.choices?.length ?? 0, answer ? 5 : 0);
      assert.equal(Boolean(question.model || question.modelOriginal), answer === 0);
      pages.add(question.page);
      if (question.shared) {
        const segments = data.questions[`shared-${question.shared}`];
        assert.ok(segments.length);
        for (const segment of segments) pages.add(segment.page);
      }
    }
    for (const page of pages) await readFile(new URL(`../dist/mbest/${unit.id}-${page}.webp`, import.meta.url));
  }
  context.location.hash = '#mbest';
  window.events.hashchange();
  const content = context.document.querySelector('#content');
  const find = (predicate) => [...content.walk()].find(predicate);
  assert.ok(find(node => node.textContent === '공통된 성질에 따라 묶은 단어의 갈래'));
  const unitPicker = find(node => node.className === 'mbest-unit-picker');
  for (const [index, unit] of units.entries()) {
    unitPicker.value = String(index);
    unitPicker.events.change();
    const answers = [...content.walk()].filter(node => node.tag === 'u').map(node => node.textContent).sort();
    assert.deepEqual(answers, [...originals[unit.id].filledAnswers].sort());
  }
  unitPicker.value = '0';
  unitPicker.events.change();
  find(node => node.textContent === '학습지 문제').events.click();
  assert.equal([...content.walk()].filter(node => node.className === 'mbest-response').length, 1);
  const feedback = () => find(node => node.className === 'feedback');
  const first = find(node => node.tag === 'form');
  assert.match(find(node => node.tag === 'fieldset').children[1].children[1].children[0], /품사는 단어들을/);
  first.selection = '5';
  first.events.change();
  assert.equal(feedback().hidden, true);
  first.events.submit({ preventDefault() {} });
  assert.equal(feedback().textContent, '정답이에요!');
  find(node => node.textContent === '다음 문제').events.click();
  assert.equal(find(node => node.className === 'mbest-question-controls').children[0].children[0].value, '2');
  assert.equal(feedback().hidden, true);
  find(node => node.textContent === '이전 문제').events.click();
  assert.equal(feedback().textContent, '정답이에요!');
  const number = find(node => node.className === 'mbest-question-controls').children[0].children[0];
  number.value = '13';
  number.events.change();
  assert.ok(find(node => node.className === 'mbest-passage'));
  const textarea = find(node => node.tag === 'textarea');
  textarea.value = '흔들다';
  textarea.events.input();
  assert.equal(feedback().hidden, true);
  find(node => node.tag === 'form').events.submit({ preventDefault() {} });
  assert.equal(feedback().hidden, false);
  assert.ok(find(node => node.textContent?.includes('ⓒ의 기본형은')));
});

test('Mbest social includes four units, filled notes, and worksheet grading', async () => {
  const { context, window } = openPage(new Map(), new Map());
  const units = runInContext('mbestSocial', context);
  const originals = runInContext('mbestSocialOriginals', context);
  assert.deepEqual(Array.from(units, unit => unit.answers.length), [34, 32, 32, 34]);
  assert.deepEqual(Array.from(units, unit => unit.answers[0]), [5, 1, 2, 3]);
  assert.equal(units.flatMap(unit => unit.answers).filter(Boolean).length, 110);
  for (const unit of units) {
    const data = originals[unit.id];
    const pages = new Set([...unit.summaryPages, ...unit.answerPages]);
    for (const [index, answer] of unit.answers.entries()) {
      const question = data.questions[index + 1];
      assert.ok(question.prompt);
      assert.equal(question.choices?.length ?? 0, answer ? 5 : 0);
      assert.equal(Boolean(question.model), answer === 0);
      pages.add(question.page);
      const passages = question.shared ? data.questions[`shared-${question.shared}`] : [];
      for (const part of [...passages, ...question.context ?? []]) {
        const [left, top, right, bottom] = part.rect;
        assert.ok(0 <= left && left < right && right <= 100);
        assert.ok(0 <= top && top < bottom && bottom <= 100);
        pages.add(part.page);
      }
    }
    for (const page of pages) await readFile(new URL(`../dist/mbest/${unit.id}-${page}.webp`, import.meta.url));
  }

  context.location.hash = '#mbest';
  window.events.hashchange();
  const content = context.document.querySelector('#content');
  const find = predicate => [...content.walk()].find(predicate);
  const picker = find(node => node.getAttribute('aria-label') === '엠베스트 과목');
  const [social, , korean] = picker.children;
  assert.deepEqual(picker.children.map(node => [node.tag, node.textContent]),
    [['button', '사회'], ['button', '영어'], ['button', '국어'], ['button', '과학']]);
  assert.equal(korean.getAttribute('aria-pressed'), 'true');
  social.events.click();
  assert.equal(social.getAttribute('aria-pressed'), 'true');
  assert.equal(korean.getAttribute('aria-pressed'), 'false');
  assert.ok(find(node => node.tag === 'u' && node.textContent === '자아'));
  find(node => node.textContent === '학습지 문제').events.click();
  const form = find(node => node.tag === 'form');
  form.selection = '5';
  form.events.change();
  assert.equal(find(node => node.className === 'feedback').hidden, true);
  form.events.submit({ preventDefault() {} });
  assert.equal(find(node => node.className === 'feedback').textContent, '정답이에요!');

  const question = find(node => node.className === 'mbest-question-controls').children[0].children[0];
  question.value = '12';
  question.events.change();
  assert.ok(find(node => node.className === 'mbest-passage'));
  const text = find(node => node.tag === 'textarea');
  text.value = '재사회화';
  text.events.input();
  find(node => node.tag === 'form').events.submit({ preventDefault() {} });
  assert.ok(find(node => node.textContent === '재사회화'));

  korean.events.click();
  assert.equal(korean.getAttribute('aria-pressed'), 'true');
  assert.ok(find(node => node.textContent === '/ 15문제'));
  social.events.click();
  assert.ok(find(node => node.textContent === '/ 34문제'));
  assert.ok(find(node => node.textContent === '재사회화'));
});

test('Mbest English shows only notes when switching from practice in another subject', () => {
  const { context, window } = openPage(new Map(), new Map());
  context.location.hash = '#mbest';
  window.events.hashchange();
  const content = context.document.querySelector('#content');
  const find = predicate => [...content.walk()].find(predicate);
  find(node => node.textContent === '학습지 문제').events.click();
  assert.ok(find(node => node.className === 'mbest-response'));
  find(node => node.tag === 'button' && node.textContent === '영어').events.click();
  assert.ok(find(node => node.tag === 'u' && node.textContent === 'am in charge of'));
  assert.equal(find(node => node.textContent === '학습지 문제'), undefined);
  assert.equal(find(node => node.className === 'mbest-response'), undefined);
  const picker = find(node => node.className === 'mbest-unit-picker');
  picker.value = '1';
  picker.events.change();
  assert.ok(find(node => node.tag === 'h3' && node.textContent === '동아(윤) 8과'));
});

test('Mbest science shows filled concept pages and grades both papers with their official keys', async () => {
  const { context, window } = openPage(new Map(), new Map());
  const units = runInContext('mbestScience', context);
  const originals = runInContext('mbestScienceOriginals', context);
  assert.deepEqual(Array.from(units, unit => unit.answers.length), [71, 89]);
  assert.deepEqual(Array.from(units, unit => unit.answerPages.length), [2, 2]);
  for (const unit of units) {
    const data = originals[unit.id];
    const pages = new Set([...unit.summaryPages, ...unit.answerPages]);
    for (const [index, answer] of unit.answers.entries()) {
      const question = data.questions[index + 1];
      assert.ok(question.prompt);
      assert.equal(question.choices?.length ?? 0, answer ? question.section.endsWith('개념 확인') ? 2 : 5 : 0);
      assert.equal(Boolean(question.modelOriginal), answer === 0);
      assert.ok(answer >= 0 && answer <= 5);
      pages.add(question.page);
      if (question.shared) {
        for (const passage of data.questions[`shared-${question.shared}`]) pages.add(passage.page);
      }
    }
    for (const page of pages) await readFile(new URL(`../dist/mbest/${unit.id}-${page}.webp`, import.meta.url));
  }

  context.location.hash = '#mbest';
  window.events.hashchange();
  const content = context.document.querySelector('#content');
  const find = predicate => [...content.walk()].find(predicate);
  find(node => node.tag === 'button' && node.textContent === '과학').events.click();
  assert.ok(find(node => node.tag === 'u' && node.textContent === '반비례'));
  assert.ok(find(node => node.tag === 'button' && node.textContent === '크게 보기'));
  assert.equal(find(node => node.tag === 'summary' && node.textContent.includes('원문 보기')), undefined);
  find(node => node.textContent === '학습지 문제').events.click();
  assert.equal(find(node => node.tag === 'summary' && node.textContent.includes('원문 보기')), undefined);
  const first = find(node => node.tag === 'form');
  first.selection = '5';
  first.events.submit({ preventDefault() {} });
  assert.equal(find(node => node.className === 'feedback').textContent, '정답이에요!');

  const number = find(node => node.className === 'mbest-question-controls').children[0].children[0];
  number.value = '24';
  number.events.change();
  assert.equal(find(node => node.className === 'feedback').hidden, true);
  find(node => node.tag === 'textarea').value = '기체 입자 사이의 거리가 늘어난다.';
  find(node => node.tag === 'form').events.submit({ preventDefault() {} });
  assert.equal(find(node => node.className === 'feedback').hidden, false);
  assert.ok(find(node => node.tag === 'img' && node.alt === '1회 서술형 1번 정답지 답안'));
});

test('Mbest prints all units or one unit as separate notes, worksheets, and answer keys', async () => {
  const { context, window } = openPage(new Map(), new Map());
  const { document } = context;
  context.location.hash = '#mbest';
  window.events.hashchange();
  const content = document.querySelector('#content');
  const button = label => [...content.walk()].find(node => node.tag === 'button' && node.textContent === label);
  const output = document.querySelector('#exam-print-output');
  const inspect = async label => {
    await button(label).events.click();
    const nodes = [...output.walk()];
    assert.ok(nodes.every(node => node.tag !== 'form' && node.tag !== 'button'));
    return nodes;
  };
  for (const [subject, collection, materials] of [
    ['국어', 'mbestKorean', 'mbestOriginals'], ['사회', 'mbestSocial', 'mbestSocialOriginals'],
    ['영어', 'mbestEnglish', 'mbestEnglishOriginals'], ['과학', 'mbestScience', 'mbestScienceOriginals']
  ]) {
    button(subject).events.click();
    const [units, originals] = runInContext(`[${collection}, ${materials}]`, context);
    for (const [unitIndex, unit] of units.entries()) {
      const picker = [...content.walk()].find(node => node.className === 'mbest-unit-picker');
      picker.value = String(unitIndex);
      picker.events.change();
      if (unit.answers?.length) button('요약정리').events.click();
      const notes = await inspect('A4 선택 단원 출력');
      assert.ok(notes.some(node => node.tag === 'p' && node.textContent === `엠베스트 · ${unit.title}`));
      assert.equal(notes.filter(node => node.className === 'mbest-note').length, originals[unit.id].sections.length);
      assert.ok(notes.some(node => node.tag === 'u'));

      if (unitIndex === units.length - 1) {
        const full = await inspect('A4 전체 단원 출력');
        assert.ok(full.some(node => node.tag === 'p' && node.textContent === `엠베스트 · 전체 ${units.length}단원`));
        const chapters = full.filter(node => node.className === 'mbest-print-unit');
        assert.deepEqual(chapters.map(chapter => chapter.firstElementChild.textContent), Array.from(units, entry => entry.title));
        assert.deepEqual(chapters.map(chapter => chapter.children.filter(node => node.className === 'mbest-note').length),
          Array.from(units, entry => originals[entry.id].sections.length));
      }

      if (!unit.answers?.length) {
        assert.equal(button('학습지 문제'), undefined);
        assert.equal(button('A4 전체 문제지 출력'), undefined);
        assert.equal(button('A4 전체 정답·해설 출력'), undefined);
        continue;
      }
      button('학습지 문제').events.click();
      const questions = originals[unit.id].questions;
      const worksheet = await inspect('A4 선택 단원 문제지 출력');
      const items = worksheet.filter(node => node.className === 'exam-paper-question');
      assert.equal(items.length, unit.answers.length);
      assert.deepEqual(worksheet.filter(node => node.className === 'mbest-print-image-number').map(node => node.textContent),
        Array.from(unit.answers, (_, index) => index + 1).filter(number => questions[number].stem).map(number => `문항 ${number}`));
      assert.ok(worksheet.some(node => node.className === 'exam-student'));
      assert.ok(worksheet.every(node => !node.className?.startsWith('mbest-key-')));
      assert.equal(worksheet.filter(node => node.className === 'mbest-print-writing').length, unit.answers.filter(answer => !answer).length);
      assert.equal(worksheet.filter(node => node.className === 'mbest-print-shared').length,
        unit.answers.filter((_, index) => {
          const question = questions[index + 1];
          const previous = questions[index];
          return question.shared && (question.shared !== previous?.shared || question.section !== previous?.section);
        }).length);
      let number = 1;
      const preview = document.querySelector('#exam-preview-paper');
      for (const list of [...preview.walk()].filter(node => node.className === 'exam-paper-items')) {
        assert.equal(list.start, number);
        number += list.children.length;
      }
      assert.equal(number, items.length + 1);

      const key = await inspect('A4 선택 단원 정답·해설 출력');
      assert.ok(key.every(node => node.className !== 'exam-student' && node.className !== 'exam-paper-choices'));
      const entries = key.filter(node => node.className === 'exam-paper-question');
      assert.equal(entries.length, items.length);
      unit.answers.forEach((answer, index) => {
        const entry = [...entries[index].walk()];
        const question = questions[index + 1];
        const expected = answer ? (Array.isArray(answer) ? Array.from(answer) : [answer]).map(value => `정답 ${value}번 `) : ['서술형 답안'];
        assert.deepEqual(entry.filter(node => node.tag === 'strong').map(node => node.textContent), expected);
        assert.equal(entry.find(node => node.className === 'mbest-key-explanation')?.textContent,
          question.explanation ? `해설 · ${question.explanation}` : undefined);
      });

      if (unitIndex === units.length - 1) {
        const expectedUnits = Array.from(units).filter(entry => entry.answers?.length);
        const fullWorksheet = await inspect('A4 전체 문제지 출력');
        assert.equal(fullWorksheet.filter(node => node.className === 'exam-student').length, 1);
        const total = expectedUnits.reduce((sum, entry) => sum + entry.answers.length, 0);
        assert.ok(fullWorksheet.some(node => node.className === 'exam-instructions' && node.textContent.startsWith(`총 ${total}문항`)));
        assert.ok(fullWorksheet.every(node => !node.className?.startsWith('mbest-key-')));
        const fullWorksheetChapters = [...preview.walk()].filter(node => node.className === 'mbest-print-unit');
        const fullKey = await inspect('A4 전체 정답·해설 출력');
        assert.ok(fullKey.every(node => !['exam-student', 'exam-paper-choices', 'mbest-print-writing'].includes(node.className)));
        const fullKeyChapters = fullKey.filter(node => node.className === 'mbest-print-unit');
        const titles = expectedUnits.map(entry => entry.title);
        assert.deepEqual(fullWorksheetChapters.map(chapter => chapter.firstElementChild.textContent), titles);
        assert.deepEqual(fullKeyChapters.map(chapter => chapter.firstElementChild.textContent), titles);
        for (const [index, expectedUnit] of expectedUnits.entries()) {
          let nextNumber = 1;
          for (const list of [...fullWorksheetChapters[index].walk()].filter(node => node.className === 'exam-paper-items')) {
            assert.equal(list.start, nextNumber);
            nextNumber += list.children.length;
          }
          assert.equal(nextNumber, expectedUnit.answers.length + 1);
          const keyItems = [...fullKeyChapters[index].walk()].filter(node => node.className === 'exam-paper-question');
          assert.equal(keyItems.length, expectedUnit.answers.length);
          expectedUnit.answers.forEach((answer, answerIndex) => {
            const expected = answer ? (Array.isArray(answer) ? Array.from(answer) : [answer]).map(value => `정답 ${value}번 `) : ['서술형 답안'];
            const displayed = [...keyItems[answerIndex].walk()].filter(node => node.tag === 'strong').map(node => node.textContent);
            assert.deepEqual(displayed, expected);
          });
        }
      }
    }
  }
});

test('A4 pages keep questions whole and continue list numbering across sheets', () => {
  const { context } = openPage(new Map(), new Map(), { printPageHeight: 110 });
  const { document } = context;
  const paper = document.createElement('article');
  const stage = document.createElement('div');
  const chapter = document.createElement('section');
  chapter.className = 'mbest-print-unit';
  const heading = document.createElement('h4');
  heading.className = 'mbest-print-unit-title';
  heading.dataset.testHeight = 20;
  const list = document.createElement('ol');
  list.className = 'exam-paper-items';
  list.start = 7;
  for (const number of [7, 8, 9, 10, 11]) {
    const question = document.createElement('li');
    question.dataset.testHeight = 40;
    const prompt = document.createElement('p');
    prompt.textContent = `문제 ${number}`;
    question.append(prompt, document.createElement('ol'));
    list.append(question);
  }
  chapter.append(heading, list);
  paper.append(chapter);
  const paginate = runInContext('paginateA4Paper', context);
  const pages = Array.from(paginate(paper, stage));
  assert.deepEqual(pages.map(page => page.lastElementChild.textContent), ['1 / 3', '2 / 3', '3 / 3']);
  assert.deepEqual(pages.map(page => [...page.walk()].find(node => node.className === 'exam-paper-items').start), [7, 9, 11]);
  assert.deepEqual(pages.flatMap(page => [...page.walk()].filter(node => node.tag === 'li').map(item => item.firstElementChild.textContent)),
    ['문제 7', '문제 8', '문제 9', '문제 10', '문제 11']);
  assert.ok(pages.every(page => page.firstElementChild.offsetHeight <= 102));
  assert.ok(pages.flatMap(page => [...page.walk()].filter(node => node.tag === 'li')).every(item => item.lastElementChild.tag === 'ol'));
});

test('Hanmun memorization shows Hanja with Korean meaning and reading choices, and retries misses', () => {
  const page = openPage(new Map(), new Map());
  const decks = runInContext('hanmunMemoryDecks', page.context);
  assert.deepEqual(Array.from(decks[0].groups, group => group.items.length), [10, 12, 60]);
  assert.equal(new Set(decks[0].groups[2].items.map(item => item.hanja)).size, 60);
  assert.equal(new Set(decks[1].groups[0].items.map(item => item.hanja)).size, 24);
  for (const { groups: [characters, phrases] } of decks.slice(2)) {
    const available = new Set(characters.items.map(item => item.hanja));
    assert.equal(available.size, characters.items.length);
    assert.ok(phrases.items.every(item => [...item.hanja.replaceAll(' ', '')].every(hanja => available.has(hanja))));
  }
  const notes = page.notes('한문');
  const picker = [...notes.walk()].find(node => node.tag === 'select');
  const exercise = [...notes.walk()].find(node => node.className === 'hanmun-memory-exercise');
  picker.value = '1';
  picker.events.change();
  const seasons = decks[1].groups[0].items;
  const order = [];
  for (let index = 0; index < seasons.length; index++) {
    const [progress, prompt, options, feedback, next] = exercise.children;
    const answer = seasons.find(item => item.hanja === prompt.textContent);
    assert.ok(answer);
    order.push(prompt.textContent);
    assert.equal(progress.textContent, `${index + 1} / 24`);
    assert.ok(next.hidden);
    assert.equal(new Set(options.children.map(choice => choice.textContent)).size, 4);
    assert.ok(options.children.every(choice => !/\p{Script=Han}/u.test(choice.textContent)));
    assert.ok(!feedback.textContent);
    const choice = options.children.find(option => (option.textContent === answer.choice) === (index > 0));
    choice.events.click();
    assert.ok(feedback.textContent.includes(answer.choice));
    assert.equal(next.hidden, false);
    next.events.click();
  }
  assert.deepEqual([...order].sort(), Array.from(seasons, item => item.hanja).sort());
  assert.notDeepEqual(order, Array.from(seasons, item => item.hanja));
  assert.match(exercise.children[0].textContent, /24문제 중 23문제/);
  exercise.children[1].events.click();
  assert.equal(exercise.children[0].textContent, '1 / 1');
  assert.equal(exercise.children[1].textContent, order[0]);
  picker.value = '3';
  picker.events.change();
  const lesson = decks[3].groups[0].items;
  const answer = lesson.find(item => item.hanja === exercise.children[1].textContent);
  exercise.children[2].children.find(choice => choice.textContent === answer.choice).events.click();
  exercise.children[4].events.click();
  const nextAnswer = lesson.find(item => item.hanja === exercise.children[1].textContent);
  assert.notEqual(nextAnswer, answer);
  assert.ok(exercise.children[2].children.some(choice => choice.textContent === nextAnswer.choice));
});

test('Hanmun question and choice readings appear only after grading', () => {
  const page = openPage(new Map(), new Map());
  page.chooseSubject('한문');
  const bank = runInContext('finalHanmunBank', page.context);
  for (const question of bank) {
    const terms = new Set([question.prompt, question.passage, ...question.choices]
      .flatMap(text => text?.match(/\p{Script=Han}+(?:[ \t]+\p{Script=Han}+)*/gu) ?? []));
    assert(terms.size > 0);
    assert.equal(question.readings.length, terms.size);
    assert(question.readings.every(reading => /^[\p{Script=Han} ]+\([가-힣 ]+\)$/u.test(reading)));
  }
  assert(bank.find(question => question.prompt.startsWith('送舊迎新')).readings.includes('送舊迎新(송구영신)'));
  assert.deepEqual(page.hanmunReadings(), []);
  page.selectAnswer(0);
  assert.deepEqual(page.hanmunReadings(), []);
  page.grade();
  assert.equal(page.hanmunReadings().length, 1);
  assert.match(page.hanmunReadings()[0], /^한자 읽기 · /);
  page.chooseSubject('사회');
  page.selectAnswer(0);
  page.grade();
  assert.deepEqual(page.hanmunReadings(), []);
});

test('the final exam scope displays all first-grade subjects and the timetable', () => {
  const page = openPage(new Map(), new Map());
  const picker = page.context.document.querySelector('#subjects');
  assert.deepEqual(picker.children.map(button => button.textContent), ['사회', '영어', '수학', '한문', '국어', '과학']);

  for (const [subject, pages] of Object.entries({
    사회: ['122~184'], 수학: ['196~275'], 한문: ['82~121'],
    영어: ['108~123', '124~141'], 국어: ['106~141', '152~167'], 과학: ['194~252']
  })) {
    const details = page.scope(subject).filter(node => node.className === 'detail');
    assert.deepEqual(details.slice(0, pages.length).map(node => node.textContent.match(/\d+~\d+/)?.[0]), pages);
    if (subject === '영어') assert(details.every((node, index) => node.textContent.includes(`${7 + index}과 학습지`)));
    if (subject === '국어') assert.equal(details.at(-1).textContent, '해당 범위의 모든 학습지');
  }

  const table = page.scope('사회').find(node => node.tag === 'table');
  const rows = [...table.walk()].filter(node => node.tag === 'tr')
    .map(row => row.children.map(cell => [cell.textContent, ...cell.children.map(child => child.textContent)].join(' ')));
  assert.deepEqual(rows, [
    ['교시', '12월 14일(월)', '12월 15일(화)', '12월 16일(수)'],
    ['2교시 10:25~11:10', '사회', '수학', '국어'],
    ['3교시 11:30~12:15', '영어', '한문', '과학'],
    ['급식·귀가', '급식 후 귀가', '급식 후 귀가', '급식 없이 3교시 후 귀가']
  ]);
  page.chooseExam('grade1-semester2-midterm');
  assert.deepEqual(picker.children.map(button => button.textContent), ['과학', '영어', '수학', '국어']);
  assert(!page.scope('수학').some(node => node.tag === 'table'));
});

test('all final exam subjects provide annotated notes, disjoint practice sets, printing, and review', async () => {
  const page = openPage(new Map(), new Map());
  const subjects = runInContext('finalExam.subjects', page.context);
  assert.equal(runInContext('exam.id', page.context), 'grade1-semester2-final');
  const noteCounts = { 사회: 8, 수학: 5, 한문: 12, 영어: 4, 국어: 3, 과학: 5 };
  for (const [subject, evidenceCount] of Object.entries(noteCounts)) {
    page.chooseSubject(subject);
    const bank = subjects[subject].practiceBank;
    assert.equal(bank.length, subject === '과학' ? 45 : 36);
    assert.equal(new Set(bank.map(question => question.id)).size, bank.length);
    assert.equal(new Set(bank.map(question => question.prompt)).size, bank.length);
    for (const question of bank) {
      assert.equal(new Set(question.choices).size, 4);
      assert(question.choices[question.answer] && question.explanation);
    }
    const current = page.signatures();
    assert.equal(current.length, 16);
    page.next();
    assert(page.signatures().every(question => !current.includes(question)));
    const paper = await page.print();
    assert.ok(paper.firstElementChild.matches('.a4-print-sheet'));
    assert.equal([...paper.walk()].filter(node => node.className === 'exam-paper-prompt').length, 16);
    const wrongAnswer = runInContext('(practiceQuestions(exam.subjects[subject])[0].answer + 1) % 4', page.context);
    page.selectAnswer(wrongAnswer);
    page.grade();
    page.review();
    assert.equal(page.questions().length, 1);
    const rendered = [...page.notes(subject).walk()];
    assert.equal(rendered.filter(node => node.className === 'reading-evidence').length, evidenceCount);
    await rendered.find(node => node.textContent === 'A4 요약정리 출력').events.click();
    const { document } = page.context;
    const output = [...document.querySelector('#exam-print-output').walk()];
    assert.ok(output.some(node => node.className === 'a4-print-sheet'));
    assert.equal(document.querySelector('#exam-print-title').textContent, '요약정리 미리보기');
    assert(output.some(node => node.tag === 'h3' && node.textContent === `${subject} 요약정리`));
    assert.equal(output.filter(node => node.className === 'reading-evidence').length, evidenceCount);
    assert.equal(output.filter(node => node.tag === 'form' || node.tag === 'button').length, 0);
    const printedDetails = output.filter(node => node.tag === 'details');
    const guided = !['사회', '영어'].includes(subject);
    assert(printedDetails.every(node => node.open));
    assert.equal(printedDetails.length > 0, !guided);
    const sheets = document.querySelector('#exam-print-output').children;
    const keyIndex = sheets.findIndex(sheet => sheet.querySelectorAll('.note-check-key-title').length);
    assert.equal(keyIndex >= 0, guided);
    if (guided) {
      assert(keyIndex > 0);
      const prompts = sheets.slice(0, keyIndex).flatMap(sheet => sheet.querySelectorAll('.note-check-unit'));
      assert.equal(prompts.length, subjects[subject].notes.units.length);
      assert(prompts.every(unit => unit.children.length === 4));
    }
    assert(rendered.filter(node => node.tag === 'details').every(node => !node.open));
    assert.equal(output.filter(node => node.tag === 'summary' && node.textContent.endsWith('본문·해석')).length, subject === '영어' ? 2 : 0);
    const chapters = rendered.filter(node => node.tag === 'article' && node.className === 'card');
    assert.equal(chapters.length, subjects[subject].notes.units.length);
    assert.equal(rendered.filter(node => node.className === 'reading-translation').length, subject === '영어' ? 4 : 0);
    for (const chapter of chapters) {
      const explanation = chapter.children.slice(2).filter(node => !node.matches('.hanmun-study'));
      assert.deepEqual(explanation.slice(0, 3).map(node => node.className), ['note-start', 'note-section', 'note-readings']);
      assert(explanation[0].children[1].textContent);
    }
    for (const unit of subjects[subject].notes.units) {
      const [heading, entries] = unit.sections.at(-1);
      assert(entries.length >= 4);
      assert(rendered.some(node => node.tag === 'h4' && node.textContent === heading));
      assert(entries.every(([, explanation]) => rendered.some(node => node.tag === 'dd' && node.textContent === explanation)));
    }
    runInContext("location.hash = '#practice'; window.events.hashchange()", page.context);
  }
  assert.equal(subjects.과학.practiceBank.filter(question => question.source?.includes('쪽수 기준')).length, 9);
});

test('the 40-question bank and full rotation preserve earlier IDs and avoid consecutive repeats', () => {
  const page = openPage(new Map(), new Map());
  page.chooseExam('grade1-semester2-midterm');
  const subjects = Object.entries(runInContext('exam.subjects', page.context));
  const earlierSets = runInContext('midtermPracticeSets', page.context);
  for (const [subject, data] of subjects) {
    const bank = data.practiceBank;
    const ids = new Set(bank.map(question => question.id));
    assert.equal(bank.length, 40);
    assert.equal(ids.size, 40);
    assert([data.questions, ...earlierSets[subject]].flat().every(question => ids.has(question.id)));
    assert.equal(new Set(bank.map(({ prompt, passage }) => JSON.stringify([prompt, passage]))).size, 40);
    for (const question of bank) {
      assert.equal(new Set(question.choices).size, 4);
      assert(question.choices[question.answer] && question.explanation);
    }
    page.chooseSubject(subject);
    const seen = new Set();
    let previous = [];
    for (let round = 0; round < bank.length; round += 1) {
      const current = page.signatures();
      assert.equal(new Set(current).size, 16);
      assert(current.every(prompt => !previous.includes(prompt)));
      seen.add(JSON.stringify(current));
      previous = current;
      page.next();
    }
    assert.equal(seen.size, 40);
    assert(page.signatures().every(prompt => !previous.includes(prompt)));
  }
});

test('printing waits for the font and skips a replaced preview', async () => {
  const page = openPage(new Map(), new Map());
  const { document, window } = page.context;
  let printCount = 0;
  window.print = () => { printCount++; };
  const confirm = document.querySelector('#exam-print-confirm');
  await page.print();
  let finishLoading;
  document.fonts = { ready: new Promise(resolve => { finishLoading = resolve; }) };

  const pendingPrint = confirm.events.click();
  assert.equal(printCount, 0);
  const replacement = page.print();
  assert.equal(confirm.disabled, true);
  finishLoading();
  await Promise.all([pendingPrint, replacement]);
  assert.equal(printCount, 0);
  assert.equal(confirm.disabled, false);

  await confirm.events.click();
  assert.equal(printCount, 1);
});

test('printing waits for images and allows a retry after a loading failure', async () => {
  const page = openPage(new Map(), new Map());
  const { document, window } = page.context;
  await page.print();
  const output = document.querySelector('#exam-print-output');
  const image = document.createElement('img');
  output.append(image);
  let fail;
  image.decode = () => new Promise((_, reject) => { fail = reject; });
  let prints = 0;
  window.print = () => { prints++; };
  const confirm = document.querySelector('#exam-print-confirm');
  const pending = confirm.events.click();
  assert.equal(prints, 0);
  fail(new Error('Missing image'));
  await pending;
  assert.equal(prints, 0);
  assert.match(document.querySelector('#exam-print-status').textContent, /다시 열고 인쇄/);
  image.decode = () => Promise.resolve();
  await confirm.events.click();
  assert.equal(prints, 1);
  assert.equal(document.querySelector('#exam-print-status').textContent, '');
});

test('print uses the full current set and every subject includes notes with underlined evidence', async () => {
  const page = openPage(new Map(), new Map());
  page.chooseExam('grade1-semester2-midterm');
  const paper = await page.print();
  assert.ok(paper.firstElementChild.matches('.a4-print-sheet'));
  const prompts = [...paper.walk()].filter(node => node.className === 'exam-paper-prompt');
  assert.deepEqual(prompts.map((node, index) => `${index + 1}. ${node.textContent}`), page.questions());
  assert.equal(prompts.length, 16);
  for (const [subject, count] of Object.entries({ 과학: 4, 수학: 4, 영어: 3, 국어: 5 })) {
    const nodes = [...page.notes(subject).walk()];
    assert.equal(nodes.filter(node => node.className === 'note-reading').length, count);
    const evidence = nodes.filter(node => node.className === 'reading-evidence');
    assert.equal(evidence.length, 2 * count);
    assert(evidence.every(node => node.textContent));
    if (subject === '영어') {
      assert.equal(nodes.filter(node => node.lang === 'en').length, 2 * count);
      assert.equal(nodes.filter(node => node.className === 'reading-translation').length, count);
    }
  }
});

test('Hanmun shows ordered textbook passages with readings and meanings in notes and print', async () => {
  const page = openPage(new Map(), new Map());
  const notes = [...page.notes('한문').walk()];
  const check = nodes => {
    const sections = nodes.filter(node => node.matches('.hanmun-study'));
    const rows = heading => sections.find(section => section.firstElementChild.textContent.startsWith(heading)).children[1].children;
    assert.equal(rows('천간(天干)').length, 10);
    assert.equal(rows('지지(地支)').length, 12);
    const cycle = rows('육십갑자 60개');
    assert.equal(cycle.length, 60);
    assert.equal(cycle[0].firstElementChild.textContent, '甲子');
    assert.equal(cycle.at(-1).firstElementChild.textContent, '癸亥');
    const seasons = ['봄', '여름', '가을', '겨울'].flatMap(season => rows(`24절기 · ${season}`));
    assert.equal(seasons.length, 24);
    for (const [heading, phrases] of [
      ['교과서 본문 · 110~111쪽', ['事雖小 不作 不成', '精神一到 何事不成', '衣莫若新 人莫若故', '良藥苦於口 而利於病', '忠言逆於耳 而利於行']],
      ['교과서 본문 · 116~117쪽', ['有志者 事竟成也', '人一能之 己百之', '過而不改 是謂過矣', '人之過失 多由言語', '得於前者 爲式於後']]
    ]) {
      const passages = rows(heading);
      assert.deepEqual(passages.map(row => row.firstElementChild.textContent), phrases);
      for (const row of passages) {
        const meaning = row.lastElementChild;
        assert.equal(meaning.firstElementChild.className, 'hanmun-study-reading');
        assert.ok(meaning.firstElementChild.textContent && meaning.textContent);
      }
    }
  };
  check(notes);
  await notes.find(node => node.textContent === 'A4 요약정리 출력').events.click();
  check([...page.context.document.querySelector('#exam-print-output').walk()]);
});

test('refresh and manual rotation offer different questions while old wrong answers remain reviewable', () => {
  const records = new Map([['unrelated', 'keep']]);
  const session = new Map();
  const first = openPage(session, records);
  const original = first.questions();
  first.selectAnswer(runInContext('(practiceQuestions(exam.subjects[subject])[0].answer + 1) % 4', first.context));
  assert(first.window.studyUpdateBlockReason());
  first.next();
  assert.deepEqual(first.questions(), original);
  first.grade();
  assert.equal(first.window.studyUpdateBlockReason(), '');
  const second = openPage(session, records);
  const other = second.questions();
  assert(other.length === 16 && membership(other).every(prompt => !membership(original).includes(prompt)));
  second.selectAnswer(runInContext('(practiceQuestions(exam.subjects[subject])[0].answer + 1) % 4', second.context));
  second.grade();
  second.next();
  const third = second.questions();
  assert.notDeepEqual(membership(third), membership(original));
  assert(membership(third).every(prompt => !membership(other).includes(prompt)));
  second.review();
  assert.equal(second.questions().length, 2);
  assert.deepEqual(membership(second.questions()), membership([original[0], other[0]]));
  assert.equal(records.get('unrelated'), 'keep');
});

test('reload advances the question set with history state when session storage is unavailable', () => {
  const sessionStorage = {
    getItem() { throw new Error('Blocked'); },
    setItem() { throw new Error('Blocked'); }
  };
  const history = {
    state: { unrelated: 'keep' },
    replaceState(next) { this.state = next; }
  };
  const options = { sessionStorage, history };
  const previous = openPage(new Map(), new Map(), options).questions();
  const current = openPage(new Map(), new Map(), options).questions();
  assert(membership(current).every(prompt => !membership(previous).includes(prompt)));
  assert.equal(history.state.unrelated, 'keep');
});
