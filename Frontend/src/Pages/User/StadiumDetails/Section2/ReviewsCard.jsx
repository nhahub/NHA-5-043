import { useState } from "react";
import StarRating from "../../../../Components/StarRating.jsx";
import UserAvatar from "../../../../Components/UserAvatar.jsx";
import Button from "../../../../Components/Button.jsx";
import InputField from "../../../../Components/Fields/InputFields.jsx";
import { formatLongDate } from "../../../../utils/bookingUtils.js";

const MAX_COMMENT = 500;

export default function ReviewsCard({
  reviews,
  reviewsTotal,
  loadingMore,
  onLoadMore,
  canWriteReview = true,
  hasPlayedHere = false,
  myReview = null,
  onSubmitReview,
}) {
  return (
    <section className="rounded-[20px] border border-[#E2E8F0] bg-white p-[20px] sm:p-[32px]">
      {canWriteReview && onSubmitReview && (
        <ReviewForm
          key={myReview ? `${myReview.id}-${myReview.rating}-${myReview.comment}` : "new"}
          myReview={myReview}
          hasPlayedHere={hasPlayedHere}
          onSubmit={onSubmitReview}
        />
      )}

      <h2
        className={`${canWriteReview && onSubmitReview ? "mt-[28px]" : ""} text-[18px] font-bold text-[#17243B]`}
      >
        {reviewsTotal > 0 ? "Players love this pitch" : "No reviews yet"}
      </h2>

      {reviewsTotal === 0 && (
        <p className="mt-[8px] text-[14px] text-[#64748B]">
          Be the first to rate this stadium after your game.
        </p>
      )}

      <ul className="mt-[20px] flex flex-col gap-[24px]">
        {reviews.map((r) => (
          <li key={r.id} className="flex gap-[14px]">
            <UserAvatar
              name={r.userName}
              sizeClass="size-[44px] text-[14px]"
              bgClass="bg-[#EFF6FF]"
            />
            <div className="min-w-0">
              <p className="flex flex-wrap items-baseline gap-x-[10px]">
                <span className="text-[16px] font-medium text-[#17243B]">
                  {r.userName}
                  {myReview?.id === r.id && (
                    <span className="ml-[6px] text-[12px] font-bold text-[#2563EB]">(you)</span>
                  )}
                </span>
                <span className="text-[14px] text-[#64748B]">
                  {formatLongDate(r.date)}
                </span>
              </p>
              <div className="mt-[4px]">
                <StarRating
                  value={r.rating}
                  readOnly
                  sizeClass="size-[12px]"
                  gapClass="gap-[2px]"
                />
              </div>
              {r.comment && (
                <p className="mt-[4px] text-[16px] leading-[1.5] text-[#64748B]">
                  {r.comment}
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>

      {reviews.length < reviewsTotal && (
        <div className="mt-[16px] flex justify-center">
          <Button
            type="button"
            title={loadingMore ? "Loading..." : "Show more"}
            onClick={onLoadMore}
            disabled={loadingMore}
            others="h-[46px] w-full justify-center rounded-[12px] border border-[#2563EB] bg-white px-[18px] text-[14px] font-bold text-[#2563EB] transition-colors hover:bg-[#EFF6FF] disabled:opacity-60 sm:w-auto"
          />
        </div>
      )}
    </section>
  );
}

function ReviewForm({ myReview, hasPlayedHere, onSubmit }) {
  const [rating, setRating] = useState(myReview?.rating ?? 0);
  const [comment, setComment] = useState(myReview?.comment ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (rating < 1) {
      setError("Pick a rating from 1 to 5 stars.");
      return;
    }
    if (comment.trim().length > MAX_COMMENT) {
      setError(`Your comment must be ${MAX_COMMENT} characters or less.`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onSubmit({ rating, comment });
    } catch (err) {
      setError(err.message || "Couldn't send your review. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <h2 className="text-[18px] font-bold text-[#17243B]">
        {myReview ? "Your rating" : "Rate this stadium"}
      </h2>
      {!myReview && !hasPlayedHere && (
        <p className="mt-[6px] text-[13px] text-[#64748B]">
          You can rate a stadium after you have played a confirmed game there.
        </p>
      )}

      <div className="mt-[20px]">
        <StarRating
          value={rating}
          onChange={(value) => {
            setRating(value);
            setError("");
          }}
          sizeClass="size-[28px]"
          gapClass="gap-[18px]"
        />
      </div>

      <div className="mt-[20px] h-[114px] rounded-[12px] border border-[#94A3B8] bg-white p-[16px] focus-within:border-[#2563EB] [&_textarea]:h-full [&_textarea]:text-[14px]">
        <InputField
          rows={3}
          value={comment}
          maxLength={MAX_COMMENT}
          aria-label="Your review"
          onChange={(e) => setComment(e.target.value)}
          placeholder="Do you want to share your experience ?"
        />
      </div>

      {error && (
        <p role="alert" className="mt-[8px] text-[14px] text-[#C0353F]">
          {error}
        </p>
      )}

      <div className="mt-[16px] flex sm:justify-end">
        <Button
          type="submit"
          disabled={busy}
          title={busy ? "Sending..." : myReview ? "Update review" : "Submit review"}
          others="h-[46px] w-full justify-center rounded-[12px] bg-[#2563EB] px-[20px] text-[14px] font-bold text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-60 sm:w-auto"
        />
      </div>
    </form>
  );
}
