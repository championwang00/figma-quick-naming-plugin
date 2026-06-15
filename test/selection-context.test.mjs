import test from 'node:test';
import assert from 'node:assert/strict';

import { buildSelectionContext } from '../src/selection-context.mjs';

test('returns batch mode for an empty selection', () => {
  assert.deepEqual(buildSelectionContext([]), {
    mode: 'empty',
    sections: [],
    componentSets: [],
    standaloneComponents: [],
    instances: [],
    layers: [],
    capabilities: [],
  });
});

test('promotes variants to their component set and deduplicates mixed targets', () => {
  const context = buildSelectionContext([
    { id: 'section', type: 'SECTION', name: 'Checkout', hasChildren: true },
    { id: 'variant-a', type: 'COMPONENT', name: 'State=Default', componentSetId: 'set-1', hasChildren: true },
    { id: 'variant-b', type: 'COMPONENT', name: 'State=Hover', componentSetId: 'set-1', hasChildren: true },
    { id: 'component', type: 'COMPONENT', name: 'Avatar', componentSetId: null, hasChildren: true },
    { id: 'instance', type: 'INSTANCE', name: 'Button', hasChildren: true },
    { id: 'frame', type: 'FRAME', name: 'Card', hasChildren: true },
  ]);

  assert.equal(context.mode, 'selection');
  assert.deepEqual(context.componentSets, [{ id: 'set-1', sourceIds: ['variant-a', 'variant-b'] }]);
  assert.deepEqual(context.standaloneComponents, [{ id: 'component', name: 'Avatar' }]);
  assert.deepEqual(context.sections, [{ id: 'section', name: 'Checkout' }]);
  assert.deepEqual(context.instances, [{ id: 'instance', name: 'Button' }]);
  assert.deepEqual(context.layers, [{ id: 'frame', type: 'FRAME', name: 'Card' }]);
  assert.deepEqual(context.capabilities, [
    { id: 'sectionNames', count: 1 },
    { id: 'componentNames', count: 2 },
    { id: 'componentProperties', count: 2 },
    { id: 'instanceNames', count: 1 },
    { id: 'layerNames', count: 1 },
    { id: 'descendantLayerNames', count: 6, defaultEnabled: false },
  ]);
});

test('keeps instance descendants opt-in while enabling the selected instance itself', () => {
  const context = buildSelectionContext([
    { id: 'instance', type: 'INSTANCE', name: 'Button', hasChildren: true },
  ]);

  assert.deepEqual(context.capabilities, [
    { id: 'instanceNames', count: 1 },
    { id: 'descendantLayerNames', count: 1, defaultEnabled: false },
  ]);
});
