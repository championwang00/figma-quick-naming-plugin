import {
  inferPageOptions,
  normalizePageName,
  normalizeSectionName,
  planNodeRenames,
} from './naming-core.mjs';
import { buildSelectionContext } from './selection-context.mjs';
import { planComponentChanges } from './change-planner.mjs';
import {
  applyProposals,
  extractInstanceLabel,
  resolveInstanceComponentName,
  restoreSnapshots,
  toNamingTree,
} from './figma-adapter.js';

figma.showUI(__html__, { width: 420, height: 680, themeColors: true });

let lastSnapshots = [];

function componentSetId(node) {
  if (node.type === 'COMPONENT_SET') return node.id;
  if (node.type === 'COMPONENT' && node.parent?.type === 'COMPONENT_SET') return node.parent.id;
  return null;
}

function selectionModel(node) {
  return {
    id: node.id,
    type: node.type,
    name: node.name,
    componentSetId: componentSetId(node),
    hasChildren: 'children' in node && node.children.length > 0,
  };
}

function asNodeProposals(proposals) {
  return proposals.map((proposal) => ({
    kind: 'NODE_NAME',
    ownerId: proposal.id,
    targetId: proposal.id,
    ...proposal,
  }));
}

function currentSelectionContext() {
  return buildSelectionContext(figma.currentPage.selection.map(selectionModel));
}

function postSelectionContext() {
  figma.ui.postMessage({ type: 'selection-context', context: currentSelectionContext() });
}

function pageProposal(page, config, explicit = false) {
  let options = null;
  if (explicit) {
    options = { range: config.pageRange, sequence: config.pageSequence, topic: config.pageTopic || page.name };
  } else if (/cover|index/i.test(page.name)) {
    options = { range: 'Cover', sequence: '00', topic: 'Index' };
  } else {
    options = inferPageOptions(page.name);
  }
  if (!options) return null;
  const after = normalizePageName(page.name, options);
  if (after === page.name) return null;
  return { kind: 'NODE_NAME', ownerId: page.id, targetId: page.id, type: 'PAGE', before: page.name, after, reason: explicit ? 'Configured Page format' : 'Recognized Page format' };
}

function propertyModels(owner) {
  return Object.entries(owner.componentPropertyDefinitions ?? {}).map(([key, definition]) => ({
    key,
    name: key.split('#')[0],
    type: definition.type,
    values: definition.variantOptions ?? [],
  }));
}

async function componentOwnerModel(owner) {
  return {
    id: owner.id,
    name: owner.name,
    properties: propertyModels(owner),
    variants: owner.type === 'COMPONENT_SET'
      ? owner.children.map((variant) => ({ id: variant.id, name: variant.name, values: variant.variantProperties ?? {} }))
      : [],
  };
}

async function instanceModel(instance) {
  const mainComponent = await instance.getMainComponentAsync();
  return {
    id: instance.id,
    name: instance.name,
    label: await extractInstanceLabel(figma, instance),
    mainComponentName: resolveInstanceComponentName(mainComponent, instance.name),
  };
}

function shallowNamingTree(node) {
  return {
    id: node.id,
    type: node.type,
    name: node.name,
    children: [],
  };
}

function descendantLayerRoots(selection) {
  const roots = [];
  selection.forEach((node) => {
    if (node.type === 'COMPONENT_SET') {
      node.children.forEach((variant) => roots.push(...variant.children));
    } else if ('children' in node) {
      roots.push(...node.children);
    }
  });
  return roots;
}

async function analyzeSelection(config) {
  const context = currentSelectionContext();
  const enabled = config.capabilities ?? {};
  const warnings = [];
  const proposals = [];
  const ownerIds = [
    ...context.componentSets.map((item) => item.id),
    ...context.standaloneComponents.map((item) => item.id),
  ];
  const owners = (await Promise.all(ownerIds.map((id) => figma.getNodeByIdAsync(id)))).filter(Boolean);
  const instances = (await Promise.all(context.instances.map((item) => figma.getNodeByIdAsync(item.id)))).filter(Boolean);
  const planned = planComponentChanges({
    componentOwners: await Promise.all(owners.map(componentOwnerModel)),
    instances: await Promise.all(instances.map(instanceModel)),
  }, enabled);
  proposals.push(...planned.proposals);
  warnings.push(...planned.warnings);

  if (enabled.sectionNames) {
    for (const item of context.sections) {
      const after = normalizeSectionName(item.name, { month: config.month });
      if (after !== item.name) proposals.push({ kind: 'NODE_NAME', ownerId: item.id, targetId: item.id, type: 'SECTION', before: item.name, after, reason: 'Section format' });
    }
  }

  if (enabled.layerNames) {
    const roots = figma.currentPage.selection
      .filter((node) => !['SECTION', 'COMPONENT', 'COMPONENT_SET', 'INSTANCE'].includes(node.type))
      .map(shallowNamingTree);
    proposals.push(...asNodeProposals(planNodeRenames(roots, { month: config.month })));
  }

  if (enabled.descendantLayerNames) {
    const roots = descendantLayerRoots(figma.currentPage.selection).map(toNamingTree);
    proposals.push(...asNodeProposals(planNodeRenames(roots, { month: config.month })));
  }

  figma.ui.postMessage({ type: 'analysis', proposals, warnings });
}

async function analyzeBatch(config) {
  const warnings = [];
  let pages = [];
  let roots = [];
  if (config.scope === 'current-page') {
    pages = [figma.currentPage];
    roots = figma.currentPage.children;
  } else {
    await figma.loadAllPagesAsync();
    pages = figma.root.children;
    roots = pages.flatMap((page) => page.children);
  }
  const proposals = asNodeProposals(planNodeRenames(roots.map(toNamingTree), { month: config.month }));
  if (config.includePages) {
    pages.forEach((page) => {
      const proposal = pageProposal(page, config, config.scope === 'current-page');
      if (proposal) proposals.unshift(proposal);
      else if (config.scope === 'file' && !inferPageOptions(page.name) && !/cover|index/i.test(page.name)) warnings.push(`Page “${page.name}” 无法可靠推断，已跳过。`);
    });
  }
  figma.ui.postMessage({ type: 'analysis', proposals, warnings });
}

async function analyze(config) {
  if (figma.currentPage.selection.length) return analyzeSelection(config);
  return analyzeBatch(config);
}

async function applyChanges(proposals) {
  const result = await applyProposals(figma, proposals);
  lastSnapshots = result.snapshots;
  figma.notify(`已优化 ${result.count} 个名称`, { timeout: 2500 });
  figma.ui.postMessage({ type: 'applied', count: result.count });
  postSelectionContext();
}

async function undo() {
  await restoreSnapshots(lastSnapshots);
  const count = lastSnapshots.length;
  lastSnapshots = [];
  figma.notify(`已撤销 ${count} 个名称`, { timeout: 2000 });
  figma.ui.postMessage({ type: 'undone', count });
  postSelectionContext();
}

figma.ui.onmessage = async (message) => {
  try {
    if (message.type === 'analyze') await analyze(message.config);
    if (message.type === 'apply') await applyChanges(message.proposals);
    if (message.type === 'undo') await undo();
  } catch (error) {
    figma.ui.postMessage({ type: 'error', message: error?.message ?? String(error) });
  }
};

figma.on('selectionchange', postSelectionContext);
postSelectionContext();
