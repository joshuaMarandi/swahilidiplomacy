import { text } from "@/i18n";

export const dynamic = "force-static";

/** Lets staff install the staff area on a phone or computer. */
export const GET = () =>
  Response.json(
    {
      name: `${text.app.name}: ${text.app.staff.toLowerCase()}`,
      short_name: text.app.name,
      description: text.app.description,
      id: "/staff",
      start_url: "/staff",
      scope: "/staff",
      display: "standalone",
      background_color: "#FAF3DF",
      theme_color: "#143C32",
      icons: [192, 512].flatMap((size) =>
        ["any", "maskable"].map((purpose) => ({
          src: `/icons/staff-${size}.png`, sizes: `${size}x${size}`, type: "image/png", purpose,
        }))),
    },
    { headers: { "Content-Type": "application/manifest+json" } },
  );
