import assert from 'node:assert/strict';
import { devices, expect } from 'playwright/test';

const pagePaths = ['/hkid-web/', '/hkid-web/zh-hk/'];

async function sampleViewportRows(page, y, height) {
  const clip = { x: 0, y, width: page.viewportSize().width, height };
  const strip = await page.screenshot({ clip, scale: 'css' });
  return page.evaluate(async encoded => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + encoded;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    return [3, Math.floor(image.width / 2), image.width - 4].map(x =>
      Array.from(ctx.getImageData(x, 0, 1, image.height).data));
  }, strip.toString('base64'));
}

async function checkTopEdgeJoin(page, edge) {
  const box = await edge.boundingBox();
  for (const pixels of await sampleViewportRows(page, Math.round(box.y + box.height) - 1, 2)) {
    const delta = Math.max(...[0, 1, 2].map(c => Math.abs(pixels[c] - pixels[c + 4])));
    assert.ok(delta <= 3, `Top edge has a ${delta}-level color step`);
  }
}

async function checkOverscroll(page, base, expectedPull = base) {
  const states = await page.evaluate(() => {
    const startY = window.scrollY;
    function paint() {
      return getComputedStyle(document.body).backgroundColor;
    }
    function touch(type, y) {
      window.dispatchEvent(Object.assign(new Event(type), { touches: y === undefined ? [] : [{ clientY: y }] }));
    }
    const gestures = ['touchend', 'touchcancel'].map(release => {
      touch('touchstart', 80);
      if (startY > 0) touch('touchmove', 25);
      // At the bottom the last move reverses 25px, but the finger is still above its start.
      touch('touchmove', startY > 0 ? 50 : 105);
      const beforeRelease = paint();
      touch(release);
      return [beforeRelease, paint()];
    });
    // Desktop WebKit clamps scrollTo to the document. Exercise Safari's out-of-bounds offsets.
    const original = Object.getOwnPropertyDescriptor(window, 'scrollY');
    try {
      const positions = startY > 0 ? [startY + 20, startY, startY + 1, startY - 1] : [-20, 0, -1, 1];
      const offsets = positions.map(y => {
        Object.defineProperty(window, 'scrollY', { configurable: true, value: y });
        window.dispatchEvent(new Event('scroll'));
        return paint();
      });
      return { gestures, offsets };
    } finally {
      if (original) Object.defineProperty(window, 'scrollY', original);
      else delete window.scrollY;
      window.dispatchEvent(new Event('scroll'));
    }
  });
  assert.deepEqual(states.gestures, [[expectedPull, base], [expectedPull, base]]);
  assert.deepEqual(states.offsets, [expectedPull, base, expectedPull, base]);
}

function paintedBarsAtTop() {
  return [...document.querySelectorAll('body *')].filter(el => {
    const style = getComputedStyle(el);
    if (!['fixed', 'sticky'].includes(style.position) || style.visibility !== 'visible' || Number(style.opacity) === 0) return false;
    const rect = el.getBoundingClientRect();
    const painted = style.backgroundColor !== 'rgba(0, 0, 0, 0)' || style.backgroundImage !== 'none';
    return painted && rect.width >= innerWidth * .9 && rect.left <= innerWidth / 2 && rect.right >= innerWidth / 2
      && rect.top <= 4 && rect.bottom > 4;
  }).map(el => el.id || el.tagName);
}

export async function checkMobileTopEdge(browser, origin) {
  const viewport = { width: 393, height: 780 };
  const page = await browser.newPage({
    ...devices['iPhone 15'], viewport, reducedMotion: 'reduce',
  });
  try {
    const edge = page.locator('#top-edge');
    const body = page.locator('body');
    for (const path of pagePaths) {
      await page.setViewportSize(viewport);
      await page.goto(new URL(path, origin).href);
      await page.locator('#sample-content:not([inert])').waitFor();
      for (const [mode, top, base] of [
        ['generate', 'rgb(61, 106, 175)', 'rgb(248, 250, 252)'],
        ['validate', 'rgb(54, 124, 94)', 'rgb(248, 251, 250)'],
      ]) {
        await page.locator('#tab-' + mode).tap();
        await expect(edge).toBeVisible();
        await expect(edge).toHaveCSS('position', 'fixed');
        await expect(edge).toHaveCSS('background-color', top);
        await expect(body).toHaveCSS('background-color', top);
        assert.ok(await edge.evaluate(element => {
          const rect = element.getBoundingClientRect();
          return rect.top === 0 && rect.left === 0 && rect.right === innerWidth && rect.height === 12;
        }), `${path} ${mode} top edge spans the viewport`);
        await checkTopEdgeJoin(page, edge);

        const content = page.locator('.toolbar, [role="tabpanel"]:not([hidden]) h1');
        const positions = () => content.evaluateAll(elements => elements.map(el => Math.round(el.getBoundingClientRect().top)));
        const atRest = await positions();
        const footerEnters = await page.locator('footer').evaluate(el => Math.ceil(el.getBoundingClientRect().top - innerHeight + 1));
        const bottom = await page.evaluate(() => document.scrollingElement.scrollHeight - innerHeight);
        assert.ok(bottom > atRest[1] + 64, `${path} ${mode} heading must scroll past the top`);
        assert.ok(footerEnters > 64 && footerEnters < bottom - 30, `${path} ${mode} footer enters before the last 30px`);
        for (const y of [1, 16, 40, 64, atRest[1] + 3, footerEnters, bottom - 1, bottom, 16, 0]) {
          const actual = await page.evaluate(y => {
            window.scrollTo(0, y);
            return document.scrollingElement.scrollTop;
          }, y);
          assert.equal(actual, y);
          await expect(edge).toBeVisible({ visible: y === 0 });
          if (y > 0) assert.deepEqual(await page.evaluate(paintedBarsAtTop), [], `${path} ${mode} at ${y}px`);
          assert.deepEqual(await positions(), atRest.map(top => top - y), 'Toolbar and heading scroll with the document');
          await expect(body).toHaveCSS('background-color', y <= 64 ? top : base);
          if (y === bottom) {
            for (const pixel of await sampleViewportRows(page, page.viewportSize().height - 2, 1)) {
              assert.equal(`rgb(${pixel.slice(0, 3).join(', ')})`, base, 'Paint below the footer');
            }
          }
        }
      }
      await page.locator('[data-check-scope="quick"]').tap();
      // Bring the footer into view while part of the toolbar is still visible.
      const footerTop = await page.locator('footer').evaluate(el => Math.round(el.getBoundingClientRect().top + scrollY));
      await page.setViewportSize({ width: 393, height: footerTop - 24 });
      await page.evaluate(() => window.scrollTo(0, 25));
      assert.ok(await page.locator('footer').evaluate(el => el.getBoundingClientRect().top < innerHeight));
      await expect(body).toHaveCSS('background-color', 'rgb(248, 251, 250)');

      const height = await page.evaluate(() => document.scrollingElement.scrollHeight);
      await page.setViewportSize({ width: 393, height: height - 8 });
      const end = await page.evaluate(() => {
        window.scrollTo(0, document.scrollingElement.scrollHeight);
        return scrollY;
      });
      assert.equal(end, 8, 'Quick validation page has a short scroll range');
      await checkOverscroll(page, 'rgb(248, 251, 250)');

      // A non-scrollable page still takes on its top colour during a downward pull.
      await page.setViewportSize({ width: 393, height: Math.max(844, height) });
      assert.equal(await page.evaluate(() => document.scrollingElement.scrollHeight - innerHeight), 0);
      await expect(body).toHaveCSS('background-color', 'rgb(248, 251, 250)');
      await checkOverscroll(page, 'rgb(248, 251, 250)', 'rgb(54, 124, 94)');
    }
  } finally {
    await page.close();
  }
}

