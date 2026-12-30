import Image from "next/image";
import { mediaUrl } from "@/lib/content";

type Props = { item: { image_path: string | null; image_alt: string | null }; preload?: boolean };

export function ContentImage({ item, preload }: Props) {
  if (!item.image_path) return null;
  return (
    <div className="photo-frame relative aspect-3/2 w-full overflow-hidden bg-card">
      <Image
        src={mediaUrl(item.image_path)}
        alt={item.image_alt ?? ""}
        fill
        preload={preload}
        sizes="(min-width: 768px) 50vw, 100vw"
        className="object-cover"
      />
    </div>
  );
}
