import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  NAMED_COLORS,
  hexToRgba,
  rgbToHex,
  rgbToHex8,
  rgbToHsl,
  hslToRgb,
  rgbToHsv,
  hsvToRgb,
  rgbToHwb,
  hwbToRgb,
  rgbToCmyk,
  cmykToRgb,
  parseColorAny,
  buildColor,
  relativeLuminance,
  contrastRatio,
  contrastOn,
  wcagGrade,
  nearestNamedColor,
  mixColor,
  tintsAndShades,
  colorHarmonies,
  formatAllText,
  buildCssSnippet,
  buildJsonSnippet,
} from '../src/lib/color-tool.ts';
import { toolBySlug } from '../src/data/tools.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');

const ok = (input: string) => {
  const res = parseColorAny(input);
  assert.ok(res.ok, `${input}: ${res.ok ? '' : res.message}`);
  return res.value;
};

test('named colors: full CSS list and spot checks', () => {
  assert.equal(Object.keys(NAMED_COLORS).length, 148);
  assert.equal(NAMED_COLORS.rebeccapurple, '#663399');
  assert.equal(NAMED_COLORS.tomato, '#ff6347');
  assert.equal(NAMED_COLORS.gray, '#808080');
  assert.equal(NAMED_COLORS.cyan, '#00ffff');
  assert.equal(NAMED_COLORS.yellowgreen, '#9acd32');
});

test('hex parsing supports 3, 4, 6 and 8 digits', () => {
  assert.deepEqual(hexToRgba('#abc'), { r: 170, g: 187, b: 204, a: 1 });
  assert.deepEqual(hexToRgba('336699'), { r: 51, g: 102, b: 153, a: 1 });
  assert.deepEqual(hexToRgba('#f00f'), { r: 255, g: 0, b: 0, a: 1 });
  assert.deepEqual(hexToRgba('#33669980').a, 0.502);
  assert.equal(hexToRgba('#12345'), null);
  assert.equal(hexToRgba('zzzzzz'), null);
});

test('format helpers match known values', () => {
  const c = ok('#336699');
  assert.equal(c.hex, '#336699');
  assert.equal(c.hex8, '#336699ff');
  assert.equal(c.rgbCss, 'rgb(51, 102, 153)');
  assert.equal(c.hslCss, 'hsl(210, 50%, 40%)');
  assert.equal(c.hsvCss, 'hsv(210, 67%, 60%)');
  assert.equal(c.hwbCss, 'hwb(210, 20%, 40%)');
  assert.equal(c.cmykCss, 'cmyk(67%, 33%, 0%, 40%)');
  assert.equal(rgbToHex({ r: 300, g: -1, b: 15.6 }), '#ff0010');
  assert.equal(rgbToHex8({ r: 51, g: 102, b: 153, a: 0.5 }), '#33669980');
});

test('RGB / RGBA parsing: comma, space, slash, percentages', () => {
  assert.equal(ok('rgb(51, 102, 153)').hex, '#336699');
  assert.equal(ok('rgb(51 102 153)').hex, '#336699');
  assert.equal(ok('rgb(20% 40% 60%)').hex, '#336699');
  assert.equal(ok('rgb(51 102 153 / 50%)').rgbaCss, 'rgba(51, 102, 153, 0.5)');
  assert.equal(ok('rgba(255, 99, 71, 0.6)').hex, '#ff6347');
  assert.equal(ok('rgba(255, 99, 71, 0.6)').hex8, '#ff634799');
  assert.equal(ok('rgba(255, 99, 71, 0.6)').hslaCss, 'hsla(9, 100%, 64%, 0.6)');
  assert.equal(parseColorAny('rgb(999, 0, 0)').ok, false);
  assert.equal(parseColorAny('rgb(1, 2)').ok, false);
  assert.equal(parseColorAny('rgba(1, 2, 3, 2)').ok, false);
});

test('HSL / HSLA parsing handles units and rejects bad ranges', () => {
  assert.equal(ok('hsl(210, 50%, 40%)').hex, '#336699');
  assert.equal(ok('hsl(210 50% 40%)').hex, '#336699');
  assert.equal(ok('hsl(210deg 50% 40%)').hex, '#336699');
  assert.equal(ok('hsl(0.5833turn 50% 40%)').hex, '#336699');
  assert.equal(ok('hsl(-150, 50%, 40%)').hex, '#336699');
  assert.equal(ok('hsla(210, 50%, 40%, 0.25)').rgbaCss, 'rgba(51, 102, 153, 0.25)');
  assert.equal(parseColorAny('hsl(210, 120%, 40%)').ok, false);
  assert.equal(parseColorAny('hsl(abc, 50%, 40%)').ok, false);
});

