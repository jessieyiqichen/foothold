/** A block that stands where content will be while it loads (user, 2026-12-01: a line of "Loading" read as rigid).
 *  Give it its size with `className` (`h-4 w-40`); it holds still for people who ask for less motion. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <span aria-hidden="true" className={`block animate-pulse bg-wash motion-reduce:animate-none ${className}`} />;
}
