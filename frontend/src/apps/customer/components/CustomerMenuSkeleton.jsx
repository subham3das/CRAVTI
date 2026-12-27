/**
 * Layout-shift-free skeleton loader matching the redesigned Customer QR Menu geometry.
 */
export const CustomerMenuSkeleton = () => (
  <div
    className="w-full max-w-md sm:max-w-2xl md:max-w-4xl xl:max-w-6xl mx-auto min-h-screen bg-[#F8FAFC] flex flex-col overflow-x-hidden"
    aria-busy="true"
    aria-label="Loading restaurant menu"
  >
    {/* Hero Banner Skeleton */}
    <div className="relative h-60 sm:h-72 w-full bg-slate-200 animate-pulse rounded-b-[28px] overflow-hidden">
      <div className="absolute top-4 left-4 right-4 flex items-center justify-between">
        <div className="h-7 w-24 rounded-full bg-white/50" />
        <div className="h-7 w-20 rounded-full bg-white/50" />
      </div>
      <div className="absolute bottom-5 left-4 right-4 flex items-end gap-3.5">
        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white/60 shrink-0" />
        <div className="flex-1 space-y-2 pb-1">
          <div className="h-5 w-48 sm:w-64 rounded-lg bg-white/60" />
          <div className="h-3.5 w-36 rounded-md bg-white/45" />
          <div className="flex gap-2 pt-0.5">
            <div className="h-5 w-16 rounded-full bg-white/45" />
            <div className="h-5 w-20 rounded-full bg-white/45" />
            <div className="h-5 w-20 rounded-full bg-white/45" />
          </div>
        </div>
      </div>
    </div>

    {/* Search + Categories Header Skeleton */}
    <div className="bg-white px-4 pt-4 pb-3 border-b border-slate-100 space-y-3">
      <div className="flex gap-2">
        <div className="h-11 flex-1 rounded-2xl bg-slate-100 animate-pulse" />
        <div className="h-11 w-11 rounded-2xl bg-slate-100 animate-pulse shrink-0" />
      </div>
      <div className="flex gap-2 overflow-hidden">
        {[80, 96, 76, 108, 84].map((w, i) => (
          <div
            key={i}
            style={{ width: w }}
            className="h-9 rounded-full bg-slate-100 animate-pulse shrink-0"
          />
        ))}
      </div>
    </div>

    {/* Menu Cards Grid Skeleton */}
    <div className="p-4 space-y-5 flex-1">
      <div className="flex items-center justify-between">
        <div className="h-4 w-36 rounded bg-slate-200 animate-pulse" />
        <div className="h-3.5 w-14 rounded bg-slate-100 animate-pulse" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="bg-white rounded-2xl p-4 border border-slate-100 flex gap-3.5 shadow-2xs"
          >
            <div className="flex-1 flex flex-col justify-between space-y-3">
              <div className="space-y-2">
                <div className="flex gap-1.5">
                  <div className="w-4 h-4 rounded-sm bg-slate-200 animate-pulse" />
                  <div className="h-4 w-16 rounded-full bg-slate-100 animate-pulse" />
                </div>
                <div className="h-4 w-3/4 rounded bg-slate-200 animate-pulse" />
                <div className="h-3 w-full rounded bg-slate-100 animate-pulse" />
                <div className="h-3 w-2/3 rounded bg-slate-100 animate-pulse" />
              </div>
              <div className="flex items-center justify-between pt-1">
                <div className="h-5 w-16 rounded bg-slate-200 animate-pulse" />
                <div className="h-3 w-10 rounded bg-slate-100 animate-pulse" />
              </div>
            </div>

            <div className="w-28 shrink-0 flex flex-col items-center">
              <div className="w-28 h-28 rounded-2xl bg-slate-200 animate-pulse" />
              <div className="w-20 h-8 rounded-xl bg-slate-100 border border-slate-200/70 -mt-3 animate-pulse" />
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

export default CustomerMenuSkeleton;