test('HSV / HSB, HWB and CMYK parsing', () => {
  assert.equal(ok('hsv(210, 67%, 60%)').hex, '#326699');
  assert.equal(ok('hsb(0, 100%, 100%)').hex, '#ff0000');
  assert.equal(ok('hwb(210, 20%, 40%)').hex, '#336699');
  assert.equal(ok('cmyk(0%, 66%, 80%, 0%)').hex, '#ff5733');
  assert.equal(ok('cmyk(67, 33, 0, 40)').hex, '#326799');
  assert.equal(parseColorAny('cmyk(67, 33, 0)').ok, false);
  assert.equal(parseColorAny('cmyk(101, 0, 0, 0)').ok, false);
  assert.equal(parseColorAny('hwb(0, 150%, 0%)').ok, false);
});

test('named colors, transparent and error messages', () => {
  assert.equal(ok('tomato').hex, '#ff6347');
  assert.equal(ok('ReBeCcApUrPlE').hex, '#663399');
  assert.equal(ok('transparent').rgbaCss, 'rgba(0, 0, 0, 0)');
  assert.equal(parseColorAny('').ok, false);
  assert.equal(parseColorAny('notacolor').ok, false);
  const bad = parseColorAny('rgb(999, 0, 0)');
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.ok(bad.message.includes('0 and 255'));
});

test('round-trip conversions', () => {
  assert.deepEqual(rgbToHsl({ r: 255, g: 0, b: 0 }), { h: 0, s: 100, l: 50 });
  assert.deepEqual(hslToRgb(210, 50, 40), { r: 51, g: 102, b: 153 });
  assert.deepEqual(hslToRgb(-150, 50, 40), { r: 51, g: 102, b: 153 });
  assert.deepEqual(hsvToRgb(210, 67, 60), { r: 50, g: 102, b: 153 });
  assert.deepEqual(hwbToRgb(210, 20, 40), { r: 51, g: 102, b: 153 });
  assert.deepEqual(cmykToRgb(67, 33, 0, 40), { r: 50, g: 103, b: 153 });
  assert.equal(rgbToCmyk({ r: 255, g: 0, b: 0 }).m, 100);
  assert.deepEqual(rgbToCmyk({ r: 0, g: 0, b: 0 }), { c: 0, m: 0, y: 0, k: 100 });
  assert.deepEqual(rgbToHwb({ r: 51, g: 102, b: 153 }), { h: 210, w: 20, b: 40 });
  assert.deepEqual(hwbToRgb(0, 60, 60), { r: 128, g: 128, b: 128 });
});

test('contrast ratio, grades and translucent compositing', () => {
  assert.equal(contrastRatio(1, 0), 21);
  assert.equal(wcagGrade(7), 'AAA');
  assert.equal(wcagGrade(4.5), 'AA');
  assert.equal(wcagGrade(3), 'AA Large');
  assert.equal(wcagGrade(2.99), 'Fail');
  const c = ok('#336699');
  assert.equal(c.contrastWhite, 6);
  assert.equal(c.contrastBlack, 3.5);
  assert.equal(c.bestTextOn, 'white');
  // White at 100% alpha on white has 1:1; black at 100% alpha has 21:1.
  assert.equal(contrastOn({ r: 255, g: 255, b: 255, a: 1 }, 'white'), 1);
  assert.equal(contrastOn({ r: 0, g: 0, b: 0, a: 1 }, 'white'), 21);
  // 50% black over white composites to rgb(128,128,128).
  assert.equal(contrastOn({ r: 0, g: 0, b: 0, a: 0.5 }, 'white'), contrastRatio(relativeLuminance({ r: 128, g: 128, b: 128 }), 1));
});

test('nearest named color and exact match', () => {
  assert.equal(ok('#ff0000').exactName, 'red');
  assert.equal(ok('#ff0000').nearestName.name, 'red');
  assert.equal(ok('#ff0000').nearestName.exact, true);
  const near = ok('#336699').nearestName;
  assert.equal(near.name, 'steelblue');
  assert.equal(near.exact, false);
  assert.ok(near.distance > 0);
  const black = nearestNamedColor({ r: 1, g: 1, b: 1 });
  assert.equal(black.name, 'black');
});

