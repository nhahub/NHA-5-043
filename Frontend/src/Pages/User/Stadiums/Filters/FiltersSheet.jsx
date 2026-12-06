import { useState } from "react";
import FilterControls from "./FilterControls.jsx";
import Button from "../../../../Components/Button.jsx";

import filtersIcon from "../../../../assets/icons/filter.svg";
import closeIcon from "../../../../assets/icons/close.png";

export default function FiltersSheet({ filters, chips, onChange, onReset, onRemoveChip }) 
{
  const [open, setOpen] = useState(false);

  return (
    <div className="lg:hidden">
      <Button
        title={`Filters${chips.length ? ` (${chips.length})` : ""}`}
        image={filtersIcon}
        imageClass="size-[18px]"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        others="h-[44px] rounded-[12px] border border-[#2563EB] bg-[#EFF6FF] px-[20px] text-[15px] font-bold text-[#17243B]"
      />

      {chips.length > 0 && (
        <div className="mt-[12px] flex gap-[8px] overflow-x-auto pb-[4px]">
          {chips.map((c) => (
            <Button
              key={`${c.key}-${c.value ?? c.label}`}
              title={c.label}
              image={closeIcon}
              imageClass="size-[12px]"
              onClick={() => onRemoveChip(c)}
              aria-label={`Remove ${c.label}`}
              others="shrink-0 flex-row-reverse rounded-full border border-[#2563EB] bg-[#EFF6FF] px-[14px] py-[6px] text-[14px] font-bold text-[#17243B]"
            />
          ))}
        </div>
      )}

      {open && (
        <>
          <div
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 bg-black/40"
          />

          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Filters"
            className="fixed inset-x-0 bottom-0 z-50 flex max-h-[88vh] flex-col rounded-t-[24px] bg-white shadow-[0_-8px_30px_rgba(0,0,0,0.15)]"
          >
            <div className="mx-auto mt-[10px] h-[4px] w-[40px] rounded-full bg-[#CBD5E1]" />

            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-[20px] py-[14px]">
              <h2 className="text-[22px] font-bold text-[#17243B]">Filters</h2>
              <Button
                image={closeIcon}
                imageClass="size-[18px]"
                onClick={() => setOpen(false)}
                aria-label="Close filters"
              />
            </div>

            <div className="flex-1 overflow-y-auto px-[20px] pb-[16px]">
              <FilterControls filters={filters} onChange={onChange} />
            </div>

            <div className="flex gap-[12px] border-t border-[#E2E8F0] px-[20px] py-[12px]">
              <Button
                title="Reset"
                onClick={onReset}
                others="h-[46px]  w-full justify-center rounded-[10px] border border-[#E2E8F0] bg-[#2563EB] px-[20px] text-[14px] font-bold text-white"
              /> 
            </div>
          </aside>
        </>
      )}
    </div>
  );
}
