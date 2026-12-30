import Link from "next/link";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

/** Renders text written by staff. HTML in the text is never executed. */
export function Prose({ children }: { children: string }) {
  return (
    <div className="prose-text">
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{
          // The page already has its h1.
          h1: ({ children }) => <h2>{children}</h2>,
          a: ({ href = "", children }) =>
            href.startsWith("/") ? <Link href={href}>{children}</Link> : <a href={href}>{children}</a>,
        }}
      >
        {children}
      </Markdown>
    </div>
  );
}
