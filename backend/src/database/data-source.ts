// Entry point for the TypeORM CLI (see `migration:*` scripts in package.json).
import { DataSource } from 'typeorm';
import { dataSourceOptions } from './data-source-options.js';

export default new DataSource(dataSourceOptions());