test('tints, shades and harmonies are derived from the color', () => {
  const c = ok('#336699');
  const scale = tintsAndShades(c.rgb);
  assert.equal(scale.length, 9);
  assert.equal(scale[4].label, 'Base');
  assert.equal(scale[4].hex, '#336699');
  assert.ok(scale[0].rgb.r < c.rgb.r);
  assert.ok(scale[8].rgb.b > c.rgb.b);
  assert.deepEqual(mixColor({ r: 0, g: 0, b: 0 }, 'white', 0.5), { r: 128, g: 128, b: 128 });
  const harmonies = colorHarmonies(c.rgb);
  assert.equal(harmonies.length, 5);
  assert.deepEqual(harmonies.map((g) => g.name), ['Complementary', 'Analogous', 'Triadic', 'Split complementary', 'Tetradic']);
  assert.equal(harmonies[0].colors.length, 2);
  assert.equal(harmonies[0].colors[1].hex, '#996633');
  assert.equal(harmonies[2].colors.length, 3);
});

test('export snippets and copy-all text include every format', () => {
  const c = ok('#336699');
  const all = formatAllText(c);
  for (const line of ['HEX   #336699', 'RGB   rgb(51, 102, 153)', 'HSL   hsl(210, 50%, 40%)', 'HSV   hsv(210, 67%, 60%)', 'HWB   hwb(210, 20%, 40%)', 'CMYK  cmyk(67%, 33%, 0%, 40%)']) {
    assert.ok(all.includes(line), line);
  }
  const css = buildCssSnippet(c, 'brand');
  assert.ok(css.includes('--brand-hex: #336699;'));
  assert.ok(css.includes('--brand-rgb: 51 102 153;'));
  const json = JSON.parse(buildJsonSnippet(c));
  assert.equal(json.hex, '#336699');
  assert.equal(json.nearestCssName, 'steelblue');
  assert.equal(json.alpha, 1);
});

test('tools.ts color-converter entry has valid SEO copy and consistent examples', () => {
  const entry = toolBySlug('color-converter')!;
  assert.ok(entry);
  assert.ok(entry.title.length >= 55 && entry.title.length <= 60, `title length ${entry.title.length}`);
  assert.ok(entry.description.length >= 140 && entry.description.length <= 160, `description length ${entry.description.length}`);
  assert.equal(entry.steps.length, 3);
  assert.ok(entry.faq.length >= 5);
  assert.ok(entry.faq.some((f) => /commercial/i.test(f.a)));
  assert.ok(entry.faq.some((f) => /browser/i.test(f.a) && /server/i.test(f.a)));
  assert.ok(entry.troubleshoot && entry.troubleshoot.length >= 3);
  assert.ok(entry.examples && entry.examples.length >= 2);
  assert.equal(entry.updated, '2026-12-29');
  for (const ex of entry.examples!) {
    const c = ok(ex.input);
    assert.equal(formatAllText(c), ex.output, ex.input);
  }
});

test('color converter component carries expected interaction hooks and no Chinese', () => {
  const src = readFileSync(join(ROOT, 'src/components/tools/ColorConverterTool.astro'), 'utf8');
  for (const hook of ['cl-root', 'cl-input', 'cl-picker', 'cl-eyedrop', 'cl-opacity', 'cl-copy-all', 'cl-dl-json', 'cl-dl-css', 'cl-share', 'cl-contrast', 'cl-scale', 'cl-harmonies']) {
    assert.ok(src.includes(hook), hook);
  }
  assert.ok(!/[\u4e00-\u9fff]/.test(src), 'component should be English only');
  assert.ok(src.includes('parseColorAny'));
});

test('round 2 audit fixes: escaped placeholder, schema H1 and random description', () => {
  const h2m = readFileSync(join(ROOT, 'src/components/tools/HtmlToMarkdownTool.astro'), 'utf8');
  assert.ok(h2m.includes('placeholder="&lt;h1&gt;Hello&lt;/h1&gt;'));
  assert.ok(!h2m.includes('placeholder="<h1>'));
  const schema = toolBySlug('schema-markup-generator')!;
  assert.ok(!/\bfaq\b/i.test(schema.h1), schema.h1);
  const rng = toolBySlug('random-number-generator')!;
  assert.ok(rng.description.length >= 140 && rng.description.length <= 160, `description length ${rng.description.length}`);
  assert.ok(!rng.description.includes("'"));
  const live = readFileSync(join(ROOT, 'scripts/live-check.mjs'), 'utf8');
  for (const p of ['/cookies/', '/how-it-works/', '/more-tools/']) assert.ok(live.includes(`'${p}'`), p);
});
