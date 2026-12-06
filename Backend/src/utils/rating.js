function getRating(venue) {
  const reviews = venue.reviews || [];
  if (reviews.length === 0) return { rating: null, reviewsCount: 0 };

  const sum = reviews.reduce((total, review) => total + review.rating, 0);
  return {
    rating: Math.round((sum / reviews.length) * 10) / 10,
    reviewsCount: reviews.length,
  };
}

module.exports = { getRating };
