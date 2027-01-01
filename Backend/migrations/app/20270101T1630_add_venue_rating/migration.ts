#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/e4d6fbe675e3b43880729ef6bf66aecafe327c1ccc5e956d4d99f5535f145610/contract';
import endContract from '../../snapshots/e4d6fbe675e3b43880729ef6bf66aecafe327c1ccc5e956d4d99f5535f145610/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/e9118cfa5f5e3237a48f2863ca985e891cc48ddad57f8786ae9a5c768cadaca6/contract';
import startContract from '../../snapshots/e9118cfa5f5e3237a48f2863ca985e891cc48ddad57f8786ae9a5c768cadaca6/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit, rawSql } from '@prisma/orm-postgres/migration';

// Average and count of each venue's reviews, worked out the same way as utils/rating.js.
const REVIEW_TOTALS = `SELECT "venueId", ROUND(AVG("rating")::numeric, 1)::float8 AS "rating", COUNT(*)::int4 AS "count"
  FROM "public"."Review" GROUP BY "venueId"`;

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropIndex({ schema: 'public', table: 'Review', index: 'Review_venueId_idx' }),
      this.dropIndex({ schema: 'public', table: 'Venue', index: 'Venue_status_isActive_idx' }),
      this.addColumn({
        schema: 'public',
        table: 'Venue',
        column: col('rating', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Venue',
        column: col('reviewsCount', 'int4', {
          notNull: true,
          default: lit(0),
          codecRef: { codecId: 'pg/int4@1' },
        }),
      }),
      // Fill the two new columns for venues that already have reviews.
      rawSql({
        id: 'backfill.Venue.rating',
        label: 'Fill "rating" and "reviewsCount" of "Venue" from its reviews',
        operationClass: 'data',
        target: { id: 'postgres', details: { schema: 'public', objectType: 'table', name: 'Venue' } },
        precheck: [],
        execute: [
          {
            description: 'copy each venue\'s review average and count',
            sql: `UPDATE "public"."Venue" AS v SET "rating" = t."rating", "reviewsCount" = t."count"
  FROM (${REVIEW_TOTALS}) AS t WHERE t."venueId" = v."id"`,
            params: [],
          },
        ],
        postcheck: [
          {
            description: 'every venue\'s review count is right',
            sql: `SELECT NOT EXISTS (
  SELECT 1 FROM "public"."Venue" AS v LEFT JOIN (${REVIEW_TOTALS}) AS t ON t."venueId" = v."id"
  WHERE v."reviewsCount" <> COALESCE(t."count", 0)
) AS "result"`,
            params: [],
          },
        ],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Review',
        index: 'Review_venueId_createdAt_idx',
        columns: ['venueId', 'createdAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Venue',
        index: 'Venue_status_isActive_createdAt_idx',
        columns: ['status', 'isActive', 'createdAt'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
