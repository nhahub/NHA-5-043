const { hashPassword } = require("../src/utils/password");
const { refreshAllVenueRatings } = require("../src/utils/rating");
const db = require("../src/prismaClient");

const { User, Venue, Booking, Review, Favorite, BlockedSlot, ContactMessage } = db.orm.public;

const PASSWORD = "Password123";
const SEED_DOMAIN = "@el3abha.test";

function day(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString("en-CA");
}

const toMinutes = (t) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
const toTime = (min) =>
  `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
const endOf = (venue, startTime) => toTime(toMinutes(startTime) + venue.bookingDuration);

const photo = (key, unsplashId, i) => ({
  imageUrl: `https://images.unsplash.com/photo-${unsplashId}?w=1200&h=800&fit=crop&q=80`,
  publicId: `seed/el3abha-${key}-${i}`,
});

const PHOTOS = {
  fiveASideCage: "1630420598913-44208d36f9af",
  nightPitch: "1431324155629-1a6deb1dec8d",
  cleatsOnTurf: "1529900748604-07564a03e7a6",
  ballOnGrass: "1574629810360-7efbbe195018",
  pitchFromAbove: "1556056504-5c7696c4c28d",
  playersTackle: "1553778263-73a83bab9b0c",
  ballsOnPitch: "1551958219-acbc608c6377",
  smallGoalKick: "1560272564-c83b66b1ad12",
  ballShadow: "1575361204480-aadea25e6e68",
  footOnBall: "1579952363873-27f3bade9f55",
  pitchLine: "1459865264687-595d652de67e",
  playerKick: "1517466787929-bc90951d0974",
  padelCourt: "1658491830143-72808ca237e3",
  padelRackets: "1646649853703-7645147474ba",
  padelRacket: "1612534847738-b3af9bc31f0c",
  padelPlayer: "1599474924187-334a4ae5bd3c",
  basketballOutdoor: "1519861531473-9200262188bf",
  basketballHoop: "1546519638-68e109498ffc",
  basketballGame: "1505666287802-931dc83948e9",
  tennisHardCourt: "1595435934249-5df7ed86e1c0",
  tennisPlayer: "1622279457486-62dcc4a431d6",
  tennisRacket: "1542144582-1ba00456b5e3",
};
const RECEIPT_URL = "https://picsum.photos/seed/el3abha-receipt/600/900";

const USERS = [
  { key: "admin", name: "Admin User", email: `admin${SEED_DOMAIN}`, phone: "01000000000", role: "ADMIN" },
  { key: "owner1", name: "Karim Owner", email: `owner${SEED_DOMAIN}`, phone: "01011111111", role: "OWNER" },
  { key: "owner2", name: "Mona Owner", email: `owner2${SEED_DOMAIN}`, phone: "01022222222", role: "OWNER" },
  { key: "player1", name: "Ahmed Player", email: `player${SEED_DOMAIN}`, phone: "01033333333", role: "PLAYER" },
  { key: "player2", name: "Sara Player", email: `player2${SEED_DOMAIN}`, phone: "01244444444", role: "PLAYER" },
  { key: "player3", name: "Omar Hassan", email: `player3${SEED_DOMAIN}`, phone: "01155555555", role: "PLAYER" },
  { key: "player4", name: "Youssef Adel", email: `player4${SEED_DOMAIN}`, phone: "01566666666", role: "PLAYER" },
];