function tabShine(tab) {
  return tab.evaluate(button => {
    const face = getComputedStyle(button);
    const rim = getComputedStyle(button, '::after');
    const tracking = parseFloat(face.getPropertyValue('--shine-x')) >= 0;
    return {
      face: tracking && face.backgroundImage !== 'none',
      rim: tracking && rim.content !== 'none' && rim.display !== 'none' && rim.backgroundImage !== 'none',
      brightened: face.filter !== 'none',
    };
  });
}

export async function checkTabHoverDuringSlide(browser, origin) {
  const page = await browser.newPage({ reducedMotion: 'no-preference' });
  try {
    await page.goto(new URL(pagePaths[0], origin).href);
    await page.locator('#sample-content:not([inert])').waitFor();
    // Stretch the real transition so the mouse can enter before the glass arrives.
    await page.addStyleTag({ content: '.glass-segments { --tab-slide: 2s linear; }' });
    const canHover = await page.evaluate(() => matchMedia('(hover: hover)').matches);
    const lit = { face: true, rim: true, brightened: canHover };

    async function switchAndHover(selector, tab, min, max) {
      await tab.click();
      await page.mouse.move(0, 0);
      await tab.hover({ position: { x: 22, y: 3 } });
      await page.waitForFunction(([selector, min, max]) => {
        const track = document.querySelector(selector);
        const width = track.firstElementChild.getBoundingClientRect().width;
        return ['::before', '::after'].every(layer => {
          const transform = getComputedStyle(track, layer).transform;
          const offset = new DOMMatrixReadOnly(transform).m41 / width;
          return offset > min && offset < max;
        });
      }, [selector, min, max]);
      assert.deepEqual(await tabShine(tab), { face: false, rim: false, brightened: false });
    }

    for (const selector of ['.tabs', '.check-scope']) {
      const [first, second] = await page.locator(selector).locator('button').all();
      await switchAndHover(selector, second, .4, .6);
      await expect.poll(() => tabShine(second)).toEqual(lit);
      await switchAndHover(selector, first, .4, .6);
      // Reverse mid-slide. Completion of the previous trip must not expose the new selection.
      await switchAndHover(selector, second, .7, .85);
      await expect.poll(() => tabShine(second)).toEqual(lit);
    }
  } finally {
    await page.close();
  }
}

async function checkFirstPaint(browser, url, width) {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  let releaseWasm;
  const pending = new Promise(resolve => { releaseWasm = resolve; });
  try {
    const page = await context.newPage();
    await page.addInitScript(() => {
      let score = 0;
      function add(entries) {
        for (const entry of entries) if (!entry.hadRecentInput) score += entry.value;
      }
      const observer = new PerformanceObserver(list => add(list.getEntries()));
      observer.observe({ type: 'layout-shift', buffered: true });
      window.readInitialLayoutShift = () => {
        add(observer.takeRecords());
        return score;
      };
    });
    await page.route(url => url.pathname.endsWith('/hkid_web_core_bg.wasm'), async route => {
      await pending;
      await route.continue();
    });
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.locator('#core-status').waitFor();
    assert.ok(await page.locator('#sample-content').evaluate(el => el.inert));
    // Let the loading layout paint as it would on a slower connection.
    await page.waitForTimeout(500);
    releaseWasm();
    await page.locator('#sample-content:not([inert])').waitFor();
    const score = await page.evaluate(async () => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return window.readInitialLayoutShift();
    });
    assert.ok(score <= 0.1, `${url} at ${width}px: initial layout shift ${score}`);
  } finally {
    releaseWasm();
    await context.close();
  }
}

async function checkLargeText(browser, url) {
  const context = await browser.newContext({ viewport: { width: 320, height: 900 } });
  try {
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32 } });
    await page.goto(url);
    await page.locator('#sample-content:not([inert])').waitFor();
    const measurements = await page.evaluate(() => {
      const dates = [...document.querySelectorAll('[data-format]')];
      const clipped = dates.filter(label => {
        const range = document.createRange();
        range.selectNodeContents(label);
        const field = label.closest('.field').getBoundingClientRect();
        return [...range.getClientRects()].some(rect => rect.left < field.left - 1 || rect.right > field.right + 1);
      });
      const toolbar = document.querySelector('.toolbar').getBoundingClientRect();
      const switcher = document.querySelector('#locale-switch').getBoundingClientRect();
      return {
        font: getComputedStyle(document.documentElement).fontSize, dates: dates.length,
        clipped: clipped.map(label => label.textContent), switcherFits: switcher.right <= toolbar.right + 1,
      };
    });
    assert.deepEqual(measurements, { font: '32px', dates: 3, clipped: [], switcherFits: true }, url);
    await page.emulateMedia({reducedMotion: 'reduce'});
    await page.locator('#tab-validate').click();
    const cardFields = page.locator('#card-details-form').locator('input:not([type], .date-entry > input), textarea');
    assert.deepEqual(await cardFields.evaluateAll(clippedPlaceholders), [], 'Whole-card examples fit at 200% text size');
    assert.deepEqual(await page.locator('.date-format').evaluateAll(clippedDateFormats), [],
      'Date formats fit inside their fields at 200% text size');
    await page.locator('[data-check-scope="quick"]').click();
    assert.deepEqual(await page.locator('#number-input').evaluateAll(clippedPlaceholders), [],
      'Both full-number examples fit at 200% text size');
    await page.locator('#number-method-toggle').click();
    assert.deepEqual(await page.locator('#quick-parts textarea').evaluateAll(clippedPlaceholders), [],
      'Split-number examples fit at 200% text size');
  } finally {
    await context.close();
  }
}

async function expectFooterCounts(page, english, visitors, generated) {
  await expect(page.locator('#stats-visitors')).toHaveText(english ? `Visitors: ${visitors}` : `累計訪客 ${visitors} 人`);
  await expect(page.locator('#stats-generated')).toHaveText(english ? `HKIDs generated: ${generated}` : `已生成 ${generated} 筆 HKID`);
  await expect(page.locator('#stats-totals')).not.toContainText(/Statistics pending|統計待更新/);
}

