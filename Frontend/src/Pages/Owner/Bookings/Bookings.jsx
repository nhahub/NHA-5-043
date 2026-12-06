import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useOwnerData } from "../../../Context/Owner/OwnerDataContext.js";
import useLoad from "../../../Hooks/useLoad.js";
import * as ownerService from "../../../services/ownerService.js";
import { lastMonths } from "../../../api/catalog.js";
import {
  Badge,
  Button,
  Card,
  CardTitle,
  DataTable,
  Field,
  Img,
  Modal,
  PageHeading,
  PageStatus,
  SelectValue,
  TextArea,
  TextInput,
} from "../components/ui.jsx";
import { useToast } from "../../../Context/Owner/ToastContext.js";
import {
  dayLabel,
  downloadCsv,
  egp,
  slotText,
} from "../../../utils/ownerUtils.js";

const MONTHS = lastMonths(8, 2);
const THIS_MONTH = lastMonths(1)[0].value;

const TABS = [
  ["all", "All"],
  ["pending", "To review"],
  ["upcoming", "Upcoming"],
  ["completed", "Completed"],
  ["rejected", "Rejected"],
];
const STATUS_LABEL = {
  pending: "To review",
  upcoming: "Upcoming",
  completed: "Completed",
  cancelled: "Cancelled",
  rejected: "Rejected",
};
const DETAIL_BADGE = {
  pending: ["blue", "Waiting for you · Check the InstaPay receipt"],
  upcoming: ["green", "Confirmed · Deposit received"],
  completed: ["gray", "Completed"],
  cancelled: ["red", "Cancelled"],
  rejected: ["red", "Rejected"],
};
const CHECKIN_TEXT = {
  pending:
    "Open the InstaPay receipt. Accept the booking if the deposit reached you, or reject it with a reason.",
  upcoming: "Collect the remaining amount in cash when the player arrives.",
  completed: "This game has been played. Check-in is closed.",
  cancelled: "This booking was cancelled, so there is no check-in.",
  rejected: "This booking was rejected, so there is no check-in.",
};

