import Image from "next/image";
import Link from "next/link";
import logo from "@/assets/logo.png";
import { site } from "@/lib/site";

export function Wordmark() {
  return (
    <Link href="/" className="inline-flex min-h-11 items-center">
      <Image src={logo} alt={`${site.shortName}, home`} loading="eager" sizes="132px" className="h-14 w-auto" />
    </Link>
  );
}
