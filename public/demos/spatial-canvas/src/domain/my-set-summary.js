// KAN-175 / REQ-07 / T07
export function summarizeMySet(choices, productByRevision) {
  let knownSubtotalMinor = 0;
  let unknownCount = 0;
  const quantities = { planned: 0, owned: 0, undecided: 0 };

  for (const choice of choices) {
    if (choice.ownership === 'owned') {
      quantities.owned++;
      continue;
    }
    if (choice.ownership !== 'planned') {
      quantities.undecided++;
      unknownCount++;
      continue;
    }

    quantities.planned++;
    const price = choice.selectedProductRevisionId
      ? productByRevision(choice.selectedProductRevisionId)?.body?.price?.amountMinor
      : null;
    if (Number.isSafeInteger(price) && price >= 0 && Number.isSafeInteger(knownSubtotalMinor + price)) knownSubtotalMinor += price;
    else unknownCount++;
  }

  return { knownSubtotalMinor, unknownCount, quantities };
}

// REQ-07 / T07: keep the same tie order on every page and in both price directions.
export function pageMySets(rows, sort, requestedPage, pageSize = 10) {
  const sorted = [...rows].sort((a, b) => {
    const aIncomplete = a.summary.unknownCount > 0;
    const bIncomplete = b.summary.unknownCount > 0;
    if (aIncomplete !== bIncomplete) return Number(aIncomplete) - Number(bIncomplete);
    if (!aIncomplete) {
      const delta = a.summary.knownSubtotalMinor - b.summary.knownSubtotalMinor;
      if (delta) return sort === 'priceDesc' ? -delta : delta;
    }
    return String(b.set.updatedAt || b.set.createdAt).localeCompare(String(a.set.updatedAt || a.set.createdAt))
      || a.set.documentId.localeCompare(b.set.documentId);
  });
  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  const page = Math.max(1, Math.min(requestedPage, pageCount));
  return { rows: sorted.slice((page - 1) * pageSize, page * pageSize), page, pageCount };
}