export default function Bookings() {
  const { refresh } = useOwnerData();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState("");
  const [month, setMonth] = useState(() =>
    MONTHS.some((m) => m.value === params.get("month"))
      ? params.get("month")
      : THIS_MONTH,
  );
  const [tab, setTab] = useState("all");
  const [selectedId, setSelectedId] = useState(
    () => Number(params.get("select")) || null,
  );
  const [modal, setModal] = useState(null); // { type: 'contact' | 'receipt' | 'reject', booking }

  const load = useCallback(() => ownerService.getBookings(month), [month]);
  const { data: bookings, error, reload } = useLoad(load);

  const term = q.trim().toLowerCase().replace("#", "");
  const matches = useMemo(
    () =>
      (bookings ?? []).filter((b) =>
        `${b.id} ${b.player.name} ${b.player.phone} ${b.venue.name}`
          .toLowerCase()
          .includes(term),
      ),
    [bookings, term],
  );
  const rows =
    tab === "all" ? matches : matches.filter((b) => b.status === tab);
  const count = (key) =>
    key === "all"
      ? matches.length
      : matches.filter((b) => b.status === key).length;

  if (!bookings) return <PageStatus error={error} onRetry={reload} />;
  const selected = bookings.find((b) => b.id === selectedId) ?? rows[0];

  const selectBooking = (id) => {
    setSelectedId(id);
    if (params.get("select")) setParams({}, { replace: true });
  };
  const open = (type, b) => {
    selectBooking(b.id);
    setModal({ type, booking: b });
  };

  // runs an action, then reloads the table and the dashboard counters
  const run = async (action, message) => {
    try {
      await action();
      toast(message);
      setModal(null);
      reload();
      refresh();
    } catch (e) {
      toast(e.message, "error");
    }
  };

  const rowActions = (b) => {
    if (b.status === "pending")
      return [{ label: "Review receipt", onClick: () => open("receipt", b) }];
    if (b.status === "upcoming")
      return [
        { label: "View", onClick: () => selectBooking(b.id) },
        { label: "Contact", onClick: () => open("contact", b) },
      ];
    return [{ label: "View", onClick: () => selectBooking(b.id) }];
  };

  const exportCsv = () =>
    downloadCsv(`bookings-${month}.csv`, [
      [
        "Booking",
        "Player",
        "Phone",
        "Stadium",
        "Date",
        "Time",
        "Status",
        "Total (EGP)",
        "Paid via InstaPay (EGP)",
        "At venue (EGP)",
      ],
      ...rows.map((b) => [
        `#${b.id}`,
        b.player.name,
        b.player.phone,
        b.venue.name,
        b.date,
        slotText(b.startTime, b.endTime),
        STATUS_LABEL[b.status],
        b.totalPrice,
        b.depositPaid,
        b.remaining,
      ]),
    ]);

  const monthName = MONTHS.find((m) => m.value === month).name;

  return (
    <>
      <PageHeading
        title="Bookings"
        subtitle="Bookings for your stadiums only. Check InstaPay receipts and follow every game."
      />

      <div className="flex w-full flex-col gap-[16px]">
        <div className="flex w-full flex-col gap-[20px] sm:flex-row">
          <Field label="Search  ⌄" className="min-w-0 flex-1">
            <TextInput
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by booking ID, player, phone or stadium"
            />
          </Field>
          <Field label="Game month  ⌄" className="min-w-0 flex-1">
            <SelectValue
              value={month}
              onChange={(m) => {
                setMonth(m);
                setSelectedId(null);
              }}
              options={MONTHS}
              suffix=""
            />
          </Field>
        </div>
        <div
          className="flex flex-wrap gap-[8px]"
          role="group"
          aria-label="Filter by status"
        >
          {TABS.map(([key, label]) => (
            <Badge
              key={key}
              as="button"
              type="button"
              tone={tab === key ? "blue" : "gray"}
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
            >
              {label} ({count(key)})
            </Badge>
          ))}
        </div>
      </div>

      <Card className="w-full">
        <CardTitle
          action={rows.length ? "Export CSV" : undefined}
          onAction={exportCsv}
        >
          Stadium bookings
        </CardTitle>
        <DataTable
          columns={["Booking / player", "Stadium", "Slot", "Status", "Action"]}
          empty="No bookings match these filters."
          rows={rows.map((b) => ({
            key: b.id,
            title: `#${b.id} · ${b.player.name}`,
            parts: [
              b.venue.name,
              `${dayLabel(b.date)} · ${slotText(b.startTime, b.endTime)}`,
              STATUS_LABEL[b.status],
            ],
            actions: rowActions(b),
          }))}
        />
        <p className="w-full text-[12px] text-[#64748B]">
          Showing {rows.length} of {bookings.length} {monthName} bookings
        </p>
      </Card>

      {selected && (
        <div className="flex w-full flex-col items-stretch gap-[20px] lg:flex-row lg:items-start">
          <Card className="min-w-0 flex-1">
            <CardTitle>Booking detail · #{selected.id}</CardTitle>
            <Badge tone={DETAIL_BADGE[selected.status][0]}>
              {DETAIL_BADGE[selected.status][1]}
            </Badge>
            <p className="w-full text-[21px] font-bold text-[#17243B]">
              {selected.player.name}
            </p>
            <Line label="Venue" value={selected.venue.name} />
            <Line
              label="Slot"
              value={`${dayLabel(selected.date)} · ${slotText(selected.startTime, selected.endTime)}`}
            />
            <Line label="Booking total" value={egp(selected.totalPrice)} />
            <Line
              label="Deposit paid via InstaPay"
              value={egp(selected.depositPaid)}
            />
            <Line
              label="To collect at the venue"
              value={egp(selected.remaining)}
            />
            {selected.notes && (
              <p className="w-full text-[14px] text-[#64748B]">
                Player note: “{selected.notes}”
              </p>
            )}
            {selected.reason && (
              <p className="w-full text-[14px] text-[#C0353F]">
                Reason: {selected.reason}
              </p>
            )}
            <div className="flex w-full flex-wrap gap-[12px]">
              <Button
                onClick={() => setModal({ type: "contact", booking: selected })}
              >
                Contact player
              </Button>
              <Button
                onClick={() => setModal({ type: "receipt", booking: selected })}
              >
                View InstaPay receipt
              </Button>
            </div>
          </Card>

          <Card className="min-w-0 flex-1">
            <CardTitle>Check-in information</CardTitle>
            <p className="w-full text-[14px] text-[#64748B]">
              {CHECKIN_TEXT[selected.status]}
            </p>
            <Line label="Player phone" value={selected.player.phone} />
            {selected.status === "pending" && (
              <div className="flex w-full flex-wrap gap-[12px]">
                <Button
                  variant="primary"
                  onClick={() =>
                    setModal({ type: "receipt", booking: selected })
                  }
                >
                  Review receipt
                </Button>
              </div>
            )}
          </Card>
        </div>
      )}

      {modal?.type === "contact" && (
        <ContactModal booking={modal.booking} onClose={() => setModal(null)} />
      )}
      {modal?.type === "receipt" && (
        <ReceiptModal
          booking={modal.booking}
          onClose={() => setModal(null)}
          onAccept={() =>
            run(
              () => ownerService.acceptBooking(modal.booking.id),
              `#${modal.booking.id} confirmed`,
            )
          }
          onReject={() => setModal({ type: "reject", booking: modal.booking })}
        />
      )}
      {modal?.type === "reject" && (
        <ReasonModal
          title={`Reject #${modal.booking.id}?`}
          text={`${modal.booking.player.name} will see this reason. Only reject if the deposit did not reach you.`}
          confirmLabel="Reject booking"
          onClose={() => setModal(null)}
          onConfirm={(reason) =>
            run(
              () => ownerService.rejectBooking(modal.booking.id, reason),
              `#${modal.booking.id} rejected`,
            )
          }
        />
      )}
    </>
  );
}