async function checkPageWithoutScripts(browser, url) {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto(url);
    assert.ok((await page.locator('#generate-status').innerText()).includes('JavaScript'));
    assert.equal(await page.locator('#core-status').isVisible(), false);
    await expectFooterCounts(page, new URL(url).pathname === pagePaths[0], '—', '—');
    await page.locator('#privacy summary').click();
    assert.match(await page.locator('#privacy').innerText(), /Google Analytics 4/);
    assert.ok(await page.locator('#privacy a').isVisible());
  } finally {
    await context.close();
  }
}

export async function checkPrivacyMotion(browser, origin) {
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 390, height: 900 } });
  try {
    await page.goto(new URL(pagePaths[1], origin).href);
    await checkDisclosureMotion(page, '#about', 'a');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await checkDisclosureMotion(page, '#privacy', 'a');
  } finally {
    await page.close();
  }
}

export async function checkHistoryMotion(browser, origin) {
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 390, height: 900 } });
  const mainSummary = page.locator('#generation-history > summary');
  const entry = '#history-entries > li:first-child > details';
  const entrySummary = page.locator(`${entry} > summary`);
  try {
    await page.goto(new URL(pagePaths[1], origin).href);
    await expect(page.locator('#history-count')).toHaveText('（1 筆）');
    await mainSummary.press('Enter');
    await expect(entrySummary).toBeVisible();
    await mainSummary.press('Enter');
    await checkDisclosureMotion(page, '#generation-history', '#history-download-csv');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mainSummary.press('Enter');
    await expect(entrySummary).toBeVisible();
    await checkDisclosureMotion(page, entry);
  } finally {
    await page.close();
  }
}

async function checkDisclosureMotion(page, selector, focusable) {
  const details = page.locator(selector);
  const summary = details.locator(':scope > summary');
  const height = () => details.evaluate(element => element.getBoundingClientRect().height);
  const { closed, open, closedAgain } = await details.evaluate(element => {
    const summary = element.firstElementChild;
    const height = () => element.getBoundingClientRect().height;
    const closed = height();
    summary.click();
    const open = height();
    summary.click();
    return { closed, open, closedAgain: height() };
  });
  assert.ok(open > closed + 2, `${selector} expands immediately with reduced motion`);
  assert.equal(closedAgain, closed, `${selector} collapses immediately with reduced motion`);

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await summary.scrollIntoViewIfNeeded();
  const duration = await details.evaluate(element => getComputedStyle(element, '::details-content').transitionDuration);
  assert.ok(parseFloat(duration) > 0, `${selector} animates with normal motion`);
  // Give slower runners time to sample the middle of the real CSS transition.
  await page.addStyleTag({ content: `${selector}::details-content { --disclosure-duration: 1s; }` });
  expect(await height()).toBeCloseTo(closed, 1);

  async function toggle(key, expectedHeight, reverse = false) {
    await Promise.all([
      page.waitForFunction(({ selector, focusable, closed, open, reverse }) => {
        const details = document.querySelector(selector);
        const progress = (details.getBoundingClientRect().height - closed) / (open - closed);
        if (progress < 0.25 || progress > 0.75) return false;
        if (!details.open && focusable) {
          const control = details.querySelector(focusable);
          control.focus({ preventScroll: true });
          if (document.activeElement === control) throw new Error('A closing disclosure control took focus');
        }
        if (reverse) details.firstElementChild.click();
        return true;
      }, { selector, focusable, closed, open, reverse }, { timeout: 3000 }),
      summary.press(key),
    ]);
    await expect.poll(height).toBeCloseTo(expectedHeight, 1);
    await expect(details).toHaveJSProperty('open', expectedHeight === open);
  }
  await toggle('Enter', open);
  await toggle('Space', closed);
  await toggle('Enter', closed, true);
}

async function checkValidationResize(page, boxSelector, expandSelector, collapseSelector = expandSelector) {
  const box = page.locator(boxSelector);
  const selectors = { expandSelector, collapseSelector };
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const sizes = await box.evaluate(async (element, { expandSelector, collapseSelector }) => {
    // Let WebKit update existing MediaQueryList objects before switching the fields.
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const height = () => element.getBoundingClientRect().height;
    const collapsed = height();
    document.querySelector(expandSelector).click();
    const expanded = height();
    document.querySelector(collapseSelector).click();
    return { collapsed, expanded, closedAgain: height() };
  }, selectors);
  assert.ok(sizes.expanded > sizes.collapsed + 4, boxSelector + ' expands immediately with reduced motion');
  assert.equal(sizes.closedAgain, sizes.collapsed, boxSelector + ' collapses immediately with reduced motion');

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  // Sample actual browser frames. Reverse inside the same frame as the intermediate
  // measurement so a slow test runner cannot miss the opportunity to interrupt it.
  const samples = await box.evaluate(async (element, { expandSelector, collapseSelector, collapsed, expanded }) => {
    const toggle = selector => document.querySelector(selector).click();
    const height = () => element.getBoundingClientRect().height;
    const closeTo = (a, b) => Math.abs(a - b) < 1;
    // Existing MediaQueryList objects receive updated preferences at the next paint in WebKit.
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    async function measure(button, destination, reverse = false) {
      const deadline = performance.now() + 3000;
      let intermediate = false;
      let reversed = false;
      const start = height();
      toggle(button);
      do {
        await new Promise(resolve => requestAnimationFrame(resolve));
        const current = height();
        const fraction = (current - start) / (destination - start);
        if (fraction > .05 && fraction < .95) {
          intermediate = true;
          if (reverse && !reversed && fraction > .25 && fraction < .75) {
            toggle(collapseSelector);
            // Engines can advance the timeline during a synchronous style flush.
            if (Math.abs(current - height()) > Math.abs(destination - start) * .15) {
              throw new Error(button + ' jumped on reversal from ' + current + ' to ' + height());
            }
            reversed = true;
          }
        }
        if (closeTo(current, reversed ? start : destination)) return { intermediate, reversed };
      } while (performance.now() < deadline);
      throw new Error(button + ' settled at ' + height() + ' instead of ' + (reversed ? start : destination));
    }
    return [
      await measure(expandSelector, expanded),
      await measure(collapseSelector, collapsed),
      await measure(expandSelector, expanded, true),
    ];
  }, { ...selectors, ...sizes });
  assert.deepEqual(samples, [
    { intermediate: true, reversed: false },
    { intermediate: true, reversed: false },
    { intermediate: true, reversed: true },
  ], boxSelector + ' animates opening, closing and rapid reversal');
}

