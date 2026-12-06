import { useCallback, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarX } from 'lucide-react';
import { useOwnerData } from '../../../Context/Owner/OwnerDataContext.js';
import useLoad from '../../../Hooks/useLoad.js';
import * as ownerService from '../../../services/ownerService.js';
import { DURATION_LABELS, timeLabel, timeOptions } from '../../../api/catalog.js';
import { Badge, Button, Card, CardTitle, Field, Modal, Muted, Notice, PageHeading, PageStatus, SelectValue, TextInput } from '../components/ui.jsx';
import { useToast } from '../../../Context/Owner/ToastContext.js';
import { addDays, cx, dayLabel, egp, slotText, todayIso } from '../../../utils/ownerUtils.js';

const WEEKS = Array.from({ length: 4 }, (_, i) => {
  const from = addDays(todayIso(), i * 7);
  return { value: from, label: `${dayLabel(from)} – ${dayLabel(addDays(from, 6))}` };
});

const SLOT_TEXT = {
  available: (s) => `Available · ${egp(s.price)}`,
  pending: (s) => `To review · ${s.booking.playerName}`,
  booked: (s) => `Booked · ${s.booking.playerName}`,
  blocked: (s) => `Blocked · ${s.block.reason}`,
  past: () => 'Past',
};

export default function Availability() {
  const { stadiums, refresh } = useOwnerData();
  const navigate = useNavigate();
  const toast = useToast();
  const [stadiumId, setStadiumId] = useState(stadiums[0]?.id);
  const [from, setFrom] = useState(WEEKS[0].value);
  const [block, setBlock] = useState(null);
  const [blockError, setBlockError] = useState('');
  const [unblock, setUnblock] = useState(null);
  const blockRef = useRef(null);
  const reasonRef = useRef(null);

  const load = useCallback(() => (stadiumId ? ownerService.getAvailability(stadiumId, from) : Promise.resolve(null)), [stadiumId, from]);
  const { data, error, loading, reload } = useLoad(load);

  if (!stadiumId) return <Muted>Add a stadium first to manage its availability.</Muted>;
  if (!data) return <PageStatus error={error} onRetry={reload} />;
  const { venue, days } = data;

  const openDays = days.filter((d) => d.slots.some((s) => s.status !== 'past'));
  const slotsOf = (date) => days.find((d) => d.date === date)?.slots.filter((s) => s.status !== 'past') ?? [];

  const pickSlot = (date, slot) => {
    setBlock((b) => ({ date, startTime: slot.startTime, endTime: slot.endTime, reason: b?.reason ?? '' }));
    setBlockError('');
    blockRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    reasonRef.current?.focus();
  };

  const startBlocking = () => {
    const day = openDays.find((d) => d.slots.some((s) => s.status === 'available'));
    if (!day) return toast('No free slots this week.', 'info');
    pickSlot(day.date, day.slots.find((s) => s.status === 'available'));
  };

  const onDate = (date) => {
    const first = slotsOf(date)[0];
    setBlock((b) => ({ ...b, date, startTime: first.startTime, endTime: first.endTime }));
  };

  const startSlots = block ? slotsOf(block.date) : [];
  const startIndex = startSlots.findIndex((s) => s.startTime === block?.startTime);
  const endSlots = startSlots.slice(Math.max(startIndex, 0));

  const onSaveBlock = async () => {
    if ((block.reason ?? '').trim().length < 2) return setBlockError('Add a reason so you remember why this time is blocked.');
    setBlockError('');
    try {
      await ownerService.blockTime(venue.id, { ...block, reason: block.reason.trim() });
      toast('Time blocked');
      setBlock(null);
      reload();
    } catch (e) {
      setBlockError(e.message);
    }
  };

  const onSlot = (day, slot) => {
    if (slot.status === 'available') pickSlot(day.date, slot);
    else if (slot.booking) navigate(`/owner/bookings?select=${slot.booking.id}&month=${day.date.slice(0, 7)}`);
    else if (slot.block) setUnblock(slot);
  };

  const onUnblock = async () => {
    try {
      await ownerService.unblockTime(unblock.block.id);
      toast('Block removed');
      reload();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setUnblock(null);
    }
  };

  return (
    <>
      <PageHeading title="Availability" subtitle="Protect every game. Plan your stadium’s hours." />

      <div className="flex w-full flex-col items-stretch gap-[20px] md:flex-row md:items-start">
        <Field label="Your stadium" className="min-w-0 flex-1">
          <SelectValue
            value={String(stadiumId)}
            onChange={(v) => { setStadiumId(Number(v)); setBlock(null); }}
            options={stadiums.map((s) => ({ value: String(s.id), label: s.name }))}
          />
        </Field>
        <Field label="Calendar" className="min-w-0 flex-1">
          <SelectValue value={from} onChange={(v) => { setFrom(v); setBlock(null); }} options={WEEKS} suffix="" />
        </Field>
        <Button onClick={startBlocking}>
          <CalendarX size={18} strokeWidth={1.75} />
          Block time
        </Button>
      </div>

      <Card className={cx('w-full', loading && 'opacity-60')}>
        <CardTitle>Weekly availability</CardTitle>
        <Muted>
          {DURATION_LABELS[venue.bookingDuration] ?? `${venue.bookingDuration} min`} slots · {egp(venue.hourlyPrice)} / hour · Open {timeLabel(venue.openingTime)} – {timeLabel(venue.closingTime)}
        </Muted>
        <div className="flex flex-wrap gap-[8px]">
          <Badge tone="green">Available</Badge>
          <Badge tone="blue">Booked / to review</Badge>
          <Badge tone="gray">Blocked</Badge>
        </div>
        <div className="flex w-full gap-[10px] overflow-x-auto pb-[4px] text-[#17243B]">
          {days.map((d) => (
            <div key={d.date} className={cx('flex min-w-[150px] flex-1 flex-col gap-[16px] rounded-[10px] p-[12px]', block?.date === d.date ? 'bg-[#EFF6FF]' : 'bg-[#F5F7FB]')}>
              <p className="w-full text-[13px] font-bold">{d.dayName} {dayLabel(d.date)}</p>
              <div className="flex flex-col gap-[15px]">
                {d.slots.length === 0 && <p className="text-[12px] text-[#64748B]">Closed</p>}
                {d.slots.map((slot) => (
                  <button
                    key={slot.startTime}
                    type="button"
                    disabled={slot.status === 'past'}
                    onClick={() => onSlot(d, slot)}
                    className={cx(
                      'w-full text-left text-[12px] hover:underline focus-visible:underline focus-visible:outline-none disabled:no-underline',
                      slot.status === 'available' && 'text-[#15803D]',
                      (slot.status === 'booked' || slot.status === 'pending') && 'text-[#2563EB]',
                      (slot.status === 'blocked' || slot.status === 'past') && 'text-[#64748B]',
                    )}
                  >
                    <span className="block text-[#17243B]">{slotText(slot.startTime, slot.endTime)}</span>
                    <span className="block">{SLOT_TEXT[slot.status](slot)}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <div className="flex w-full flex-col items-stretch gap-[20px] lg:flex-row lg:items-start">
        <OpeningHours
          key={`${venue.id}-${venue.openingTime}-${venue.closingTime}`}
          venue={venue}
          onSave={async (hours) => {
            try {
              await ownerService.updateStadium(venue.id, hours);
              toast('Opening hours saved');
              reload();
              refresh();
            } catch (e) {
              toast(e.message, 'error');
            }
          }}
        />

        <div ref={blockRef} className="flex min-w-0 flex-1">
          <Card className="w-full">
            <CardTitle>Block a time range</CardTitle>
            {!block ? (
              <Muted>Pick a free slot in the calendar, or press Block time.</Muted>
            ) : (
              <>
                <Field label="Reason" className="w-full">
                  <TextInput ref={reasonRef} value={block.reason} onChange={(e) => setBlock((b) => ({ ...b, reason: e.target.value }))} placeholder="e.g. Turf maintenance" />
                </Field>
                <Field label="Day" className="w-full">
                  <SelectValue value={block.date} onChange={onDate} options={openDays.map((d) => ({ value: d.date, label: `${d.dayName} ${dayLabel(d.date)}` }))} suffix="" />
                </Field>
                <div className="flex w-full gap-[12px]">
                  <Field label="From" className="min-w-0 flex-1">
                    <SelectValue
                      value={block.startTime}
                      onChange={(v) => setBlock((b) => ({ ...b, startTime: v, endTime: startSlots.find((s) => s.startTime === v).endTime }))}
                      options={startSlots.map((s) => ({ value: s.startTime, label: timeLabel(s.startTime) }))}
                      suffix=""
                    />
                  </Field>
                  <Field label="To" className="min-w-0 flex-1">
                    <SelectValue
                      value={block.endTime}
                      onChange={(v) => setBlock((b) => ({ ...b, endTime: v }))}
                      options={endSlots.map((s) => ({ value: s.endTime, label: timeLabel(s.endTime) }))}
                      suffix=""
                    />
                  </Field>
                </div>
                {blockError && <p role="alert" className="w-full text-[12px] text-[#C0353F]">{blockError}</p>}
                <div className="flex gap-[12px]">
                  <Button variant="primary" onClick={onSaveBlock}>Save blocked time</Button>
                  <Button onClick={() => setBlock(null)}>Cancel</Button>
                </div>
              </>
            )}
          </Card>
        </div>
      </div>

      <Notice title="Booked games stay protected">
        A blocked time can’t cover a booking, and new opening hours must still fit every upcoming booking. Click a blocked slot to free it again.
      </Notice>

      {unblock && (
        <Modal
          title="Remove this block?"
          onClose={() => setUnblock(null)}
          footer={<><Button onClick={() => setUnblock(null)}>Keep it</Button><Button variant="primary" onClick={onUnblock}>Remove block</Button></>}
        >
          <p className="text-[14px] text-[#64748B]">
            “{unblock.block.reason}” covers {slotText(unblock.startTime, unblock.endTime)}. Removing it frees every slot of this block.
          </p>
        </Modal>
      )}
    </>
  );
}

function OpeningHours({ venue, onSave }) {
  const [openingTime, setOpening] = useState(venue.openingTime);
  const [closingTime, setClosing] = useState(venue.closingTime);
  const [error, setError] = useState('');
  const options = (current) => (timeOptions.some((o) => o.value === current) ? timeOptions : [{ value: current, label: timeLabel(current) }, ...timeOptions]);
  const save = () => {
    if (openingTime === closingTime) return setError('Opening and closing time must be different.');
    setError('');
    onSave({ openingTime, closingTime });
  };
  return (
    <Card className="min-w-0 flex-1">
      <CardTitle>Weekly opening hours</CardTitle>
      <Field as="div" label="Open daily" error={error} className="w-full">
        <span className="flex items-center gap-[8px]">
          <SelectValue className="w-auto text-[14px] text-[#17243B]" value={openingTime} onChange={setOpening} options={options(venue.openingTime)} suffix="" aria-label="Opening time" />
          <span className="text-[14px] text-[#17243B]">—</span>
          <SelectValue className="w-auto text-[14px] text-[#17243B]" value={closingTime} onChange={setClosing} options={options(venue.closingTime)} suffix="" aria-label="Closing time" />
        </span>
      </Field>
      <Button variant="primary" onClick={save}>Save opening hours</Button>
    </Card>
  );
}
