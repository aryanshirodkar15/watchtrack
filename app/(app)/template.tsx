// A template re-mounts on every navigation (a layout does not), so each
// page settles in with the same short fade-and-rise used for reveals.
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
