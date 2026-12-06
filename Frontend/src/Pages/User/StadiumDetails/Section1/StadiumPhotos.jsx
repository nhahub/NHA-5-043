import { useRef, useState } from "react";
import Button from "../../../../Components/Button.jsx";

import heartFilled from "../../../../assets/icons/heart.svg";
import heartOutline from "../../../../assets/icons/empty_heart.svg";

export default function StadiumPhotos({ name, images, isFavorite, onToggleFavorite,}) {
  const [activePhoto, setActivePhoto] = useState(0);
  const trackRef = useRef(null);

  const displayPhoto = Math.min(activePhoto, images.length - 1);

  const handleTrackScroll = () => {
    const el = trackRef.current;
    if (!el || !el.clientWidth) return;
    setActivePhoto(Math.round(el.scrollLeft / el.clientWidth));
  };

  return (
    <div>
      <div className="relative md:hidden">
        <div
          ref={trackRef}
          onScroll={handleTrackScroll}
          role="group"
          aria-label={`Photos of ${name}`}
          className="flex snap-x snap-mandatory overflow-x-auto rounded-[20px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {images.map((src, i) => (
            <img
              key={i}
              src={src}
              alt={`${name} photo ${i + 1} of ${images.length}`}
              className="aspect-[4/3] w-full shrink-0 snap-center object-cover"
            />
          ))}
        </div>

        <Button
          type="button"
          onClick={onToggleFavorite}
          image={isFavorite ? heartFilled : heartOutline}
          imageClass="size-[20px] object-contain"
          aria-label={isFavorite ? "Remove from favorites" : "Add to favorites"}
          aria-pressed={isFavorite}
          others="absolute right-[12px] top-[12px] size-[40px] justify-center rounded-full bg-white"
        />

        <div className="pointer-events-none absolute inset-x-0 bottom-[12px] flex items-center justify-center gap-[8px]">
          {images.map((_, i) => (
            <span
              key={i}
              className={`h-[8px] rounded-full shadow-[0_0_4px_rgba(0,0,0,0.35)] transition-all ${
                i === displayPhoto ? "w-[24px] bg-white" : "w-[8px] bg-white/60"
              }`}
            />
          ))}
        </div>
      </div>

      <div className="hidden md:block">
        <img
          src={images[displayPhoto]}
          alt={`${name} photo ${displayPhoto + 1}`}
          className="aspect-[2/1] w-full rounded-[20px] object-cover lg:aspect-[18/5]"
        />
        <div className="mt-[12px] grid grid-cols-5 gap-[12px] lg:gap-[16px]">
          {images.map((src, i) => (
            <Button
              key={i}
              type="button"
              onClick={() => setActivePhoto(i)}
              aria-label={`Show photo ${i + 1}`}
              aria-pressed={i === displayPhoto}
              className={`overflow-hidden rounded-[12px] ${
                i === displayPhoto ? "ring-[3px] ring-[#2563EB]" : ""
              }`}
              title={<img
                src={src}
                alt=""
                className="aspect-[3/2] w-full object-cover"
              />}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
