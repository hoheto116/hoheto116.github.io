const dimensionKeys = ['widthMm', 'depthMm', 'heightMm'];

// REQ-04 / T04: The proposal applies to the selected slot only.
export function applyProductDimensions(layout, slotId, dimensions) {
  const slot = layout.slots.find((entry) => entry.id === slotId);
  if (!slot || !dimensionKeys.every((key) => Number.isInteger(dimensions?.[key]) && dimensions[key] > 0)) return null;

  const proposal = structuredClone(layout);
  const target = proposal.slots.find((entry) => entry.id === slotId);
  target.dimensions = { ...target.dimensions };
  if (target.limits) target.limits = { ...target.limits };
  for (const key of dimensionKeys) {
    const value = dimensions[key];
    target.dimensions[key] = value;
    if (target.limits?.[key] != null && value > target.limits[key]) target.limits[key] = value;
  }
  target.dimensionSource = 'product';
  return proposal;
}
