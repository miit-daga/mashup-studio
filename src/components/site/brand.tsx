import Image from "next/image";
import Link from "next/link";

/** The logo and name, linking home. The name is a proper noun: never translated. */
export function Brand({
  size = 24,
  className = "",
}: {
  readonly size?: 20 | 24;
  readonly className?: string;
}) {
  return (
    <Link
      href="/"
      translate="no"
      className={`inline-flex h-9 items-center gap-2 rounded-pill text-title-4 no-underline ${className}`}
    >
      <Image src="/favicon.svg" alt="" width={size} height={size} unoptimized />
      <span>Mashup Studio</span>
    </Link>
  );
}