function clippedDateFormats(hints) {
  return hints.filter(hint => {
    const field = hint.previousElementSibling;
    const box = field.getBoundingClientRect();
    const style = getComputedStyle(field);
    const left = box.left + parseFloat(style.paddingLeft);
    const right = box.right - parseFloat(style.paddingRight);
    const range = document.createRange();
    range.selectNodeContents(hint);
    return getComputedStyle(hint).visibility !== 'visible' || [...range.getClientRects()].some(rect =>
      rect.left < left - 1 || rect.right > right + 1 || rect.top < box.top - 1 || rect.bottom > box.bottom + 1);
  }).map(hint => hint.id);
}

function clippedPlaceholders(fields) {
  const context = document.createElement('canvas').getContext('2d');
  return fields.filter(field => {
    const input = getComputedStyle(field);
    const hint = getComputedStyle(field, '::placeholder');
    context.font = `${hint.fontWeight} ${hint.fontSize} ${hint.fontFamily}`;
    const box = field.getBoundingClientRect();
    const width = box.width - parseFloat(input.paddingLeft) -
      parseFloat(input.paddingRight) - parseFloat(input.borderLeftWidth) - parseFloat(input.borderRightWidth);
    if (!field.placeholder) return true;
    if (context.measureText(field.placeholder).width <= width + 1) return false;
    if (field.tagName !== 'TEXTAREA' || hint.whiteSpace !== 'normal') return true;
    const sample = document.createElement('div');
    const height = box.height - parseFloat(input.paddingTop) - parseFloat(input.paddingBottom) -
      parseFloat(input.borderTopWidth) - parseFloat(input.borderBottomWidth);
    Object.assign(sample.style, {
      position: 'absolute', visibility: 'hidden', width: width + 'px',
      font: context.font, lineHeight: hint.lineHeight, whiteSpace: hint.whiteSpace, overflowWrap: hint.overflowWrap,
    });
    sample.textContent = field.placeholder;
    document.body.append(sample);
    const clipped = sample.getBoundingClientRect().height > height + 1;
    sample.remove();
    return clipped;
  }).map(field => field.name || field.id);
}

async function checkQuickInputSizes(form, method, prefix) {
  const input = form.locator('#number-input');
  const clear = form.locator('#clear-input');
  const measure = element => {
    const submitTop = element.querySelector('#check-number').getBoundingClientRect().top;
    const fields = [...element.querySelectorAll('textarea')].filter(field => field.getClientRects().length);
    const lastContentBottom = Math.max(...fields.map(field => field.getBoundingClientRect().bottom));
    const gap = submitTop - lastContentBottom;
    const measurements = fields.map(field => {
      const box = field.getBoundingClientRect();
      const label = field.labels[0];
      const caption = label?.querySelector('[data-i18n]') ?? label ?? document.getElementById(field.getAttribute('aria-labelledby'));
      const text = document.createRange();
      text.selectNodeContents(caption);
      const type = getComputedStyle(field);
      const lineCenter = parseFloat(type.borderTopWidth) + parseFloat(type.paddingTop) + parseFloat(type.lineHeight) / 2 - field.scrollTop;
      const placeholderSize = getComputedStyle(field, '::placeholder').fontSize;
      return {top: box.top, height: box.height, font: [type.fontSize, type.fontWeight, type.lineHeight], placeholderSize,
        lineOffset: lineCenter - box.height / 2, labelGap: box.top - text.getBoundingClientRect().bottom};
    });
    return { fields: measurements, gap, width: innerWidth, locale: document.documentElement.lang };
  };
  await input.fill('A123456(3)');
  await expect(clear).toBeVisible();
  const textEdge = await input.evaluate(field =>
    field.getBoundingClientRect().right - parseFloat(getComputedStyle(field).paddingInlineEnd));
  assert.ok(textEdge <= (await clear.boundingBox()).x, 'The full-number input leaves room for Clear');
  const whole = await form.evaluate(measure);
  await clear.click();
  const example = form.locator('#quick-number-example');
  await expect(input).toHaveAttribute('placeholder', prefix + 'A123456(3) / A1234563');
  await expect(example).toBeHidden();
  await expect(example).toHaveText(/A123456\(3\).*A1234563/);
  await expect(input).toHaveAccessibleDescription(await example.textContent());
  assert.deepEqual(await input.evaluateAll(clippedPlaceholders), [], 'Both full-number examples fit inside the input');
  assert.ok(Math.abs((await input.boundingBox()).height - whole.fields[0].height) < .05,
    'Clearing the number keeps the field height');
  await method.click();
  const split = await form.evaluate(measure);
  await expect(form.locator('#number-body')).toHaveAttribute('placeholder', prefix + 'A123456');
  await expect(form.locator('#number-digit')).toHaveAttribute('placeholder', prefix + '3');
  assert.deepEqual(await form.locator('#quick-parts textarea').evaluateAll(clippedPlaceholders), [],
    'Split-number examples fit inside their inputs');
  await method.click();
  assert.equal(whole.fields.length, 1);
  assert.equal(split.fields.length, 2);
  for (const {gap, width, locale} of [whole, split]) {
    assert.ok(Math.abs(gap - 14) <= 1, `Submit gap is ${gap}px on the ${locale} page at ${width}px`);
  }
  for (const field of [...whole.fields, ...split.fields]) {
    assert.ok(field.height >= 52, 'The quick number input is at least 52px high');
    assert.equal(field.placeholderSize, field.font[0], 'Quick-number examples match the entered text size');
    assert.ok(Math.abs(field.lineOffset) <= 1.5, 'Quick number text is vertically centred');
    assert.ok(field.labelGap >= 0, 'The field appears below its label');
  }
  for (const field of split.fields) {
    assert.deepEqual(field.font, whole.fields[0].font, 'Both formats use the same number typography');
    assert.ok(Math.abs(field.height - 52) < .05, 'The split inputs keep the compact 52px height');
  }
  if (whole.width > 320) assert.ok(Math.abs(whole.fields[0].height - 52) < .05, 'The full-number input stays compact on wider screens');
  const [body, digit] = split.fields;
  if (split.width === 320) {
    assert.ok(digit.top >= body.top + body.height, `Split fields stack at ${split.width}px in ${split.locale}`);
  } else {
    assert.ok(Math.abs(body.top - digit.top) <= 1,
      `Split fields align at ${split.width}px in ${split.locale}: ${body.top}, ${digit.top}`);
  }
}