const VENUES = [
  {
    key: "nasr", owner: "owner1", name: "Nasr City Arena", sportCategory: "football",
    pitchSize: "five_a_side", surface: "artificial_turf", hourlyPrice: 600, bookingDuration: 60,
    city: "Cairo", neighborhood: "Nasr City", streetAddress: "12 Abbas El Akkad St",
    latitude: 30.0566, longitude: 31.3301, openingTime: "16:00", closingTime: "02:00",
    facilities: ["floodlights", "parking", "changing_rooms", "water"],
    description: "Floodlit 5-a-side pitch with new artificial turf, changing rooms and free parking.",
    photos: [PHOTOS.fiveASideCage, PHOTOS.nightPitch, PHOTOS.cleatsOnTurf, PHOTOS.ballOnGrass],
  },
  {
    key: "maadi", owner: "owner1", name: "Maadi Sports Club Pitch", sportCategory: "football",
    pitchSize: "seven_a_side", surface: "natural_grass", hourlyPrice: 900, bookingDuration: 60,
    city: "Cairo", neighborhood: "Maadi", streetAddress: "Road 9, Maadi Sarayat",
    latitude: 29.9602, longitude: 31.2569, openingTime: "15:00", closingTime: "00:00",
    facilities: ["floodlights", "showers", "changing_rooms", "ball_included"],
    description: "Natural grass 7-a-side pitch in the heart of Maadi. Balls and bibs included.",
    photos: [PHOTOS.pitchFromAbove, PHOTOS.playersTackle, PHOTOS.ballsOnPitch],
  },
  {
    key: "newcairo", owner: "owner1", name: "Fifth Settlement Padel Hub", sportCategory: "padel",
    pitchSize: "five_a_side", surface: "indoor", hourlyPrice: 500, bookingDuration: 90,
    city: "Cairo", neighborhood: "New Cairo", streetAddress: "90th Street North, Fifth Settlement",
    latitude: 30.0074, longitude: 31.4913, openingTime: "08:00", closingTime: "23:00",
    facilities: ["parking", "water", "changing_rooms"],
    description: "Two indoor panoramic padel courts with air conditioning and racket rental.",
    photos: [PHOTOS.padelCourt, PHOTOS.padelRackets, PHOTOS.padelRacket],
  },
  {
    key: "zayed", owner: "owner2", name: "Zayed Five Stars", sportCategory: "football",
    pitchSize: "five_a_side", surface: "artificial_turf", hourlyPrice: 450, bookingDuration: 60,
    city: "Giza", neighborhood: "Sheikh Zayed", streetAddress: "Al Bostan Mall, El Mehwar El Markazy",
    latitude: 30.0434, longitude: 30.9761, openingTime: "17:00", closingTime: "01:00",
    facilities: ["floodlights", "parking"],
    description: "Affordable 5-a-side pitch next to Al Bostan Mall. Great for weekly games.",
    photos: [PHOTOS.smallGoalKick, PHOTOS.ballShadow, PHOTOS.footOnBall],
  },
  {
    key: "dokki", owner: "owner2", name: "Dokki Basketball Court", sportCategory: "basketball",
    pitchSize: "five_a_side", surface: "concrete", hourlyPrice: 300, bookingDuration: 60,
    city: "Giza", neighborhood: "Dokki", streetAddress: "Mesaha Square, Dokki",
    latitude: 30.0385, longitude: 31.2123, openingTime: "10:00", closingTime: "22:00",
    facilities: ["floodlights", "water"],
    description: "Full outdoor basketball court with new hoops and night lighting.",
    photos: [PHOTOS.basketballOutdoor, PHOTOS.basketballHoop, PHOTOS.basketballGame],
  },
  {
    key: "smouha", owner: "owner2", name: "Smouha Tennis Center", sportCategory: "tennis",
    pitchSize: "five_a_side", surface: "concrete", hourlyPrice: 350, bookingDuration: 60,
    city: "Alexandria", neighborhood: "Smouha", streetAddress: "Victor Emmanuel Square, Smouha",
    latitude: 31.2156, longitude: 29.9425, openingTime: "07:00", closingTime: "21:00",
    facilities: ["parking", "showers", "changing_rooms"],
    description: "Hard tennis court by the sea breeze of Alexandria. Coaches on request.",
    photos: [PHOTOS.tennisPlayer, PHOTOS.tennisHardCourt, PHOTOS.tennisRacket],
  },
  {
    key: "heliopolis", owner: "owner1", name: "Heliopolis Night League", sportCategory: "football",
    pitchSize: "six_a_side", surface: "artificial_turf", hourlyPrice: 700, bookingDuration: 60,
    city: "Cairo", neighborhood: "Heliopolis", streetAddress: "Merghany St, near Korba",
    latitude: 30.0911, longitude: 31.3425, openingTime: "18:00", closingTime: "03:00",
    facilities: ["floodlights", "parking", "water"],
    description: "Brand new 6-a-side pitch waiting for approval.",
    photos: [PHOTOS.pitchLine, PHOTOS.playerKick], status: "pending",
  },
  {
    key: "zamalek", owner: "owner2", name: "Zamalek Padel Room", sportCategory: "padel",
    pitchSize: "five_a_side", surface: "indoor", hourlyPrice: 250, bookingDuration: 60,
    city: "Cairo", neighborhood: "Zamalek", streetAddress: "26th of July Corridor, Zamalek",
    latitude: 30.0626, longitude: 31.2197, openingTime: "09:00", closingTime: "21:00",
    facilities: ["changing_rooms"],
    description: "Single indoor padel court with glass walls.",
    photos: [PHOTOS.padelPlayer], status: "rejected", rejectionReason: "Please add clearer photos of the court.",
  },
];

