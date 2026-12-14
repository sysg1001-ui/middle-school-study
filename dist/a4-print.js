function a4PrintBlocks(paper) {
  const blocks = [];
  const containers = '.study-notes-content, .study-notes, .card, .note-section, .note-list, .recall, .note-textbook-lesson, .mbest-print-unit, .mbest-note, .mbest-print-shared, .exam-paper-items';
  function collect(container, parents) {
    for (const [index, node] of Array.from(container.children).entries()) {
      if (node.matches(containers)) {
        collect(node, [...parents, node]);
      } else {
        blocks.push({ node, parents, index });
      }
    }
  }
  collect(paper, []);

  const groups = [];
  let group = [];
  for (const block of blocks) {
    group.push(block);
    if (block.node.matches('header, h3, h4, h5, summary, .tag')) continue;
    groups.push(group);
    group = [];
  }
  if (group.length) groups.push(group);
  return groups;
}

function fixA4PrintColumns(page) {
  for (const list of page.querySelectorAll('.exam-paper-items')) {
    const rows = [];
    for (const [index, item] of Array.from(list.children).entries()) {
      const wide = item.matches(':has(> .exam-paper-choices .mbest-excerpt)');
      let row = rows.at(-1);
      if (!row || wide || row.wide) {
        row = { wide, columns: [] };
        rows.push(row);
      }
      const left = item.getBoundingClientRect().left;
      let column = row.columns.at(-1);
      if (!column || Math.abs(left - column.left) > 1) {
        column = { left, start: list.start + index, items: [] };
        row.columns.push(column);
      }
      column.items.push(item);
    }

    const fixed = element('div', '', 'a4-print-list');
    for (const row of rows) {
      const target = row.wide ? fixed : element('div', '', 'a4-print-row');
      for (const { start, items } of row.columns) {
        const column = list.cloneNode(false);
        column.start = start;
        column.style.counterReset = `exam-question ${start - 1}`;
        column.append(...items);
        target.append(column);
      }
      if (!row.wide) fixed.append(target);
    }
    list.replaceWith(fixed);
  }
}

function paginateA4Paper(paper, stage) {
  const pages = [];
  let current;
  function newPage() {
    const sheet = element('section', '', 'a4-print-sheet');
    const content = paper.cloneNode(false);
    content.classList.add('a4-print-page');
    const footer = element('p', '', 'a4-print-number');
    sheet.append(content, footer);
    stage.append(sheet);
    const page = { content, footer, parents: new Map(), hasBlocks: false };
    page.room = sheet.clientHeight - footer.offsetHeight - 8;
    pages.push(sheet);
    return page;
  }

  function appendGroup(page, group) {
    const inserted = [];
    const parents = [];
    for (const block of group) {
      let target = page.content;
      for (const original of block.parents) {
        let copy = page.parents.get(original);
        if (!copy) {
          copy = original.cloneNode(false);
          if (original.matches('.exam-paper-items')) {
            const start = original.start + block.index;
            copy.start = start;
            copy.style.counterReset = `exam-question ${start - 1}`;
          } else {
            const heading = original.matches('.mbest-print-shared') ? original.firstElementChild
              : Array.from(original.children).find(child => child.matches('.mbest-print-unit-title, h3, summary'));
            if (heading && !group.some(part => part.node === heading)) {
              const caption = heading.cloneNode(true);
              caption.append(' (계속)');
              copy.append(caption);
            }
          }
          target.append(copy);
          page.parents.set(original, copy);
          inserted.push(copy);
          parents.push(original);
        }
        target = copy;
      }
      const blockCopy = block.node.cloneNode(true);
      target.append(blockCopy);
      inserted.push(blockCopy);
    }
    return () => {
      for (const node of inserted.reverse()) node.remove();
      for (const original of parents) page.parents.delete(original);
    };
  }

  current = newPage();
  for (const group of a4PrintBlocks(paper)) {
    if (current.hasBlocks && group.some(block => block.node.matches('.note-check-key-title'))) current = newPage();
    const undo = appendGroup(current, group);
    if (current.hasBlocks && current.content.offsetHeight > current.room) {
      undo();
      current = newPage();
      appendGroup(current, group);
    }
    // Keep an unusually tall indivisible item within the page without cropping its content.
    if (current.content.offsetHeight > current.room) {
      current.content.style.width = `${current.content.offsetWidth}px`;
      current.content.style.zoom = String(current.room / current.content.offsetHeight);
      current.hasBlocks = false;
      current = newPage();
    } else {
      current.hasBlocks = true;
    }
  }
  if (!current.hasBlocks && pages.length > 1) pages.pop().remove();

  for (const [index, sheet] of pages.entries()) {
    fixA4PrintColumns(sheet);
    sheet.lastElementChild.textContent = `${index + 1} / ${pages.length}`;
  }
  return pages;
}
