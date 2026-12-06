import FilterControls from "./FilterControls.jsx";
import Button from "../../../../Components/Button.jsx";

export default function FiltersSidebar({ filters, onChange, onReset })
 {
  return (
    <aside className="hidden rounded-[20px] border border-[#E2E8F0] bg-white p-[20px] lg:block">
      <div className="flex items-center justify-between">
        <h2 className="text-[22px] font-bold text-[#17243B]">Filters</h2>
        <Button
          title="Reset"
          onClick={onReset}
          others="text-[14px] font-bold text-[#2563EB] hover:underline"
        />
      </div>

      <FilterControls filters={filters} onChange={onChange} />

    </aside>
  );
}
