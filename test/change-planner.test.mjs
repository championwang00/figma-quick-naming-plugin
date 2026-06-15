import test from 'node:test';
import assert from 'node:assert/strict';

import { planComponentChanges } from '../src/change-planner.mjs';

test('plans property names, variant values, and label-driven instance names', () => {
  const result = planComponentChanges({
    componentOwners: [{
      id: 'set',
      name: 'button group',
      properties: [
        { key: 'State', name: 'State', type: 'VARIANT', values: ['Default', 'Hovered'] },
        { key: 'Has Icon#1:2', name: 'Has Icon', type: 'BOOLEAN' },
      ],
      variants: [
        { id: 'v1', values: { State: 'Default' } },
        { id: 'v2', values: { State: 'Hovered' } },
      ],
    }],
    instances: [{ id: 'i1', name: 'Button', label: '确认发布', mainComponentName: 'Button' }],
  }, {
    componentNames: true,
    componentProperties: true,
    instanceNames: true,
  });

  assert.deepEqual(result.warnings, []);
  assert.deepEqual(result.proposals, [
    { kind: 'NODE_NAME', ownerId: 'set', targetId: 'set', before: 'button group', after: 'ButtonGroup', reason: 'PascalCase component' },
    { kind: 'COMPONENT_PROPERTY', ownerId: 'set', targetId: 'State', before: 'State', after: 'state', reason: 'camelCase Property' },
    { kind: 'COMPONENT_PROPERTY', ownerId: 'set', targetId: 'Has Icon#1:2', before: 'Has Icon', after: 'hasIcon', reason: 'Boolean Property' },
    { kind: 'VARIANT_VALUE', ownerId: 'set', targetId: 'State', before: 'Default', after: 'default', reason: 'Normalized Variant Value' },
    { kind: 'VARIANT_VALUE', ownerId: 'set', targetId: 'State', before: 'Hovered', after: 'hovered', reason: 'Normalized Variant Value' },
    { kind: 'NODE_NAME', ownerId: 'i1', targetId: 'i1', before: 'Button', after: '确认发布Button', reason: 'Label-driven instance name' },
  ]);
});

test('blocks value normalization when distinct values collide', () => {
  const result = planComponentChanges({
    componentOwners: [{
      id: 'set',
      name: 'Button',
      properties: [{ key: 'Size', name: 'Size', type: 'VARIANT', values: ['Extra Large', 'extra-large'] }],
      variants: [],
    }],
    instances: [],
  }, { componentProperties: true });

  assert.equal(result.proposals.filter((item) => item.kind === 'VARIANT_VALUE').length, 0);
  assert.deepEqual(result.warnings, ['Property “Size” 的 Value 规范化后重复：extraLarge']);
});
