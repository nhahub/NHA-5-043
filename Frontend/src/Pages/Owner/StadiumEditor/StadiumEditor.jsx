import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Upload, X } from 'lucide-react';
import { useOwnerData } from '../../../Context/Owner/OwnerDataContext.js';
import useLoad from '../../../Hooks/useLoad.js';
import * as ownerService from '../../../services/ownerService.js';
import {
  durationOptions,
  facilityOptions,
  pitchSizeOptions,
  sportLabel,
  sportOptions,
  surfaceOptions,
  timeOptions,
} from '../../../api/catalog.js';
import StadiumCard from '../components/StadiumCard.jsx';
import { Badge, Button, Card, CardTitle, Field, Img, Modal, Muted, PageHeading, PageStatus, SelectValue, TextArea, TextInput } from '../components/ui.jsx';
import { useToast } from '../../../Context/Owner/ToastContext.js';
import { cx } from '../../../utils/ownerUtils.js';

const BLANK = {
  name: '', sportCategory: 'football', pitchSize: 'five_a_side', surface: 'artificial_turf', description: '',
  hourlyPrice: '', bookingDuration: '60', city: '', neighborhood: '', streetAddress: '', contactPhone: '',
  latitude: '', longitude: '', instapayAddress: '', facilities: [], openingTime: '16:00', closingTime: '00:00',
};
const STATUS_NAME = { active: 'Active', pending: 'Pending', paused: 'Paused', rejected: 'Not approved' };
const STATUS_BADGE = {
  active: ['green', 'Active & approved'],
  pending: ['blue', 'Pending approval'],
  paused: ['gray', 'Paused'],
  rejected: ['red', 'Not approved'],
};
const LOCATION_FIELDS = ['city', 'neighborhood', 'streetAddress', 'latitude', 'longitude'];
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_PHOTO_MB = 5;
const MAX_PHOTOS = 10;
const EGYPT_MOBILE = /^(\+?20|0)?1[0125]\d{8}$/;

function toForm(venue) {
  const form = {};
  for (const key of Object.keys(BLANK)) form[key] = venue[key] ?? BLANK[key];
  form.hourlyPrice = String(venue.hourlyPrice);
  form.bookingDuration = String(venue.bookingDuration);
  form.latitude = venue.latitude ?? '';
  form.longitude = venue.longitude ?? '';
  return form;
}

function toBody(f) {
  const body = {
    ...f,
    contactPhone: f.contactPhone.replace(/[\s-]/g, ''),
    hourlyPrice: Number(f.hourlyPrice),
    bookingDuration: Number(f.bookingDuration),
  };
  for (const key of ['latitude', 'longitude', 'instapayAddress']) {
    if (body[key] === '') delete body[key];
    else if (key !== 'instapayAddress') body[key] = Number(body[key]);
  }
  return body;
}

function validate(f) {
  const e = {};
  const len = (value, min, max) => value.trim().length >= min && value.trim().length <= max;
  if (!len(f.name, 2, 60)) e.name = 'Enter a name of 2 to 60 characters.';
  if (!len(f.description, 10, 1000)) e.description = 'Describe the stadium in 10 to 1000 characters.';
  if (!/^\d+$/.test(f.hourlyPrice) || Number(f.hourlyPrice) < 1 || Number(f.hourlyPrice) > 100000) e.hourlyPrice = 'Enter a whole price between 1 and 100000.';
  if (!len(f.city, 2, 50)) e.city = 'Enter the city.';
  if (!len(f.neighborhood, 2, 50)) e.neighborhood = 'Enter the neighborhood.';
  if (!len(f.streetAddress, 5, 150)) e.streetAddress = 'Enter the street address (at least 5 characters).';
  if (!EGYPT_MOBILE.test(f.contactPhone.replace(/[\s-]/g, ''))) e.contactPhone = 'Enter an Egyptian mobile number, e.g. 01012345678.';
  if (!len(f.instapayAddress, 3, 100)) e.instapayAddress = 'Enter the InstaPay address or phone players send the deposit to.';
  const lat = String(f.latitude).trim();
  const lng = String(f.longitude).trim();
  if (Boolean(lat) !== Boolean(lng)) e.location = 'Enter both latitude and longitude, or leave both empty.';
  else if (lat && !(Math.abs(Number(lat)) <= 90 && Math.abs(Number(lng)) <= 180)) e.location = 'Latitude must be -90 to 90 and longitude -180 to 180.';
  if (f.openingTime === f.closingTime) e.hours = 'Opening and closing time must be different.';
  return e;
}

