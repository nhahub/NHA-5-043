import StarRating from "../../../../Components/StarRating.jsx";
import SelectField from "../../../../Components/Fields/SelectField.jsx";
import CheckboxField from "../../../../Components/Fields/CheckboxField.jsx";
import { toggleIn } from "./filterData.jsx";

import { sportsList, facilitiesList, PRICE_MIN, PRICE_MAX, PRICE_STEP } from "../../../../api/catalog.js";
import { egyptLocations } from "../../../../Data/locationData.js";

function CheckGroup({ title, options, selected, onToggle }) {
  return (
    <div>
      <h4 className="mb-[8px] text-[15px] font-bold text-[#17243B]">{title}</h4>
      <div className="flex flex-col gap-[8px]">
        {options.map((o) => (
          <CheckboxField
            key={o}
            checked={selected.includes(o)}
            onChange={() => onToggle(o)}
            labelClassName="flex cursor-pointer items-center gap-[10px] text-[14px] text-[#17243B]"
          >
            {o}
          </CheckboxField>
        ))}
      </div>
    </div>
  );
}

function PriceSlider({ value, onChange }) {
  const [min, max] = value;
  const pct = (v) => ((v - PRICE_MIN) / (PRICE_MAX - PRICE_MIN)) * 100;

  return (
    <div>
      <h4 className="text-[15px] font-bold text-[#17243B]">Price per hour</h4>
      <p className="mt-[6px] text-[14px] font-bold text-[#2563EB]">
        EGP {min.toLocaleString()} — EGP {max.toLocaleString()}
        {max >= PRICE_MAX ? "+" : ""}
      </p>

      <div className="relative mt-[14px] h-[18px]">
        <div className="absolute left-0 right-0 top-1/2 h-[4px] -translate-y-1/2 rounded-full bg-[#E2E8F0]" />
        <div
          className="absolute top-1/2 h-[4px] -translate-y-1/2 rounded-full bg-[#2563EB]"
          style={{ left: `${pct(min)}%`, width: `${pct(max) - pct(min)}%` }}
        />
        <input
          type="range"
          aria-label="Minimum price"
          min={PRICE_MIN}
          max={PRICE_MAX}
          step={PRICE_STEP}
          value={min}
          onChange={(e) =>
            onChange([Math.min(Number(e.target.value), max - PRICE_STEP), max])
          }
          className="range-thumb"
        />
        <input
          type="range"
          aria-label="Maximum price"
          min={PRICE_MIN}
          max={PRICE_MAX}
          step={PRICE_STEP}
          value={max}
          onChange={(e) =>
            onChange([min, Math.max(Number(e.target.value), min + PRICE_STEP)])
          }
          className="range-thumb"
        />
      </div>

      <div className="mt-[8px] flex justify-between text-[12px] text-[#64748B]">
        <span>EGP {PRICE_MIN}</span>
        <span>EGP {PRICE_MAX.toLocaleString()}</span>
      </div>
    </div>
  );
}


export default function FilterControls({ filters, onChange }) {
  const governorates = Object.keys(egyptLocations);
  const neighborhoods = filters.city ? egyptLocations[filters.city] : [];

  return (
    <>
      <div className="mt-[16px] flex flex-col gap-[12px]">
        <SelectField
          label="Governorate"
          variant="compact"
          value={filters.city}
          onChange={(e) => onChange({ city: e.target.value, area: "" })}
        >
          <option value="">All governorates</option>
          {governorates.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </SelectField>

        <SelectField
          label="Neighborhood"
          variant="compact"
          value={filters.area}
          disabled={!filters.city}
          onChange={(e) => onChange({ area: e.target.value })}
        >
          <option value="">
            {filters.city ? "All neighborhoods" : "Select a governorate first"}
          </option>
          {neighborhoods.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </SelectField>
      </div>

      <div className="mt-[20px] flex flex-col gap-[22px]">
        <CheckGroup
          title="Sport"
          options={sportsList}
          selected={filters.sports}
          onToggle={(v) => onChange({ sports: toggleIn(filters.sports, v) })}
        />
        <PriceSlider
          value={filters.priceRange}
          onChange={(v) => onChange({ priceRange: v })}
        />
        <div>
          <h4 className="mb-[8px] text-[15px] font-bold text-[#17243B]">
            Minimum rating
          </h4>
          <StarRating
            value={filters.minRating}
            onChange={(v) => onChange({ minRating: v })}
            allowClear
            labelSuffix="stars and up"
          />
        </div>
        <CheckGroup
          title="Facilities"
          options={facilitiesList}
          selected={filters.facilities}
          onToggle={(v) =>
            onChange({ facilities: toggleIn(filters.facilities, v) })
          }
        />
      </div>
    </>
  );
}