const BOOKINGS = [
  ["player1", "nasr", -12, "19:00", "confirmed"],
  ["player1", "nasr", -5, "20:00", "confirmed"],
  ["player1", "maadi", -3, "18:00", "confirmed"],
  ["player1", "newcairo", -2, "17:00", "rejected", "The deposit did not reach the InstaPay account."],
  ["player1", "zayed", 2, "21:00", "confirmed"],
  ["player1", "nasr", 1, "22:00", "pending"],
  ["player1", "newcairo", 4, "18:30", "pending"],
  ["player2", "nasr", -20, "18:00", "confirmed"],
  ["player2", "smouha", -8, "10:00", "confirmed"],
  ["player2", "dokki", -6, "16:00", "confirmed"],
  ["player2", "maadi", 3, "20:00", "confirmed"],
  ["player2", "zayed", 1, "19:00", "pending"],
  ["player3", "nasr", -15, "21:00", "confirmed"],
  ["player3", "zayed", -9, "20:00", "confirmed"],
  ["player3", "newcairo", -4, "11:00", "confirmed"],
  ["player3", "maadi", 1, "19:00", "pending"],
  ["player4", "maadi", -11, "17:00", "confirmed"],
  ["player4", "dokki", -7, "18:00", "confirmed"],
  ["player4", "nasr", 5, "18:00", "confirmed"],
];

const REVIEWS = [
  ["player1", "nasr", 5, "Great turf and the lights are strong. Will book again."],
  ["player2", "nasr", 4, "Good pitch, parking was a bit full."],
  ["player3", "nasr", 5, "Best 5-a-side in Nasr City."],
  ["player2", "smouha", 4, "Nice court, friendly staff."],
  ["player2", "dokki", 3, "Court is fine but the hoops need new nets."],
  ["player4", "dokki", 4, "Good value for the price."],
  ["player3", "zayed", 4, "Cheap and well kept."],
  ["player3", "newcairo", 5, "Amazing indoor courts, very clean."],
  ["player4", "maadi", 5, "Real grass, feels like a pro pitch."],
];

const FAVORITES = [
  ["player1", "nasr"],
  ["player1", "newcairo"],
  ["player2", "smouha"],
];

const MESSAGES = [
  ["player1", "Ahmed Player", "01033333333", null, "I sent the InstaPay deposit for my New Cairo booking but it was rejected. Can you check?", "new"],
  [null, "Hany Guest", "01277777777", `guest${SEED_DOMAIN}`, "Do you have any football pitches in Mansoura? I would like to book for a team of 10.", "new"],
  ["player2", "Sara Player", "01244444444", null, "The Dokki court nets are broken, please tell the owner.", "read"],
  [null, "Nour Guest", "01188888888", `guest2${SEED_DOMAIN}`, "How can I list my padel courts on El3abha?", "resolved"],
];

