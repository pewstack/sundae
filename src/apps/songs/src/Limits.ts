export const maxDetailLength = 300;
export const maxCollectionEntries = 500;
export const maxSequenceLength = 128;
// One row holds every display setting of one musician and is rewritten on each change.
export const maxFavorites = 500;
export const maxCapos = 500;
export const maxCreditsLength = 4000;
export const maxChartLength = 100_000;
export const maxMeterLength = 20;
export const minTempo = 30;
export const maxTempo = 300;
export const maxAttachmentBytes = 25 * 1024 * 1024;
export const maxAttachments = 30;
// The server cannot count the pages of a stored PDF, so bound the page a mark names.
export const maxPdfPages = 5000;
// Nothing tells the browser that a recording was deleted, so loop points would
// otherwise accumulate for every recording a musician has ever practised.
export const maxSavedPassages = 100;
export const maxSavedSearches = 30;
export const maxCcliLength = 20;
export const maxUsageCount = 1_000_000;
