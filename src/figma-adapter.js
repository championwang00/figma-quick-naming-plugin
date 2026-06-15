const LABEL_PROPERTY_NAMES = ['labeltext', 'label', 'text', 'title', 'name'];

function visiblePropertyName(name) {
  return String(name ?? '').split('#')[0].trim();
}

export function toNamingTree(node) {
  const children = !Array.isArray(node.children)
    ? []
    : node.type === 'COMPONENT_SET'
      ? node.children.flatMap((variant) => (variant.children ?? []).map(toNamingTree))
      : node.children.map(toNamingTree);
  return {
    id: node.id,
    type: node.type,
    name: node.name,
    children,
  };
}

export function parseVariantName(name) {
  return String(name ?? '')
    .split(/\s*,\s*/)
    .map((pair) => {
      const separator = pair.indexOf('=');
      if (separator < 0) return null;
      return [pair.slice(0, separator).trim(), pair.slice(separator + 1).trim()];
    })
    .filter(Boolean);
}

function hasVariantPropertySyntax(name) {
  return /(?:^|[,/])\s*[^=,/]+\s*=\s*[^,/]*/u.test(String(name ?? ''));
}

export function resolveInstanceComponentName(mainComponent, instanceName) {
  if (mainComponent?.parent?.type === 'COMPONENT_SET' && mainComponent.parent.name?.trim()) {
    return mainComponent.parent.name.trim();
  }
  if (mainComponent?.name?.trim() && !hasVariantPropertySyntax(mainComponent.name)) {
    return mainComponent.name.trim();
  }
  if (String(instanceName ?? '').trim() && !hasVariantPropertySyntax(instanceName)) {
    return String(instanceName).trim();
  }
  return 'Component';
}

function buildVariantName(pairs) {
  return pairs.map(([property, value]) => `${property}=${value}`).join(', ');
}

function preferredTextProperty(componentProperties) {
  const entries = Object.entries(componentProperties ?? {})
    .filter(([, property]) => property.type === 'TEXT' && String(property.value ?? '').trim());
  for (const preferred of LABEL_PROPERTY_NAMES) {
    const match = entries.find(([name]) => visiblePropertyName(name).replace(/\s+/g, '').toLowerCase() === preferred);
    if (match) return String(match[1].value).trim();
  }
  return entries.length === 1 ? String(entries[0][1].value).trim() : '';
}

export async function extractInstanceLabel(figma, instance) {
  const propertyLabel = preferredTextProperty(instance.componentProperties);
  if (propertyLabel) return propertyLabel;

  const overrideIds = new Set((instance.overrides ?? [])
    .filter((override) => override.overriddenFields?.includes('characters'))
    .map((override) => override.id));
  for (const id of overrideIds) {
    const node = await figma.getNodeByIdAsync?.(id);
    if (node?.type === 'TEXT' && node.visible !== false && node.characters?.trim()) {
      return node.characters.trim();
    }
  }

  if ('findAll' in instance) {
    const candidates = instance.findAll((node) => (
      node.type === 'TEXT' && node.visible !== false && node.characters?.trim().length <= 40
    ));
    for (const preferred of LABEL_PROPERTY_NAMES) {
      const match = candidates.find((node) => node.name.replace(/\s+/g, '').toLowerCase() === preferred);
      if (match) return match.characters.trim();
    }
    if (candidates[0]) return candidates[0].characters.trim();
  }
  return '';
}

function groupByOwner(proposals, kind) {
  const grouped = new Map();
  proposals.filter((item) => item.kind === kind).forEach((item) => {
    const list = grouped.get(item.ownerId) ?? [];
    list.push(item);
    grouped.set(item.ownerId, list);
  });
  return grouped;
}

export async function applyProposals(figma, proposals) {
  const snapshots = [];
  const propertyKeyMap = new Map();
  try {
    const propertyGroups = groupByOwner(proposals, 'COMPONENT_PROPERTY');
    for (const [ownerId, changes] of propertyGroups) {
      const owner = await figma.getNodeByIdAsync(ownerId);
      if (!owner?.editComponentProperty) throw new Error(`无法编辑组件 Property：${ownerId}`);
      for (const change of changes) {
        const newKey = owner.editComponentProperty(change.targetId, { name: change.after });
        propertyKeyMap.set(`${ownerId}:${change.targetId}`, newKey);
        snapshots.push({ kind: 'PROPERTY', owner, key: newKey, before: change.before });
      }
    }

    const valueGroups = groupByOwner(proposals, 'VARIANT_VALUE');
    for (const [ownerId, changes] of valueGroups) {
      const owner = await figma.getNodeByIdAsync(ownerId);
      if (!owner || !Array.isArray(owner.children)) throw new Error(`无法读取 Variant：${ownerId}`);
      const propertyRenames = new Map(
        proposals
          .filter((item) => item.kind === 'COMPONENT_PROPERTY' && item.ownerId === ownerId)
          .map((item) => [item.before, item.after]),
      );
      const valueMaps = new Map();
      changes.forEach((change) => {
        const propertyName = visiblePropertyName(change.targetId);
        const currentPropertyName = propertyRenames.get(propertyName) ?? propertyName;
        const map = valueMaps.get(currentPropertyName) ?? new Map();
        map.set(change.before, change.after);
        valueMaps.set(currentPropertyName, map);
      });

      for (const variant of owner.children) {
        const pairs = parseVariantName(variant.name);
        if (!pairs.length) continue;
        const nextPairs = pairs.map(([property, value]) => {
          const valueMap = valueMaps.get(property);
          return [propertyRenames.get(property) ?? property, valueMap?.get(value) ?? value];
        });
        const nextName = buildVariantName(nextPairs);
        if (nextName !== variant.name) {
          snapshots.push({ kind: 'NODE', node: variant, before: variant.name });
          variant.name = nextName;
        }
      }
    }

    for (const change of proposals.filter((item) => item.kind === 'NODE_NAME')) {
      const node = await figma.getNodeByIdAsync(change.targetId);
      if (!node || !('name' in node)) continue;
      snapshots.push({ kind: 'NODE', node, before: node.name });
      node.name = change.after;
    }

    return { count: snapshots.length, snapshots, propertyKeyMap };
  } catch (error) {
    await restoreSnapshots(snapshots);
    throw error;
  }
}

export async function restoreSnapshots(snapshots) {
  for (const snapshot of [...snapshots].reverse()) {
    if (snapshot.kind === 'NODE') snapshot.node.name = snapshot.before;
    if (snapshot.kind === 'PROPERTY') {
      snapshot.owner.editComponentProperty(snapshot.key, { name: snapshot.before });
    }
  }
}