function Line({ label, value }) {
  return (
    <p className="w-full whitespace-pre-wrap text-[14px] text-[#17243B]">{`${label}  ·  ${value}`}</p>
  );
}

function Row({ label, value }) {
  return (
    <p className="flex justify-between gap-4 text-[14px] text-[#17243B]">
      <span className="text-[#64748B]">{label}</span>
      <span>{value}</span>
    </p>
  );
}

function ContactModal({ booking, onClose }) {
  const { name, phone, email } = booking.player;
  return (
    <Modal
      title={`Contact ${name}`}
      onClose={onClose}
      footer={<Button onClick={onClose}>Close</Button>}
    >
      <p className="text-[14px] text-[#17243B]">
        Phone ·{" "}
        <a
          className="font-bold text-[#2563EB] hover:underline"
          href={`tel:${phone}`}
        >
          {phone}
        </a>
      </p>
      <p className="text-[14px] text-[#17243B]">
        Email ·{" "}
        <a
          className="font-bold text-[#2563EB] hover:underline"
          href={`mailto:${email}?subject=${encodeURIComponent(`Booking #${booking.id}`)}`}
        >
          {email}
        </a>
      </p>
    </Modal>
  );
}

function ReceiptModal({ booking, onClose, onAccept, onReject }) {
  const [busy, setBusy] = useState(false);
  const pending = booking.status === "pending";
  const accept = async () => {
    setBusy(true);
    await onAccept();
    setBusy(false);
  };
  return (
    <Modal
      title={`InstaPay receipt · #${booking.id}`}
      onClose={onClose}
      footer={
        pending ? (
          <>
            <Button onClick={onReject}>Reject</Button>
            <Button variant="primary" disabled={busy} onClick={accept}>
              {busy ? "Accepting…" : "Accept booking"}
            </Button>
          </>
        ) : (
          <Button onClick={onClose}>Close</Button>
        )
      }
    >
      {booking.receiptUrl ? (
        <a
          href={booking.receiptUrl}
          target="_blank"
          rel="noreferrer"
          title="Open the full receipt"
        >
          <Img
            src={booking.receiptUrl}
            alt={`InstaPay receipt of booking #${booking.id}`}
            className="max-h-[320px] w-full rounded-[10px] object-contain bg-[#F5F7FB]"
          />
        </a>
      ) : (
        <p className="text-[14px] text-[#64748B]">No receipt was uploaded.</p>
      )}
      <Row label="Player" value={booking.player.name} />
      <Row label="Venue" value={booking.venue.name} />
      <Row
        label="Slot"
        value={`${dayLabel(booking.date)} · ${slotText(booking.startTime, booking.endTime)}`}
      />
      <Row label="Deposit (InstaPay)" value={egp(booking.depositPaid)} />
      <Row label="To collect at the venue" value={egp(booking.remaining)} />
      <Row label="Booking total" value={egp(booking.totalPrice)} />
      {pending && (
        <p className="text-[12px] text-[#64748B]">
          Check that the amount and the sender’s name match your InstaPay app
          before you accept.
        </p>
      )}
    </Modal>
  );
}

function ReasonModal({
  title,
  text,
  confirmLabel,
  keepLabel = "Back",
  onClose,
  onConfirm,
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (reason.trim().length < 5)
      return setError(
        "Write a reason of at least 5 characters. The player will see it.",
      );
    setBusy(true);
    await onConfirm(reason.trim());
    setBusy(false);
  };
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{keepLabel}</Button>
          <Button variant="primary" disabled={busy} onClick={submit}>
            {busy ? "Saving…" : confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-[14px] text-[#64748B]">{text}</p>
      <Field label="Reason" error={error}>
        <TextArea
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setError("");
          }}
        />
      </Field>
    </Modal>
  );
}
