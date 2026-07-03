/**
 * Picks the storage backend automatically:
 * - DATABASE_URL set  -> Postgres (persistent, recommended for hosting e.g. on Render + Neon)
 * - DATABASE_URL unset -> local JSON file (zero-config, good for local development)
 */

const store = process.env.DATABASE_URL
  ? require('./postgres-store')
  : require('./file-store');

module.exports = store;