export async function checkValidationGlass(browser, origin) {
  const page = await browser.newPage({ viewport: { width: 320, height: 800 }, hasTouch: true });
  try {
    for (const path of pagePaths) {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(new URL(path, origin).href);
      await page.locator('#tab-validate').click();
      const english = path === pagePaths[0];
      const prefix = english ? 'e.g. ' : '例：';
      const scope = page.getByRole('group', { name: english ? 'Check scope' : '核對範圍' });
      const whole = scope.getByRole('button', {name: english ? 'Whole card' : '整張證件'});
      const quick = scope.getByRole('button', {name: english ? 'Number only' : '只查號碼'});
      await expect(whole).toHaveAttribute('aria-pressed', 'true');
      const cardForm = page.locator('#card-details-form');
      const editableFields = cardForm.locator('input:not([type]), textarea');
      assert.ok(await editableFields.evaluateAll(fields => fields.every(field => !field.spellcheck)),
        'Card details opt out of browser spellchecking');
      assert.deepEqual(await editableFields.evaluateAll(fields => fields.map(field => field.placeholder)),
        ['陳大文', 'CHAN, TAI MAN', '7115 1129 2429', '15-01-1990', '***AZ', '06-01', '01-06-20', 'A123456(3) / A1234563']
          .map(example => prefix + example));
      const dateFormats = cardForm.locator('.date-format');
      await expect(dateFormats).toHaveText(english
        ? ['DD-MM-YYYY, e.g. 15-01-1990', 'MM-YY, e.g. 06-01', 'DD-MM-YY, e.g. 01-06-20']
        : ['日-月-年，例：15-01-1990', '月-年，例：06-01', '日-月-年，例：01-06-20']);
      const simpleFields = cardForm.locator('input:not([type], .date-entry > input), textarea');
      const cardNumber = page.locator('#card-number');
      for (const width of [320, 465, 701, 768, 1280]) {
        await page.setViewportSize({width, height: 800});
        const numberBox = await cardNumber.boundingBox();
        assert.ok(Math.abs(numberBox.height - 44) < .05, 'The whole-card number uses the compact 44px field height');
        assert.ok(await cardNumber.evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 16));
        assert.deepEqual(await simpleFields.evaluateAll(clippedPlaceholders), [],
          `Every whole-card placeholder fits inside its input at ${width}px`);
        assert.deepEqual(await dateFormats.evaluateAll(clippedDateFormats), [],
          `Every date format fits inside its input at ${width}px`);
      }
      const wholeFormWidth = (await cardForm.boundingBox()).width;
      const quickFormWidthLimit = await page.evaluate(() => 26 * parseFloat(getComputedStyle(document.documentElement).fontSize));
      await quick.press('Enter');
      await expect(quick).toHaveAttribute('aria-pressed', 'true');
      const workspace = page.locator('.validation-workspace');
      const form = workspace.locator('#validation-form');
      const results = workspace.locator('.result-column');
      const heading = form.locator('.quick-number-heading');
      const method = heading.locator('#number-method-toggle');
      const prompt = heading.locator('#quick-number-label');
      const fullNumber = form.locator('#quick-whole');
      const splitNumber = form.locator('#quick-parts');
      const tabs = page.getByRole('tablist');
      await page.setViewportSize({ width: 1280, height: 800 });
      const toolbar = await tabs.boundingBox();
      assert.equal(toolbar.width, 274);
      const surface = element => [null, '::before', '::after'].map(layer => {
        const style = getComputedStyle(element, layer);
        return [style.backgroundImage, style.boxShadow, style.borderColor, style.transitionDuration];
      });
      assert.deepEqual(await scope.evaluate(surface), await tabs.evaluate(surface));
      await expect(method).toHaveCSS('background-image', 'none');
      await expect(method).toHaveCSS('box-shadow', 'none');
      for (const width of [1280, 500, 320]) {
        await page.setViewportSize({width, height: 800});
        const scopeBox = await scope.boundingBox();
        const tabBox = await tabs.boundingBox();
        assert.ok(Math.abs(scopeBox.width - tabBox.width) < .05, 'The scope and tool tabs are equally wide at ' + width);
        assert.ok(Math.abs(scopeBox.height - tabBox.height) < .01);
        assert.ok(scopeBox.x >= 0 && scopeBox.x + scopeBox.width <= width, 'The scope fits the viewport');
        const formBox = await form.boundingBox();
        const resultBox = await results.boundingBox();
        const unusedBottom = await workspace.evaluate(element => {
          const visibleContent = [...element.querySelectorAll('#validation-form, .result-column > *')]
            .filter(child => child.getClientRects().length);
          const contentBottom = Math.max(...visibleContent.map(child => child.getBoundingClientRect().bottom));
          return element.getBoundingClientRect().bottom - contentBottom;
        });
        assert.ok(Math.abs(unusedBottom) < .05, 'The quick workspace ends at the bottom of the content');
        const headingBox = await heading.boundingBox();
        const buttonBox = await method.boundingBox();
        assert.ok(buttonBox.height >= 44, 'The format action has a 44px tap target');
        assert.ok(Math.abs(buttonBox.x + buttonBox.width - headingBox.x - headingBox.width) < .05, 'The action aligns with the right edge of the input heading');
        if (width === 1280) {
          assert.ok(formBox.width < wholeFormWidth, 'The desktop quick form is narrower than the whole-card form');
          assert.ok(formBox.width <= quickFormWidthLimit + .05, 'The desktop quick form is at most 26rem wide');
          assert.ok(formBox.x + formBox.width < resultBox.x && Math.abs(formBox.y - resultBox.y) < .05,
            'The desktop result column stays alongside the quick form');
          const promptBox = await prompt.boundingBox();
          assert.ok(promptBox.x + promptBox.width <= buttonBox.x, 'The prompt and format action are on opposite sides of the heading');
          assert.ok(promptBox.y >= buttonBox.y && promptBox.y + promptBox.height <= buttonBox.y + buttonBox.height, 'The action sits alongside the prompt');
        } else {
          assert.ok(resultBox.y > formBox.y + formBox.height && Math.abs(resultBox.x - formBox.x) < .05,
            'On mobile the results stack below the quick form');
          assert.ok(Math.abs(resultBox.width - formBox.width) < .05, 'The stacked form and results share the available width');
        }
        await checkQuickInputSizes(form, method, prefix);
      }
      await scope.scrollIntoViewIfNeeded();
      for (const button of [whole, quick]) {
        const coversTouchTarget = await button.evaluate(element => {
          const rect = element.getBoundingClientRect();
          const x = rect.left + rect.width / 2;
          const y = rect.top + rect.height / 2;
          return [-21.5, 21.5].every(offset => element.contains(document.elementFromPoint(x, y + offset)));
        });
        assert.ok(coversTouchTarget, 'Each scope button retains a 44px tap target');
      }
      for (const label of await page.locator('#panel-validate .segment-face:not([aria-hidden]) > span').all()) {
        const lineCount = await label.evaluate(el => {
          const text = document.createRange();
          text.selectNodeContents(el);
          return text.getClientRects().length;
        });
        assert.equal(lineCount, 1, 'The selector label fits on one line');
      }
      // Compare each layer's horizontal offset with the width of one segment.
      const offsets = element => ['::before', '::after'].map(layer => {
        const style = getComputedStyle(element, layer);
        const x = style.transform === 'none' ? 0 : new DOMMatrixReadOnly(style.transform).m41;
        return Math.round(x / element.firstElementChild.getBoundingClientRect().width * 100);
      });
      assert.deepEqual(await scope.evaluate(offsets), [100, 100]);
      await method.tap();
      await expect(splitNumber).toBeVisible();
      await expect(fullNumber).toBeHidden();
      assert.deepEqual(await scope.evaluate(offsets), [100, 100]);
      await whole.press('Space');
      await expect(whole).toHaveAttribute('aria-pressed', 'true');
      await expect(method).toBeHidden();
      assert.deepEqual(await scope.evaluate(offsets), [0, 0]);
      assert.deepEqual(await tabs.evaluate(offsets), [100, 100]);
      await whole.press('ArrowRight');
      await expect(quick).toBeFocused();
      await quick.press('Home');
      await expect(whole).toBeFocused();
      await whole.press('End');
      await expect(quick).toBeFocused();
      await expect(splitNumber).toBeVisible();
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      const regular = await scope.evaluate(surface);
      assert.deepEqual(regular, await tabs.evaluate(surface));
      for (const layer of regular.slice(1)) assert.ok(parseFloat(layer[3]) > 0);
      await method.tap();
      await expect(fullNumber).toBeVisible();
      await expect(splitNumber).toBeHidden();
      await expect(page.locator('#tab-validate')).toHaveAttribute('aria-selected', 'true');
      assert.deepEqual(await tabs.evaluate(offsets), [100, 100]);
      assert.deepEqual(await scope.evaluate(offsets), [100, 100]);
    }
  } finally {
    await page.close();
  }
}

