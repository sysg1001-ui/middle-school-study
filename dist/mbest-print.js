function mbestPrintBlocks(paper) {
  const blocks = [];
  function collect(container, parents) {
    for (const [index, node] of Array.from(container.children).entries()) {
      if (node.matches('.mbest-print-unit, .mbest-note, .mbest-print-shared, .exam-paper-items')) {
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
    if (block.node.matches('header, h4, h5')) continue;
    groups.push(group);
    group = [];
  }
  if (group.length) groups.push(group);
  return groups;
}

function fixMbestPrintColumns(page) {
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

    const fixed = element('div', '', 'mbest-a4-list');
    for (const row of rows) {
      const target = row.wide ? fixed : element('div', '', 'mbest-a4-row');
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

function paginateMbestPaper(paper, stage) {
  const pages = [];
  let current;
  function newPage() {
    const sheet = element('section', '', 'mbest-a4-sheet');
    const content = paper.cloneNode(false);
    content.classList.add('mbest-a4-page');
    const footer = element('p', '', 'mbest-a4-number');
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
          const heading = original.firstElementChild;
          if (original.matches('.exam-paper-items')) {
            const start = original.start + block.index;
            copy.start = start;
            copy.style.counterReset = `exam-question ${start - 1}`;
          } else if (heading && (heading.matches('.mbest-print-unit-title') || original.matches('.mbest-print-shared')) &&
            !group.some(part => part.node === heading)) {
            const caption = heading.cloneNode(true);
            caption.append(' (계속)');
            copy.append(caption);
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
  for (const group of mbestPrintBlocks(paper)) {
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
    fixMbestPrintColumns(sheet);
    sheet.lastElementChild.textContent = `${index + 1} / ${pages.length}`;
  }
  return pages;
}
