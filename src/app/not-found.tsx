import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto my-20 max-w-lg text-center">
      <p className="display text-8xl font-extrabold">4<span className="text-coral">0</span>4</p>
      <p className="hand mt-2 text-3xl">this page fell out of the journal…</p>
      <Link href="/" className="btn btn-sun mt-6">Back to the overview</Link>
    </div>
  );
}
