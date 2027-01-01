/**
 * Fills a database with a lot of fake data, for load tests: thousands of approved
 * venues with photos and reviews, as a busy site would have.
 *
 * It refuses to run unless the database name contains "load" (or you pass --force),
 * so your normal development data is not flooded by mistake. Use a separate database:
 *
 *   DATABASE_URL=postgresql://.../el3abha_load npm run seed:bulk
 *   DATABASE_URL=postgresql://.../el3abha_load npm run seed:bulk -- --venues 10000 --players 500
 *   DATABASE_URL=postgresql://.../el3abha_load npm run seed:bulk -- --clean
 *
 * Run `npm run seed` on that database first: the bulk players reuse the seed
 * player's password (Password123).
 *
 * Everything it makes belongs to users whose email ends in @bulk.el3abha.test,
 * and --clean deletes them (their venues, photos and reviews go with them).
 */
const db = require("../src/prismaClient");
const { refreshAllVenueRatings } = require("../src/utils/rating");

const BULK_DOMAIN = "@bulk.el3abha.test";

function readOptions(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (!argv[i].startsWith("--")) continue;
    const next = argv[i + 1];
    args[argv[i].slice(2)] = next && !next.startsWith("--") ? next : true;
  }
  return {
    venues: Number(args.venues || 5000),
    players: Number(args.players || 300),
    clean: Boolean(args.clean),
    force: Boolean(args.force),
  };
}

const execute = (plan) => db.runtime().execute(plan);

async function clean() {
  // Reviews, photos and venues are deleted with their users (onDelete: Cascade).
  const { affectedRows } = await execute(
    db.raw.sql`DELETE FROM "User" WHERE "email" LIKE ${`%${BULK_DOMAIN}`}`.affectedCount().build(),
  );
  console.log(`Deleted ${affectedRows} bulk users and everything they owned.`);
}

async function seed({ venues, players }) {
  const [seedPlayer] = await db
    .runtime()
    .query(
      db.raw.sql`SELECT "password" FROM "User" WHERE "email" = 'player@el3abha.test'`
        .returnsRow({ password: "pg/text@1" })
        .build(),
    );
  if (!seedPlayer) throw new Error("Run `npm run seed` on this database first.");

  await execute(
    db.raw.sql`
      INSERT INTO "User" ("name", "email", "phone", "password", "role", "isActive")
      VALUES ('Bulk Owner', ${`owner${BULK_DOMAIN}`}, '01000000001', ${seedPlayer.password}, 'OWNER', true)
    `.affectedCount().build(),
  );

  await execute(
    db.raw.sql`
      INSERT INTO "User" ("name", "email", "phone", "password", "role", "isActive")
      SELECT 'Bulk Player ' || g, 'player' || g || ${BULK_DOMAIN}, '0101' || lpad(g::text, 7, '0'),
             ${seedPlayer.password}, 'PLAYER', true
      FROM generate_series(1, ${players}::int) AS g
    `.affectedCount().build(),
  );

  const venueRows = await execute(
    db.raw.sql`
      INSERT INTO "Venue" (
        "ownerId", "name", "sportCategory", "pitchSize", "surface", "description",
        "hourlyPrice", "bookingDuration", "city", "neighborhood", "streetAddress",
        "contactPhone", "facilities", "openingTime", "closingTime", "status", "isActive",
        "createdAt", "updatedAt"
      )
      SELECT
        (SELECT "id" FROM "User" WHERE "email" = ${`owner${BULK_DOMAIN}`}),
        'Bulk Arena ' || g,
        (ARRAY['football','padel','basketball','tennis','squash','volleyball'])[1 + g % 6]::"SportCategory",
        (ARRAY['five_a_side','six_a_side','seven_a_side','nine_a_side','eleven_a_side'])[1 + g % 5]::"PitchSize",
        (ARRAY['artificial_turf','natural_grass','indoor','concrete'])[1 + g % 4]::"PitchSurface",
        'A floodlit pitch made for load tests, number ' || g,
        200 + (g * 37) % 1300,
        60,
        (ARRAY['Cairo','Giza','Alexandria','Mansoura','Tanta','Zagazig','Ismailia','Suez'])[1 + g % 8],
        (ARRAY['Nasr City','Maadi','Dokki','Zamalek','Heliopolis','Sheikh Zayed','Smouha','New Cairo'])[1 + (g / 8) % 8],
        g || ' Bulk Street',
        '01012345678',
        CASE g % 4
          WHEN 0 THEN ARRAY['floodlights','parking']::"Facility"[]
          WHEN 1 THEN ARRAY['water','showers','changing_rooms']::"Facility"[]
          WHEN 2 THEN ARRAY['floodlights','water','ball_included']::"Facility"[]
          ELSE ARRAY[]::"Facility"[]
        END,
        '12:00', '03:00',
        CASE WHEN g % 20 = 0 THEN 'pending' ELSE 'approved' END::"VenueStatus",
        true,
        now() - make_interval(mins => g),
        now()
      FROM generate_series(1, ${venues}::int) AS g
    `.affectedCount().build(),
  );

  await execute(
    db.raw.sql`
      INSERT INTO "VenuePhoto" ("imageUrl", "publicId", "venueId")
      SELECT 'https://res.cloudinary.com/demo/image/upload/sample.jpg', 'bulk/' || v."id" || '-' || p, v."id"
      FROM "Venue" v
      JOIN "User" u ON u."id" = v."ownerId" AND u."email" = ${`owner${BULK_DOMAIN}`}
      CROSS JOIN generate_series(1, 2) AS p
    `.affectedCount().build(),
  );

  // Each venue gets 0 to 15 reviews, from different players (13 and the player
  // count share no factor when players is 300, so the picks never repeat).
  const reviewRows = await execute(
    db.raw.sql`
      WITH bulk_players AS (
        SELECT "id", row_number() OVER (ORDER BY "id") - 1 AS n
        FROM "User" WHERE "email" LIKE ${`player%${BULK_DOMAIN}`}
      ),
      bulk_venues AS (
        SELECT v."id" FROM "Venue" v
        JOIN "User" u ON u."id" = v."ownerId" AND u."email" = ${`owner${BULK_DOMAIN}`}
      )
      INSERT INTO "Review" ("userId", "venueId", "rating", "comment", "updatedAt")
      SELECT DISTINCT ON (p."id", v."id") p."id", v."id", 1 + (v."id" * 7 + g) % 5, 'Good pitch, would play again', now()
      FROM bulk_venues v
      CROSS JOIN LATERAL generate_series(1, v."id" % 16) AS g
      JOIN bulk_players p ON p.n = (v."id" + g * 13) % ${players}::int
    `.affectedCount().build(),
  );

  console.log(
    `Added 1 owner, ${players} players, ${venueRows.affectedRows} venues ` +
      `(${venueRows.affectedRows * 2} photos) and ${reviewRows.affectedRows} reviews.`,
  );
}

async function main() {
  const opts = readOptions(process.argv.slice(2));
  const dbName = new URL(process.env.DATABASE_URL).pathname.slice(1);

  if (!/load/i.test(dbName) && !opts.force) {
    throw new Error(
      `Refusing to fill "${dbName}": its name has no "load" in it. ` +
        "Point DATABASE_URL at a separate load-test database, or pass --force.",
    );
  }

  console.log(`Database: ${dbName}`);
  await clean();
  if (!opts.clean) await seed(opts);
  // Venues keep their average rating and review count in their own columns.
  await refreshAllVenueRatings();
}

main()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => db.close());
