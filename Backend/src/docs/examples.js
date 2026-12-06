const TOKEN =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOjEyLCJpYXQiOjE3OTY0MDAwMDB9.signature";

const user = {
  id: 12,
  name: "Omar Gamal",
  email: "omar@example.com",
  phone: "01012345678",
  role: "PLAYER",
  isActive: true,
  profilePicture: null,
};

const owner = { ...user, id: 86, name: "Ahmed Hassan", email: "ahmed@example.com", role: "OWNER" };

const venue = {
  id: 3,
  ownerId: 86,
  name: "Greenfield Arena",
  sportCategory: "football",
  pitchSize: "five_a_side",
  surface: "artificial_turf",
  description: "Floodlit 5-a-side pitch with new turf and changing rooms.",
  hourlyPrice: 600,
  bookingDuration: 60,
  city: "Cairo",
  neighborhood: "Nasr City",
  streetAddress: "12 Abbas El Akkad St",
  contactPhone: "01098765432",
  latitude: 30.0561,
  longitude: 31.3301,
  instapayAddress: "greenfield@instapay",
  facilities: ["floodlights", "parking", "changing_rooms"],
  openingTime: "16:00",
  closingTime: "02:00",
  status: "approved",
  isActive: true,
  rejectionReason: null,
  createdAt: "2026-11-20T14:35:00.000Z",
  updatedAt: "2026-11-21T09:10:00.000Z",
};

const photo = {
  id: 7,
  imageUrl: "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/venues/abc123",
};

const venueListItem = {
  ...venue,
  imageUrl: photo.imageUrl,
  rating: 4.8,
  reviewsCount: 124,
};

const venueSummary = {
  id: 3,
  name: "Greenfield Arena",
  city: "Cairo",
  neighborhood: "Nasr City",
  sportCategory: "football",
  imageUrl: photo.imageUrl,
};

const booking = {
  id: 41,
  playerId: 12,
  venueId: 3,
  date: "2026-12-12T00:00:00.000Z",
  startTime: "18:00",
  endTime: "19:00",
  totalPrice: 600,
  depositPaid: 120,
  remaining: 480,
  contactName: "Omar Gamal",
  contactPhone: "01012345678",
  contactEmail: "omar@example.com",
  notes: "We will bring our own ball",
  receiptUrl: "https://res.cloudinary.com/demo/image/upload/receipts/r123.jpg",
  status: "pending",
  rejectionReason: null,
  createdAt: "2026-12-04T10:15:00.000Z",
};

const historyRow = {
  id: 41,
  venue: venueSummary,
  date: "2026-12-12",
  startTime: "18:00",
  endTime: "19:00",
  paid: 120,
  totalPrice: 600,
  status: "pending",
};

const ownerBookingRow = {
  id: 41,
  date: "2026-12-12",
  startTime: "18:00",
  endTime: "19:00",
  status: "pending",
  venue: { id: 3, name: "Greenfield Arena" },
  player: { id: 12, name: "Omar Gamal", phone: "01012345678", email: "omar@example.com" },
  totalPrice: 600,
  depositPaid: 120,
  remaining: 480,
  receiptUrl: booking.receiptUrl,
  notes: null,
  reason: null,
  createdAt: "2026-12-04T10:15:00.000Z",
};

const userRow = {
  id: 86,
  accountCode: "O-0086",
  name: "Ahmed Hassan",
  email: "ahmed@example.com",
  phone: "01098765432",
  role: "OWNER",
  status: "active",
  joinedAt: "2026-10-02T08:00:00.000Z",
};

const review = {
  id: 5,
  userId: 12,
  venueId: 3,
  rating: 5,
  comment: "Great pitch, the lights are perfect at night.",
  createdAt: "2026-12-01T20:00:00.000Z",
  updatedAt: "2026-12-01T20:00:00.000Z",
};

const block = {
  id: 9,
  venueId: 3,
  date: "2026-12-10T00:00:00.000Z",
  startTime: "18:00",
  endTime: "20:00",
  reason: "Maintenance",
  createdAt: "2026-12-04T09:00:00.000Z",
};

module.exports = {
  TOKEN,
  user,
  owner,
  venue,
  photo,
  venueListItem,
  venueSummary,
  booking,
  historyRow,
  ownerBookingRow,
  userRow,
  review,
  block,
};