function checkFiles(fileList, room) {
  const files = [];
  let problem = '';
  for (const file of Array.from(fileList ?? [])) {
    if (!PHOTO_TYPES.includes(file.type)) problem = 'Only JPG, PNG or WebP photos can be uploaded.';
    else if (file.size > MAX_PHOTO_MB * 1024 * 1024) problem = `Each photo must be ${MAX_PHOTO_MB} MB or smaller.`;
    else files.push(file);
  }
  if (files.length > room) {
    problem = `A stadium can have ${MAX_PHOTOS} photos. You can add ${Math.max(room, 0)} more.`;
    files.length = Math.max(room, 0);
  }
  return { files, problem };
}

export default function StadiumEditor({ mode = 'edit' }) {
  const { id } = useParams();
  const { stadiums } = useOwnerData();
  if (mode === 'new') return <EditorForm key="new" />;
  if (!id) return <Navigate replace to={stadiums[0] ? `/owner/stadium-editor/${stadiums[0].id}` : '/owner/stadium-editor/new'} />;
  return <EditStadium key={id} id={id} />;
}

function EditStadium({ id }) {
  const load = useCallback(() => ownerService.getStadium(id), [id]);
  const { data: venue, error, reload } = useLoad(load);
  if (!venue) return <PageStatus error={error} onRetry={reload} />;
  return <EditorForm key={venue.updatedAt} venue={venue} reloadVenue={reload} />;
}

