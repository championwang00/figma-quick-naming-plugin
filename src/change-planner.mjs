import {
  normalizeInstanceName,
  normalizeLayerName,
  normalizePropertyName,
  normalizeVariantValue,
} from './naming-core.mjs';

function nodeProposal(node, type, reason) {
  const after = normalizeLayerName(node.name, type);
  if (after === node.name) return null;
  return {
    kind: 'NODE_NAME',
    ownerId: node.id,
    targetId: node.id,
    before: node.name,
    after,
    reason,
  };
}

export function planComponentChanges(model, enabled = {}) {
  const proposals = [];
  const warnings = [];

  for (const owner of model.componentOwners ?? []) {
    if (enabled.componentNames) {
      const proposal = nodeProposal(owner, 'COMPONENT_SET', 'PascalCase component');
      if (proposal) proposals.push(proposal);
    }

    if (!enabled.componentProperties) continue;
    const variantProperties = [];
    for (const property of owner.properties ?? []) {
      const after = normalizePropertyName(property.name, property.type);
      if (after !== property.name) {
        proposals.push({
          kind: 'COMPONENT_PROPERTY',
          ownerId: owner.id,
          targetId: property.key,
          before: property.name,
          after,
          reason: property.type === 'BOOLEAN' ? 'Boolean Property' : 'camelCase Property',
        });
      }

      if (property.type === 'VARIANT') variantProperties.push(property);
    }

    for (const property of variantProperties) {
      const valuePlans = (property.values ?? []).map((value) => ({
        before: value,
        after: normalizeVariantValue(value, property.name),
      }));
      const normalized = valuePlans.map((item) => item.after);
      const duplicate = normalized.find((value, index) => normalized.indexOf(value) !== index);
      if (duplicate) {
        warnings.push(`Property “${property.name}” 的 Value 规范化后重复：${duplicate}`);
        continue;
      }
      valuePlans.forEach((valuePlan) => {
        if (valuePlan.before === valuePlan.after) return;
        proposals.push({
          kind: 'VARIANT_VALUE',
          ownerId: owner.id,
          targetId: property.key,
          before: valuePlan.before,
          after: valuePlan.after,
          reason: 'Normalized Variant Value',
        });
      });
    }
  }

  if (enabled.instanceNames) {
    for (const instance of model.instances ?? []) {
      const after = normalizeInstanceName(instance.label, instance.mainComponentName);
      if (after === instance.name) continue;
      proposals.push({
        kind: 'NODE_NAME',
        ownerId: instance.id,
        targetId: instance.id,
        before: instance.name,
        after,
        reason: 'Label-driven instance name',
      });
    }
  }

  return { proposals, warnings };
}
