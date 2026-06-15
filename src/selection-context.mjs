function uniqueById(items) {
  const seen = new Set();
  return items.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

export function buildSelectionContext(models) {
  if (!models.length) {
    return {
      mode: 'empty',
      sections: [],
      componentSets: [],
      standaloneComponents: [],
      instances: [],
      layers: [],
      capabilities: [],
    };
  }

  const sections = uniqueById(models
    .filter((node) => node.type === 'SECTION')
    .map(({ id, name }) => ({ id, name })));
  const standaloneComponents = uniqueById(models
    .filter((node) => node.type === 'COMPONENT' && !node.componentSetId)
    .map(({ id, name }) => ({ id, name })));
  const instances = uniqueById(models
    .filter((node) => node.type === 'INSTANCE')
    .map(({ id, name }) => ({ id, name })));
  const layers = uniqueById(models
    .filter((node) => !['SECTION', 'COMPONENT', 'COMPONENT_SET', 'INSTANCE'].includes(node.type))
    .map(({ id, type, name }) => ({ id, type, name })));

  const componentSetMap = new Map();
  models.forEach((node) => {
    const setId = node.type === 'COMPONENT_SET'
      ? node.id
      : node.componentSetId;
    if (!setId) return;
    const entry = componentSetMap.get(setId) ?? { id: setId, sourceIds: [] };
    if (node.id !== setId && !entry.sourceIds.includes(node.id)) entry.sourceIds.push(node.id);
    componentSetMap.set(setId, entry);
  });
  const componentSets = [...componentSetMap.values()];

  const capabilities = [];
  if (sections.length) capabilities.push({ id: 'sectionNames', count: sections.length });
  const componentCount = componentSets.length + standaloneComponents.length;
  if (componentCount) {
    capabilities.push({ id: 'componentNames', count: componentCount });
    capabilities.push({ id: 'componentProperties', count: componentCount });
  }
  if (instances.length) capabilities.push({ id: 'instanceNames', count: instances.length });
  if (layers.length) capabilities.push({ id: 'layerNames', count: layers.length });
  const descendantScopes = models.filter((node) => node.hasChildren).length;
  if (descendantScopes) {
    capabilities.push({ id: 'descendantLayerNames', count: descendantScopes, defaultEnabled: false });
  }

  return {
    mode: 'selection',
    selectionCount: models.length,
    sections,
    componentSets,
    standaloneComponents,
    instances,
    layers,
    capabilities,
  };
}
