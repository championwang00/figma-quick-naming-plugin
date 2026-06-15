import test from 'node:test';
import assert from 'node:assert/strict';

import {
  applyProposals,
  extractInstanceLabel,
  parseVariantName,
  resolveInstanceComponentName,
  toNamingTree,
} from '../src/figma-adapter.js';

test('parses a Figma variant combination name', () => {
  assert.deepEqual(parseVariantName('State=Default, Size=Extra Large'), [
    ['State', 'Default'],
    ['Size', 'Extra Large'],
  ]);
});

test('keeps variant combination names out of the ordinary layer naming tree', () => {
  const tree = toNamingTree({
    id: 'set',
    type: 'COMPONENT_SET',
    name: 'Button',
    children: [
      {
        id: 'variant',
        type: 'COMPONENT',
        name: 'State=Default, Size=Large',
        children: [{ id: 'label', type: 'TEXT', name: 'label', children: [] }],
      },
    ],
  });

  assert.deepEqual(tree, {
    id: 'set',
    type: 'COMPONENT_SET',
    name: 'Button',
    children: [{ id: 'label', type: 'TEXT', name: 'label', children: [] }],
  });
});

test('applies full property keys before rebuilding variant values', async () => {
  const calls = [];
  const children = [
    { id: 'v1', name: 'State=Default' },
    { id: 'v2', name: 'State=Hovered' },
  ];
  const owner = {
    id: 'set',
    name: 'Button',
    children,
    editComponentProperty(key, value) {
      calls.push([key, value]);
      children.forEach((child) => { child.name = child.name.replace('State=', `${value.name}=`); });
      return `${value.name}#new`;
    },
  };
  const nodes = new Map([['set', owner], ...children.map((node) => [node.id, node])]);
  const figma = { getNodeByIdAsync: async (id) => nodes.get(id) ?? null };

  await applyProposals(figma, [
    { kind: 'COMPONENT_PROPERTY', ownerId: 'set', targetId: 'State#old', before: 'State', after: 'state' },
    { kind: 'VARIANT_VALUE', ownerId: 'set', targetId: 'State#old', before: 'Default', after: 'default' },
    { kind: 'VARIANT_VALUE', ownerId: 'set', targetId: 'State#old', before: 'Hovered', after: 'hovered' },
  ]);

  assert.deepEqual(calls, [['State#old', { name: 'state' }]]);
  assert.deepEqual(children.map((node) => node.name), ['state=default', 'state=hovered']);
});

test('extracts label text from preferred text properties', async () => {
  const instance = {
    componentProperties: {
      'Body#1:1': { type: 'TEXT', value: 'Body copy' },
      'Label Text#1:2': { type: 'TEXT', value: '确认发布' },
    },
  };
  assert.equal(await extractInstanceLabel({}, instance), '确认发布');
});

test('uses the component set name instead of variant property combinations', () => {
  const mainComponent = {
    type: 'COMPONENT',
    name: 'State=Default, Size=Large',
    parent: { type: 'COMPONENT_SET', name: 'Button' },
  };

  assert.equal(resolveInstanceComponentName(mainComponent, 'Button'), 'Button');
});

test('falls back to the instance name when a remote variant has no readable set parent', () => {
  const mainComponent = {
    type: 'COMPONENT',
    name: 'State=Default, Size=Large',
    parent: null,
  };

  assert.equal(resolveInstanceComponentName(mainComponent, 'Button'), 'Button');
});
