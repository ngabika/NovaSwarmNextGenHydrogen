/** Memory layer: durable preferences, vector search, Obsidian-style vault. */
export * from './preferences';
export {
  addPersistentMemory,
  computeLocalEmbedding,
  cosineSimilarity,
  listObsidianNotes,
  readVaultNote,
  searchMemories,
  stripAccents,
  writeObsidianNote,
} from './vectorStore';
