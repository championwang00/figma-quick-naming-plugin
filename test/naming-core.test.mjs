import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PAGE_RANGES,
  inferPageOptions,
  normalizeLayerName,
  normalizeInstanceName,
  normalizePageName,
  normalizePropertyName,
  normalizeSectionName,
  normalizeVariantValue,
  planNodeRenames,
  uniquifySiblingNames,
} from '../src/naming-core.mjs';

test('normalizes a product page to the plugin page formula', () => {
  assert.equal(
    normalizePageName('creation marketplace explore', {
      range: 'Product',
      sequence: '01',
    }),
    '📦 01 · Product · creation marketplace explore',
  );
});

test('uses the exact cover page name', () => {
  assert.equal(
    normalizePageName('anything', { range: 'Cover', sequence: '99' }),
    '📑 00 · Cover · Index',
  );
});

test('infers page options from a malformed but recognizable page name', () => {
  assert.deepEqual(inferPageOptions('🌟01-02·feature·支付失败重试'), {
    range: 'Feature',
    sequence: '01-02',
    topic: '支付失败重试',
  });
  assert.equal(inferPageOptions('Random notes'), null);
});

test('maps every supported page range to its required emoji', () => {
  assert.deepEqual(PAGE_RANGES, {
    Product: '📦',
    Feature: '🌟',
    Flow: '🔀',
    Brewing: '✨',
    Exploration: '🧪',
    Brain: '🧠',
    Spec: '📐',
    Archive: '🗄️',
  });
});

test('normalizes a section using exactly two middle-dot separators', () => {
  assert.equal(
    normalizeSectionName('Recipe Editor · 2026.4 · node drag · validation', {
      month: '2026.04',
    }),
    'Recipe Editor · 2026.04 · node drag & validation',
  );
});

test('normalizes components to PascalCase and layers to semantic camelCase', () => {
  assert.equal(normalizeLayerName('user card', 'COMPONENT'), 'UserCard');
  assert.equal(normalizeLayerName('left icon', 'FRAME'), 'iconLeft');
  assert.equal(normalizeLayerName('text label', 'TEXT'), 'labelText');
});

test('keeps a default component instance name and normalizes semantic instances', () => {
  assert.equal(normalizeLayerName('Button', 'INSTANCE'), 'Button');
  assert.equal(normalizeLayerName('confirm button', 'INSTANCE'), 'confirmButton');
});

test('expands common unclear abbreviations', () => {
  assert.equal(normalizeLayerName('bg container', 'FRAME'), 'backgroundContainer');
  assert.equal(normalizeLayerName('img preview', 'RECTANGLE'), 'imagePreview');
});

test('makes duplicate sibling names unique without changing the first name', () => {
  assert.deepEqual(
    uniquifySiblingNames(['icon', 'icon', 'label', 'icon']),
    ['icon', 'icon2', 'label', 'icon3'],
  );
});

test('plans section and descendant renames without mutating the source tree', () => {
  const tree = {
    id: 'section',
    type: 'SECTION',
    name: 'Recipe Editor · 2026.4 · validation · drag',
    children: [
      { id: 'a', type: 'COMPONENT', name: 'user card', children: [] },
      { id: 'b', type: 'FRAME', name: 'left icon', children: [] },
      { id: 'c', type: 'FRAME', name: 'left icon', children: [] },
    ],
  };

  assert.deepEqual(planNodeRenames([tree], { month: '2026.04' }), [
    {
      id: 'section',
      type: 'SECTION',
      before: 'Recipe Editor · 2026.4 · validation · drag',
      after: 'Recipe Editor · 2026.04 · validation & drag',
      reason: 'Section format',
    },
    {
      id: 'a',
      type: 'COMPONENT',
      before: 'user card',
      after: 'UserCard',
      reason: 'PascalCase component',
    },
    {
      id: 'b',
      type: 'FRAME',
      before: 'left icon',
      after: 'iconLeft',
      reason: 'camelCase layer',
    },
    {
      id: 'c',
      type: 'FRAME',
      before: 'left icon',
      after: 'iconLeft2',
      reason: 'camelCase layer; unique among siblings',
    },
  ]);
  assert.equal(tree.children[0].name, 'user card');
});

test('normalizes component property names by type', () => {
  assert.equal(normalizePropertyName('Label Text', 'TEXT'), 'labelText');
  assert.equal(normalizePropertyName('Has start icon', 'BOOLEAN'), 'hasStartIcon');
  assert.equal(normalizePropertyName('Show RMB Price', 'BOOLEAN'), 'showRMBPrice');
  assert.equal(normalizePropertyName('Loading', 'BOOLEAN'), 'loading');
});

test('normalizes variant values without changing boolean meaning', () => {
  assert.equal(normalizeVariantValue('Hovered', 'state'), 'hovered');
  assert.equal(normalizeVariantValue('Extra Large', 'size'), 'extraLarge');
  assert.equal(normalizeVariantValue('YES', 'selected'), 'true');
  assert.equal(normalizeVariantValue('No', 'disabled'), 'false');
});

test('derives semantic instance names from English and Chinese labels', () => {
  assert.equal(normalizeInstanceName('Confirm publish', 'Button'), 'confirmPublishButton');
  assert.equal(normalizeInstanceName('确认发布', 'Actions/Button'), '确认发布Button');
  assert.equal(normalizeInstanceName('Confirm button', 'Button'), 'confirmButton');
  assert.equal(normalizeInstanceName('', 'Button'), 'Button');
});