async function checkFieldFade(page, modes, {outgoingSurface, incomingSurface, expectSlide = false, checkCancellation = false} = {}) {
  const args = {modes, outgoingSurface, incomingSurface, checkCancellation};
  const observe = async ({modes, outgoingSurface, incomingSurface, checkCancellation, reduced}) => {
    const [first, second] = modes.map(([control, panel]) => ({
      trigger: document.querySelector(control), panel: document.querySelector(panel),
    }));
    const outgoingLayer = outgoingSurface && document.querySelector(outgoingSurface);
    const incomingLayer = incomingSurface && document.querySelector(incomingSurface);
    const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
    const visible = element => element.getClientRects().length > 0;
    const opacity = element => Number(getComputedStyle(element).opacity);
    const state = (outgoing, incoming) => ({
      outgoingVisible: visible(outgoing.panel),
      incomingVisible: visible(incoming.panel),
      animating: [outgoingLayer || outgoing.panel, incomingLayer || incoming.panel].some(layer => layer.getAnimations().length > 0),
    });
    // Wait for existing MediaQueryList objects in WebKit before clicking.
    await nextFrame();
    await nextFrame();
    if (reduced) {
      second.trigger.click();
      const immediate = state(first, second);
      first.trigger.click();
      return immediate;
    }
    async function measure(outgoing, incoming) {
      const fadeOut = outgoingLayer || outgoing.panel;
      const fadeIn = incomingLayer || incoming.panel;
      const deadline = performance.now() + 3000;
      const samples = {fadedOut: false, fadedIn: false, slide: false};
      function recordEntrance() {
        if (!visible(incoming.panel) || visible(outgoing.panel)) return;
        for (const animation of fadeIn.getAnimations()) {
          const firstFrame = animation.effect.getKeyframes()[0];
          samples.fadedIn ||= firstFrame?.opacity === '0' || firstFrame?.opacity === 0;
          const position = firstFrame?.transform || firstFrame?.translate;
          samples.slide ||= Boolean(position && position !== 'none');
        }
      }
      // Observe the panel switch itself so a slow frame cannot skip the start of either fade.
      const observer = new MutationObserver(recordEntrance);
      observer.observe(incoming.panel, {attributes: true, attributeFilter: ['hidden']});
      try {
        incoming.trigger.click();
        if (!visible(outgoing.panel) || visible(incoming.panel)) throw new Error('The fields switched before the fade-out');
        samples.fadedOut = fadeOut.getAnimations().some(animation =>
          Number(animation.effect.getKeyframes().at(-1)?.opacity) === 0);
        do {
          await nextFrame();
          const current = state(outgoing, incoming);
          if (current.outgoingVisible && current.incomingVisible) throw new Error('Both panels were visible during the switch');
          if (current.incomingVisible) {
            recordEntrance();
            if (opacity(fadeIn) === 1 && !current.animating) return samples;
          }
        } while (performance.now() < deadline);
      } finally {
        observer.disconnect();
      }
      throw new Error('The field switch animation did not settle for ' + incoming.panel.id);
    }
    const transitions = [await measure(first, second), await measure(second, first)];
    let cancelled;
    if (checkCancellation) {
      second.trigger.click();
      first.trigger.click();
      cancelled = {...state(first, second), opacity: opacity(outgoingLayer || first.panel)};
    }
    return {transitions, cancelled};
  };

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const {transitions, cancelled} = await page.evaluate(observe, {...args, reduced: false});
  for (const {fadedOut, fadedIn, slide} of transitions) {
    assert.ok(fadedOut && fadedIn, `${modes[0][1]} changes between fades (exit: ${fadedOut}, entrance: ${fadedIn})`);
    if (expectSlide) assert.ok(slide, modes[0][1] + ' slides the incoming fields into place');
  }
  if (checkCancellation) {
    assert.deepEqual(cancelled, {outgoingVisible: true, incomingVisible: false, opacity: 1, animating: false},
      'A reversal before the first frame leaves the original fields in place without flashing');
  }

  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reduced = await page.evaluate(observe, {...args, reduced: true});
  assert.deepEqual(reduced, {outgoingVisible: false, incomingVisible: true, animating: false},
    modes[0][1] + ' switches immediately with reduced motion');
}

export async function checkValidationMotion(browser, origin) {
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 390, height: 900 } });
  try {
    await page.goto(new URL(pagePaths[1], origin).href);
    await checkFieldFade(page, [['#tab-generate', '#panel-generate'], ['#tab-validate', '#panel-validate']]);
    await page.locator('#tab-validate').click();
    await page.locator('#card-number').fill('Y123456(9)');
    const quick = '[data-check-scope="quick"]';
    const full = '[data-check-scope="full"]';
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.locator(quick).click();
    await expect(page.locator(quick)).toHaveAttribute('aria-pressed', 'true');
    const workspace = '.validation-workspace';
    await checkValidationResize(page, workspace, full, quick);
    await expect(page.locator('#number-input')).toHaveValue('Y123456(9)');
    await expect(page.locator('#card-details-form')).toBeHidden();
    await checkFieldFade(page, [[quick, '#validation-form'], [full, '#card-details-form']],
      {outgoingSurface: workspace, incomingSurface: workspace});
    const method = '#number-method-toggle';
    const fields = '#quick-number-fields';
    await checkValidationResize(page, fields, method);
    await checkFieldFade(page, [[method, '#quick-whole'], [method, '#quick-parts']],
      {outgoingSurface: fields, expectSlide: true, checkCancellation: true});
  } finally {
    await page.close();
  }
}