async function removeOldSeed() {
  const old = (await User.all()).filter((u) => u.email.endsWith(SEED_DOMAIN));
  const oldIds = new Set(old.map((u) => u.id));
  const oldMessages = (await ContactMessage.all()).filter(
    (m) => oldIds.has(m.userId) || (m.email || "").endsWith(SEED_DOMAIN),
  );
  for (const m of oldMessages) await ContactMessage.whereUnique({ id: m.id }).delete();
  for (const user of old) await User.whereUnique({ id: user.id }).delete();
  return old.length;
}

async function main() {
  await db.connect();

  const removed = await removeOldSeed();
  if (removed) console.log(`Removed ${removed} old seed accounts (and their data).`);

  const password = await hashPassword(PASSWORD);

  const users = {};
  for (const { key, ...data } of USERS) {
    users[key] = await User.create({ ...data, password, isActive: true });
  }

  const venues = {};
  for (const { key, owner, photos, ...data } of VENUES) {
    venues[key] = await Venue.include("photos").create({
      ...data,
      ownerId: users[owner].id,
      contactPhone: users[owner].phone,
      instapayAddress: `${key}@instapay`,
      status: data.status ?? "approved",
      rejectionReason: data.rejectionReason ?? null,
      photos: (p) => p.create(photos.map((id, i) => photo(key, id, i + 1))),
    });
  }

  for (const [playerKey, venueKey, offset, startTime, status, reason] of BOOKINGS) {
    const player = users[playerKey];
    const venue = venues[venueKey];
    const total = Math.round((venue.hourlyPrice * venue.bookingDuration) / 60);
    const deposit = Math.round(total * 0.2);
    await Booking.create({
      playerId: player.id,
      venueId: venue.id,
      date: new Date(day(offset)),
      startTime,
      endTime: endOf(venue, startTime),
      totalPrice: total,
      depositPaid: deposit,
      remaining: total - deposit,
      contactName: player.name,
      contactPhone: player.phone,
      contactEmail: player.email,
      notes: null,
      receiptUrl: RECEIPT_URL,
      receiptPublicId: `seed/receipt-${playerKey}-${venueKey}-${offset}`,
      status,
      rejectionReason: reason ?? null,
    });
  }

  for (const [playerKey, venueKey, rating, comment] of REVIEWS) {
    await Review.create({ userId: users[playerKey].id, venueId: venues[venueKey].id, rating, comment });
  }
  await refreshAllVenueRatings();

  for (const [playerKey, venueKey] of FAVORITES) {
    await Favorite.create({ userId: users[playerKey].id, venueId: venues[venueKey].id });
  }

  for (const [playerKey, name, phone, email, message, status] of MESSAGES) {
    const user = playerKey ? users[playerKey] : null;
    await ContactMessage.create({ userId: user ? user.id : null, name, phone, email: email || (user ? user.email : null), message, status });
  }

  await BlockedSlot.create({
    venueId: venues.nasr.id,
    date: new Date(day(2)),
    startTime: "16:00",
    endTime: "18:00",
    reason: "Turf maintenance",
  });

  console.log(`
Seeded ${USERS.length} users, ${VENUES.length} stadiums, ${BOOKINGS.length} bookings, ${REVIEWS.length} reviews, ${MESSAGES.length} contact messages.
All accounts use the password: ${PASSWORD}

  Admin   admin${SEED_DOMAIN}
  Owner   owner${SEED_DOMAIN}     (Nasr City, Maadi, New Cairo + 1 pending)
  Owner   owner2${SEED_DOMAIN}    (Zayed, Dokki, Smouha + 1 rejected)
  Player  player${SEED_DOMAIN}    (played at Maadi but hasn't rated it yet -> test the review form)
  Player  player2${SEED_DOMAIN}
`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Seeding failed:", error.message || error);
    process.exit(1);
  });