function EditorForm({ venue, reloadVenue }) {
  const { owner, stadiums, refresh, setStadiumStatus } = useOwnerData();
  const navigate = useNavigate();
  const toast = useToast();
  const fileRef = useRef(null);
  const isNew = !venue;
  const status = venue?.status;

  const [initial] = useState(() => (venue ? toForm(venue) : BLANK));
  const [f, setF] = useState(initial);
  const [newPhotos, setNewPhotos] = useState([]);
  const [errors, setErrors] = useState({});
  const [photoError, setPhotoError] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const [confirmPause, setConfirmPause] = useState(false);

  const previewUrls = useRef([]);
  useEffect(() => {
    const urls = previewUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const set = (key) => (value) => setF((p) => ({ ...p, [key]: value }));
  const onText = (key) => (e) => set(key)(e.target.value);
  const [badgeTone, badgeLabel] = isNew ? ['gray', 'New listing'] : STATUS_BADGE[status];
  const photos = isNew ? newPhotos.map((p, i) => ({ id: i, imageUrl: p.url })) : venue.photos;

  const onSave = async () => {
    const e = validate(f);
    if (isNew && newPhotos.length === 0) e.photos = 'Add at least one photo.';
    setErrors(e);
    if (Object.keys(e).length) return toast('Check the highlighted fields.', 'error');

    setBusy(true);
    try {
      if (isNew) {
        await ownerService.createStadium(toBody(f), newPhotos.map((p) => p.file));
        toast('Stadium submitted. It stays pending until an admin approves it.');
        refresh();
        navigate('/owner/stadiums');
        return;
      }
      const body = toBody(f);
      const before = toBody(initial);
      const changes = Object.fromEntries(Object.entries(body).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(before[k])));
      if (Object.keys(changes).length === 0) return toast('Nothing changed yet.', 'info');
      await ownerService.updateStadium(venue.id, changes);
      const review = status === 'rejected' || (status !== 'pending' && LOCATION_FIELDS.some((k) => k in changes));
      toast(review ? 'Saved and sent to the admin for review.' : 'Changes saved');
      refresh();
      reloadVenue();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const onFiles = async (e) => {
    const { files, problem } = checkFiles(e.target.files, MAX_PHOTOS - photos.length);
    e.target.value = '';
    setPhotoError(problem);
    if (!files.length) return;
    if (isNew) {
      const added = files.map((file) => ({ file, url: URL.createObjectURL(file) }));
      previewUrls.current.push(...added.map((p) => p.url));
      setNewPhotos((p) => [...p, ...added]);
      setErrors((p) => ({ ...p, photos: undefined }));
      return;
    }
    setBusy(true);
    try {
      await ownerService.addPhotos(venue.id, files);
      toast(files.length > 1 ? 'Photos added' : 'Photo added');
      refresh();
      reloadVenue();
    } catch (err) {
      setPhotoError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const removePhoto = async (photo) => {
    if (isNew) return setNewPhotos((p) => p.filter((_, i) => i !== photo.id));
    setBusy(true);
    try {
      await ownerService.deletePhoto(venue.id, photo.id);
      toast('Photo removed');
      refresh();
      reloadVenue();
    } catch (err) {
      setPhotoError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const makeCover = (photo) =>
    setNewPhotos((p) => [p[photo.id], ...p.filter((_, i) => i !== photo.id)]);

  const toggleFacility = (value) =>
    setF((p) => ({ ...p, facilities: p.facilities.includes(value) ? p.facilities.filter((x) => x !== value) : [...p.facilities, value] }));

  const changeStatus = async (next) => {
    try {
      await setStadiumStatus(venue.id, next);
      toast(next === 'paused' ? `${venue.name} is paused` : `${venue.name} is active again`);
      reloadVenue();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const [cover, ...others] = photos;

  const isDirty = JSON.stringify(f) !== JSON.stringify(initial) || newPhotos.length > 0;

  const goTo = (target) => {
    if (target === (isNew ? 'new' : String(venue.id))) return;
    if (isDirty && !window.confirm('You have unsaved changes. Leave this stadium without saving?')) return;
    navigate(`/owner/stadium-editor/${target}`);
  };
  const pickerOptions = [
    ...stadiums.map((s) => ({ value: String(s.id), label: `${s.name} · ${STATUS_NAME[s.status] ?? s.status}` })),
    { value: 'new', label: '+ Add a new stadium' },
  ];

  return (
    <>
      <PageHeading
        title="Add / edit stadium"
        subtitle={
          isNew
            ? 'Add the details players will see. New venues stay pending until an admin approves them.'
            : `Editing ${venue.name} · Last saved ${new Date(venue.updatedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}`
        }
        action={
          stadiums.length > 0 && (
            <label className="flex w-full shrink-0 flex-col gap-[6px] sm:w-[300px]">
              <span className="text-[12px] font-bold text-[#64748B]">Choose a stadium to edit</span>
              <SelectValue
                value={isNew ? 'new' : String(venue.id)}
                onChange={goTo}
                options={pickerOptions}
                aria-label="Choose a stadium to edit"
                className="w-full truncate rounded-[10px] border border-[#E2E8F0] bg-white px-[14px] py-[10px] text-[14px] font-bold text-[#17243B]"
              />
            </label>
          )
        }
      />

      <div className="flex w-full flex-col items-stretch gap-[24px] xl:flex-row xl:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-[24px]">
          <Card className="w-full">
            <CardTitle>Basic information</CardTitle>
            <Field label="Stadium name" error={errors.name} className="w-full">
              <TextInput value={f.name} onChange={onText('name')} />
            </Field>
            <div className="flex w-full flex-col gap-[20px] sm:flex-row">
              <Field label="Sport category" className="min-w-0 flex-1">
                <SelectValue value={f.sportCategory} onChange={set('sportCategory')} options={sportOptions} />
              </Field>
              <Field label="Pitch size" className="min-w-0 flex-1">
                <SelectValue value={f.pitchSize} onChange={set('pitchSize')} options={pitchSizeOptions} />
              </Field>
              <Field label="Surface" className="min-w-0 flex-1">
                <SelectValue value={f.surface} onChange={set('surface')} options={surfaceOptions} />
              </Field>
            </div>
            <Field label="Description" error={errors.description} className="w-full">
              <TextArea value={f.description} onChange={onText('description')} />
            </Field>
            <div className="flex w-full flex-col gap-[20px] sm:flex-row">
              <Field label="Hourly price (EGP)" error={errors.hourlyPrice} className="min-w-0 flex-1">
                <TextInput inputMode="numeric" value={f.hourlyPrice} onChange={onText('hourlyPrice')} />
              </Field>
              <Field label="Booking duration" className="min-w-0 flex-1">
                <SelectValue value={f.bookingDuration} onChange={set('bookingDuration')} options={durationOptions} />
              </Field>
            </div>
          </Card>

          <Card className="w-full">
            <CardTitle>Location & contact</CardTitle>
            <div className="flex w-full flex-col gap-[20px] sm:flex-row">
              <Field label="City" error={errors.city} className="min-w-0 flex-1">
                <TextInput value={f.city} onChange={onText('city')} />
              </Field>
              <Field label="Neighborhood" error={errors.neighborhood} className="min-w-0 flex-1">
                <TextInput value={f.neighborhood} onChange={onText('neighborhood')} />
              </Field>
            </div>
            <Field label="Street address" error={errors.streetAddress} className="w-full">
              <TextInput value={f.streetAddress} onChange={onText('streetAddress')} />
            </Field>
            <Field label="Venue contact" error={errors.contactPhone} className="w-full">
              <TextInput type="tel" value={f.contactPhone} onChange={onText('contactPhone')} placeholder="01012345678" />
            </Field>
            <Field as="div" label="Map location (optional)" error={errors.location} className="w-full">
              <span className="flex w-full gap-[12px]">
                <TextInput inputMode="decimal" aria-label="Latitude" value={f.latitude} onChange={onText('latitude')} placeholder="Latitude, e.g. 30.0444" />
                <TextInput inputMode="decimal" aria-label="Longitude" value={f.longitude} onChange={onText('longitude')} placeholder="Longitude, e.g. 31.2357" />
              </span>
              <span className="w-full text-[11px] text-[#64748B]">In Google Maps, right-click your entrance and copy the two numbers.</span>
            </Field>
          </Card>

          <Card className="w-full">
            <CardTitle>Payment</CardTitle>
            <Field label="InstaPay address" error={errors.instapayAddress} className="w-full">
              <TextInput value={f.instapayAddress} onChange={onText('instapayAddress')} placeholder="yourname@instapay or 01012345678" />
              <span className="w-full text-[11px] text-[#64748B]">Players send the booking deposit here and upload the receipt. The rest is paid at the venue.</span>
            </Field>
          </Card>

          <Card className="w-full">
            <CardTitle>Facilities</CardTitle>
            <div className="flex flex-wrap gap-[10px]" role="group" aria-label="Facilities">
              {facilityOptions.map(({ value, label }) => {
                const on = f.facilities.includes(value);
                return (
                  <Badge key={value} as="button" type="button" tone={on ? 'blue' : 'gray'} aria-pressed={on} onClick={() => toggleFacility(value)}>
                    {on ? '✓ ' : ''}
                    {label}
                  </Badge>
                );
              })}
            </div>
            <div className="flex w-full flex-col gap-[20px] sm:flex-row">
              <Field label="Opening time" error={errors.hours} className="min-w-0 flex-1">
                <SelectValue value={f.openingTime} onChange={set('openingTime')} options={timeOptions} suffix="" />
              </Field>
              <Field label="Closing time" className="min-w-0 flex-1">
                <SelectValue value={f.closingTime} onChange={set('closingTime')} options={timeOptions} suffix="" />
              </Field>
            </div>
          </Card>
        </div>

        <div className="flex w-full shrink-0 flex-col gap-[24px] xl:w-[330px]">
          <Card className="w-full">
            <CardTitle>Stadium photos</CardTitle>
            <Muted>
              {photos.length} {photos.length === 1 ? 'image' : 'images'} · The first image is your cover
              {isNew && photos.length > 1 && ' · Pick another one with "Make cover"'}
            </Muted>
            {cover ? (
              <Photo key={isNew ? cover.imageUrl : cover.id} photo={cover} alt="Cover photo" className="h-[190px] w-full" onRemove={photos.length > 1 || isNew ? removePhoto : null} disabled={busy} />
            ) : (
              <div className="flex h-[190px] w-full items-center justify-center rounded-[16px] bg-[#F5F7FB] text-[13px] text-[#64748B]">No photos yet</div>
            )}
            {others.length > 0 && (
              <div className="grid w-full grid-cols-3 gap-[12px]">
                {others.map((photo, i) => (
                  <Photo
                    key={isNew ? photo.imageUrl : photo.id}
                    photo={photo}
                    alt={`Photo ${i + 2}`}
                    className="h-[85px] w-full"
                    onRemove={removePhoto}
                    onMakeCover={isNew ? makeCover : null}
                    disabled={busy}
                  />
                ))}
              </div>
            )}
            <input ref={fileRef} type="file" accept={PHOTO_TYPES.join(',')} multiple hidden onChange={onFiles} />
            <Button className="w-full" disabled={busy || photos.length >= MAX_PHOTOS} onClick={() => fileRef.current?.click()}>
              <Upload size={18} strokeWidth={1.75} />
              Upload photos
            </Button>
            {(photoError || errors.photos) && (
              <p role="alert" className="w-full text-[12px] text-[#C0353F]">{photoError || errors.photos}</p>
            )}
            <p className="w-full text-[12px] text-[#64748B]">
              JPG, PNG or WebP · Up to {MAX_PHOTO_MB} MB each · Up to {MAX_PHOTOS} photos{!isNew && ' · Changes are saved right away'}
            </p>
          </Card>

          <Card className="w-full">
            <CardTitle>Publishing</CardTitle>
            <Badge tone={badgeTone}>{badgeLabel}</Badge>
            {status === 'rejected' && venue.rejectionReason && <p className="w-full text-[13px] text-[#C0353F]">Reason: {venue.rejectionReason}</p>}
            <Muted>Owner: {owner.name}. Changing the location (or saving a rejected stadium) sends it to the admin again.</Muted>
            <Button variant="primary" className="w-full" disabled={busy} onClick={onSave}>
              {busy ? 'Saving…' : isNew || status === 'rejected' ? 'Submit for approval' : 'Save changes'}
            </Button>
            <Button className="w-full" onClick={() => setPreview(true)}>Preview listing</Button>
            {(status === 'active' || status === 'paused') && (
              <button
                type="button"
                onClick={() => (status === 'paused' ? changeStatus('active') : setConfirmPause(true))}
                className={cx('w-full text-left text-[12px] text-[#C0353F] hover:underline')}
              >
                {status === 'paused' ? 'Resume this stadium' : 'Pause this stadium'}
              </button>
            )}
          </Card>

          {!isNew && (
            <button
              type="button"
              onClick={() => goTo('new')}
              className="w-full rounded-[10px] bg-[#EFF6FF] p-[18px] text-left text-[13px] text-[#17243B] transition-colors hover:bg-[#DBEAFE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40"
            >
              <span className="mb-[16px] block font-bold text-[#2563EB]">Adding a new stadium? →</span>
              <span className="block">Click here to open an empty form. New venues stay pending until an admin approves them.</span>
            </button>
          )}
        </div>
      </div>

      {preview && (
        <Modal title="Listing preview" onClose={() => setPreview(false)} footer={<Button onClick={() => setPreview(false)}>Close</Button>}>
          <StadiumCard
            readOnly
            stadium={{
              name: f.name || 'Your stadium name',
              sport: sportLabel(f.sportCategory),
              neighborhood: f.neighborhood,
              city: f.city,
              price: Number(f.hourlyPrice) || 0,
              status: isNew ? 'pending' : status,
              rating: venue?.rating ?? 0,
              reviews: venue?.reviewsCount ?? 0,
              cardImage: cover?.imageUrl,
            }}
          />
        </Modal>
      )}

      {confirmPause && (
        <Modal
          title={`Pause ${venue.name}?`}
          onClose={() => setConfirmPause(false)}
          footer={
            <>
              <Button onClick={() => setConfirmPause(false)}>Keep active</Button>
              <Button
                variant="primary"
                onClick={async () => {
                  setConfirmPause(false);
                  await changeStatus('paused');
                }}
              >
                Pause stadium
              </Button>
            </>
          }
        >
          <p className="text-[14px] text-[#64748B]">Players won’t be able to book new games here until you resume it. Confirmed bookings stay protected.</p>
        </Modal>
      )}
    </>
  );
}

function Photo({ photo, alt, className, onRemove, onMakeCover, disabled }) {
  return (
    <div className="relative">
      <Img src={photo.imageUrl} alt={alt} className={cx('rounded-[16px] object-cover', className)} />
      {onRemove && (
        <button
          type="button"
          disabled={disabled}
          aria-label={`Remove ${alt.toLowerCase()}`}
          onClick={() => onRemove(photo)}
          className="absolute right-[6px] top-[6px] flex size-[24px] items-center justify-center rounded-full bg-white text-[#17243B] shadow disabled:opacity-50"
        >
          <X size={14} />
        </button>
      )}
      {onMakeCover && (
        <button
          type="button"
          disabled={disabled}
          onClick={() => onMakeCover(photo)}
          className="absolute inset-x-[6px] bottom-[6px] rounded-[8px] bg-white/90 py-[2px] text-[11px] font-bold text-[#2563EB] shadow hover:bg-white disabled:opacity-50"
        >
          Make cover
        </button>
      )}
    </div>
  );
}
