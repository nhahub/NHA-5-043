export default function ProfileCard({ id, children }) {
  return (
    <section
      id={id}
      className="bg-white rounded-[24px] border border-[#E2E8F0] p-[20px] sm:p-[32px] scroll-mt-[112px]"
    >
      {children}
    </section>
  );
}
