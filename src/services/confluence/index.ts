export {
  getConfluencePage,
  getLinkedConfluencePages,
  type ConfluenceClientDeps,
  type ConfluenceResponseLike,
} from './client';
export {
  extractConfluencePageId,
  extractLinkedConfluenceReferences,
} from './links';
export { normalizeConfluencePage } from './normalize';
export {
  buildContextualCql,
  DEFAULT_SEARCH_LIMIT,
  discoverSpecifications,
  escapeCqlLiteral,
  getAutomaticallySelectedLinkedPage,
  loadSelectedSpecificationPage,
  MAX_SEARCH_PAGES,
  searchConfluenceSpecs,
  type ConfluenceSearchCandidate,
  type DiscoveryStatus,
  type SearchConfluenceOptions,
  type SelectedSpecificationPage,
  type SpecificationDiscoveryResult,
} from './search';
export type {
  LinkedConfluencePageResult,
  LinkedConfluenceReference,
  NormalizedConfluencePage,
} from './types';
