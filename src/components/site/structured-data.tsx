/** Facts for search engines. Visitors do not see them. */
export function StructuredData({ data }: { data: object | null }) {
  if (!data) return null;
  // A "<" written by staff must not be able to end the script.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