export async function checkRegenerateGlow(browser, origin) {
  const page = await browser.newPage({ reducedMotion: 'no-preference' });
  try {
    await page.goto(new URL(pagePaths[0], origin).href);
    const button = page.locator('#regenerate');
    const icon = button.locator('.icon');
    await expect(button).toBeEnabled();
    const restingFilter = await icon.evaluate(element => getComputedStyle(element).filter);
    const clickThreeTimes = gap => button.evaluate(async (element, interval) => {
      const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
      element.click();
      await wait(interval);
      element.click();
      await wait(interval);
      element.click();
      await wait(100);
      return {
        glow: Number(getComputedStyle(element).getPropertyValue('--refresh-glow')),
        filter: getComputedStyle(element.querySelector('.icon')).filter,
      };
    }, gap);

    const spaced = await clickThreeTimes(500);
    await expect(icon).toHaveCSS('filter', restingFilter);
    const rapid = await clickThreeTimes(35);
    assert.ok(rapid.glow > spaced.glow, 'Three fast clicks brighten the icon more than three spaced clicks');
    assert.match(rapid.filter, /drop-shadow\(/);
    assert.notEqual(rapid.filter, spaced.filter);
    await expect(icon).toHaveCSS('filter', restingFilter);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(() => page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
    const reducedFilter = await icon.evaluate(element => getComputedStyle(element).filter);
    const reduced = await clickThreeTimes(35);
    assert.equal(reduced.glow, 0);
    assert.equal(reduced.filter, reducedFilter);
  } finally {
    await page.close();
  }
}

export async function checkContentFades(browser, origin) {
  const page = await browser.newPage({ reducedMotion: 'no-preference' });
  try {
    await page.goto(new URL(pagePaths[0], origin).href);
    await expect(page.locator('#regenerate')).toBeEnabled();
    await page.evaluate(async () => {
      const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
      const sample = [...document.querySelectorAll('[data-copy] [data-value]')];
      const regenerate = document.getElementById('regenerate');
      const link = document.getElementById('locale-switch');
      const commonText = ['#locale-switch [data-i18n]', '.site-stats .github-link [data-i18n]'];
      const commonSurfaces = ['#tool-card', '.toolbar', '#locale-switch .icon', '.site-stats'];
      const generateText = [...commonText, '#panel-generate h1', '[data-copy="number"] [data-i18n]',
        '[data-copy="summary"] [data-locale-text]', '#regenerate [data-i18n]'];
      const generateSurfaces = [...commonSurfaces, '#panel-generate', '[data-copy="number"]', '#regenerate'];
      const currentLocale = () => document.documentElement.lang;
      const sampleNumber = () => sample[0].textContent;
      const sampleText = () => sample.map(element => element.textContent).join('\n');
      const resolveLayer = layer => typeof layer === 'string' ? document.querySelector(layer) : layer;

      await Promise.all(sample.flatMap(element => element.getAnimations()).map(animation => animation.finished));
      async function checkFade(trigger, layers, read, opaque = []) {
        const before = read();
        const deadline = performance.now() + 3000;
        const phases = new Map(layers.map(layer => [layer, []]));
        const animate = Element.prototype.animate;
        const dimmed = new Set();
        let opacityFrame;
        function watchOpacity() {
          for (const probe of opaque) {
            for (let layer = resolveLayer(probe); layer; layer = layer.parentElement) {
              if (getComputedStyle(layer).opacity !== '1') dimmed.add(layer.id || layer.tagName);
            }
          }
          opacityFrame = requestAnimationFrame(watchOpacity);
        }
        // Record each phase when it starts, even if history restoration delays a paint.
        // Resolve selectors again to observe the text nodes that replace a validation result.
        Element.prototype.animate = function (frames, options) {
          const animation = animate.call(this, frames, options);
          const track = layers.find(layer => resolveLayer(layer) === this);
          if (track) phases.get(track).push({
            animation, changed: read() !== before,
            from: Number(frames[0].opacity), to: Number(frames.at(-1).opacity),
          });
          return animation;
        };
        try {
          trigger();
          watchOpacity();
          if (read() !== before) throw new Error('Content changed before the fade-out');
          while (layers.some(layer => phases.get(layer).length < 2) && performance.now() < deadline) {
            await nextFrame();
          }
          for (const [layer, [exit, enter]] of phases) {
            if (!exit || exit.changed || exit.from !== 1 || exit.to !== 0 ||
                !enter || !enter.changed || enter.from !== 0 || enter.to !== 1) {
              throw new Error('Both fades must surround the content change on ' + (layer.id || layer));
            }
          }
          await Promise.all([...phases.values()].map(([, enter]) => enter.animation.finished));
          if (layers.some(layer => getComputedStyle(resolveLayer(layer)).opacity !== '1')) {
            throw new Error('The content fade did not restore full opacity');
          }
          if (dimmed.size) throw new Error('Controls or surfaces dimmed during the text fade on ' + [...dimmed].join(', '));
        } finally {
          cancelAnimationFrame(opacityFrame);
          Element.prototype.animate = animate;
        }
      }

      const initialNumber = sampleNumber();
      const initialHistory = history.length;
      await checkFade(() => { link.click(); link.click(); }, generateText, currentLocale, generateSurfaces);
      if (currentLocale() !== 'zh-HK' || sampleNumber() !== initialNumber || history.length !== initialHistory + 1) {
        throw new Error('The locale switch changed the sample or added duplicate history');
      }
      await checkFade(() => history.back(), generateText, currentLocale, generateSurfaces);
      if (currentLocale() !== 'en') throw new Error('Back did not restore English');
      await checkFade(() => regenerate.click(), sample, sampleText, ['#regenerate', '[data-copy="number"]']);

      async function selectTool(mode) {
        const panel = document.getElementById('panel-' + mode);
        document.getElementById('tab-' + mode).click();
        const deadline = performance.now() + 3000;
        while (panel.hidden && performance.now() < deadline) {
          await nextFrame();
        }
        if (panel.hidden) throw new Error('The requested tool did not open');
        await Promise.all(panel.getAnimations().map(animation => animation.finished));
      }
      await selectTool('validate');
      const input = document.getElementById('card-number');
      input.value = 'A123456(4)';
      input.dispatchEvent(new Event('input', {bubbles: true}));
      input.form.requestSubmit();
      const findings = document.getElementById('card-findings');
      await Promise.all(findings.getAnimations().map(animation => animation.finished));
      const validateText = [...commonText, '#card-form-heading', '#card-submit [data-card-i18n]',
        '#card-findings h3 [data-locale-text]', '#card-findings .card-finding p[data-locale-text]',
        '#card-findings .card-finding button [data-locale-text]'];
      const validateSurfaces = [...commonSurfaces, '#panel-validate', '#card-number', '#card-submit',
        '#card-findings h3 .result-mark', '#card-findings .card-finding button', '.result-column'];
      await checkFade(() => link.click(), validateText, currentLocale, validateSurfaces);
      if (currentLocale() !== 'zh-HK' || input.value !== 'A123456(4)' || findings.hidden) {
        throw new Error('The locale switch did not retain the validation draft and result');
      }
      await checkFade(() => history.back(), validateText, currentLocale, validateSurfaces);
      if (currentLocale() !== 'en') throw new Error('Back did not restore English in Validate');
      await selectTool('generate');
    });

    await page.emulateMedia({ reducedMotion: 'reduce' });
    const reduced = await page.evaluate(async () => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const link = document.getElementById('locale-switch');
      const sample = [...document.querySelectorAll('[data-copy] [data-value]')];
      const localeText = [...document.querySelectorAll('[data-i18n], [data-card-i18n], [data-format], [data-locale-text]')];
      const toolCard = document.getElementById('tool-card');
      link.click();
      const locale = document.documentElement.lang;
      const before = sample.map(element => element.textContent).join('\n');
      document.getElementById('regenerate').click();
      await Promise.resolve();
      return {
        locale,
        generated: sample.map(element => element.textContent).join('\n') !== before,
        animated: [toolCard, ...localeText, ...sample].some(element => element.getAnimations().length > 0),
      };
    });
    assert.deepEqual(reduced, {locale: 'zh-HK', generated: true, animated: false});
  } finally {
    await page.close();
  }
}

export async function checkLayout(browser, origin) {
  for (const path of pagePaths) {
    const url = new URL(path, origin).href;
    for (const width of [390, 1280]) await checkFirstPaint(browser, url, width);
    await checkLargeText(browser, url);
    await checkPageWithoutScripts(browser, url);
  }
}

async function measureFooterContrast(page) {
  const footer = page.locator('.site-stats');
  const labels = '.site-stats [data-i18n]';
  const hideInk = `${labels} { -webkit-text-fill-color: transparent; text-decoration-color: transparent; }`;
  const capture = async style => (await footer.screenshot({ style, scale: 'css' })).toString('base64');
  // Paint a solid swatch of each label's text color in the second capture.
  // Sampling the same position avoids antialiasing and includes the real backdrop.
  const background = await capture(hideInk);
  const foreground = await capture(hideInk + `${labels} { background: currentColor !important; }`);
  return footer.evaluate(async (root, { labels, background, foreground }) => {
    async function pixels(encoded) {
      const image = new Image();
      image.src = 'data:image/png;base64,' + encoded;
      await image.decode();
      const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d');
      ctx.drawImage(image, 0, 0);
      return ctx.getImageData(0, 0, image.width, image.height);
    }
    const [bg, fg] = await Promise.all([pixels(background), pixels(foreground)]);
    const origin = root.getBoundingClientRect();
    function luminance(image, x, y) {
      const offset = 4 * (image.width * y + x);
      const [r, g, b] = Array.from(image.data.slice(offset, offset + 3), byte => {
        const c = byte / 255;
        return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
      });
      return .2126 * r + .7152 * g + .0722 * b;
    }
    const ratios = {};
    for (const label of root.querySelectorAll(labels)) {
      const range = document.createRange();
      range.selectNodeContents(label);
      const key = label.id || label.dataset.i18n;
      for (const rect of range.getClientRects()) {
        if (!rect.width || !rect.height) continue;
        const x = Math.floor(rect.left + rect.width / 2 - origin.left);
        for (const inset of [1, rect.height / 2, rect.height - 1]) {
          const y = Math.floor(rect.top + inset - origin.top);
          const a = luminance(bg, x, y);
          const b = luminance(fg, x, y);
          const ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
          ratios[key] = Math.min(ratios[key] ?? Infinity, ratio);
        }
      }
    }
    return ratios;
  }, { labels, background, foreground });
}

export async function checkPortraitFooterContrast(browser, origin) {
  for (const viewport of [{ width: 900, height: 1600 }, { width: 1440, height: 2560 }]) {
    const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
    try {
      const page = await context.newPage();
      for (const path of pagePaths) {
        // Exercise missing and published totals even when the build includes a live report.
        const published = viewport.width === 1440;
        await page.route('**/stats.json', route => route.fulfill({
          json: published ? { visitors: 1, generated: 123, through: '2026-11-24' } : {},
        }), { times: 1 });
        await page.goto(new URL(path, origin).href);
        await page.locator('#sample-content:not([inert])').waitFor();
        const visitors = page.locator('#stats-visitors');
        const generated = page.locator('#stats-generated');
        const english = path === pagePaths[0];
        if (published) {
          await expectFooterCounts(page, english, '1', '123');
          const tooltip = english
            ? 'Google Analytics takes time to process data, so these totals may not yet include recent activity.'
            : 'Google Analytics 處理數據需時，最近的統計數據可能尚未計入。';
          for (const total of [visitors, generated]) {
            await total.hover();
            await expect(total).toHaveAttribute('title', tooltip);
          }
        } else {
          await expectFooterCounts(page, english, '—', '—');
          await expect(visitors).toHaveJSProperty('title', '');
          await expect(generated).toHaveJSProperty('title', '');
        }
        assert.doesNotMatch(await page.locator('#stats-totals').innerText(), /Through|統計至|2026/);
        for (const mode of ['generate', 'validate']) {
          await page.locator('#tab-' + mode).click();
          const layout = await page.locator('footer.site-stats').evaluate(footer => {
            const card = document.getElementById('tool-card');
            const style = getComputedStyle(footer);
            const painted = style.backgroundColor !== 'rgba(0, 0, 0, 0)' || style.backgroundImage !== 'none';
            return {
              belowCard: !card.contains(footer) && footer.getBoundingClientRect().top > card.getBoundingClientRect().bottom,
              roundedBackground: painted && style.borderRadius !== '0px',
              boxedBorder: ['Top', 'Right', 'Bottom', 'Left'].every(side => parseFloat(style['border' + side + 'Width']) > 0),
              shadow: style.boxShadow,
            };
          });
          assert.deepEqual(layout, { belowCard: true, roundedBackground: false, boxedBorder: false, shadow: 'none' },
            `${path} ${mode} ${viewport.width}x${viewport.height} footer placement and appearance`);
          await page.locator('#about summary').click();
          await page.locator('#privacy summary').click();
          if (mode === 'validate') await page.locator('.github-link').hover();
          const ratios = await measureFooterContrast(page);
          for (const key of ['stats-visitors', 'stats-generated', 'libraryLink', 'feedbackLink',
            'about', 'aboutChecks', 'aboutSamples', 'aboutPackages',
            'privacy', 'privacyLocal', 'privacyAnalytics', 'privacyLink']) {
            const ratio = ratios[key];
            assert.ok(ratio >= 4.5, `${path} ${mode} ${viewport.width}x${viewport.height} ${key}: ${ratio}:1`);
          }
          await page.locator('#privacy summary').click();
          await page.locator('#about summary').click();
        }
      }
    } finally {
      await context.close();
    }
  }
}
