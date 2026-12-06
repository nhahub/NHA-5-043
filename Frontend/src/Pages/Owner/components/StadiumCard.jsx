import { Heart } from 'lucide-react';
import { useOwnerData } from '../../../Context/Owner/OwnerDataContext.js';
import { Img } from './ui.jsx';
import { cx } from '../../../utils/ownerUtils.js';

const STATUS = {
  active: ['Active', 'text-[#15803D]'],
  pending: ['Pending approval', 'text-[#64748B]'],
  paused: ['Paused', 'text-[#64748B]'],
  rejected: ['Not approved', 'text-[#C0353F]'],
};

export default function StadiumCard({ stadium, favorite = false, onToggleFavorite, onManage, readOnly = false }) {
  const { owner } = useOwnerData();
  const [statusLabel, statusTone] = STATUS[stadium.status] ?? STATUS.pending;
  const rating = stadium.reviews ? `★ ${Number(stadium.rating).toFixed(1)} (${stadium.reviews} reviews)` : 'New listing';

  return (
    <article
      onClick={(e) => !readOnly && onManage && !e.target.closest('button') && onManage()}
      title={readOnly ? undefined : `Edit ${stadium.name}`}
      className={cx(
        'relative flex min-w-0 flex-col overflow-hidden rounded-[16px] border border-[#E2E8F0] bg-white',
        !readOnly && onManage && 'cursor-pointer transition-shadow hover:border-[#2563EB]/40 hover:shadow-md',
      )}
    >
      <Img src={stadium.cardImage ?? stadium.photos?.[0]} alt={`${stadium.name} photograph`} className="h-[190px] w-full rounded-[16px] object-cover" />
      <button
        type="button"
        disabled={readOnly}
        aria-pressed={favorite}
        aria-label={favorite ? 'Remove from favorites' : 'Add to favorites'}
        onClick={onToggleFavorite}
        className="absolute right-[11px] top-[11px] flex size-[34px] items-center justify-center rounded-full bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40"
      >
        <Heart size={18} strokeWidth={1.75} className={cx('text-[#2563EB]', favorite && 'fill-[#2563EB]')} />
      </button>
      <div className="flex flex-col gap-[12px] p-[18px]">
        <p className="whitespace-pre-wrap text-[12px] font-bold text-[#2563EB]">{`${stadium.sport}   ·   ${rating}`}</p>
        <p className="text-[18px] font-bold text-[#17243B]">{stadium.name}</p>
        <p className="text-[13px] text-[#64748B]">
          {stadium.neighborhood} · {stadium.city}
        </p>
        <p className="whitespace-pre-wrap text-[14px] font-bold text-[#2563EB]">
          {`EGP ${Number(stadium.price).toLocaleString('en-US')} / hour   `}
          {!readOnly && (
            <button type="button" onClick={onManage} className="font-bold hover:underline focus-visible:underline focus-visible:outline-none">
              Manage →
            </button>
          )}
        </p>
        <p className={cx('text-[12px]', statusTone)}>
          {statusLabel} · Owned by {owner.name}
        </p>
        {stadium.status === 'rejected' && stadium.rejectionReason && (
          <p className="text-[12px] text-[#C0353F]">Reason: {stadium.rejectionReason}. Edit the stadium to send it again.</p>
        )}
      </div>
    </article>
  );
}
